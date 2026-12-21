// @ts-nocheck
// ฉากหุ่นแก้ว 3D (ต้นแบบ "Inner Body" จาก Google Drive ของทีม ย้ายมาเป็นโมดูล)
// โหลดแบบ lazy จากหน้า /lab/body3d/ เท่านั้น ไม่อยู่ใน bundle หน้าอื่น
// โมเดล: public/models/body/*.glb (บีบด้วย scripts ใน PR นี้) ต้องแสดงเครดิต CC BY ตามที่หน้าแสดงไว้
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

const BASE='/models/body/';

// รวมจุดยอดที่ซ้ำกันให้มี index (ใช้แทน mergeVertices ของ three ซึ่งพังกับเส้นเลือดแขนขาใน build นี้)
function weld(geo){const P=geo.attributes.position,n=P.count,names=Object.keys(geo.attributes),map=new Map(),idx=[],src=[];
  for(let i=0;i<n;i++){const k=Math.round(P.getX(i)*1e6)+'_'+Math.round(P.getY(i)*1e6)+'_'+Math.round(P.getZ(i)*1e6);let w=map.get(k);if(w===undefined){w=src.length;src.push(i);map.set(k,w);}idx.push(w);}
  const g=new THREE.BufferGeometry();
  for(const nm of names){const a=geo.attributes[nm],sz=a.itemSize,arr=new Float32Array(src.length*sz);
    src.forEach((s,j)=>{for(let c=0;c<sz;c++)arr[j*sz+c]=a.getComponent(s,c);});g.setAttribute(nm,new THREE.BufferAttribute(arr,sz));}
  g.setIndex(idx);return g;}

export function mountInnerBody(root,opts={}){
const G={};
const SW=()=>root.clientWidth||1,SH=()=>root.clientHeight||1;
// ระดับคุณภาพ: เครื่องจอสัมผัส/จอเล็ก/เครื่องที่ตั้ง data-q=low ได้รุ่นเบา (ไม่มีเงา ไม่มีเบลอฉากหลัง ความละเอียดต่ำลง)
const LITE=opts.lite??(matchMedia('(pointer: coarse)').matches||Math.min(screen.width,screen.height)<700||document.documentElement.dataset.q==='low');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,LITE?1.5:2));renderer.setSize(SW(),SH());
renderer.toneMapping=THREE.NeutralToneMapping;renderer.shadowMap.enabled=!LITE;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMappingExposure=1.0;
root.appendChild(renderer.domElement);renderer.domElement.setAttribute('aria-hidden','true');
const scene=new THREE.Scene();

// studio environment: pastel gradient + soft boxes (reflections on the pearl skin)
{const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,1024,512);g.addColorStop(0,'#a9cdf2');g.addColorStop(.3,'#eaf4ff');g.addColorStop(.6,'#c4e4fb');g.addColorStop(1,'#b5d3f5');x.fillStyle=g;x.fillRect(0,0,1024,512);
 const box=(px,py,w,hh,a)=>{const r=x.createRadialGradient(px+w/2,py+hh/2,2,px+w/2,py+hh/2,Math.max(w,hh)*.7);r.addColorStop(0,`rgba(255,255,255,${a})`);r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(px-40,py-40,w+80,hh+80);};
 box(120,90,200,70,1);box(640,120,260,60,1);box(380,330,160,60,.9);box(860,300,120,90,.8);box(20,260,100,140,.6);
 const t=new THREE.CanvasTexture(c);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;
 scene.environment=new THREE.PMREMGenerator(renderer).fromEquirectangular(t).texture;}
// separate darker "operating-theatre" environment for organs: deep surroundings + a few crisp softboxes,
// so wet tissue shows strong small highlights instead of a milky full-surface reflection
let organEnv;{const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,0,512);g.addColorStop(0,'#5a5552');g.addColorStop(.45,'#2a2524');g.addColorStop(1,'#121010');x.fillStyle=g;x.fillRect(0,0,1024,512);
 const sb=(px,py,w,hh,col)=>{x.fillStyle=col;x.shadowColor=col;x.shadowBlur=30;x.fillRect(px,py,w,hh);};
 sb(150,70,180,60,'#fff6ec');sb(600,90,140,45,'#ffffff');sb(860,170,90,110,'#e9f1ff');sb(380,40,90,30,'#fff2e0');
 const t=new THREE.CanvasTexture(c);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;
 organEnv=new THREE.PMREMGenerator(renderer).fromEquirectangular(t).texture;}
const key=new THREE.DirectionalLight(0xffffff,1.5);key.position.set(2,3.5,3);scene.add(key);
const rim=new THREE.DirectionalLight(0xbfe0ff,2.2);rim.position.set(-3,2,-3);scene.add(rim);
const rim2=new THREE.DirectionalLight(0xe6f4ff,1.4);rim2.position.set(3,1.5,-2.5);scene.add(rim2);
scene.add(new THREE.AmbientLight(0xffffff,.7));
// warm surgical-style key so tissue colours read true against the cool studio
const warm=new THREE.DirectionalLight(0xfff0e2,1.3);warm.position.set(-1.5,2.5,4);scene.add(warm);
// soft contact shadows between organs (cast only by organs that are shown, never by the skin)
warm.castShadow=true;warm.shadow.mapSize.set(2048,2048);warm.target.position.set(0,.95,0);scene.add(warm.target);
{const sc=warm.shadow.camera;sc.left=-1.1;sc.right=1.1;sc.top=1.1;sc.bottom=-1.1;sc.near=1;sc.far=9;}warm.shadow.bias=-.0004;warm.shadow.normalBias=.004;warm.shadow.radius=4;

// animated pastel backdrop (shader sphere)
const bgMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{t:{value:0},scr:{value:1},fwd:{value:new THREE.Vector3(0,0,-1)}},
 vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 d;uniform float t,scr;uniform vec3 fwd;
 vec3 blob(vec3 p,vec3 c,vec3 col,float r){return col*smoothstep(r,0.,distance(p,normalize(c)));}
 // exact inverse of three's Neutral tone mapping, so the yellow comes out on screen as written (no grey wash)
 vec3 invNeutral(vec3 o){const float S=.76,D=.15,dd=.24;vec3 c=o;float np=max(o.r,max(o.g,o.b));
  if(np>=S){np=min(np,.995);float pk=dd*dd/(1.-np)-dd+S;float g=1.-1./(D*(pk-np)+1.);c=(o-g*np)/(1.-g);c*=pk/np;}
  return c+.04;}
 vec3 toLin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
 void main(){vec3 p=normalize(d);
  float w=dot(p,normalize(fwd));
  // soft light-yellow gradient: warm butter at the edges and below, near-cream behind the body
  vec3 c=mix(vec3(1.,.87,.47),vec3(1.,.95,.72),smoothstep(.6,.97,w));c=mix(c,c*vec3(1.,.97,.9),smoothstep(.1,-.6,p.y));
  c+=.012*sin(t*.2+p.x*4.)*vec3(0.,.6,.5);
  gl_FragColor=vec4(invNeutral(toLin(clamp(c*.965,0.,1.))),1.);}`});
const backdrop=new THREE.Mesh(new THREE.SphereGeometry(30,32,16),bgMat);backdrop.renderOrder=-10;scene.add(backdrop);


// podium: pearl disc + glowing ring + soft contact shadow
{const disc=new THREE.Mesh(new THREE.CylinderGeometry(.85,.9,.05,96),new THREE.MeshPhysicalMaterial({color:0xfbf1d6,roughness:.3,metalness:0,clearcoat:.6,clearcoatRoughness:.25,envMapIntensity:.6}));
 disc.position.y=-.03;scene.add(disc);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.88,.006,12,128),new THREE.MeshBasicMaterial({color:0xffffff}));ring.rotation.x=Math.PI/2;ring.position.y=-.004;
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');const g=x.createRadialGradient(128,128,0,128,128,128);g.addColorStop(0,'rgba(120,95,50,.3)');g.addColorStop(.5,'rgba(120,95,50,.1)');g.addColorStop(1,'rgba(120,95,50,0)');x.fillStyle=g;x.fillRect(0,0,256,256);
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(1.1,1.1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));sh.rotation.x=-Math.PI/2;sh.position.y=.002;scene.add(sh);}

const camera=new THREE.PerspectiveCamera(30,SW()/SH(),.05,50);
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.enablePan=false;controls.minDistance=.35;controls.maxDistance=7;
// whole body: fixed three-quarter view from the body's right (figure turned to screen-right), framed so the fingertips just fit
// (inside the area not covered by the side buttons); if the full height can't fit as well, keep the head and let the feet go
let D=3.3;const fitD=()=>{const dir=new THREE.Vector3(-Math.SQRT1_2,0,Math.SQRT1_2),S=G.__fitPts;
 if(!S){D=3.3*Math.max(1,.82/camera.aspect);HOME.tgt.set(0,.88,0);HOME.pos.copy(dir).multiplyScalar(D).setY(1.0);return;}
 // usable strip on screen: [L, R] in -1..1 (desktop: the buttons take ~175px on the right)
 const tanV=Math.tan(camera.fov*Math.PI/360),tanF=tanV*camera.aspect,L=-1+2*26/SW(),R=1-2*26/SW();
 const f=dir.clone().negate(),rt=new THREE.Vector3().crossVectors(f,new THREE.Vector3(0,1,0)).normalize(),C=new THREE.Vector3(0,.9,0),q=new THREE.Vector3();
 let d=.8,lo=0,hi=0;for(;d<9;d+=.01){lo=9;hi=-9;for(const p of S){q.copy(p).sub(C);const x=q.dot(rt)/((q.dot(f)+d)*tanF);lo=Math.min(lo,x);hi=Math.max(hi,x);}if(hi-lo<=R-L)break;}
 let shift=0;   // slide sideways so the hand span sits in the middle of the free strip
 let top=-9,bot=9;for(const p of S){top=Math.max(top,p.y);bot=Math.min(bot,p.y);}
 d=Math.max(d,(top+.03-.5)/2/(tanV*.86));
 {lo=9;hi=-9;for(const p of S){q.copy(p).sub(C);const x=q.dot(rt)/((q.dot(f)+d)*tanF);lo=Math.min(lo,x);hi=Math.max(hi,x);}shift=((lo+hi)/2-(L+R)/2)*tanF*d;}
 const half=d*tanV*.94;const ty=(top-bot)/2+.03>half?top+.03-half:(top+bot)/2;
 D=d;HOME.tgt.set(0,ty,0).addScaledVector(rt,shift);HOME.pos.copy(dir).multiplyScalar(d).setY(ty+.06).addScaledVector(rt,shift);};
const HOME={pos:new THREE.Vector3(0,1.0,3.3),tgt:new THREE.Vector3(0,.88,0)};fitD();
camera.position.copy(HOME.pos);controls.target.copy(HOME.tgt);
const goal={pos:HOME.pos.clone(),tgt:HOME.tgt.clone()};

// floating particles
{const n=160,p=new Float32Array(n*3);for(let i=0;i<n;i++){p[i*3]=(Math.random()-.5)*5;p[i*3+1]=Math.random()*2.6-.2;p[i*3+2]=(Math.random()-.5)*3;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
 G.__parts=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:.018,transparent:true,opacity:.8,depthWrite:false}));/* sparkles removed: looked unrealistic */}

const GROUPS={brain:['Brain'],heart:['Heart','Artery','Vein'],vessel:['Artery','ArteryBranches','LimbArteries','HeadArteries','Vein'],liver:['Liver'],gut:['Stomach'],kidney:['Kidney'],};
const BACK={};
GROUPS.hand=['LimbArteries','ArteryNet','VeinNet'];GROUPS.foot=['LimbArteries','ArteryNet','VeinNet'];GROUPS.neck=['HeadArteries','ArteryBranches','ArteryNet','VeinNet'];
const FPT={};
const FOCUS={heart:['Heart'],brain:['Brain']};


// ---------- realistic tissue ----------
// per-vertex surface curvature at two scales: crv (fine: ridges / vessels) and cav (broad: grooves, sulci)
function curvatureAttrs(geo){
  const P=geo.attributes.position,N=geo.attributes.normal,n=P.count;
  const crvA=new Float32Array(n),cavA=new Float32Array(n);
  if(!geo.index){geo.setAttribute('crv',new THREE.BufferAttribute(crvA,1));geo.setAttribute('cav',new THREE.BufferAttribute(cavA,1));geo.setAttribute('ves',new THREE.BufferAttribute(new Float32Array(n),1));return;}
  // weld duplicate positions
  const map=new Map(),wid=new Int32Array(n);let W=0;
  for(let i=0;i<n;i++){const k=Math.round(P.getX(i)*1e5)+'_'+Math.round(P.getY(i)*1e5)+'_'+Math.round(P.getZ(i)*1e5);let w=map.get(k);if(w===undefined){w=W++;map.set(k,w);}wid[i]=w;}
  const pos=new Float32Array(W*3),nor=new Float32Array(W*3);
  for(let i=0;i<n;i++){const w=wid[i]*3;pos[w]=P.getX(i);pos[w+1]=P.getY(i);pos[w+2]=P.getZ(i);nor[w]+=N.getX(i);nor[w+1]+=N.getY(i);nor[w+2]+=N.getZ(i);}
  const I=geo.index.array,deg=new Int32Array(W);
  for(let t=0;t<I.length;t+=3)for(let k=0;k<3;k++){deg[wid[I[t+k]]]+=2;}
  const off=new Int32Array(W+1);for(let i=0;i<W;i++)off[i+1]=off[i]+deg[i];const adj=new Int32Array(off[W]),fill=off.slice(0,W);
  for(let t=0;t<I.length;t+=3)for(let k=0;k<3;k++){const a=wid[I[t+k]],b=wid[I[t+(k+1)%3]],c=wid[I[t+(k+2)%3]];adj[fill[a]++]=b;adj[fill[a]++]=c;}
  const raw=new Float32Array(W);
  for(let i=0;i<W;i++){const d=off[i+1]-off[i];if(!d)continue;let ax=0,ay=0,az=0,el=0;
    for(let j=off[i];j<off[i+1];j++){const q=adj[j]*3;const dx=pos[q]-pos[i*3],dy=pos[q+1]-pos[i*3+1],dz=pos[q+2]-pos[i*3+2];ax+=dx;ay+=dy;az+=dz;el+=Math.hypot(dx,dy,dz);}
    const nx=nor[i*3],ny=nor[i*3+1],nz=nor[i*3+2],nl=Math.hypot(nx,ny,nz)||1;
    raw[i]=-(ax*nx+ay*ny+az*nz)/nl/(el||1); } // >0 convex, <0 concave
  const smooth=(src,it)=>{let a=src.slice(),b=new Float32Array(W);for(let s=0;s<it;s++){for(let i=0;i<W;i++){let v=a[i],c=1;for(let j=off[i];j<off[i+1];j++){v+=a[adj[j]];c++;}b[i]=v/c;}[a,b]=[b,a];}return a;};
  const norm=a=>{let m=0,s=0;for(const v of a)m+=v;m/=W;for(const v of a)s+=(v-m)*(v-m);s=Math.sqrt(s/W)||1;return a.map(v=>Math.max(-1,Math.min(1,(v-m)/(2*s))));};
  const fine=norm(smooth(raw,1)),broad=norm(smooth(raw,10));
  // proximity to surface vessels (fine ridges), spread wide: epicardial fat follows the coronary vessels
  const vr=fine.map(v=>Math.max(0,v-.3));const vs=smooth(vr,22);const srt=Float32Array.from(vs).sort();const p95=srt[Math.floor(W*.95)]||1;
  const vesA=new Float32Array(n);
  for(let i=0;i<n;i++){crvA[i]=fine[wid[i]];cavA[i]=broad[wid[i]];vesA[i]=Math.min(1,vs[wid[i]]/p95);}
  geo.setAttribute('ves',new THREE.BufferAttribute(vesA,1));
  geo.setAttribute('crv',new THREE.BufferAttribute(crvA,1));geo.setAttribute('cav',new THREE.BufferAttribute(cavA,1));
}
// look of each tissue (reference: fresh-specimen photography / medical renders)
const ORG={Heart:1,Liver:2,Kidney:3,Adrenal:4,Brain:5,Artery:6,ArteryBranches:6,LimbArteries:6,HeadArteries:6,ArteryNet:6,Vein:7,VeinNet:7};
const LOOK={
 1:{c:0x7a2420,r:.45,cc:1,ccr:.09},   // myocardium + epicardial fat + coronary vessels
 2:{c:0x76291b,r:.34,cc:1,ccr:.06},   // liver: glossy Glisson capsule, red-brown
 3:{c:0x84321f,r:.34,cc:1,ccr:.06},   // kidney: smooth fibrous capsule
 4:{c:0xc48a32,r:.55,cc:.6,ccr:.2},   // adrenal: golden-yellow, lumpy
 5:{c:0xc4a09a,r:.6,cc:.32,ccr:.28},  // brain: pink-beige gyri, darker sulci, pial vessels
 6:{c:0x9c2019,r:.38,cc:1,ccr:.13},   // arteries: wet crimson wall
 7:{c:0x3b3150,r:.38,cc:1,ccr:.14}};  // veins: thin dark blue-purple wall
const GLSL_NOISE=`
 float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
 vec3 h33(vec3 p){return vec3(h31(p),h31(p+19.19),h31(p+47.7));}
 float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
 float fbm(vec3 p){return vn(p)*.5+vn(p*2.03)*.27+vn(p*4.11)*.15+vn(p*8.3)*.08;}
 vec2 worley(vec3 p){vec3 i=floor(p),f=fract(p);float d1=9.,d2=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);vec3 o=g+h33(i+g)-f;float d=dot(o,o);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return vec2(sqrt(d1),sqrt(d2));}
 float vline(vec3 p,float w){float n=vn(p)+.5*vn(p*2.1);return 1.-smoothstep(0.,w,abs(n-.75));} // thin wandering vessel lines
`;
function organShader(m,org,geo){geo.computeBoundingBox();const bC=geo.boundingBox.getCenter(new THREE.Vector3()),bS=geo.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(.5);
 const L=LOOK[org];m.color.setHex(L.c);m.roughness=L.r;m.clearcoat=L.cc;m.clearcoatRoughness=L.ccr;m.sheen=0;m.envMap=organEnv;m.envMapIntensity=1.1;m.customProgramCacheKey=()=>'organ'+org+(location.search.includes('dbg')?location.search:'');
 m.userData.boost={value:1};if(LITE)return;/* รุ่นเบา: สีเรียบ ไม่มี noise ต่อพิกเซล */m.onBeforeCompile=sh=>{sh.uniforms.bC={value:bC};sh.uniforms.bS={value:bS};sh.uniforms.uBoost=m.userData.boost;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float crv;attribute float cav;attribute float ves;varying float vCrv;varying float vCav;varying float vVes;varying vec3 vOP;varying vec3 vON;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvOP=position;vON=normal;vCrv=crv;vCav=cav;vVes=ves;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n#define ORG '+org+'\nvarying float vCrv;varying float vCav;varying float vVes;varying vec3 vOP;varying vec3 vON;uniform vec3 bC,bS;uniform float uBoost;\n'+GLSL_NOISE+'\nfloat gH;vec3 gSSS;float gWet;float gAO;float gEmit;')
  .replace('#include <color_fragment>',`#include <color_fragment>
   vec3 col=diffuseColor.rgb;float macro=fbm(vOP*45.),micro=fbm(vOP*230.+.37);float aa=1.-smoothstep(.2,.7,length(fwidth(vOP*230.)));micro=mix(.5,micro,aa);gH=0.;gEmit=0.;gSSS=vec3(.9,.18,.12);gWet=1.;gAO=1.-.35*smoothstep(0.,-.6,vCav);
   #if ORG==1
    // epicardial fat sits in the grooves (AV + interventricular sulci) and creeps over in lumps
    float conc=-vCav;float lumps=fbm(vOP*140.);
    float fat=smoothstep(.34,.72,vVes*.85+max(conc,0.)*.3+(fbm(vOP*55.)-.5)*.55);
    float fib=vn(vOP*vec3(900.,120.,900.));vec3 myo=col*(.78+.42*macro)*(.93+.1*fib)*mix(vec3(1.),vec3(.82,.74,.95),smoothstep(.5,.85,fbm(vOP*16.+3.)));
    vec3 fatC=mix(vec3(.88,.64,.30),vec3(1.,.87,.55),smoothstep(.3,.75,lumps))*(.88+.24*micro);fatC=mix(fatC,vec3(.85,.45,.3),smoothstep(.75,.35,fat)*.5);
    col=mix(myo,fatC,fat);
    float ridge=smoothstep(.25,.65,vCrv-vCav*.4);             // coronary vessels running on the surface
    col=mix(col,mix(vec3(.34,.014,.02),vec3(.07,.016,.05),step(.55,fbm(vOP*25.))),ridge*.85);
    gH=fat*fbm(vOP*190.)*1.5+micro*.2-ridge*.25+fat*.6;gWet=mix(1.,.8,fat);gSSS=mix(vec3(.9,.15,.1),vec3(1.,.7,.25),fat);
   #elif ORG==2
    vec2 w=worley(vOP*300.);float lob=mix(1.,smoothstep(.0,.12,w.y-w.x),1.-smoothstep(.15,.5,length(fwidth(vOP*300.))));   // hepatic lobules
    col*=(.8+.34*macro)*(.93+.07*lob);
    col=mix(col,col*vec3(.75,.62,.7),smoothstep(.55,.85,fbm(vOP*12.)));  // darker congested patches
    col=mix(col,col*1.25,smoothstep(.3,.9,vCrv)*.5);                       // thin sharp edges look lighter
    gH=fbm(vOP*25.)*.8+micro*.08;gSSS=vec3(.75,.12,.06);
   #elif ORG==3
    col*=(.82+.32*macro);col=mix(col,col*vec3(1.08,.82,.8),smoothstep(.5,.85,fbm(vOP*30.)));
    float cap=0.;
    gH=fbm(vOP*40.)*.6+micro*.1-cap*.1;gSSS=vec3(.85,.16,.08);
   #elif ORG==4
    float lu=fbm(vOP*260.);col=mix(vec3(.62,.36,.12),vec3(.88,.66,.28),lu)*(.85+.3*macro);
    gH=lu*1.6;gWet=.7;gSSS=vec3(1.,.6,.2);
   #elif ORG==5
    float cv=vCav*.65+vCrv*.35;vec3 en=normalize((vOP-bC)/(bS*bS));float wall=1.-abs(dot(normalize(vON),en));
    float sulc=clamp(smoothstep(.55,.95,wall)*.6+smoothstep(.12,-.22,cv),0.,1.),crest=smoothstep(.1,.6,cv)*(1.-sulc);
    col=mix(col*(.88+.24*macro),vec3(.11,.022,.028),sulc*.85);
    col=mix(col,col*vec3(1.06,1.0,.97),crest*.6);
    float art=vline(vOP*60.,.03)*(.25+.75*sulc),vei=vline(vOP*38.+11.,.04)*(.2+.8*sulc);
    col=mix(col,vec3(.32,.012,.02),art*.75);col=mix(col,vec3(.10,.02,.09),vei*.65);
    gH=cv*.9+micro*.15+art*.25+vei*.35;gAO=1.-.55*sulc;gWet=1.-.7*sulc;
    ${location.search.includes('sv')?'col=vec3(1.-sulc);':''}gWet=.85;gSSS=vec3(1.,.45,.42);
   #elif ORG==6
    // arterial wall: mottled crimson, pale adventitia patches, vasa vasorum and fine fibrous texture (isotropic: no stripes)
    col*=(.8+.35*fbm(vOP*35.));
    float adv=smoothstep(.58,.82,fbm(vOP*18.+7.));col=mix(col,vec3(.78,.42,.38),adv*.35);
    float vv=clamp(vline(vOP*55.,.045)*.8+vline(vOP*110.+5.,.035)*.45,0.,1.);col=mix(col,col*vec3(.62,.28,.3),vv*.45);
    float fib=mix(.5,fbm(vOP*240.),aa);col*=(.94+.12*fib);
    gH=micro*.1+vv*.2+fib*.04;gSSS=vec3(1.,.22,.12);gEmit=.04;
   #else
    // venous wall: thin, darker, slightly translucent blue-purple
    col*=(.75+.4*fbm(vOP*30.));col=mix(col,vec3(.42,.30,.45),smoothstep(.6,.85,fbm(vOP*16.+2.))*.3);
    float vv=vline(vOP*60.+3.,.03);col=mix(col,vec3(.12,.04,.16),vv*.4);
    gH=micro*.3+vv*.2;gSSS=vec3(.45,.3,.85);gEmit=.03;
   #endif
   diffuseColor.rgb=col;
   ${location.search.includes('dbg')?'diffuseColor.rgb=vec3(vVes,.5+.5*vCrv,.5-.5*vCav);':''}`)
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor*(.85+.3*fbm(vOP*40.)),.05,1.);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {float dx=dFdx(gH),dy=dFdy(gH);vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec3 R1=cross(q1,normal),R2=cross(normal,q0);float det=dot(q0,R1);vec3 gr=sign(det)*(dx*R1+dy*R2);normal=normalize(abs(det)*normal-.0022*gr);}`)
  .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
   material.clearcoat*=gWet;`)
  .replace('#include <opaque_fragment>',`
   // cheap subsurface: light bleeding into the shadow side and through thin rims
   outgoingLight*=gAO*uBoost;outgoingLight+=diffuseColor.rgb*gEmit;
   {float fr=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.2);
    float lum=dot(outgoingLight,vec3(.3,.59,.11));
    outgoingLight=mix(outgoingLight,outgoingLight*gSSS*1.6+gSSS*.015,(1.-smoothstep(.02,.25,lum))*.45);
    outgoingLight+=gSSS*diffuseColor.rgb*fr*.35;}
   #include <opaque_fragment>`);
 };}

const meshes={};G.__meshes=meshes;let skin=null;const parts=[];
new GLTFLoader().load(BASE+'anatomy.glb',gltf=>{
  const root=gltf.scene;scene.add(root);
  root.traverse(o=>{
    if(!o.isMesh||o.userData.isDepth)return;
    if(o.name==='Skin'){
      skin=o;const sm=new THREE.MeshPhysicalMaterial({color:0x8fc0ea,roughness:.42,metalness:0,transparent:true,opacity:1,depthWrite:false,
        clearcoat:.45,clearcoatRoughness:.3,envMapIntensity:.6,sheen:.6,sheenColor:new THREE.Color(0xdff0ff)});
      sm.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>',`#include <dithering_fragment>
        float fres=pow(1.0-abs(dot(normalize(normal),normalize(vViewPosition))),1.7);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.80,.91,1.),fres*.55)+vec3(.10,.25,.45)*fres*.25;
        gl_FragColor.a=clamp(.30+.68*fres,0.0,.93);`);};
      {const pa=o.geometry.attributes.position,na=o.geometry.attributes.normal,v=new THREE.Vector3(),n=new THREE.Vector3(),c=new THREE.Vector3(0,1.655,-.09);
       for(let i=0;i<pa.count;i++){v.fromBufferAttribute(pa,i);if(v.y<1.5)continue;const w=Math.min(1,(v.y-1.5)/.06);n.fromBufferAttribute(na,i);const r=v.clone().sub(c).normalize();n.lerp(r,.9*w).normalize();na.setXYZ(i,n.x,n.y,n.z);}
       na.needsUpdate=true;
       // drop inward-facing faces (mouth / eye cavities) in the front of the face
       const idx=o.geometry.index;if(idx){const keep=[],a=new THREE.Vector3(),b=new THREE.Vector3(),cc=new THREE.Vector3(),nn=new THREE.Vector3();
        for(let t=0;t<idx.count;t+=3){const i0=idx.getX(t),i1=idx.getX(t+1),i2=idx.getX(t+2);a.fromBufferAttribute(pa,i0);b.fromBufferAttribute(pa,i1);cc.fromBufferAttribute(pa,i2);
         const m=a.clone().add(b).add(cc).multiplyScalar(1/3);
         if(m.y>1.5&&m.y<1.74&&m.z>-.1&&Math.abs(m.x)<.08){nn.copy(b).sub(a).cross(cc.clone().sub(a)).normalize();const r=m.clone().sub(c).normalize();
          if(nn.dot(r)<-.15){continue;}}
         keep.push(i0,i1,i2);}
        o.geometry.setIndex(keep);}
      }
      o.material=sm;
      {const dm=new THREE.Mesh(o.geometry,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:true,transparent:true}));dm.renderOrder=9;dm.userData.isDepth=true;o.add(dm);G.__skinDepth=dm;}
      o.renderOrder=10;
    }else{
      if(/^Kidney_\d/.test(o.name))o.name='Kidney'; // adrenal glands exported as Kidney_1/_2
      const old=o.material;const m=new THREE.MeshPhysicalMaterial({color:old.color,metalness:0,side:THREE.DoubleSide,transparent:true});
      const tag=(o.name==='Kidney'&&o.geometry.attributes.position.count<5000)?'Adrenal':o.name;
      if(!LITE)curvatureAttrs(o.geometry);if(ORG[tag])organShader(m,ORG[tag],o.geometry);m.emissive=m.color.clone();m.emissiveIntensity=0;o.material=m;o.renderOrder=5;o.userData.base=1;parts.push(o);
      if(!meshes[o.name])meshes[o.name]=o;
    }
  });
  // venae cavae: drop the short floating SVC stub (the textured heart has its own), and run the IVC up into the right atrium instead of ending in a flat cut below it
  if(meshes.Vein){const m=meshes.Vein,g=m.geometry,p=g.attributes.position,idx=g.index;m.updateMatrixWorld(true);const inv=m.matrixWorld.clone().invert(),v=new THREE.Vector3();
   if(idx){const keep=[];for(let t=0;t<idx.count;t+=3){let hi=false;for(let j=0;j<3;j++){v.fromBufferAttribute(p,idx.getX(t+j)).applyMatrix4(m.matrixWorld);if(v.y>1.33)hi=true;}if(!hi)keep.push(idx.getX(t),idx.getX(t+1),idx.getX(t+2));}g.setIndex(keep);}
   for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);if(v.y>1.2&&v.y<1.33){v.y=1.2+(v.y-1.2)*1.5;v.applyMatrix4(inv);p.setXYZ(i,v.x,v.y,v.z);}}
   p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();}
  (()=>{const bb=n=>{const b=new THREE.Box3();meshes[n]&&b.expandByObject(meshes[n]);return b;};
   const L=bb('LimbArteries'),Hd=bb('HeadArteries');
   const hand=new THREE.Box3(new THREE.Vector3(L.max.x-.14,L.min.y,L.min.z),new THREE.Vector3(L.max.x,L.max.y,L.max.z));
   // hand = region near +x tip, vertical band around tip height
   let tipY=0,best=-9;const p=meshes['LimbArteries'].geometry.attributes.position;const v=new THREE.Vector3();
   for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(meshes['LimbArteries'].matrixWorld);if(v.x>best){best=v.x;tipY=v.y;}}
   FPT.hand={c:new THREE.Vector3(0,tipY,0),d:0,half:best+.3};
   FPT.foot={c:new THREE.Vector3(0,L.min.y+.12,L.min.z+.1),d:.9};
   FPT.neck={c:new THREE.Vector3(0,1.465,-.11),d:.6,fx:.6}; /* centred on the neck (chin ~1.53), from the front */})();
  if(meshes.Heart){const hb=new THREE.Box3().setFromObject(meshes.Heart);G.__hc=hb.getCenter(new THREE.Vector3());}
const addBoost=m=>{[m.map,m.normalMap,m.roughnessMap].forEach(t=>{if(t){t.anisotropy=renderer.capabilities.getMaxAnisotropy();t.needsUpdate=true;}});if(m.normalMap)m.normalScale.multiplyScalar(.6);m.userData.boost={value:1};m.customProgramCacheKey=()=>"tex-boost";m.onBeforeCompile=sh=>{sh.uniforms.uBoost=m.userData.boost;sh.fragmentShader=`uniform float uBoost;
`+sh.fragmentShader.replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\n roughnessFactor=max(roughnessFactor,.42);").replace("#include <opaque_fragment>",`outgoingLight*=uBoost;
#include <opaque_fragment>`);};return m;};
  // swap in the textured heart (neshallads, CC BY 4.0), fitted to the anatomical heart's place and size
  if(meshes.Heart){new GLTFLoader().load(BASE+'heart.glb',g=>{
    const old=meshes.Heart;const ob=new THREE.Box3().setFromObject(old);const oc=ob.getCenter(new THREE.Vector3()),os=ob.getSize(new THREE.Vector3());
    let hm=null;g.scene.traverse(o=>{if(o.isMesh&&!hm)hm=o;});if(!hm)return;
    g.scene.updateMatrixWorld(true);const geo=hm.geometry.clone().applyMatrix4(hm.matrixWorld);geo.computeBoundingBox();
    const gc=geo.boundingBox.getCenter(new THREE.Vector3()),gs=geo.boundingBox.getSize(new THREE.Vector3());geo.translate(-gc.x,-gc.y,-gc.z);
    const sm=hm.material;const m=new THREE.MeshPhysicalMaterial({map:sm.map,normalMap:sm.normalMap,roughnessMap:sm.roughnessMap,metalnessMap:sm.metalnessMap,metalness:0,roughness:sm.roughnessMap?1:.55,
      clearcoat:.5,clearcoatRoughness:.3,sheen:.3,sheenColor:new THREE.Color(0xff9a8a),envMap:organEnv,envMapIntensity:1.1,transparent:true,side:THREE.FrontSide});
    addBoost(m);
    const mesh=new THREE.Mesh(geo,m);mesh.name='Heart';mesh.renderOrder=5;mesh.userData.base=1;
    const k=Math.max(os.x,os.y,os.z)/Math.max(gs.x,gs.y,gs.z)*1.05;mesh.scale.setScalar(k);
    mesh.rotation.set(+(G.__hrx??-.25),+(G.__hry??0),+(G.__hrz??.6));mesh.position.copy(oc);
    const wrap=new THREE.Group();wrap.add(mesh);scene.add(wrap);
    old.parent.remove(old);const i=parts.indexOf(old);if(i>=0)parts[i]=mesh;else parts.push(mesh);
    meshes.Heart=wrap;G.__hc=oc.clone();G.__heartMesh=mesh;
  });}
  // swap textured organs (Sketchfab, CC BY 4.0) into the anatomical slots: auto-pick the axis rotation whose box best matches
  const ROTS=[];{const q=[0,Math.PI/2,Math.PI,-Math.PI/2];for(const x of q)for(const y of q)for(const z of q)ROTS.push([x,y,z]);}
  const wetMat=(sm,cc)=>{const m=new THREE.MeshPhysicalMaterial({map:sm.map,normalMap:sm.normalMap,roughnessMap:sm.roughnessMap,color:sm.color,metalness:0,roughness:sm.roughnessMap?1:.5,
    clearcoat:cc,clearcoatRoughness:.18,envMap:organEnv,envMapIntensity:1.1,transparent:true,side:THREE.DoubleSide});return addBoost(m);};
  function swapOrgan(name,url,pick,opt={}){
    const olds=parts.filter(pick);if(!olds.length)return;
    new GLTFLoader().load(url,g=>{
      g.scene.updateMatrixWorld(true);const src=[];g.scene.traverse(o=>{if(o.isMesh)src.push(o);});
      const geos=src.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld));
      const sb=new THREE.Box3();geos.forEach(ge=>{ge.computeBoundingBox();sb.union(ge.boundingBox);});
      const sc=sb.getCenter(new THREE.Vector3());geos.forEach(ge=>ge.translate(-sc.x,-sc.y,-sc.z));
      const wrap=new THREE.Group();wrap.name=name;scene.add(wrap);
      // slots: one per old mesh, or split by body side when one mesh holds both (kidneys)
      const slots=[];olds.forEach(old=>{old.updateMatrixWorld(true);
        if(!opt.split){slots.push(new THREE.Box3().setFromObject(old));return;}
        const L=new THREE.Box3(),R=new THREE.Box3(),p=old.geometry.attributes.position,v=new THREE.Vector3();
        for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(old.matrixWorld);(v.x<0?L:R).expandByPoint(v);}
        if(!L.isEmpty())slots.push(L);if(!R.isEmpty())slots.push(R);});
      olds.forEach(old=>{old.parent.remove(old);const ii=parts.indexOf(old);if(ii>=0)parts.splice(ii,1);});
      slots.forEach((ob,oi)=>{
        const os=ob.getSize(new THREE.Vector3()),oc=ob.getCenter(new THREE.Vector3());
        const ov=(G.__rot||{})[name+oi]||(G.__rot||{})[name]||opt.rot;
        let best=ov||null,bs=1e9;
        if(!best)for(const r of ROTS){const e=new THREE.Euler(...r);const b=new THREE.Box3();geos.forEach(ge=>{ge.boundingBox||ge.computeBoundingBox();});
          const s0=sb.getSize(new THREE.Vector3()).multiplyScalar(.5);const corners=[];for(const sx of[-1,1])for(const sy of[-1,1])for(const sz of[-1,1])b.expandByPoint(new THREE.Vector3(sx*s0.x,sy*s0.y,sz*s0.z).applyEuler(e));
          const ns=b.getSize(new THREE.Vector3());const kk=Math.cbrt(os.x*os.y*os.z/(ns.x*ns.y*ns.z));
          const sc2=Math.abs(Math.log(ns.x*kk/os.x))+Math.abs(Math.log(ns.y*kk/os.y))+Math.abs(Math.log(ns.z*kk/os.z));if(sc2<bs-1e-6){bs=sc2;best=r;}}
        const e=new THREE.Euler(...best);
        const rb=new THREE.Box3();const s0=sb.getSize(new THREE.Vector3()).multiplyScalar(.5);for(const sx of[-1,1])for(const sy of[-1,1])for(const sz of[-1,1])rb.expandByPoint(new THREE.Vector3(sx*s0.x,sy*s0.y,sz*s0.z).applyEuler(e));
        const ns=rb.getSize(new THREE.Vector3());const k=Math.cbrt(os.x*os.y*os.z/(ns.x*ns.y*ns.z))*(opt.k||1);
        const mir=opt.mirror&&oc.x<0;
        let host=wrap;if(mir){host=new THREE.Group();host.scale.set(-1,1,1);wrap.add(host);}
        src.forEach((o,i)=>{const m=new THREE.Mesh(geos[i],wetMat(o.material,opt.cc??.8));if(opt.tint)m.material.color.multiplyScalar(opt.tint);if(opt.tintFn){const t=opt.tintFn(o.name||'');if(t){m.material.color.setRGB(t[0],t[1],t[2]);if(t[3]){m.material.map=null;m.material.needsUpdate=true;}}}m.name=name;m.renderOrder=5;m.userData.base=1;
          m.rotation.copy(e);m.scale.setScalar(k);m.position.set(mir?-oc.x:oc.x,oc.y,oc.z);host.add(m);parts.push(m);});
        void('swap',name,oi,'rot',best.map(v=>Math.round(v*180/Math.PI)),'k',k.toFixed(4));
      });
      // leave small leftovers (adrenals etc.) that weren't picked in place
      meshes[name]=wrap;if(name==='Brain')G.__fitBrain&&G.__fitBrain();G.__upd?.();
    });
  }
  // brain sits in the new body's skull (the sculpted head is placed a little differently from the old one)
  G.__fitBrain=()=>{const w=meshes.Brain,s=G.__skin;if(!w||!w.isGroup||!s)return;
    const p=s.geometry.attributes.position;const hb=new THREE.Box3(),v=new THREE.Vector3();
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(v.y>1.52&&Math.abs(v.x)<.13)hb.expandByPoint(v);}
    // orientation: a brain is longest front-to-back -> turn (about the vertical) so its long axis runs along z,
    // with the brainstem toward the back of the head (-z; the face is +z)
    {w.updateMatrixWorld(true);const P=[];w.traverse(m=>{if(!m.isMesh)return;const a=m.geometry.attributes.position;for(let i=0;i<a.count;i+=11){v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);P.push(v.clone());}});
     const c=P.reduce((a,p)=>a.add(p),new THREE.Vector3()).divideScalar(P.length);let best=0,bv=-1;
     for(let t=-90;t<90;t+=1){const th=t*Math.PI/180,cs=Math.cos(th),sn=Math.sin(th);let vz=0;for(const p of P){const x=p.x-c.x,z=p.z-c.z,zz=-x*sn+z*cs;vz+=zz*zz;}if(vz>bv){bv=vz;best=th;}}
     const cs=Math.cos(best),sn=Math.sin(best);let ymin=9;for(const p of P)ymin=Math.min(ymin,p.y);let sz=0,k=0;for(const p of P)if(p.y<ymin+.025){sz+=-(p.x-c.x)*sn+(p.z-c.z)*cs;k++;}
     const yaw=best+(k&&sz/k>0?Math.PI:0);if(Math.abs(yaw)>.01)w.traverse(m=>{if(m.isMesh){m.rotateOnWorldAxis(new THREE.Vector3(0,1,0),yaw);}});}
    w.updateMatrixWorld(true);const bb=new THREE.Box3().setFromObject(w),bs=bb.getSize(new THREE.Vector3()),bc=bb.getCenter(new THREE.Vector3());
    const hw=hb.max.x-hb.min.x;const f=(hw*.72)/bs.x*(+(G.__bf||1));
    const tgt=new THREE.Vector3((hb.min.x+hb.max.x)/2,hb.max.y-bs.y*f*.5-.012+(+(G.__by||0)),hb.min.z+.012+bs.z*f*.5+(+(G.__bz||0)));
    w.traverse(m=>{if(m.isMesh){m.scale.multiplyScalar(f);m.position.copy(tgt);}});
    // never let the brain break through the head: shrink a little (and settle down) until it sits >=1 cm under the skin everywhere
    // fill the cranium like a real brain: grow it step by step, sliding it away from whichever side touches,
    // until it sits ~1 cm (skull + scalp) under the skin on opposite sides -- never through the head
    const sd=G.__skinSD,hc=hb.getCenter(new THREE.Vector3());let it=0,grow=0;const nv=new THREE.Vector3(),acc=new THREE.Vector3(),M=.011;
    const check=(stride)=>{let worst=-9,cnt=0;acc.set(0,0,0);w.updateMatrixWorld(true);it++;
      w.traverse(m=>{if(!m.isMesh)return;const P=m.geometry.attributes.position;for(let i=0;i<P.count;i+=stride){v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);const d=sd(v.x,v.y,v.z,nv,hc);if(d>-M){acc.add(nv);cnt++;}worst=Math.max(worst,d);}});
      return {worst,dir:cnt?acc.divideScalar(cnt):acc};};
    const settle=(stride)=>{for(let k=0;k<25;k++){const c=check(stride);if(c.worst<-M)return true;if(c.dir.length()<.55)return false;
      const step=c.dir.normalize().multiplyScalar(-Math.min(.004,c.worst+M+.001));w.traverse(m=>{if(m.isMesh)m.position.add(step);});}return false;};
    const sc=q=>w.traverse(m=>{if(m.isMesh)m.scale.multiplyScalar(q);});
    if(sd){while(!settle(3))sc(.985);              // first make the starting size fit
      for(;grow<30;grow++){const keep=[];w.traverse(m=>{if(m.isMesh)keep.push([m,m.position.clone(),m.scale.clone()]);});
        sc(1.02);if(!settle(6)||!settle(3)){keep.forEach(([m,p,q])=>{m.position.copy(p);m.scale.copy(q);});break;}}}
    void('fitBrain f',f.toFixed(3),'checks',it,'grow',grow,tgt.toArray().map(x=>x.toFixed(3)));};
  swapOrgan('Liver',BASE+'liver.glb',o=>o.name==='Liver',{tint:1.8,tintFn:n=>/gall/i.test(n)?[.55,.85,.35]:/artery/i.test(n)?[.6,.07,.06]:/portal|cava/i.test(n)?[.075,.05,.13,1]:null});
  swapOrgan('Kidney',BASE+'kidney.glb',o=>o.name==='Kidney'&&o.geometry.attributes.position.count>=5000,{mirror:true,split:true,cc:.9,tint:1.3});
  swapOrgan('Brain',BASE+'brain.glb',o=>o.name==='Brain',{cc:.35,rot:[0,Math.PI/2,0]});
  // swap in the sculpted body ("James", StormierTunic16, CC BY 4.0): real face + skin normal detail, rendered as milky glass
  if(skin){new GLTFLoader().load(BASE+'james.glb',g=>{
    g.scene.updateMatrixWorld(true);const found=[];g.scene.traverse(o=>{if(o.isMesh)found.push(o);});
    const body=found.find(o=>o.geometry.attributes.position.count>10000);if(!body)return;
    const bake=o=>{const ge=o.geometry.clone();ge.applyMatrix4(o.matrixWorld);return ge;};
    const bg=bake(body);bg.computeBoundingBox();
    const ob=new THREE.Box3().setFromObject(skin),nb=bg.boundingBox;
    // chest z-centre (|x|<.15, y in [1.1,1.4]) of a geometry in world space
    const chestZ=(ge,mw)=>{const p=ge.attributes.position,v=new THREE.Vector3();let lo=9,hi=-9;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(mw)v.applyMatrix4(mw);if(Math.abs(v.x)<.15&&v.y>1.1&&v.y<1.4){lo=Math.min(lo,v.z);hi=Math.max(hi,v.z);}}return (lo+hi)/2;};
    skin.updateMatrixWorld(true);
    const k=(ob.max.y-ob.min.y)/(nb.max.y-nb.min.y);
    const zOld=chestZ(skin.geometry,skin.matrixWorld);
    bg.translate(-(nb.min.x+nb.max.x)/2,-nb.min.y,0);bg.scale(k,k,k);
    const zNew=chestZ(bg);bg.translate((ob.min.x+ob.max.x)/2,ob.min.y,zOld-zNew+(+(G.__jz||0)));
    bg.computeVertexNormals&&!bg.attributes.normal&&bg.computeVertexNormals();
    const src=body.material;
    const sm=new THREE.MeshPhysicalMaterial({color:0x8fc0ea,roughness:.42,metalness:0,transparent:true,opacity:1,depthWrite:false,
      map:src.map,normalMap:src.normalMap,normalScale:new THREE.Vector2(1.2,1.2),
      clearcoat:.45,clearcoatRoughness:.3,envMapIntensity:.6,sheen:.6,sheenColor:new THREE.Color(0xdff0ff)});
    sm.onBeforeCompile=sh=>{
      // vFace: 1 on the front of the face (eyes/nose/mouth/chin), 0 elsewhere -> denser, more detailed there
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying float vFace;').replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvFace=smoothstep(1.47,1.54,position.y)*(1.-smoothstep(1.70,1.75,position.y))*smoothstep(-.115,-.04,position.z);');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFace;').replace('#include <map_fragment>',`#ifdef USE_MAP
        vec4 tx=texture2D(map,vMapUv);float l=dot(tx.rgb,vec3(.299,.587,.114));diffuseColor.rgb*=mix(1.,clamp(l*1.9,.25,1.4),mix(.5,.85,vFace));
        #endif`).replace('#include <dithering_fragment>',`#include <dithering_fragment>
        float fres=pow(1.0-abs(dot(normalize(normal),normalize(vViewPosition))),1.7);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.80,.91,1.),fres*mix(.55,.3,vFace))+vec3(.10,.25,.45)*fres*.25;
        gl_FragColor.a=clamp(mix(.30,.62,vFace)+.68*fres,0.0,.95);`);};
    const nm=new THREE.Mesh(bg,sm);nm.name='Skin';nm.renderOrder=10;
    const dm=new THREE.Mesh(bg,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:true,transparent:true}));dm.renderOrder=9;dm.userData.isDepth=true;nm.add(dm);
    // eyes: keep their own textures, slightly more solid than the skin
    found.filter(o=>o!==body).forEach(o=>{const eg=bake(o);eg.translate(-(nb.min.x+nb.max.x)/2,-nb.min.y,0);eg.scale(k,k,k);eg.translate((ob.min.x+ob.max.x)/2,ob.min.y,zOld-zNew+(+(G.__jz||0)));
      // glass eyes: same milky blue as the skin, no iris/pupil texture (a realistic iris looked unsettling in a glass body)
      const em=new THREE.MeshPhysicalMaterial({color:0xa9d2f2,roughness:.12,metalness:0,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:.8,transparent:true,opacity:.4,depthWrite:false});
      const e=new THREE.Mesh(eg,em);e.renderOrder=11;e.userData.isEye=true;nm.add(e);});
    // bend arm vessels to follow the new arms: rotate (about each shoulder, in the frontal plane) by the difference of hand directions
    {const handC=(ge,mw,s)=>{const p=ge.attributes.position,v=new THREE.Vector3(),c=new THREE.Vector3();let n=0;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(mw)v.applyMatrix4(mw);if(s*v.x>.42&&s*v.x<.5){c.add(v);n++;}}return n?c.divideScalar(n):null;};
     const la=meshes.LimbArteries;
     if(la){la.updateMatrixWorld(true);const inv=la.matrixWorld.clone().invert();let p=la.geometry.attributes.position;const v=new THREE.Vector3();
      // limb cross-section centres in bands: arms banded along |x|, legs along y; vessels move by (new centre - old centre)
      // limb cross-section centres in bands, measured only near the vessel itself (so hips/hands next to a band don't pull it)
      const isArm=(u,s)=>s*u.x>.16&&u.y>.75,isLeg=(u,s)=>s*u.x>.005&&u.y<1.0&&s*u.x<.3;
      const keyOf=(u,s,limb)=>limb==='arm'?Math.floor((s*u.x-.15)/.04):Math.floor(u.y/.05);
      const vesselMeans=(s,limb)=>{const M=new Map(),u=new THREE.Vector3();for(let i=0;i<p.count;i++){u.fromBufferAttribute(p,i).applyMatrix4(la.matrixWorld);
        if(limb==='arm'?!isArm(u,s):(isArm(u,s)||!isLeg(u,s)))continue;const k=keyOf(u,s,limb);let m=M.get(k);if(!m){m={c:new THREE.Vector3(),n:0};M.set(k,m);}m.c.add(u);m.n++;}
        const R=new Map();M.forEach((m,k)=>R.set(k,m.c.divideScalar(m.n)));return R;};
      const bands=(ge,mw,limb,s,VM,rad)=>{const B=new Map(),p2=ge.attributes.position,u=new THREE.Vector3();
        for(let i=0;i<p2.count;i++){u.fromBufferAttribute(p2,i);if(mw)u.applyMatrix4(mw);
          if(limb==='arm'?s*u.x<.15:(s*u.x<-.02||u.y>1.0))continue;const key=keyOf(u,s,limb);const vm=VM.get(key);if(!vm)continue;
          if(limb==='arm'?(Math.abs(u.y-vm.y)>rad||Math.abs(u.z-vm.z)>rad):(Math.abs(u.x-vm.x)>rad||Math.abs(u.z-vm.z)>rad))continue;
          let b=B.get(key);if(!b){b={lo:new THREE.Vector3(9,9,9),hi:new THREE.Vector3(-9,-9,-9)};B.set(key,b);}b.lo.min(u);b.hi.max(u);}
        const C=new Map();B.forEach((b,k)=>C.set(k,b.lo.clone().add(b.hi).multiplyScalar(.5)));return C;};
      // displacement per band, smoothed over neighbours and clamped so one bad band can't kink the vessel
      const dispMap=(Co,Cn)=>{const D=new Map();Co.forEach((a,k)=>{const b=Cn.get(k);if(b)D.set(k,b.clone().sub(a).clampLength(0,.06));});
        const S=new Map();D.forEach((d,k)=>{const acc=new THREE.Vector3();let n=0;for(let r=-2;r<=2;r++){const q=D.get(k+r);if(q){acc.add(q);n++;}}S.set(k,acc.divideScalar(n));});return S;};
      const disp=(S,t)=>{const k0=Math.floor(t),f=t-k0;let d0=S.get(k0),d1=S.get(k0+1);
        if(!d0&&!d1){for(let r=1;r<8&&!d0;r++)d0=S.get(k0-r)||S.get(k0+1+r);return d0?d0.clone():new THREE.Vector3();}if(!d0)return d1.clone();if(!d1)return d0.clone();return d0.clone().lerp(d1,f);};
      for(const s of[-1,1]){
        const VA=vesselMeans(s,'arm'),VL=vesselMeans(s,'leg');
        const Ao=dispMap(bands(skin.geometry,skin.matrixWorld,'arm',s,VA,.09),bands(bg,null,'arm',s,VA,.12));
        const Lo=dispMap(bands(skin.geometry,skin.matrixWorld,'leg',s,VL,.11),bands(bg,null,'leg',s,VL,.13));
        const An=null,Ln=null;
        for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(la.matrixWorld);
          if(isArm(v,s)){const w=Math.min(1,(s*v.x-.16)/.1);const d=disp(Ao,(s*v.x-.15)/.04-.5);v.y+=d.y*w;v.z+=d.z*w;}
          else if(isLeg(v,s)){const w=Math.min(1,(1.0-v.y)/.12);const d=disp(Lo,v.y/.05-.5);v.x+=d.x*w;v.z+=d.z*w;}
          else continue;
          v.applyMatrix4(inv);p.setXYZ(i,v.x,v.y,v.z);}}
      // groin: cut the femoral's hooked top off and lead the femoral straight up into the end of the external iliac
      {const ab=meshes.ArteryBranches,leg=u=>Math.abs(u.x)<.14&&Math.abs(u.x)>.02&&u.y<1.0;
       if(ab){ab.updateMatrixWorld(true);const q=ab.geometry.attributes.position,u=new THREE.Vector3(),Y0=.74,YC=.855;
        if(!la.geometry.index)la.geometry=weld(la.geometry);
        p=la.geometry.attributes.position;const idx=la.geometry.index,keep=[];for(let t=0;t<idx.count;t+=3){let cut=false;for(let j=0;j<3;j++){u.fromBufferAttribute(p,idx.getX(t+j)).applyMatrix4(la.matrixWorld);if(leg(u)&&u.y>YC)cut=true;}if(!cut)keep.push(idx.getX(t),idx.getX(t+1),idx.getX(t+2));}
        la.geometry.setIndex(keep);
        for(const s of[-1,1]){let ymin=9;const E=new THREE.Vector3();let n=0;
         for(let i=0;i<q.count;i++){u.fromBufferAttribute(q,i).applyMatrix4(ab.matrixWorld);if(s*u.x>.02&&u.y<1.0)ymin=Math.min(ymin,u.y);}
         for(let i=0;i<q.count;i++){u.fromBufferAttribute(q,i).applyMatrix4(ab.matrixWorld);if(s*u.x>.02&&u.y<ymin+.012){E.add(u);n++;}}
         if(!n)continue;E.divideScalar(n);
         const band=new Map();for(let i=0;i<p.count;i++){u.fromBufferAttribute(p,i).applyMatrix4(la.matrixWorld);if(!leg(u)||s*u.x<0||u.y>YC)continue;const k=Math.round(u.y/.01);const b=band.get(k)||{c:new THREE.Vector3(),n:0};b.c.add(u);b.n++;band.set(k,b);}
         const cb=y=>{for(let r=0;r<4;r++)for(const k of[Math.round(y/.01)-r,Math.round(y/.01)+r]){const b=band.get(k);if(b)return b.c.clone().divideScalar(b.n);}return null;};
         const B0=cb(Y0);if(!B0)continue;
         for(let i=0;i<p.count;i++){u.fromBufferAttribute(p,i).applyMatrix4(la.matrixWorld);if(!leg(u)||s*u.x<0||u.y<=Y0||u.y>YC)continue;
          const t=(u.y-Y0)/(YC-Y0),c=cb(u.y);if(!c)continue;const tgt=B0.clone().lerp(E,t*t*(3-2*t));
          u.x+=tgt.x-c.x;u.z+=tgt.z-c.z;u.y=Y0+t*(E.y+.004-Y0)+(u.y-c.y);u.applyMatrix4(inv);p.setXYZ(i,u.x,u.y,u.z);}}}}
      p.needsUpdate=true;la.geometry.computeVertexNormals();la.geometry.computeBoundingBox();la.geometry.computeBoundingSphere();
      let tipY=0,best=-9;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(la.matrixWorld);if(v.x>best){best=v.x;tipY=v.y;}}
      FPT.hand={c:new THREE.Vector3(0,tipY,0),d:0,half:best+.3};}}
    // keep every vessel under the new skin: signed distance to the nearest skin vertex (along its outward normal);
    // where a vessel comes closer than `margin` (or pokes out) push it inward. Offsets are spread over each tube's
    // cross-section (max within r1) and then smoothed along it (mean within r2), so tubes shift whole, without kinks.
    {const T0=performance.now();const sp=bg.attributes.position,sn=bg.attributes.normal,NS=sp.count,SX=new Float32Array(NS*3),SN=new Float32Array(NS*3);
     for(let i=0;i<NS;i++){SX[i*3]=sp.getX(i);SX[i*3+1]=sp.getY(i);SX[i*3+2]=sp.getZ(i);const nx=sn.getX(i),ny=sn.getY(i),nz=sn.getZ(i),l=Math.hypot(nx,ny,nz)||1;SN[i*3]=nx/l;SN[i*3+1]=ny/l;SN[i*3+2]=nz/l;}
     const K=(x,y,z)=>((x+1000)*2048+(y+1000))*2048+(z+1000);
     const hash=(X,n,c)=>{const H=new Map();for(let i=0;i<n;i++){const k=K(Math.floor(X[i*3]/c),Math.floor(X[i*3+1]/c),Math.floor(X[i*3+2]/c));const a=H.get(k);if(a)a.push(i);else H.set(k,[i]);}return H;};
     const C=.03,G=hash(SX,NS,C);
     const near=(x,y,z)=>{const cx=Math.floor(x/C),cy=Math.floor(y/C),cz=Math.floor(z/C);let best=-1,bd=1e9;
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){const L=G.get(K(cx+a,cy+b,cz+c)); /* nothing within ~3 cm = deep inside, leave it */if(!L)continue;
       for(let q=0;q<L.length;q++){const i=L[q]*3,dx=SX[i]-x,dy=SX[i+1]-y,dz=SX[i+2]-z,d=dx*dx+dy*dy+dz*dz;if(d<bd){bd=d;best=L[q];}}}return best;};
     // spread offsets: max within r (whole tube cross-section moves together) or mean within r (smooth along the tube)
     // spread offsets as a smooth (trilinear) grid field: 'max' keeps the strongest push near each node (a tube's whole
     // cross-section moves together), 'mean' averages; both are interpolated, so the deformation is continuous (no tears)
     const spread=(W,n,O,h,max)=>{const N=new Map();
      for(let i=0;i<n;i++){const ox=O[i*3],oy=O[i*3+1],oz=O[i*3+2],fx=W[i*3]/h,fy=W[i*3+1]/h,fz=W[i*3+2]/h,ix=Math.floor(fx),iy=Math.floor(fy),iz=Math.floor(fz),tx=fx-ix,ty=fy-iy,tz=fz-iz;
       for(let c=0;c<8;c++){const dx=c&1,dy=(c>>1)&1,dz=(c>>2)&1,w=(dx?tx:1-tx)*(dy?ty:1-ty)*(dz?tz:1-tz),k=K(ix+dx,iy+dy,iz+dz);let q=N.get(k);if(!q){q=[0,0,0,0];N.set(k,q);}
        if(max){if(ox*ox+oy*oy+oz*oz>q[0]*q[0]+q[1]*q[1]+q[2]*q[2]){q[0]=ox;q[1]=oy;q[2]=oz;}}else{q[0]+=ox*w;q[1]+=oy*w;q[2]+=oz*w;q[3]+=w;}}}
      if(!max)N.forEach(q=>{if(q[3]>0){q[0]/=q[3];q[1]/=q[3];q[2]/=q[3];}});
      const R=new Float32Array(n*3);
      for(let i=0;i<n;i++){const fx=W[i*3]/h,fy=W[i*3+1]/h,fz=W[i*3+2]/h,ix=Math.floor(fx),iy=Math.floor(fy),iz=Math.floor(fz),tx=fx-ix,ty=fy-iy,tz=fz-iz;let ax=0,ay=0,az=0;
       for(let c=0;c<8;c++){const dx=c&1,dy=(c>>1)&1,dz=(c>>2)&1,w=(dx?tx:1-tx)*(dy?ty:1-ty)*(dz?tz:1-tz),q=N.get(K(ix+dx,iy+dy,iz+dz));if(!q)continue;ax+=q[0]*w;ay+=q[1]*w;az+=q[2]*w;}
       R[i*3]=ax;R[i*3+1]=ay;R[i*3+2]=az;}return R;};
     G.__skinSD=(x,y,z,nrm,ctr)=>{let j=-1;if(!ctr)j=near(x,y,z);else{ // with ctr: only surfaces facing away from ctr (skip eye sockets / mouth cavity)
       const cx=Math.floor(x/C),cy=Math.floor(y/C),cz=Math.floor(z/C);let bd=1e9;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){const L=G.get(K(cx+a,cy+b,cz+c));if(!L)continue;
        for(let q=0;q<L.length;q++){const i=L[q]*3;if((SX[i]-ctr.x)*SN[i]+(SX[i+1]-ctr.y)*SN[i+1]+(SX[i+2]-ctr.z)*SN[i+2]<0)continue;const dx=SX[i]-x,dy=SX[i+1]-y,dz=SX[i+2]-z,d=dx*dx+dy*dy+dz*dz;if(d<bd){bd=d;j=L[q];}}}}
      if(j<0)return -1;const J=j*3;if(nrm)nrm.set(SN[J],SN[J+1],SN[J+2]);return (x-SX[J])*SN[J]+(y-SX[J+1])*SN[J+1]+(z-SX[J+2])*SN[J+2];}; // signed distance to skin (+ = outside)
     const v=new THREE.Vector3();
     for(const name of['LimbArteries','HeadArteries','ArteryBranches','Artery','Vein']){const m=meshes[name];if(!m)continue;m.updateMatrixWorld(true);
      const mw=m.matrixWorld,inv=mw.clone().invert(),p=m.geometry.attributes.position,n=p.count,margin=name==='LimbArteries'?.011:.014,W=new Float32Array(n*3);
      for(let i=0;i<n;i++){v.fromBufferAttribute(p,i).applyMatrix4(mw);W[i*3]=v.x;W[i*3+1]=v.y;W[i*3+2]=v.z;}
      for(let it=0;it<5;it++){const O=new Float32Array(n*3);let any=false;
       for(let i=0;i<n;i++){const x=W[i*3],y=W[i*3+1],z=W[i*3+2],j=near(x,y,z);if(j<0)continue;const J=j*3,s=(x-SX[J])*SN[J]+(y-SX[J+1])*SN[J+1]+(z-SX[J+2])*SN[J+2];
        if(s>-margin){const f=-(s+margin);O[i*3]=SN[J]*f;O[i*3+1]=SN[J+1]*f;O[i*3+2]=SN[J+2]*f;any=true;}}
       if(!any)break;const S=spread(W,n,spread(W,n,O,.01,true),.025,false);for(let i=0;i<n*3;i++)W[i]+=S[i];}
      for(let i=0;i<n;i++){v.set(W[i*3],W[i*3+1],W[i*3+2]).applyMatrix4(inv);p.setXYZ(i,v.x,v.y,v.z);}
      p.needsUpdate=true;m.geometry.computeVertexNormals();m.geometry.computeBoundingBox();m.geometry.computeBoundingSphere();}
void('vessels kept under skin in',Math.round(performance.now()-T0),'ms');}
    const old=skin;old.visible=false;old.parent.remove(old);
    {const P=bg.attributes.position;G.__fitPts=[];for(let i=0;i<P.count;i+=5)G.__fitPts.push(new THREE.Vector3(P.getX(i),P.getY(i),P.getZ(i)));fitD();if(cur==='all'){goal.pos.copy(HOME.pos);goal.tgt.copy(HOME.tgt);}}
    scene.add(nm);skin=nm;G.__skinDepth=dm;G.__skin=nm;G.__fitBrain();G.__upd?.();
    nm.material.opacity=old.material.opacity;
  });}
  buildUI();
  opts.onReady?.();
});

let cur='all';const target={skin:.42,others:1,sel:1};
const state=new Map(); // mesh -> current opacity
function select(k){
  cur=k;try{userDrag=false;}catch(e){} // a button press always takes the camera back to the preset view
  opts.onSelect?.(k);
  if(k==='all'||k==='vessel'){goal.pos.copy(HOME.pos);goal.tgt.copy(HOME.tgt);return;}
  if(k==='hand'){goal.tgt.set(0,.86,0);goal.pos.set(0,.95,3.35*Math.max(1,.9/camera.aspect));return;}
  if(FPT[k]){goal.tgt.copy(FPT[k].c);const F=FPT[k];const dd=F.half?Math.max(1.2,F.half/(Math.tan(camera.fov*Math.PI/360)*camera.aspect)):F.d*Math.max(1,(F.fx||.9)/camera.aspect);goal.pos.set(F.c.x,F.c.y+.03,F.c.z+(F.back?-dd:dd));return;}
  const box=new THREE.Box3();(FOCUS[k]||GROUPS[k]).forEach(n=>meshes[n]&&box.expandByObject(meshes[n]));
  const c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3());
  const d=Math.max(.45,Math.max(sz.x/Math.min(1,camera.aspect*1.1),sz.y*.9)*2.6);
  goal.tgt.copy(c);goal.pos.set(c.x,c.y+sz.y*.1,c.z+(BACK[k]?-d:d));
}
// จุดกระพริบบนหุ่น: ตำแหน่ง 3D ของแต่ละอวัยวะ (คำนวณหลังโหลดโมเดลครบ) แล้วฉายลงจอทุกเฟรม
const anchors={};let ready=false;
function buildUI(){
  const ctr=n=>{const m=meshes[n];if(!m)return null;return new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());};
  const upd=()=>{anchors.brain=ctr('Brain');anchors.neck=FPT.neck?.c.clone().add(new THREE.Vector3(0,0,-.03));anchors.heart=G.__hc?.clone()||ctr('Heart');
    anchors.liver=ctr('Liver');const kb=meshes.Kidney&&new THREE.Box3().setFromObject(meshes.Kidney);anchors.kidney=kb?new THREE.Vector3(kb.min.x+(kb.max.x-kb.min.x)*.2,(kb.min.y+kb.max.y)/2,(kb.min.z+kb.max.z)/2):null;
    if(FPT.hand)anchors.hand=new THREE.Vector3(FPT.hand.half-.34,FPT.hand.c.y,0);};
  upd();setTimeout(upd,1500);setTimeout(upd,4000);G.__upd=upd;ready=true;
  select(opts.start||'all');
}
const tmpV=new THREE.Vector3();
function placeHotspots(){const hs=opts.hotspots;if(!hs||!ready)return;const show=cur==='all';
  for(const k in hs){const el=hs[k],a=anchors[k];if(!a||!show){el.hidden=true;continue;}
    tmpV.copy(a).project(camera);el.hidden=tmpV.z>1;el.style.transform=`translate(${((tmpV.x+1)/2*SW()).toFixed(1)}px,${((1-tmpV.y)/2*SH()).toFixed(1)}px)`;}}
addEventListener('resize',()=>{camera.aspect=SW()/SH();camera.updateProjectionMatrix();renderer.setSize(SW(),SH());fitD();if(cur==='all'){goal.pos.copy(HOME.pos);goal.tgt.copy(HOME.tgt);}});
renderer.domElement.addEventListener('pointerdown',()=>{userDrag=true;opts.onDrag?.();});
let userDrag=false;
const composer=new EffectComposer(renderer);G.__composer=composer;composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(SW(),SH()),.22,.6,1.05);bloom.enabled=false;composer.addPass(bloom);
// depth of field for close-ups (organ stays sharp, faded context behind it goes soft) + gentle vignette
const depthRT=new THREE.WebGLRenderTarget(1,1,{depthTexture:new THREE.DepthTexture(1,1)});const depthOnly=new THREE.MeshBasicMaterial({colorWrite:false});
const dof=new ShaderPass({uniforms:{tDiffuse:{value:null},tDepth:{value:depthRT.depthTexture},focus:{value:1},range:{value:.1},amt:{value:0},maxR:{value:10},res:{value:new THREE.Vector2(1,1)},cameraNear:{value:camera.near},cameraFar:{value:camera.far},vig:{value:.04}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`#include <packing>
 uniform sampler2D tDiffuse,tDepth;uniform float focus,range,amt,maxR,cameraNear,cameraFar,vig;uniform vec2 res;varying vec2 vUv;
 float vz(vec2 uv){return -perspectiveDepthToViewZ(texture2D(tDepth,uv).x,cameraNear,cameraFar);}
 float coc(float z){return clamp((abs(z-focus)-range)/(focus*.6),0.,1.)*amt;}
 void main(){vec4 base=texture2D(tDiffuse,vUv);vec3 col=base.rgb;float c0=coc(vz(vUv));
  if(c0>.01){vec3 acc=col;float ws=1.;for(int i=0;i<36;i++){float fi=float(i)+.5;float r=sqrt(fi/36.);float a=fi*2.39996;vec2 uv=vUv+vec2(cos(a),sin(a))*r*c0*maxR/res;
    float cs=coc(vz(uv));float w=smoothstep(r*c0-.05,r*c0+.05,cs);acc+=texture2D(tDiffuse,uv).rgb*w;ws+=w;}col=acc/ws;}
  vec2 q=(vUv-.5)*vec2(1.,.85);col*=1.-vig*smoothstep(.25,.85,length(q)*1.35);
  gl_FragColor=vec4(col,base.a);}`});
dof.uniforms.tDepth.value=depthRT.depthTexture; // ShaderPass clones uniforms (and textures): point it back at the live depth texture
dof.enabled=!LITE;composer.addPass(dof);composer.addPass(new OutputPass());
const sizeDof=()=>{const v=renderer.getDrawingBufferSize(new THREE.Vector2());depthRT.setSize(v.x,v.y);dof.uniforms.res.value.copy(v);dof.uniforms.maxR.value=9*renderer.getPixelRatio();};sizeDof();addEventListener('resize',sizeDof);
let dofAmt=0;
function depthPrepass(){const hidden=[];const hide=o=>{if(o&&o.visible){o.visible=false;hidden.push(o);}};
 hide(skin);hide(G.__skinDepth);hide(backdrop);parts.forEach(m=>{if(m.material.opacity<.6)hide(m);});
 scene.overrideMaterial=depthOnly;renderer.setRenderTarget(depthRT);renderer.clear();renderer.render(scene,camera);renderer.setRenderTarget(null);scene.overrideMaterial=null;hidden.forEach(o=>o.visible=true);}
addEventListener('resize',()=>{composer.setSize(SW(),SH());bloom.setSize(SW(),SH());});
const clock=new THREE.Clock();
G.__snap=()=>{camera.position.copy(goal.pos);controls.target.copy(goal.tgt);if(skin)skin.material.opacity=(cur==='all'?1:0);parts.forEach(m=>{const s=cur==='all'||(GROUPS[cur]||[]).includes(m.name);m.material.opacity=s?1:.05;m.material.depthWrite=s;});};
const loop=()=>{
  const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
  // camera ease
  const k=1-Math.pow(.0015,dt);
  if(!userDrag||cur!=='all'){camera.position.lerp(goal.pos,k);controls.target.lerp(goal.tgt,k);}
  else{controls.target.lerp(goal.tgt,k);}
  controls.update();
  // fading
  const sk=cur==='all'?1:cur==='vessel'?.35:(cur==='hand'||cur==='foot'||cur==='neck')?.3:0;
  if(skin){skin.material.opacity+= (sk-skin.material.opacity)*Math.min(1,dt*4);skin.visible=skin.material.opacity>.015;if(G.__skinDepth)G.__skinDepth.visible=skin.visible;}
  const selNames=cur==='all'?null:GROUPS[cur];
  parts.forEach(m=>{
    const isSel=selNames&&selNames.includes(m.name);
    const to=cur==='all'?1:(isSel?1:.05);
    m.visible=m.material.opacity>.02||to>.02;
    m.material.opacity+=(to-m.material.opacity)*Math.min(1,dt*5);m.material.depthWrite=m.material.opacity>.9;m.castShadow=m.material.opacity>.6;m.receiveShadow=true;
    const em=0;if(m.material.userData.boost){const bt=(cur==='all'&&!/Net|Arter|Vein/.test(m.name))?(m.material.map?1.7:2.1):1;m.material.userData.boost.value+=(bt-m.material.userData.boost.value)*Math.min(1,dt*5);}m.material.emissiveIntensity+=(em-m.material.emissiveIntensity)*Math.min(1,dt*6);
  });
  // heartbeat: lub-dub at ~72 bpm, scaled about the heart centre
  if(meshes.Heart&&G.__hc&&!reduced){const ph=(t%.83)/.83;const b=(x,c,w)=>Math.exp(-Math.pow((x-c)/w,2));const p=b(ph,.12,.05)+.7*b(ph,.34,.06);const amp=cur==='heart'?.07:.045;const s=1+amp*p;const c=G.__hc;meshes.Heart.scale.setScalar(s);G.__hs=s;meshes.Heart.position.set(c.x*(1-s),c.y*(1-s),c.z*(1-s));}
  if(G.__parts)G.__parts.rotation.y=t*.02;
  bgMat.uniforms.t.value=t;camera.getWorldDirection(bgMat.uniforms.fwd.value);backdrop.position.copy(camera.position);
  // close-up depth of field only where the skin is fully faded (organ views)
  dofAmt+=((!LITE&&['brain','heart','liver','kidney'].includes(cur)?1:0)-dofAmt)*Math.min(1,dt*3);dof.uniforms.amt.value=dofAmt;
  if(dofAmt>.01){const f=camera.position.distanceTo(controls.target);dof.uniforms.focus.value=f;dof.uniforms.range.value=Math.max(.05,f*.16);depthPrepass();}
  composer.render();
  placeHotspots();
};renderer.setAnimationLoop(loop);
G.__look=(x,y,z,tx,ty,tz)=>{userDrag=true;camera.position.set(x,y,z);controls.target.set(tx,ty,tz);goal.tgt.set(tx,ty,tz);};G.__select=select;G.__cam=camera;
document.addEventListener('visibilitychange',()=>{renderer.setAnimationLoop(document.hidden?null:loop);});
return {select,home:()=>{userDrag=false;select('all');},get current(){return cur;},_bake:()=>({scene,parts,skin,FPT,meshes,anchors})};
}
