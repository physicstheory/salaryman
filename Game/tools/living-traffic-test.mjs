// Roads and cars, over the whole map (about three minutes). Boots the game once and checks that
//   1. no road, street, ramp or expressway anywhere runs through something solid
//   2. no car is ever lost, jumps, or goes undrawn while it is in sight, at six places from the scramble to the country
//   3. every lane leads somewhere
//   4. a car taken from the traffic, left at the kerb and walked away from is still there; patrol cars go back into the traffic
//   PLAYWRIGHT=<path to playwright/index.js> node Game/tools/living-traffic-test.mjs
// Pass a folder a running Game/tools/repl.mjs is listening on to use that game instead of booting another.
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), given = process.argv[2], DIR = given || fs.mkdtempSync(path.join(os.tmpdir(), "traffic-"));
const wait = ms => new Promise(r => setTimeout(r, ms));
const game = given ? null : spawn(process.execPath, [path.join(here, "repl.mjs"), DIR], { stdio: "inherit", env: { ...process.env, VW: "480", VH: "270" } });
for (let i = 0; i < 600 && !fs.existsSync(path.join(DIR, "state")); i++) await wait(1000);
async function ask(fn) {
  const src = fn.toString(), out = path.join(DIR, "out.json"), tmp = path.join(DIR, "cmd.tmp");
  fs.rmSync(out, { force: true }); fs.writeFileSync(tmp, src.slice(src.indexOf("{") + 1, src.lastIndexOf("}"))); fs.renameSync(tmp, path.join(DIR, "cmd.js"));
  for (let i = 0; i < 1200; i++) { if (fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, "utf8")); await wait(250); }
  return { error: "no answer" };
}
let bad = 0;
const check = (ok, what, more) => { console.log((ok ? "  ok    " : "  FAIL  ") + what); if (!ok) { bad++; if (more !== undefined) console.log("        " + JSON.stringify(more).slice(0, 900)); } };

// ---- 1. the roads, every three metres, five points across
const roads = await ask(() => {
  let km=0;const out={cities:[],hits:[]}; const B=new Map();
  const y0At=(x,z)=>world.surfaceY(x,z);
  const test=(x,z,y,road,kind,city)=>{const key=Math.floor(x/solidGrid.cell)+","+Math.floor(z/solidGrid.cell);const l=solidGrid.map.get(key);if(!l)return;
   for(const i of l){const b=solids[i];if(!b||b.dress||b.furniture)continue;if(b.y!==undefined&&(y+0.6>b.y+b.h||y+3.2<b.y))continue;const q=toRectLocal(x,z,b.c[0],b.c[1],b.yaw);
   if(Math.abs(q[0])<b.size[0]*.5-0.25&&Math.abs(q[1])<b.size[1]*.5-0.25){let e=B.get(i);if(!e){e={i,n:0,at:[Math.round(x),Math.round(z)],ry:+y.toFixed(1),kind,city,road,y:+b.y.toFixed(1),h:+b.h.toFixed(1),size:b.size.map(v=>+v.toFixed(1)),tag:[b.style,b.landmark&&"landmark",b.shopRef&&"shop:"+b.shopRef.name,b.pier&&"pier",b.deck&&"deck",b.soti&&"soti",b.house&&"house",b.shoulder&&"shoulder"].filter(Boolean).join(" "),keys:Object.keys(b).join()};B.set(i,e);}e.n++;}}};
  const walk=(P,hw,loop,yf,road,kind,city)=>{const n=loop?P.length:P.length-1;for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%P.length],L=Math.hypot(b[0]-a[0],b[2]-a[2]);if(L<.01)continue;km+=L;const ux=(b[0]-a[0])/L,uz=(b[2]-a[2])/L,m=Math.max(1,Math.ceil(L/3));for(let k=0;k<m;k++){const t=k/m,x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t;for(const o of [-.92,-.46,0,.46,.92]){const X=x+uz*hw*o,Z=z-ux*hw*o;test(X,Z,yf(X,Z,a[1]+(b[1]-a[1])*t),road,kind,city);}}}};
  world.cities.forEach((c,ci)=>{out.cities.push([c.name,c.roads.length,(c.streetPlan||[]).length]);c.roads.forEach((r,ri)=>{if(!r.pts||r.pts.length<2)return;walk(r.pts,r.halfWidth,r.loop,(x,z,y)=>r.elevated||r.airport||r.cls==="ramp"?y:(world.bridgeY&&world.bridgeY(x,z)!=null?world.bridgeY(x,z):y0At(x,z)),ri,(r.cls||"?")+(r.link?" link":"")+(r.elevated?" elev":""),c.name);});
  (c.streetPlan||[]).forEach((L,li)=>L.runs.forEach(run=>{const a=L.pt(run[0]),b=L.pt(run[1]);walk([[a[0],0,a[1]],[b[0],0,b[1]]],L.hw,false,(x,z)=>y0At(x,z),li,L.fw>0?"street":"alley",c.name);}));});
  if(world.highway)walk(world.highway.pts,world.highway.hw,true,(x,z,y)=>y,0,"highway","-");
  const by={};const all=[...B.values()].sort((a,b)=>b.n-a.n);all.forEach(e=>{const k=e.kind+" | "+(e.tag||e.keys);by[k]=by[k]||[0,0];by[k][0]++;by[k][1]+=e.n;});
  out.n=all.length;out.by=by;out.hits=all.slice(0,20).map(e=>[e.road,e.kind,e.city,e.at,e.size,e.h,e.tag]);out.km=Math.round(km/1000);return out;
});
check(!roads.error && roads.n === 0, "no road runs through a building (" + (roads.km || 0) + " km looked at)", roads.error || roads.hits);

// ---- 2 and 3. the cars
const cars = await ask(() => {
  // steps traffic at a list of places; finds any car that leaves the world, jumps, or isn't drawn
  const places=[["centre",world.cities[0].scramble.at[0],world.cities[0].scramble.at[1]]];
  const H=world.highway.pts[Math.floor(world.highway.pts.length/3)];places.push(["ring",H[0],H[2]]);
  const J=world.highway.junctions[0];if(J){const q=world.highway.pts[J.i];places.push(["junction",q[0],q[2]]);}
  const lk=world.links[Math.floor(world.links.length/2)].road.pts;places.push(["country",lk[lk.length>>1][0],lk[lk.length>>1][2]]);
  const ar=world.airRoute&&world.airRoute.pts;if(ar)places.push(["airport road",ar[ar.length>>1][0],ar[ar.length>>1][1]]);
  const M=world.cities[1].centre;places.push(["Mizuho",M[0],M[1]]);
  const out={rep:null,places:[]};const live0=traffic.cars.filter(c=>c.live).length;
  const dt=1/30,cam0=camera.position.clone(),T0=performance.now();
  for(const [nm,x,z] of places){const me={x,y:world.surfaceY(x,z),z};camera.position.set(x,me.y+3,z);
   const last=new Map();let jumps=[],ms=0,undrawn=0,stuck=0,worst=0;const n=500;
   for(let i=0;i<n;i++){const t=performance.now();clock+=dt;updateTraffic(dt,me);const el=performance.now()-t;if(i>5){ms+=el;worst=Math.max(worst,el);}
    const seen=new Set();
    const chk=(c,p)=>{const k=traffic.cars[c];seen.add(c);const o=last.get(c);if(o){const d=Math.hypot(p.x-o[0],p.z-o[1]);if(d>Math.max(1.6,k.v*dt*2+1.2)+Math.hypot(p.x-x,p.z-z)/250&&jumps.length<400)jumps.push([+d.toFixed(1),k.near?"n":"f",o[2]?"n":"f",CAR_KINDS[k.kind].name,+k.v.toFixed(1),k.lane,+Math.hypot(p.x-x,p.z-z).toFixed(0)]);}last.set(c,[p.x,p.z,k.near]);};
    if(i>2){LIVING.near.forEach(c=>{const k=traffic.cars[c];if(k.live&&k.at)chk(c,k.at);});LIVING.far.forEach(c=>{const k=traffic.cars[c];if(k.live&&!k.near&&k.fx)chk(c,k.fx);});
     for(const [c,o] of last)if(!seen.has(c)){const d=Math.hypot(o[0]-x,o[1]-z);if(d<LIVING.viewR()-25)undrawn++;last.delete(c);}}
   }
   const near=LIVING.near.map(i=>traffic.cars[i]);
   out.places.push({nm,near:near.length,far:LIVING.far.length,stopped:near.filter(c=>c.v<.3).length,ms:+(ms/(n-6)).toFixed(2),worst:+worst.toFixed(1),undrawn,jn:jumps.length,jumps:jumps.sort((a,b)=>b[0]-a[0]).slice(0,6)});
  }
  camera.position.copy(cam0);
  out.live=[live0,traffic.cars.filter(c=>c.live).length];out.rep=LIVING.report();out.dead=LIVING.audit().slice(0,20);out.late=traffic.lanes.map((l,i)=>[i,l.conn&&traffic.lanes[l.to],l.toS]).filter(([i,t,s])=>t&&!t.loop&&t.ends.length&&s>Math.min(...t.ends.map(e=>e.s))).map(([i,t,s])=>[i,Math.round(s),Math.round(t.length)]).slice(0,20);out.ms=Math.round(performance.now()-T0);
  return out;
});
if (cars.error) check(false, "the traffic runs", cars.error);
else {
  check(cars.live[0] > 3000 && cars.live[0] === cars.live[1], cars.live[1] + " cars on the map, the same ones at the end as at the start", cars.live);
  check(cars.dead.length === 0, "every lane leads somewhere", cars.dead);
  check(cars.late.length === 0, "every turn comes in before its new lane's own turns leave", cars.late);
  cars.places.forEach(p => { check(p.undrawn === 0 && !p.jumps.length, p.nm + ": " + p.near + " cars near, " + p.far + " beyond, none lost or moved (" + p.ms + " ms a frame)", p); });
}

// ---- 4. taking one
const own = await ask(() => {
  setMode("walk"); document.body.classList.remove("titleup"); player.placed = true;
  const S = world.cities[0].scramble.at, out = {}, put = (x, z) => placeSeiko(new THREE.Vector3(x, world.surfaceY(x, z), z));
  const step = n => { for (let i = 0; i < n; i++) { clock += 1 / 30; updateTraffic(1 / 30, player.pos); } };
  put(S[0] + 12, S[1] + 12); step(90);
  const patrol = CAR_KINDS.findIndex(k => k.name === "police");
  const idx = LIVING.near.find(i => { const c = traffic.cars[i]; return c.live && c.at && !c.dispatch && c.kind !== patrol; }), c = traffic.cars[idx], p = { x: c.at.x, z: c.at.z }, paint = c.colour.join();
  put(p.x + 2, p.z); window.LAWFUL && (LAWFUL.on = false); enterCar(idx, true); window.LAWFUL && (LAWFUL.on = true);   // (the driving is what is tested: whose car it is does not matter)
 
  out.taken = !c.live && !!drive.car && drive.car.kind === c.kind && drive.car.colour.join() === paint && Math.hypot(drive.car.pos.x - p.x, drive.car.pos.z - p.z) < 0.5;
  const mine = drive.car; leaveCar(); step(30);
  put(S[0] + 900, S[1] + 300); step(120); put(S[0] + 12, S[1] + 12); step(60);
  out.stays = !drive.car && drive.parked.some(q => q.kind === mine.kind && q.colour.join() === paint && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 2);
  // three stars, then none: every patrol car that came is traffic again
  const live = () => traffic.cars.filter(q => q.live).length, a = live();
  wanted.stars = 3; for (let i = 0; i < 4; i++) { police.nextAt = 0; clock += 2; callPolice(player.pos); step(3); }
  const came = police.units.length; for (let i = 0; i < 60; i++) { step(1); updateChase(1 / 30); }
  wanted.stars = 0; police.units.forEach(u => { u.leaving = true; }); let n = 0; for (; n < 1500 && police.units.length; n++) { step(1); updateChase(1 / 30); }
  out.police = { before: a, came: came, left: police.units.length, after: live(), secs: +(n / 30).toFixed(1), back: came > 0 && !police.units.length && live() >= a - 1 };
  return out;
});
if (own.error) check(false, "taking a car", own.error);
else {
  check(own.taken, "the car you take leaves the traffic, and the one you drive is the same one", own);
  check(own.stays, "left at the kerb, it is still there after you have been across the city", own);
  check(own.police && own.police.back, "patrol cars that give up go back into the traffic", own.police);
}
if (game) { fs.writeFileSync(path.join(DIR, "cmd.js"), "quit"); await wait(1500); game.kill(); }
console.log(bad ? bad + " failed" : "all passed"); process.exit(bad ? 1 : 0);
