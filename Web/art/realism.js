/* Licensed photographed architectural detail. Shared maps; capped GPU resolution by tier. */
(function(){
'use strict';
const T=THREE,loads=new Map(),state={loaded:[],failed:[]};
function tier(){return typeof gfx==='undefined'?'high':gfx.tier;}
function size(){return tier()==='low'?512:tier()==='ultra'?2048:1024;}
function image(name){if(!loads.has(name))loads.set(name,new Promise(resolve=>{const im=new Image();im.onload=()=>{state.loaded.push(name);resolve(im);};im.onerror=()=>{state.failed.push(name);resolve(null);};im.src='art/realism/'+name+(tier()==='low'?'-low':'')+'.jpg';}));return loads.get(name);}
// A photograph of concrete is lighter here and darker there; laid again every few metres along an expressway those patches became a plaid.
// This evens them out (each spot is measured against its own surroundings) and keeps the grain and the board marks. The scan's warm cast goes
// too: under the sun it turned the whole expressway the colour of sand.
function even(im){if(im._even)return im._even;try{const n=512,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');g.drawImage(im,0,0,n,n);
  const q=9,lc=document.createElement('canvas');lc.width=lc.height=q;const d=g.getImageData(0,0,n,n),a=d.data,B=n/q,sum=new Float32Array(q*q),cnt=new Float32Array(q*q);let mean=0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4,l=(a[i]+a[i+1]+a[i+2])/3,k=Math.floor(y/B)*q+Math.floor(x/B);sum[k]+=l;cnt[k]++;mean+=l;}mean/=n*n;for(let k=0;k<q*q;k++)sum[k]/=cnt[k];
  const at=(i,j)=>sum[((j+q)%q)*q+(i+q)%q];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/B-.5,v=y/B-.5,i=Math.floor(u),j=Math.floor(v),f=u-i,h=v-j,l=(at(i,j)*(1-f)+at(i+1,j)*f)*(1-h)+(at(i,j+1)*(1-f)+at(i+1,j+1)*f)*h,k=Math.min(2,mean/Math.max(l,8)),o=(y*n+x)*4,e=(a[o]+a[o+1]+a[o+2])/3;for(let c=0;c<3;c++)a[o+c]=Math.min(255,(e+(a[o+c]-e)*.25)*k);}
  g.putImageData(d,0,0);return im._even=c;}catch(e){return im;}}
function canvasMap(im,spec,srgb,base){const ph=srgb&&kindOf(im)==='concrete'?even(im):im,n=size(),c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d');
  const nx=Math.max(1,Math.round(spec.cell[0]/4)),ny=Math.max(1,Math.round(spec.cell[1]/4));
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)g.drawImage(ph,x*n/nx,y*n/ny,n/nx+1,n/ny+1);
  if(base){g.globalCompositeOperation='multiply';g.globalAlpha=.90;g.drawImage(base,0,0,n,n);}
  if(srgb&&TARGET[kindOf(im)])level(g,n,TARGET[kindOf(im)]);
  const t=new T.CanvasTexture(c);t.encoding=srgb?T.sRGBEncoding:T.LinearEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=tier()==='low'?2:4;return t;
}
// Multiplying the photograph over the drawn facade (both mid-grey) left it far too dark: a shopfront came out at an sRGB mean of 30 and the
// expressway's concrete at 68, which under the sun's shadow is black on screen (the elevated decks and the shop blocks were pitch black).
// Each colour map is levelled back to the brightness the real material has (sRGB mean; concrete ~0.35 albedo), keeping its contrast.
const TARGET={brick:112,plaster:168,metal:132,concrete:150};
function kindOf(im){const m=/realism\/(\w+)-color/.exec(im&&im.src||'');return m?m[1]:'';}
function level(g,n,target){try{const d=g.getImageData(0,0,n,n),a=d.data;let s=0;for(let i=0;i<a.length;i+=4)s+=a[i]+a[i+1]+a[i+2];const mean=s/(a.length/4)/3;if(!(mean>1)||Math.abs(mean-target)<6)return;
  const k=target/mean;for(let i=0;i<a.length;i+=4){a[i]=Math.min(255,a[i]*k);a[i+1]=Math.min(255,a[i+1]*k);a[i+2]=Math.min(255,a[i+2]*k);}g.globalCompositeOperation='copy';g.globalAlpha=1;g.putImageData(d,0,0);}catch(e){/* a tainted canvas keeps its colour */}}
function facade(side,style,spec){const kind={shop:'brick',houses:'plaster',shed:'metal',deck:'concrete',coast:'plaster',kura:'plaster'}[style];if(!kind)return;
  const base=side.map?.image;
  image(kind+'-color').then(im=>{if(!im)return;side.map=canvasMap(im,spec,true,base);side.userData.salaryPhotographic=kind;side.needsUpdate=true;});
  if(side.isMeshStandardMaterial){image(kind+'-normal').then(im=>{if(!im)return;side.normalMap=canvasMap(im,spec,false);side.normalScale=new T.Vector2(.3,.3);side.needsUpdate=true;});image(kind+'-roughness').then(im=>{if(!im)return;side.roughnessMap=canvasMap(im,spec,false);side.roughness=1;side.needsUpdate=true;});}
}
function cap(t){const im=t.image,n=size();if(im&&Math.max(im.width,im.height)>n){const c=document.createElement('canvas'),k=n/Math.max(im.width,im.height);c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));c.getContext('2d').drawImage(im,0,0,c.width,c.height);t.image=c;t.needsUpdate=true;}return t;}
const personImages=new WeakMap();
function person(root){const n=tier()==='low'?512:tier()==='medium'?1024:2048;
 root.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!m)continue;
  for(const key of ['map','normalMap','roughnessMap','metalnessMap','alphaMap','emissiveMap']){const t=m[key],im=t?.image;if(!im||Math.max(im.width,im.height)<=n)continue;let c=personImages.get(im);if(!c){c=document.createElement('canvas');const k=n/Math.max(im.width,im.height);c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));c.getContext('2d').drawImage(im,0,0,c.width,c.height);personImages.set(im,c);}t.image=c;t.needsUpdate=true;}
  if(typeof gfx!=='undefined'&&gfx.env&&m.isMeshStandardMaterial){m.envMap=gfx.env;m.envMapIntensity=.25;}m.needsUpdate=true;
 }});root.userData.salaryRealistic=true;
}
window.SalaryRealism={facade,cap,state,person};
})();
