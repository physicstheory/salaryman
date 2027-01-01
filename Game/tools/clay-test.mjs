// Clay look (Web/game/clay.js) shader check: builds every lit material kind, with the sky's reflection map, fog and shadows on, in a bare
// page and fails on any GLSL error. Takes seconds; the game takes minutes to get as far.
//   node Game/tools/clay-test.mjs [picture.png]
import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || m.default.chromium; }
const R=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..")+"/"; const b=await chromium.launch({args:["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]}); const p=await b.newPage();
await p.setContent("<canvas id=c width=900 height=600></canvas>");
await p.addScriptTag({content:fs.readFileSync(R+"Game/vendor/three.min.js","utf8")}); await p.addScriptTag({content:fs.readFileSync(R+"Web/game/clay.js","utf8")});
const r=await p.evaluate(()=>{const T=THREE,out=[];const R=new T.WebGLRenderer({canvas:document.getElementById("c"),preserveDrawingBuffer:true});R.debug.checkShaderErrors=true;
 const err=console.error;console.error=(...a)=>{const t=a.join(" ");const m=/ERROR: 0:(\d+)[^\n]*/.exec(t);const ls=t.split("\n");const i=m?ls.findIndex(l=>l.startsWith(m[1]+":")):-1;out.push((m?m[0]:t.slice(0,300))+"\n"+ls.slice(Math.max(0,i-4),i+2).join("\n"));};
 const s=new T.Scene();s.background=new T.Color(0x8fb4d8);const c=document.createElement("canvas");c.width=c.height=512;const g=c.getContext("2d");g.fillStyle="#b56a4a";g.fillRect(0,0,512,512);for(let i=0;i<9000;i++){g.fillStyle=`rgba(${Math.random()*255|0},80,40,.25)`;g.fillRect(Math.random()*512,Math.random()*512,4,4);}g.fillStyle="#fff";g.font="bold 120px sans-serif";g.fillText("CLAY",60,300);
 const map=new T.CanvasTexture(c);map.encoding=T.sRGBEncoding;const l=new T.DirectionalLight(0xfff2dd,1);l.position.set(2,3,2);s.add(l,new T.HemisphereLight(0xa8c6e0,0x6b665b,.5));
 s.fog=new T.Fog(0x8fb4d8,5,60);R.shadowMap.enabled=true;l.castShadow=true;const pm=new T.PMREMGenerator(R);s.environment=pm.fromScene(new T.Scene()).texture;
 const M=[new T.MeshStandardMaterial({map}),new T.MeshPhysicalMaterial({color:0x3366aa,clearcoat:1,roughness:.3}),new T.MeshLambertMaterial({map}),new T.MeshPhongMaterial({map}),new T.MeshToonMaterial({map}),new T.MeshStandardMaterial({map,normalMap:map,roughnessMap:map,transparent:true,side:2})];
 M.forEach((m,i)=>{const o=new T.Mesh(new T.BoxGeometry(1,1,1),m);o.position.set((i%3-1)*1.5,i<3?.8:-.8,0);o.rotation.set(.4,.6,0);o.castShadow=o.receiveShadow=true;s.add(o)}); const im=new T.InstancedMesh(new T.SphereGeometry(.3),new T.MeshStandardMaterial({color:0xaa8855}),1);im.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,1));s.add(im);
 const cam=new T.PerspectiveCamera(40,1.5,.1,50);cam.position.z=5;R.outputEncoding=T.sRGBEncoding;R.render(s,cam);return out;});
console.log(r.slice(0, 3).join("\n----\n") || "clay: every lit material compiles");
if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
await b.close(); process.exit(r.length ? 1 : 0);
