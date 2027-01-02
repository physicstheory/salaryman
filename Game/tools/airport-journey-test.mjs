// The airport, lived through: in and out of all three front doors on foot, security, the gate, a flight to Seoul and back, the Airport Line,
// and a car driven in with the traffic: up the avenue, into a car park, then along the kerb and all the way round the ring road.
//   PLAYWRIGHT=<path to playwright/index.js> node Game/tools/airport-journey-test.mjs [folder a running Game/tools/repl.mjs listens on]
// The quick checks of the building itself are airport-grounds-test.cjs (outside) and airport-hall-test.cjs (inside), seconds each.
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), given = process.argv[2], DIR = given || fs.mkdtempSync(path.join(os.tmpdir(), "airport-"));
const wait = ms => new Promise(r => setTimeout(r, ms));
const game = given ? null : spawn(process.execPath, [path.join(here, "repl.mjs"), DIR], { stdio: "inherit", env: { ...process.env, VW: "480", VH: "270" } });
for (let i = 0; i < 600 && !fs.existsSync(path.join(DIR, "state")); i++) await wait(1000);
async function ask(src) {
  const out = path.join(DIR, "out.json"), tmp = path.join(DIR, "cmd.tmp"); fs.rmSync(out, { force: true });
  fs.writeFileSync(tmp, HELP + src); fs.renameSync(tmp, path.join(DIR, "cmd.js"));
  for (let i = 0; i < 2400; i++) { if (fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, "utf8")); await wait(250); }
  return { error: "no answer" };
}
let bad = 0;
const check = (ok, what, more) => { console.log((ok ? "  ok    " : "  FAIL  ") + what); if (!ok) { bad++; console.log("        " + JSON.stringify(more).slice(0, 700)); } };
const HELP = `const o={}, W=ms=>new Promise(r=>setTimeout(r,ms)), ap=world.airports.find(a=>a.big), L=p=>toRectLocal(p.x,p.z,ap.cx,ap.cz,ap.yaw).map(v=>Math.round(v*10)/10), G=(x,z)=>fromRectLocal(x,z,ap.cx,ap.cz,ap.yaw);
if(!window.__present) window.__present=window.present; window.present=()=>{};
const face=f=>{ yaw=f+Math.PI; player.yaw=player.targetYaw=f; };
const walkIn=async(tx,tz,until)=>{ for(let i=0;i<70&&!until();i++){ const R=interior.room; if(!R)break; yaw=Math.atan2(R.ox+tx-player.pos.x,R.oz+tz-player.pos.z)+Math.PI; keys.KeyW=true; await W(300); } keys.KeyW=false; return until(); };
`;

await ask(`if(typeof titleChoose==="function"&&document.body.classList.contains("titleup")){ title.resume=title.resume||{}; titleChoose(); await W(9000); } for(let i=0;i<20;i++){ if(cut.active) cutFinish(true); await W(500); }      /* (the story opens with a scene, which holds every control) */ if(interior.active){ interiorLeave(true); await W(1500); } setGameTime(10*60+20); return 1;`);
const only = process.argv[3];      // "drive": just the car
if (only !== "drive") {
const doors = await ask(`for(const X of [0,-560,560]){ const a=G(X,ap.tzDoor+12), b=G(X,ap.tzDoor), f=Math.atan2(b[0]-a[0],b[1]-a[1]); setMode("walk"); placeSeiko(new THREE.Vector3(a[0],0,a[1])); face(f); await W(1200);
  keys.KeyW=true; for(let i=0;i<60&&!interior.active;i++){ yaw=f+Math.PI; await W(300); } keys.KeyW=false; const r={in:interior.active&&interior.room.term}; if(interior.active){ await W(5000); keys.KeyW=true; for(let i=0;i<60&&interior.active;i++){ yaw=Math.PI; await W(300); } keys.KeyW=false; r.out=!interior.active&&L(player.pos); if(interior.active)interiorLeave(true); await W(1500); } o[X]=r; } return o;`);
for (const [x, n] of [[0, 1], [-560, 2], [560, 3]]) check(doors[x] && doors[x].in === n && doors[x].out, `Terminal ${n}: in and out of the front door on foot`, doors);
const fly = await ask(`interiorEnter(ap.shop); await W(3000); purse.yen=Math.max(purse.yen,900000); if(!air.ticket) airBuy("konto","seoul",0,"office"); air.ticket.gate="A"+air.ticket.gate.slice(1); let R=interior.room; player.pos.set(R.ox,interior.floorY+6,R.oz-6); R.curY=6; await W(300);
  o.security=await walkIn(0,-14,()=>interior.room&&interior.room.kind==="air"); R=interior.room; const g=R.spots.find(s=>s.act==="gate"&&s.gate===air.ticket.gate); if(g){ player.pos.set(R.ox+g.x,interior.floorY+(g.y||0),R.oz+g.z+4); await W(300); o.cabin=await walkIn(g.x,g.z-3,()=>interior.room&&interior.room.kind==="cabin"); }
  const land=async()=>{ ife.t0=performance.now()-ife.dur*1000-100; await W(2000); const was=air.at; ifeLand(); for(let i=0;i<240&&air.at===was;i++) await W(500); await W(6000); return air.at; }; if(o.cabin){ interiorSpotAct(interior.room.spots.find(s=>s.act==="plane_seat")); await W(2500); o.there=await land(); if(o.there==="seoul"){ airBuy("seoul","konto",0,"app"); expedioClose(); airDepartDest(); await W(4000); o.back=await land(); o.at=L(player.pos); } } return o;`);
check(fly.security && fly.cabin, "through security, to the gate and on to the plane", fly); check(fly.there === "seoul" && fly.back === "konto" && Math.abs(fly.at[1] - 330) < 25, "to Seoul and back, to the front of the terminal", fly);
}
const car = await ask(`if(drive.car)leaveCar(); await W(800); setMode("walk"); const p0=G(-5,590); placeSeiko(new THREE.Vector3(p0[0],0,p0[1])); await W(1500); cheat("ROADSTER"); for(let i=0;i<60&&!drive.car;i++) await W(500); await W(4000); keys.KeyW=true; for(let i=0;i<100&&!(drive.car&&drive.car.speed>1);i++) await W(300); keys.KeyW=false; if(!drive.car) return { error: "no car" };
const c=drive.car; if(!c) return "no car";
const clear=async(x,z)=>{ const a=G(x,z); for(let i=0;i<200&&traffic.cars.some(k=>k.at&&Math.hypot(k.at.x-a[0],k.at.z-a[1])<16);i++) await W(150); };      // (wait for a gap, as anyone would)
const put=(x,z)=>{const a=G(x,z);c.pos.set(a[0],world.surfaceY(a[0],a[1])+.5,a[1]);c.speed=0;};
const go=async(pts,v)=>{ keys.KeyW=true; for(const q of pts){ let still=0,was=c.pos.clone(); for(let n=0;;n++){ const l=L(c.pos); if(Math.hypot(q[0]-l[0],q[1]-l[1])<4)break; const w=G(q[0],q[1]); c.yaw=Math.atan2(w[0]-c.pos.x,w[1]-c.pos.z); {const fx=Math.sin(c.yaw),fz=Math.cos(c.yaw); const ah=traffic.cars.some(k=>{ if(!k.at)return false; const dx=k.at.x-c.pos.x,dz=k.at.z-c.pos.z,f=dx*fx+dz*fz,s=Math.abs(dx*fz-dz*fx); return f>0&&f<13&&s<2.1&&Math.abs(k.at.y-c.pos.y)<3; }); if(ah){c.speed*=0.6; still=Math.min(still,20); o.waits=(o.waits||0)+1;} } if(c.speed>v)c.speed=v; if(c.dmg){o.dmg=Math.max(o.dmg||0,c.dmg.total);} if(c.vel)c.vel.set(Math.sin(c.yaw)*c.speed,Math.cos(c.yaw)*c.speed); await W(60); if(c.pos.distanceTo(was)<0.02)still++; was.copy(c.pos); if(still>60||n>5000){keys.KeyW=false; const near=LIVING.near?[...LIVING.near].filter(k=>k.pos&&k.pos.distanceTo(c.pos)<12).map(k=>L(k.pos)):null; return {stuckAt:l,to:q,n,still,near};} } } keys.KeyW=false; c.speed=0; return {ok:L(c.pos),y:+(c.pos.y-ap.y).toFixed(2)}; };
await clear(-2.6,560); put(-2.6,560); o.toP1=await go([[-2.6,425],[-4,403],[-12,397],[-60,396.6],[-138,396.6],[-147,401],[-148.1,412],[-148.1,535]],9);
await clear(20,353); put(20,353); o.kerb=await go([[120,353],[400,353],[700,353],[815,354],[841,374],[815,395],[600,395]],13);
return o;`);
check(car.toP1 && car.toP1.ok, "driven up the avenue and into car park P1", car); check(car.kerb && car.kerb.ok, "along the kerb and round the ring road", car);
const errs = await ask(`if(drive.car)leaveCar(); return AirportCity.errors;`); check(Array.isArray(errs) && !errs.length, "no part of the airport reported an error", errs);
if (game) { fs.writeFileSync(path.join(DIR, "cmd.js"), "quit"); await wait(3000); game.kill(); }
console.log(bad ? `FAIL ${bad}` : "PASS"); process.exit(bad ? 1 : 0);
