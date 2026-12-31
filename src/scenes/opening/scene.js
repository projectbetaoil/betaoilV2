// ฉากเปิดตัว Beta Oil สั้นๆ เรื่องเดียวต่อกัน: พี่บินถือกล่อง > เม็ดลอยออกจากกล่อง > มือบีบเม็ด น้ำมันไหลออกมา > น้ำมันรวมกันเป็นกล่อง
// unbox.js = กล่อง เม็ด แผง · press.js = มือบีบเม็ด · flow.js = เกลียวน้ำมันกับส่วนผสม · oil.js = เนื้อน้ำมัน · ไฟล์นี้ = จังหวะ และก้อนน้ำมันที่กลายเป็นกล่อง (shader)
// พิกัด: หน่วยโลก ระนาบ z=0 ตรงกับจอ ทุกส่วนใช้พิกัดเดียวกัน จึงส่งต่อกันได้พอดี
import { img } from './assets.js';
import { LIGHT, PILL, BURST, NOZZLE, BOX, pick, grab, bitmap, wake, rest as sleep, away, quiet } from './base.js';
import { swirl } from './coil.js';
import { canTape, createTape } from './tape.js';
const still = n => img(`${n}.webp`);
const film = n => img(`${n}.mp4`);
/** ชนิดของ element ขึ้นกับ id ใน OpeningScene.astro @type {(id: string) => any} */
const $ = id => document.getElementById(id);
const END = 19.6;                  // ความยาวเรื่อง (หน่วยเวลาของตาราง T)
let pace = 1;                      // ช่วงถัดไปยังไม่พร้อม: ค่อยๆ ผ่อนความเร็วแล้วค่อยๆ เร่งกลับ ไม่หยุดกึก
const SPEED = 3.35;                 // เล่นเร็วกี่หน่วยต่อวินาทีจริง
// ความเร็วของเรื่อง [เวลา, เท่าของ SPEED]: ไล่ต่อกันเป็นเส้นโค้งเดียว ไม่เร่งแล้วเบรก
// ช้าลงตรงข้อความ (เผื่อผู้สูงอายุอ่านทัน) และตอนน้ำมันกลายเป็นกล่องซึ่งรูปทรงเปลี่ยนมากที่สุด
const RATE = [[0, 1.05], [1.4, 1.05], [2.1, 1.2], [3, .84], [3.6, .86], [4.3, 1.12], [5.2, .62], [5.8, .25], [6.35, .25], [6.8, .95], [7.3, .7], [7.8, .36], [8.5, .36], [9.1, .9], [9.8, 1], [11.2, .82], [12.5, .46], [13.4, .5], [14.4, .84], [15.3, 1], [17, .9], [18.4, .82], [19.6, .95]];
const rate = t => { const i = clamp(RATE.findLastIndex(([a]) => t >= a), 0, RATE.length - 2), [a, x] = RATE[i], [b, y] = RATE[i + 1]; return mix(x, y, io(ramp(t, a, b))); };
/* ---------- จังหวะของฉาก แก้ตัวเลขตรงนี้ได้เลย (วินาที) ---------- */
// ช่วงที่ติดกันตั้งให้ซ้อนกันเสมอ: ชิ้นใหม่เริ่มเคลื่อนก่อนชิ้นเดิมหยุด ภาพจึงไหลต่อกัน ไม่หยุดแล้วออกตัวใหม่
const T = {
  boxOut: [0, 2.1],              // กล่องลอยออกจากมือพี่บิน
  man1:   [.7, 1.8],               // ภาพพี่บินจางลง
  lid:    [1.15, 2.35],            // เปิดฝาด้านข้าง
  rise:   [1.85, 3.15],              // ซองเลื่อนออกทางข้างขวาของกล่อง
  boxOff: [2.8, 3.9],            // กล่องเลื่อนพ้นจอไปทางซ้าย
  turn:   [3.0, 4.2],              // ซองหมุนตั้งตรงหันหน้าเข้าหาเรา
  tear:   [4.1, 4.8, 5.4],      // เริ่มฉีกซอง, ขาด, แถบปลิวพ้นไป
  up:     [4.55, 5.85],              // แผงเลื่อนขึ้นจากซอง
  pouchOff: [4.9, 6.1],            // ซองเลื่อนลง
  center: [5.0, 6.4],              // แผงเข้ากลางจอ
  pop:    [6.45, 7.3],             // เม็ดดันฟอยล์หลุดออกมาหาเรา
  near:   [6.6, 8.75],             // เม็ดลอยเข้าหากล้อง
  blOff:  [6.6, 7.62],            // แผงเลื่อนออก
  hand:   [7.66, 8.9],             // มือพี่บินเข้ามาจับเม็ด
  press:  [8.6, 11.8],              // บีบเม็ดจนน้ำมันพุ่ง
  pan:    [10.7, 13.5],              // กล้องไหลลงตามน้ำมัน
  head:   [12.0, 14.2, 14.75],      // น้ำมันไหลเป็นเกลียว: หัวสายถึงต้นเกลียว, สุดเกลียว, ถึงก้อน
  tail:   [13.5, 15.7],            // ปลายสายไหลตามลงมา
  title:  [11.15, 11.7, 13.4, 13.95],  // ข้อความ 3 ไขมันดี
  pan2:   [12.8, 15.9],             // กล้องไหลลงต่อ (เริ่มก่อน pan จบ กล้องจึงไม่หยุด)
  pool:   [14.7, 15.75],           // น้ำมันรวมเป็นก้อน
  morph:  [15.95, 17.6],            // ก้อนกลายเป็นทรงกล่อง
  print:  [16.5, 17.9],            // ลายกล่องขึ้นจากล่างขึ้นบน
  cream:  [10.9, 13.2],              // พื้นหลังเปลี่ยนเป็นครีม
  tan:    [15.7, 18],              // พื้นหลังฉากจบ
  bubble: [16.3, 16.5, 16.7],      // ลูกแก้ว: รวงข้าว คาโนลา มะกอก
  blIn:   [16.7, 18.3],            // แผงยาเลื่อนออกมาข้างกล่อง
  move:   [16.9, 19.2],            // ย่อเข้ากลางจอ เว้นที่ให้ชื่อด้านบนกับปุ่มด้านล่าง
  copy:   18.1,                    // ข้อความขึ้น
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const io = x => x * x * (3 - 2 * x);
const out = x => 1 - (1 - x) ** 3;
const glide = x => x * x * x * (x * (6 * x - 15) + 10);          // ออกตัวและจอดนุ่มสุด ใช้กับกล้อง
const mix = (a, b, k) => a + (b - a) * k;
const spring = x => { if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1; x = x ** 1.5; return 1 - Math.exp(-5 * x) * Math.cos(7.5 * x) * (1 - x); };      // เด้งเบาๆ ออกตัวนุ่ม

/* ---------- shader ---------- */
const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;
const FS = `#version 300 es
precision highp float;
uniform vec4 uBall;uniform vec2 uRes;uniform float uHalf,uT,uRad,uWob,uPrint,uLight,uS,uFlow,uFloor,uSag;
uniform float uGrip;uniform vec3 uB,uC;uniform vec4 uNeck;uniform mat3 uRot;      // uNeck = จุดที่สายน้ำมันเข้าก้อน: x, y, รัศมี, ความยาวช่วงที่ค่อยๆ กลืนกับสาย
uniform sampler2D tF,tK,tG,tL,tR,tU,tB;
out vec4 o;
const float EYE=9.;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float rbox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float map(vec3 p){
  vec3 c=p-uC;if(uFlow>.5)c*=vec3(1.+uSag*.5,1.-uSag,1.+uSag*.5);                 // น้ำหนักของน้ำมัน: ยืดลงตอนสายเทลงมา แล้วเด้งแบนยาวสลับกันเบาๆ
  vec3 q=uRot*c;float d=rbox(q,uB,uRad);
  if(uFlow>.5){
    d+=uWob*(sin(2.3*q.x+uT*1.9)*sin(2.7*q.y-uT*1.6)*sin(2.1*q.z+uT*1.3+1.)+.4*sin(4.6*q.y+uT*2.2)*sin(3.9*q.x-uT*1.7));
    if(uNeck.w>0.){                                // คอน้ำมัน: ปลายสายบานออกแล้วกลืนลงในก้อน
      vec2 e=uNeck.xy-uC.xy;float k=clamp(dot(p.xy-uC.xy,e)/dot(e,e),0.,1.15);
      d=smin(d,length(p-uC-vec3(e*k,0.))-uNeck.z,.42*uGrip+.001);
    }
  }
  return d;
}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);
  return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}
${LIGHT}
vec3 oil(vec3 p,vec3 rd,vec3 n){
  vec3 r=refract(rd,n,1./1.45);float t=.03;
  for(int i=0;i<12;i++){float d=-map(p+r*t);if(d<.004)break;t+=max(d*1.25,.012);}
  vec3 x=p+r*t,m=nrm(x,.012);
  if(uFlow>.5)m=normalize(m+.22*vec3(sin(x.y*5.+x.x*3.+uT*1.9),sin(x.x*4.-x.y*3.-uT*1.5),0.));   // กระแสน้ำมันวนข้างใน
  vec3 o=oilShade(rd,n,m,min(t,.35)*.6,vec3(1.,.77,.12));return mix(o,max(o,vec3(.93,.50,.035)+o*.12),.62);                                                     // เนื้อเดียวกับสายที่ไหลลงมา
}
vec4 face(vec3 q,vec3 n,float px){              // ลายพิมพ์จริงของกล่อง
  vec3 h=vec3(1.,.714,.1149)*uS,k=q/h*.5,a=abs(n);float g=0.;vec3 c;
  float L=log2(max(1.,px*float(textureSize(tF,0).x)/(2.*uS)));
  if(a.z>a.x&&a.z>a.y){
    vec2 u=vec2(n.z>0.?k.x+.5:.5-k.x,.5-k.y);
    if(n.z>0.){c=textureLod(tF,u,L).rgb;g=1.-textureLod(tG,u,0.).g;}
    else c=textureLod(tK,u,max(0.,L-.7)).rgb;
  }else if(a.x>a.y)c=n.x>0.?textureLod(tR,vec2(.5-k.z,.5-k.y),L).rgb:textureLod(tL,vec2(k.z+.5,.5-k.y),L).rgb;
  else c=n.y>0.?textureLod(tU,vec2(k.x+.5,k.z+.5),L).rgb:textureLod(tB,vec2(k.x+.5,.5-k.z),L).rgb;
  return vec4(pow(c,vec3(2.2)),smoothstep(.5,.85,g));
}
vec3 paper(vec3 p,vec3 rd,vec3 n,float px){
  vec3 q=uRot*(p-uC),ln=uRot*n;vec4 f=face(q,ln,px/max(.25,dot(n,-rd)));
  vec3 key=normalize(vec3(-.45,.7,.75));
  float dif=.60+.50*max(dot(n,key),0.)+.10*n.y;
  vec3 c=f.rgb*dif*mix(vec3(.78,.76,.62),vec3(.98,.965,.93),uLight);
  float F=.04+.5*pow(1.-max(dot(n,-rd),0.),5.);
  return c+env(reflect(rd,n))*(F*.55+f.a*.10);
}
void main(){
  vec2 w=(gl_FragCoord.xy*2.-uRes)/uRes.y*uHalf;
  vec3 ro=vec3(0,0,EYE),rd=normalize(vec3(w,0)-ro);
  float pix=2.*uHalf/uRes.y/EYE;                 // ขนาดพิกเซลต่อระยะ
  float t=(EYE-1.45)/-rd.z,tm=(EYE+1.45)/-rd.z,best=1e3,bt=t;bool hit=false;
  // ลำแสงที่ไม่ผ่านทรงกลมครอบวัตถุ ไม่ต้องคำนวณต่อ (พื้นที่ว่างเป็นส่วนใหญ่ของจอมือถือ)
  vec3 oc=ro-uBall.xyz;float bb=dot(oc,rd),dc=bb*bb-dot(oc,oc)+uBall.w*uBall.w;bool near=dc>0.;
  if(near){dc=sqrt(dc);t=max(t,-bb-dc);tm=min(tm,-bb+dc);bt=t;}
  if(near)for(int i=0;i<72;i++){
    float d=map(ro+rd*t),r=d/(pix*t);
    if(r<best){best=r;bt=t;}
    if(r<.35){hit=true;break;}
    t+=d*.92;if(t>tm)break;
  }
  vec4 col=vec4(0);
  // เงาบนพื้น: เงานุ่มของกล่อง + แสงสีทองที่ลอดผ่านน้ำมัน
  if(rd.y<0.&&uFloor>0.){
    float fy=uC.y-1.02*uS;vec3 f=ro+rd*((fy-ro.y)/rd.y);
    if(f.z>-4.&&f.z<4.){vec2 g=(f.xz-uC.xz)/vec2(1.15*uS,.62*uS);
      float s=exp(-dot(g,g)*1.5)*uFloor*.42;col=vec4(vec3(.17,.10,.01)*s,s);}
  }
  float al=hit?1.:clamp(1.35-best,0.,1.);
  if(uNeck.w>0.)al*=1.-min(1.,uNeck.w/.3)*smoothstep(uNeck.y-uNeck.w,uNeck.y,ro.y+rd.y*bt);              // ปลายบนจางเข้าหาสายที่อยู่ข้างหลัง
  if(al>0.){
    vec3 p=ro+rd*bt,n=nrm(p,mix(.0035,.006,uFlow));
    float pr=0.,edge=0.;
    if(uPrint>0.){vec3 q=uRot*(p-uC);
      float y=q.y/(1.43*uS)+.5+.05*sin(q.x*5.+uT*3.)+.03*sin(q.x*11.-uT*4.);
      float k=uPrint*1.3-.15-y;pr=smoothstep(-.015,.015,k);edge=exp(-abs(k)*26.)*step(uPrint,.999);}
    vec3 c=vec3(0);
    if(pr<1.)c+=oil(p,rd,n)*(1.-pr);
    if(pr>0.)c+=paper(p,rd,n,pix*bt)*pr;
    c+=vec3(1.,.80,.30)*edge*.9;
    c=tone(c);col=vec4(c*al+col.rgb*(1.-al),al+col.a*(1.-al));
  }
  o=col;
}`;

/* ---------- WebGL ---------- */
const cv = $('gl'), cu = $('un'), stage = $('stage');
let un = null, flow = null, press = null, unKey = '';
let when = 0, whole = 0, stall = 0;                // 3D เริ่มและครบเมื่อไร (ms หลังเปิดหน้า) · stall = รอชิ้นถัดไปมานานเท่าไร (วินาที)
let upto = 0;                                     // 3D พร้อมใช้ถึงวินาทีไหน: ช่วงแกะกล่องพร้อมก่อน ช่วงที่เหลือเตรียมต่อเบื้องหลัง
let crisp = false, gl, U = {}, ready = false, glOK = false, scale = 1, sharp = 1;      // sharp = ความละเอียดของช่วงกล่อง ซอง แผงยา ต้องคมพอให้อ่านตัวหนังสือออก
const TEX = ['front-1654', 'back-1024', 'front-r', 'left', 'right', 'top', 'bottom'];
// มือถือ: จอละเอียดเกินที่ตาเห็น วาดเต็มความละเอียดจะหนักโดยเปล่าประโยชน์
const TOUCH = matchMedia('(pointer:coarse)').matches, DPR = () => Math.min(devicePixelRatio || 1, TOUCH ? 1.6 : 2, Math.max(1, Math.sqrt(3.2e6 / (W * H))));      // จอใหญ่ละเอียดสูง: คุมจำนวนจุดรวม ไม่ให้การ์ดจอในคอมทั่วไปวาดไม่ทัน
const NAMES = ['tF', 'tK', 'tG', 'tL', 'tR', 'tU', 'tB'];
const done = async g => { const f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); do await new Promise(r => setTimeout(r)); while (!locked && !g.isContextLost() && g.clientWaitSync(f, 0, 0) === g.TIMEOUT_EXPIRED); g.deleteSync(f); };      // รอการ์ดจอโดยหน้าเว็บไม่ค้าง
async function setup(files, late, after) {
  await new Promise(r => setTimeout(r));
  gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');      // เปิดตั้งแต่ต้น: ถ้ารอจนการ์ดจอมีงานค้าง หน้าเว็บจะค้างรอ
  // สั่งคอมไพล์ตั้งแต่ต้น ไดรเวอร์ทำเบื้องหลังขนานกับการเตรียมกล่อง (บน Windows shader นี้คอมไพล์นานหลายวินาทีได้)
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(), v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
  gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
  gl.flush();
  await files;
  const bmps = await Promise.all(TEX.map(async n => {
    if (n === 'back-1024') await late;
    const r = await grab(pick(n));
    return bitmap(await r.blob());
  }));
  await after;                                                     // โหลดภาพรอไว้ก่อน ส่วนงานหนักของการ์ดจอให้ช่วงแกะกล่องได้ใช้ก่อน
  const px = gl.getExtension('KHR_parallel_shader_compile');       // รอคอมไพล์โดยไม่ค้างหน้าเว็บ
  if (px) while (!gl.getProgramParameter(pr, px.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 16));
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(f) || gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['uBall', 'uRes', 'uHalf', 'uT', 'uRad', 'uWob', 'uPrint', 'uLight', 'uS', 'uFlow', 'uFloor', 'uB', 'uC', 'uNeck', 'uGrip', 'uSag', 'uRot']) U[n] = gl.getUniformLocation(pr, n);
  for (const [i, b] of bmps.entries()) {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(pr, NAMES[i]), i); b.close(); await done(gl);
  }
}

/* ---------- การจัดวาง ---------- */
const BUB = [$('b0'), $('b1'), $('b2')];
// ภาพพี่บินเป็นภาพถ่ายต้นฉบับ ทำแค่ย่อขยายและขยับทั้งภาพ ไม่แตะใบหน้า
const PH = 4651 / 3184;
const HELD = [.5305, .3835, .1975];              // กล่องในภาพ: กึ่งกลาง x, y และความกว้าง (สัดส่วนของภาพ)
let W = 0, H = 0, L = null;
/** @type {any[]} */
const OILS = [...document.querySelectorAll('#fat img')];
/* หัวเรื่องตัวใหญ่หลังสินค้า: [เริ่มขึ้น, เริ่มหาย, ช่วงจาง] ข้อความอยู่ใน HTML (.hd) */
const ACTS = [[-1, 1.7], [T.center[0] - .2, T.pop[0] - .1, .8], [T.pop[0] + .55, T.hand[0] + 2.5, .8], [T.copy, 99]], HD = [...document.querySelectorAll('.hd')];
/* ซอฟต์เจลลอยอยู่หลังฉาก: ใกล้ = ใหญ่ ชัด เลื่อนเร็ว */
const rnd = i => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); };
const BEANS = Array.from({ length: 10 }, (_, i) => {
  const d = rnd(i + 3), [f, k] = d < .3 ? ['gel-b2', 598 / 380] : d < .55 ? ['gel-b1', 452 / 380] : ['gel', 1], el = new Image();
  el.alt = ''; el.className = 'bean'; el.decoding = 'async';
  return { el, f, d, k, x: i % 2 ? rnd(i + 20) * .05 - .03 : .76 + rnd(i + 20) * .16, y: (i + rnd(i)) / 10, r: rnd(i + 9) * 360 };
});
function layout() {
  W = stage.clientWidth; H = stage.clientHeight;
  const asp = W / H, wide = asp > 1.28, half = wide ? 2.2 : Math.max(2.2, 1.55 / asp), hw = half * asp;
  document.documentElement.classList.toggle('tall', !wide);
  const k = Math.min(1, hw / 1.55);
  // man = [กึ่งกลาง x, ขอบบน y, กว้าง]
  const held = m => [m[0] + (HELD[0] - .5) * m[2], m[1] - HELD[1] * m[2] * PH, HELD[2] * m[2] / 2];
  const w1 = wide ? Math.min(4.7, hw * .92) : 3.05 * k, man1 = [wide ? hw * .455 : -(HELD[0] - .5) * w1, wide ? 2.04 : Math.min(half * .22 + 1.5 * k, half - (W * .355 + 12) * 2 * half / H), w1];      // จอกว้าง: พี่บินอยู่ขวา คอลัมน์ข้อความอยู่ซ้าย
  if (!wide) stage.style.setProperty('--m', TOUCH && asp >= .4 && asp <= .74 ? '84%' : `${clamp((H - 150 - (half - man1[1]) * H / 2 / half) / (w1 * PH * H / 2 / half), .45, .84) * 100}%`);      // ภาพจางหายก่อนถึงแถวปุ่ม
  // มือ: เม็ดอยู่ที่ (px,py) ของจอ ขอบขวาของภาพต้องพ้นขอบจอเสมอ
  const px = wide ? .6 : .5, py = wide ? .44 : .42, sc = Math.max(W * (1 - px) / 224 * 1.06, H * .6 / 480);      // sc = จุดจอต่อพิกเซลของภาพมือ (224 = ระยะจากกลางเม็ดถึงขอบขวาของภาพ)
  // เกลียว: พอดีจอ, D = ระยะที่กล้องไหลลงแต่ละช่วง
  const pu = H / 2 / half, bot = H - 110, u = wide ? Math.min(.00318 * half / 2.2, 2 * hw * .95 / 850) : Math.min(2 * hw * .86, 5) / 820, top = 62 + 2.15 * clamp(W * .1, 38, 66) + 50 * u * pu, sy0 = wide ? -.02 : (H / 2 - (top + bot) / 2) / pu, D = wide ? 2 * half + 1.2 : 1.14 * half, D2 = wide ? D : 1.3 * half + .75;
  // ฉากจบ: กล่องกลาง ลูกแก้วสามลูก แผงยา ตามภาพหน้าเว็บ
  const e0 = Math.min(1.12, hw / 2.35), e1 = wide ? Math.min(e0, .84 * half / 2.2) : Math.min(hw / 1.22, half * .55 - .5);
  L = { px: 0, pouchH: Math.min(3.05, half * 1.45, hw * 1.95), half, hw, wide, D2, coil: wide ? swirl(1120, 235, 2) : swirl(clamp((bot - top) / pu / u - 20, 520, 900), 185, 1.75), man1, b0: held(man1), fx: px, fy: py, sc, u, sy0, D, e0, e1, c0: [0, wide ? .1 : half * .3], c1: [0, wide ? -.3 : half * .0] };
  L.px = H / 2 / half; unKey = ''; gaps();
}
// ช่องว่างกลางหัวเรื่องเท่าขนาดสินค้าที่เห็นจริง
function gaps() { stage.style.setProperty('--u', `${L.px}px`); }
const sx = x => W / 2 + x * L.px, sy = y => H / 2 - y * L.px;
function photo(el, [x, y, w], op, s = 1, dy = 0) {
  el.style.visibility = op > 0 ? '' : 'hidden'; if (op <= 0) return;
  el.style.width = `${w * L.px}px`; el.style.opacity = op;
  el.style.transform = `translate(${sx(x - w / 2)}px,${sy(y + dy)}px) scale(${s})`;
}

/* ---------- ท่าทาง ณ เวลา t ---------- */
let yaw = 0, pitch = 0, vy = 0, drag = null, live = 0;      // live = เวลาจริง ใช้กับการลอยเบาๆ ตอนจบ
const rot = (y, p) => {                                       // โลก -> กล่อง (เรียงตามคอลัมน์)
  const a = Math.cos(y), b = Math.sin(y), c = Math.cos(p), d = Math.sin(p);
  return [a, b * d, b * c, 0, c, -d, -b, a * d, a * c];
};
/* แกะกล่อง: ซองลอยออกจากกล่อง > หมุนตั้งตรงแล้วฉีก > แผงเลื่อนขึ้นจากซอง > เม็ดหลุดจากแผง ลอยเข้าหากล้อง ให้พอดีกับเม็ดในมือ */
const wx = x => (x - W / 2) / L.px, wy = y => (H / 2 - y) / L.px;
const sway = t => 1 - io(ramp(t, T.pop[0] - .5, T.pop[0]));                    // ลอยเบาๆ ตามเวลาจริง หยุดก่อนเม็ดหลุด ให้เม็ดออกตรงช่อง
const pouchY = t => -.24 * L.pouchH * io(ramp(t, T.up[0] - .3, T.up[1])) - ramp(t, ...T.pouchOff) ** 2 * (L.half + L.pouchH * .8);
function blisterPose(t) {
  const S = L.pouchH * .86, c = io(ramp(t, ...T.center)), o = ramp(t, ...T.blOff) ** 2, w = sway(t), k = glide(ramp(t, T.up[0] - .3, T.center[1] - .2));
  const push = Math.sin(Math.PI * ramp(t, T.pop[0] - .2, T.pop[0] + .35));       // แผงงอรับแรงดันตอนเม็ดหลุด
  // จอกว้าง: แผงเยื้องขวา หัวเรื่องบรรทัดเดียวจึงไม่ชน
  return { x: (L.wide ? c * L.hw * .2 : 0) + o * (L.hw + 1.6), y: mix(-.06 * L.pouchH, L.wide ? 0 : -.5, k) + Math.sin(live * 1.1) * .022 * w, z: mix(-.16, 0, c) - push * .12, s: S * mix(1, L.wide ? 1.08 : .95, c),
    ry: -.12 + .34 * Math.sin(io(ramp(t, T.center[0], T.pop[0] + .1)) * Math.PI) - o * .7 + Math.sin(live * .8) * .05 * w, rx: -.05 - push * .08, rz: .02 - o * .25 };
}
// ท่าของแต่ละชิ้น = ค่าเฉลี่ยของช่วงเวลาสั้นๆ รอบเวลา t: ทุกท่ากลืนเข้าหากัน ไม่ขยับ หยุด แล้วขยับใหม่เป็นจังหวะๆ · ใกล้จังหวะเม็ดหลุดจากแผงใช้ค่าจริง เม็ดจึงตรงช่อง
const TAP = [-1, -.6, -.25, 0, .25, .6, 1], HAT = TAP.map(x => (1 - x * x * .85));
function unbox(t) {
  const d = .42 * (1 - io(ramp(t, T.pop[0] - .75, T.pop[0] - .1))), now = raw(t); if (d <= 0) return now;
  const P = TAP.map(x => raw(Math.max(0, t + x * d), true)), sum = HAT.reduce((a, b) => a + b);
  for (const n of ['box', 'pouch', 'blister']) if (now[n]) for (const k in now[n]) now[n][k] = P.reduce((a, p, i) => a + p[n][k] * HAT[i], 0) / sum;
  return now;
}
function raw(t, all = false) {
  const f = io(ramp(t, ...T.boxOut)), S = Math.min(1, L.hw / 1.24), fl = f * sway(t), up = Math.sin(live * 1.1) * .022 * fl, turn = Math.sin(live * .8) * .05 * fl;
  const tn = io(ramp(t, ...T.turn)), s = mix(L.b0[2], S, f), rx = .16 * f, ry = Math.sin(f * Math.PI) * -.12 - .46 * f + turn, x = L.b0[0] * (1 - f), y = mix(L.b0[1], -.1 * S, f) + up;
  // กล่องกับซองเอียงเท่ากันและเลื่อนผ่านกันตามแนวยาวของกล่องเท่านั้น ซองจึงออกทางปลายขวาพอดี ไม่ทะลุผนัง · พ้นปากกล่องแล้วจึงหมุน (T.turn)
  // ซองไปทางขวา กล่องถอยไปทางซ้าย: จอแคบให้กล่องถอยมากกว่า ซองจึงอยู่ในจอเสมอ
  const along = d => ({ x: x + d * Math.cos(ry), y: y + d * Math.sin(ry) * Math.sin(rx), z: -d * Math.sin(ry) * Math.cos(rx) });
  const slide = io(ramp(t, ...T.rise)) * 2.1 * s, right = L.wide ? .5 : .24;
  const b = along(-(1 - right) * slide), box = (all || t < T.boxOff[1] + .3) && { ...b, x: b.x - ramp(t, ...T.boxOff) ** 2 * (L.hw + 1.4), s, ry, rx };
  const p = along(right * slide), pouch = (all || t > T.lid[0] && t < T.pouchOff[1] + .3) && { x: mix(p.x, 0, tn), y: mix(p.y, pouchY(t) + up, tn), z: mix(p.z, .1, tn), s: mix(1.84 * s, L.pouchH, tn),
    rz: -Math.PI / 2 * (1 - tn), ry: mix(ry, .1 + turn, tn) + Math.sin(tn * Math.PI) * .2, rx: rx * (1 - tn) };
  const [t1, t2, t3] = T.tear;
  return { box, pouch, blister: (all || t > t1 && t < T.blOff[1]) && blisterPose(t), capsule: !all && t >= T.pop[0] && capsulePose(t), popped: t >= T.pop[0], lid: io(ramp(t, ...T.lid)), tear: io(ramp(t, t1, t2)) + ramp(t, t2, t3), shade: ramp(t, ...T.boxOut) * (1 - ramp(t, ...T.blOff)) };
}
function capsulePose(t) {
  const P = blisterPose(Math.min(t, T.pop[0])), b = un ? un.capAt(P) : [.3, .8, .1], c = un ? un.capR : { x: .093, y: .06, z: .062 };
  const a = io(ramp(t, ...T.pop)), n = io(ramp(t, ...T.near)), grow = P.s * (1 + a * .9), long = PILL.long * L.sc / L.px, thick = PILL.thick * L.sc / L.px;
  const float = a * (1 - io(ramp(t, ...T.hand)));      // ลอยเบาๆ ตามเวลาจริง: เน็ตช้าจนต้องรอช่วงถัดไป เม็ดก็ยังเคลื่อนไหว ไม่ค้างนิ่ง
  return { p: [mix(b[0], wx(L.px0), n) + Math.sin(live * 1.3) * .02 * float, mix(b[1], wy(L.py0), n) + Math.sin(live * 2.1) * .045 * float, (b[2] + a * .5) * (1 - n) + Math.sin(n * Math.PI) * .4],
    r: [mix(c.x * grow, long, n), mix(c.y * grow, thick, n), mix(c.z * grow, thick, n)], a: mix(P.rz, Math.PI * 1.5, io(ramp(t, T.pop[0] + .15, T.near[1]))) + Math.sin(live * 1.8) * .16 * float };
}
/* มือบีบเม็ด > น้ำมันพุ่ง > สายเดียวกันไหลเป็นเกลียว > แยกสามสายถักลงมารวมเป็นก้อน */
const TB = mix(T.press[0], T.press[1], BURST);                 // วินาทีที่น้ำมันพุ่ง
const layoutPour = () => { L.px0 = W * L.fx; L.py0 = H * L.fy; pour(T.press[0]); };      // คำนวณแนวสายน้ำมันไว้ก่อน
// เวลาจริงเป็นวินาทีของแต่ละจังหวะในเรื่อง: น้ำมันกับกล้องคิดจากเวลาจริง สายจึงไหลด้วยความเร็วต่อเนื่อง แม้เรื่องเดินช้าลงให้อ่านข้อความ
const SEC = [0]; for (let i = 1; i <= END * 50 + 1; i++) SEC.push(SEC[i - 1] + .02 / (SPEED * rate((i - .5) * .02)));
const sec = t => { const q = clamp(t, 0, END) * 50, i = Math.floor(q); return mix(SEC[i], SEC[i + 1], q - i); }, during = (t, a, b) => clamp((sec(t) - sec(a)) / (sec(b) - sec(a)));
// ระยะที่ไหลไปแล้ว 0..1: ออกตัวนุ่มในช่วง a แล้วไหลเร็วคงที่ ผ่อนลงในช่วง b ท้าย
const cruise = (x, a, b) => { const v = 1 / (1 - a / 2 - b / 2); return x < a ? v * x * x * x / (a * a) * (1 - x / (2 * a)) : x > 1 - b ? 1 - v * (1 - x) ** 3 / (b * b) * (1 - (1 - x) / (2 * b)) : v * (x - a / 2); };
// กล้องไหลตามน้ำมันเป็นการเคลื่อนไหวเดียว ตั้งแต่มือจนถึงกล่อง: p1 = ระยะช่วงแรก p2 = ช่วงสอง px = เลื่อนข้าง
const FOLLOW = [TB + .5, T.pan2[1]];
function follow(t) { const y = cruise(during(t, ...FOLLOW), .66, .32) * (L.D + L.D2); return { p1: clamp(y / L.D), p2: clamp((y - L.D) / L.D2), px: glide(during(t, FOLLOW[0], T.pan[1] + .2)) }; }
function pour(t) {
  const tall = !L.wide, { p1, p2, px } = follow(t), u = L.u, h = L.sc / L.px, X = wx(L.px0), Y = wy(L.py0), lift = L.half * .16, rise = io(ramp(t, TB, TB + 1.6)) * lift, c = h / u;
  // กล้องเลื่อนเฉียงตามสายน้ำมัน: แนวที่น้ำมันตกจากนิ้วกลายเป็นหัวเกลียวพอดี จึงเป็นสายเดียวตลอด
  const shift = (886 - 520) * u - (X + (NOZZLE[0] - 38) * h);
  // พิกัดของสาย: หน่วยเดียวกับภาพเกลียว จุดเริ่ม = รอยแตกของเม็ด โค้งพ้นปลายนิ้วแล้วตกตรง
  const toPx = (x, y) => [x / u + 520, 690 - y / u], at = (x, y, w) => [...toPx(X + shift + (NOZZLE[0] + x) * h, Y + lift + (NOZZLE[1] + y) * h + L.D - L.sy0), w * c];
  const a1 = at(-38, -130, 10), y0 = a1[1], top = L.coil[0], mid = f => [886 + (tall ? Math.min(9, (top[1] - y0) * .016) * Math.sin(f * Math.PI * 1.5) : 0), mix(y0, top[1], f), mix(a1[2], top[2], f * f)], end = toPx(L.c0[0], L.c0[1] - L.D2 - L.sy0), last = L.coil.at(-1);
  flow.build([at(4, 1, 6), at(-6, 0, 9.5), at(-17, -5, 12), at(-27, -18, 12.5), at(-34, -42, 12), at(-37.4, -80, 11), a1, mid(.4), mid(.75)], [.3, .55, .8, 1].map((f, i) => [mix(last[0], end[0], f) + [-16, -20, 10, 0][i], mix(last[1], end[1], f), 32 - f]), L.coil, tall ? .8 : 1.2);
  // ออกมาเป็นหยดห้อยก่อน (ooze) หนักพอแล้วจึงไหลเร็วขึ้นนุ่มๆ จนเร็วคงที่ยาวไปถึงก้อน ไม่พุ่งแล้วหยุด
  const len = flow.span[2], T0 = t - TB, ooze = 34 * io(ramp(T0, .05, .62)) * c / len, head = ooze + (1 - ooze) * cruise(during(t, TB + .15, T.head[2]), .22, .05);
  flow.pose({ u, x: -(1 - px) * shift, y: L.sy0 - (1 - p1) * L.D + p2 * L.D2 + (rise - lift) * (1 - p1), head, bead: 1 - io(ramp(T0, .9, 1.7)), tail: during(t, ...T.tail) ** 1.35, spin: t * 1.2, turn: (.12 + .05 * Math.sin(live * .6) + p2 * .35) * io(ramp(t, T.pan[1], T.pan[1] + 1.4)), out: ramp(t, T.pan2[0] - .1, T.pan2[1]), live, flow: t * .08 + live * .32 });
  press.pose({ show: t < T.pan[1], x: X + px * shift, y: Y + rise + p1 * L.D + (tall ? io(ramp(p1, .7, 1)) * L.half * .9 : 0), u: h, q: ramp(t, ...T.press), t, tb: TB, into: io(ramp(t, ...T.hand)) * .6 + out(ramp(t, ...T.hand)) * .4, off: wx(W) - X + .3, pill: capsulePose(t), live });
}

// เขียน style เฉพาะตอนค่าเปลี่ยน เบราว์เซอร์จะได้ไม่ต้องคำนวณหน้าใหม่ทุกเฟรม
const BG = [document.querySelector('.cream'), document.querySelector('.tan'), document.querySelector('.shade')], seen = new Map();
function put(el, v, p = 'opacity') { const k = seen.get(el) || seen.set(el, {}).get(el); if (k[p] !== v) { k[p] = v; el.style.setProperty(p, v); } }
let lite = true;                                  // true = แสดงภาพนิ่งแทน 3D
let keep = false;                                 // วาดล่วงหน้าเพื่อเตรียม shader อย่างเดียว: ใช้ผ้าใบขนาดเดิม (เปลี่ยนขนาดผ้าใบแต่ละครั้งหน้าเว็บค้างหลายสิบ ms)
let warming = false;                              // กำลังวาดล่วงหน้าอยู่หลังภาพนิ่ง ห้ามแตะข้อความและภาพบนหน้า
// ลดความละเอียดโดยวาดลงแค่มุมหนึ่งของผ้าใบแล้วให้ CSS ขยายเต็มจอ ขนาดผ้าใบจริงไม่เปลี่ยนเลย (เปลี่ยนขนาดกลางฉาก = การ์ดจอจองหน่วยความจำใหม่ ภาพสะดุด)
function part(c, k, set) {
  const w = Math.max(1, Math.round(c.width * k)), h = Math.max(1, Math.round(c.height * k)); set(w, h);
  put(c, w === c.width && h === c.height ? 'none' : `scale(${c.width / w},${c.height / h})`, 'transform'); return [w, h];
}
function render(t) {
  const mv = glide(ramp(t, ...T.move)), cx = mix(L.c0[0], L.c1[0], mv), S = mix(L.e0, L.e1, mv), cream = io(ramp(t, ...T.cream)), tan = io(ramp(t, ...T.tan));
  const settle = ramp(t, T.morph[1], T.morph[1] + .8);
  const cy = mix(L.c0[1], L.c1[1], mv) + Math.sin(live * 1.2) * .012 * settle - (t < T.pan2[1] ? (1 - follow(t).p2) * L.D2 : 0);
  L.px0 = W * L.fx; L.py0 = H * L.fy;
  if (!warming) {
  put(BG[0], cream.toFixed(3)); put(BG[1], tan.toFixed(3)); put(BG[2], (1 - .25 * io(ramp(t, ...T.man1)) - .3 * cream - .15 * tan).toFixed(3));

  /* ภาพพี่บิน */
  const m1 = lite && !clip?.on ? (cur ? .98 : t > T.man1[1] && upto ? 1 : 0) : ramp(t, ...T.man1);
  photo($('m1'), L.man1, 1 - io(m1), 1 + .05 * io(m1));

  /* ลูกแก้วส่วนผสม: ผุดจากก้อนน้ำมันออกไปล้อมกล่อง */
  // จอตั้ง: ตอนจบขยายกล่องให้เด่น แล้วเรียงส่วนผสมไว้บนกับล่างแทนด้านข้าง
  const E = L.wide ? 0 : mv, big = Math.max(L.e0, L.e1), at = [[-1.42, .72, 1.34], [-1.3, -.86, .9], [1.22, -.9, 1.3]], up = [[-.66, .98, .98], [-.66, -1.0, .74], [.62, -.98, 1.02]];
  at.map((a, i) => a.map((v, j) => mix(v, up[i][j], E))).forEach(([x, y, d], i) => {
    const r = ramp(t, T.bubble[i], T.bubble[i] + 1.7), k = out(io(r) * .5 + r * .5), el = BUB[i], f = .02 * Math.sin(live * .9 + i * 2.1) * settle;
    el.style.visibility = r > 0 ? '' : 'hidden'; if (r <= 0) return;
    put(el, `${1.34 * big * L.px}px`, 'width'); el.style.opacity = Math.min(1, r * 4);
    el.style.transform = `translate(${sx(cx + x * S * k)}px,${sy(cy + y * S * k + Math.sin(k * Math.PI) * .25 + f)}px) translate(-50%,-50%) scale(${Math.max(.01, spring(r) * S * d / big / 1.34)}) rotate(${(1 - k) * 40 + Math.sin(live * .7 + i) * 1.5}deg)`;
  });

  /* ข้อความช่วงเกลียว */
  const ti = out(ramp(t, T.title[0] + (L.wide ? 0 : .3), T.title[1] + (L.wide ? 0 : .3))), to = io(ramp(t, T.title[2] - (L.wide ? 0 : .25), T.title[3] - (L.wide ? 0 : .25)));
  if (t > .3 && OILS.length) OILS.splice(0).forEach(el => { if (el.dataset.src) { el.src = el.dataset.src; el.removeAttribute('data-src'); } });      // เริ่มเล่นแล้วค่อยโหลดภาพน้ำมัน ไม่แย่งเน็ตกับภาพแรก
  $('fat').style.opacity = ti * (1 - to); $('fat').style.visibility = ti > 0 && to < 1 ? '' : 'hidden';
  $('fat').style.setProperty('--y', `${(1 - ti) * 26 - to * 60}px`);

  HD.forEach((el, i) => { const a = ACTS[i][0], b = ACTS[i][1] - (i === 2 ? L.wide ? .35 : .55 : 0), d = ACTS[i][2] ?? 1.1, o = io(ramp(t, a, a + d)) * (1 - io(ramp(t, b, b + d))); put(el, o.toFixed(3)); put(el, o > 0 ? 'visible' : 'hidden', 'visibility'); put(el, `0 ${((1 - o) * 34).toFixed(1)}px`, 'translate'); });
  const float = ramp(t, T.move[0], T.move[1]);   // เม็ดลอยเฉพาะฉากจบ ฉากอื่นให้แสงกับเงาใบไม้เป็นพื้นหลังพอ
  put($('beans'), float.toFixed(3)); put($('beans'), float > 0 ? 'visible' : 'hidden', 'visibility');
  if (float > 0) BEANS.forEach(({ el, d, k, x, y, r }, i) => {
    const w = (L.wide ? .03 + d * d * .055 : .06 + d * d * .1) * W * k, p = t / END * 1.2;
    const yy = (((y - p * (.5 + d * 1.6) - live * .012 * (1 + d)) % 1.3) + 1.3) % 1.3 - .15;
    put(el, `${w.toFixed(1)}px`, 'width'); el.style.transform = `translate(${(x + (L.wide || i % 2 ? 0 : .09)) * W}px,${yy * H}px) rotate(${r + p * 260 * (i % 2 ? 1 : -1) + Math.sin(live * .5 + i) * 6}deg)`;
  });
  const sk = $('skip').classList, over = t >= END - .05; sk.toggle('on', auto === 1 && t < END - .5); $('price').classList.toggle('on', auto === 1 && t < END - .5);
  if (over !== more) { more = over; $('fwd').title = $('fwd').ariaLabel = NEXT[+over]; }                 // จบเรื่องแล้วปุ่มลง = เลื่อนลงดูต่อ
  $('steps').classList.toggle('on', firstDone && auto > 0 && !(hurry && playing) && !calm.matches); $('prev').disabled = t < .6; 
  $('cue').classList.toggle('on', !playing && Math.abs(vel) < .05 && t < T.morph[0]);
  cv.classList.toggle('grab', t >= T.morph[1]);
  if (lite && !(clip && (clip.on || !auto))) flip(t);                                            // รอวิดีโออยู่: ไม่โหลดภาพนิ่งมาแย่งเน็ต
  }
  if (lite && !warming) return;

  /* แกะกล่อง เกลียวน้ำมัน และแผงยาตอนจบ (three.js) */
  const ub = un && t > T.boxOut[0] && t <= T.hand[0], sp = un && flow && press && t > T.hand[0] && t < T.tail[1], fin = un && t > T.blIn[0];
  cu.style.visibility = ub || sp || fin ? '' : 'hidden';
  if (un) {
    const oil = t > T.hand[0] && t < T.tail[1], d = DPR(), key = [W, H, d].join();
    if (key !== unKey && !(keep && unKey)) { un.size(W, H, L.half, d); un.renderer.clear(); unKey = key; }
    const k = oil ? Math.max(scale, .5) : sharp; part(cu, k, (w, h) => un.renderer.setViewport(0, 0, w / d, h / d));
  }
  if (ub || sp || fin) {
    if (ub) un.render(unbox(t));
    else if (sp) { const cut = L.wide ? T.pan[1] - .3 : T.pan[1] - 1.15; pour(t); press.before(un.renderer, un.camera, L.half, 1 - io(ramp(t, cut, cut + .3)), live); if (press.merge.mesh.visible && t < cut) flow.rope.mesh.visible = false; un.renderer.render(flow.scene, un.camera); }
    else {
      const e = L.wide ? 0 : mv, k = io(ramp(t, ...T.blIn)), b = Math.sin(live * .8) * .02 * settle;
      un.render({ box: null, pouch: null, capsule: null, popped: false, lid: 0, shade: k * .8,
        blister: { x: cx + mix(mix(.5, 1.66, k), .56, e) * S, y: cy + (mix(.1, .86, e) + b) * S, z: -.35, s: mix(1.62, 1.3, e) * S, rz: -.16 * k + Math.sin(live * .6) * .01, ry: -.25 + (1 - k) * -1 + Math.sin(live * .5) * .06, rx: -.05 } });
    }
  }


  /* ก้อนน้ำมันที่กลายเป็นกล่อง (shader) */
  if (!glOK) return;
  const on = t >= T.pool[0];
  cv.style.visibility = on ? '' : 'hidden';
  if (!on) return;
  const flowing = t < T.morph[1] + .5;
  const dpr = DPR(), w0 = Math.max(1, Math.round(W * dpr)), h0 = Math.max(1, Math.round(H * dpr));
  if ((cv.width !== w0 || cv.height !== h0) && !(keep && cv.width > 300)) { cv.width = w0; cv.height = h0; }
  // ฉากจบหยุดนิ่งแล้วค่อยวาดเต็มความละเอียด
  const [w, h] = part(cv, crisp && t >= END - .01 ? Math.max(scale, .95) : Math.min(1, 1.5 / dpr) * scale, (w, h) => gl.viewport(0, 0, w, h));

  const g = ramp(t, ...T.pool), m0 = ramp(t, ...T.morph), m = spring(m0);
  // ก้อนเริ่มจากปลายสายที่อวบขึ้นเรื่อยๆ ตามน้ำมันที่เทลงมา ไม่ใช่ลูกกลมที่โผล่มาเอง
  const tube = flow && flow.end(cy + .001), r0 = mix(tube ? tube[2] * .8 : .11, .62 * L.e0, 1 - (1 - io(g) * .35 - g * .65) ** 1.7);
  const hs = [1 * S, .714 * S, .1149 * S], rEnd = .012 * S, rad = m0 > 0 ? Math.max(rEnd, mix(r0, rEnd, m)) : r0;
  const leave = t - T.tail[1], sag = (-.16 * io(ramp(t, T.pool[0], T.pool[0] + .5)) * (1 - ramp(t, T.tail[1] - .15, T.tail[1] + .1)) + (leave > 0 ? .13 * Math.sin(leave * 7) * Math.exp(-leave * 2.6) : 0)) * (1 - io(ramp(t, T.morph[0], T.morph[0] + .7)));
  const top = flow && flow.end(cy + r0 + .42), pour1 = t < T.tail[1] && top, grip = 1 - io(ramp(t, T.tail[1] - .3, T.tail[1] + .3));
  // ปลายสายลงถึงก้อนแล้ว: เลิกจางขอบบน ให้ปลายแหลมยุบลงในก้อนเอง (เดิมขอบจางกินก้อนแหว่งไปแวบหนึ่ง)
  const ny = pour1 ? clamp(top[1], cy + r0 * .6, cy + r0 + .42) : cy + r0 * .6;
  const neck = grip > 0 && (top || !pour1) ? [pour1 ? top[0] : cx, ny, (pour1 ? top[2] : .02) * grip, Math.max(.001, .36 * io(ramp(ny, cy + r0 + .08, cy + r0 + .4)))] : [cx, cy + 1, 0, 0];
  put(cv, io(ramp(t, T.pool[0], T.pool[0] + .05)).toFixed(3));
  const fl = io(ramp(t, T.morph[0] + .5, T.morph[1]));
  const sway = settle * Math.sin(live * .7) * .05;
  const turn = mix(-1.15, 0, out(ramp(t, T.morph[0], T.morph[1] + .6)));       // หมุนเข้าที่ระหว่างแปลงร่าง
  gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uHalf, L.half); gl.uniform1f(U.uT, live);           // ผิวน้ำมันไหวต่อเนื่องแม้หยุดเลื่อน
  gl.uniform3f(U.uB, ...hs.map(v => Math.max(0, m * (v - rEnd))));
  gl.uniform1f(U.uRad, rad); gl.uniform1f(U.uWob, .11 * g * (1 - out(ramp(t, T.morph[0] + .2, T.morph[1] + .3))));
  gl.uniform1f(U.uS, S);
  gl.uniform1f(U.uPrint, ramp(t, ...T.print)); gl.uniform1f(U.uLight, 1);
  gl.uniform1f(U.uFlow, flowing ? 1 : 0); gl.uniform1f(U.uFloor, fl);
  gl.uniform3f(U.uC, cx, cy, 0);
  gl.uniform4f(U.uNeck, ...neck); gl.uniform1f(U.uSag, sag); gl.uniform1f(U.uGrip, grip);
  const R = Math.max((Math.hypot(...hs.map(v => Math.max(0, m * (v - rEnd)))) + Math.max(0, rad)) * (1 + 1.1 * Math.abs(sag)) + .16, neck[3] ? Math.hypot(neck[0] - cx, neck[1] - cy) + neck[2] + .05 : 0);
  gl.uniform4f(U.uBall, cx, cy, 0, R);
  if (!warming) {                                 // วาดเฉพาะกรอบรอบก้อนกับเงาบนพื้น การ์ดจอไม่ต้องคิดทั้งจอ
    const EYE = 9, near = EYE / (EYE - R), k = h / 2 / L.half, x = Math.max(R * near, fl > 0 ? 2.1 * S * EYE / (EYE - 1.15 * S) : 0) + Math.abs(cx) * (near - 1) + .05, up = cy + R * near + Math.abs(cy) * (near - 1) + .05;
    const down = Math.min(cy - R * near - Math.abs(cy) * (near - 1), fl > 0 ? (cy - 1.02 * S) * (cy > 1.02 * S ? 1 : EYE / (EYE - 1.15 * S)) : 9) - .05, X = v => clamp(Math.round(w / 2 + v * k), 0, w), Y = v => clamp(Math.round(h / 2 + v * k), 0, h);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(X(cx - x), Y(down), X(cx + x) - X(cx - x), Y(up) - Y(down));
  }
  gl.uniformMatrix3fv(U.uRot, false, rot(turn + mix(.5, .42, mv) * m + yaw + sway, mix(.12, .08, mv) * m + pitch));
  gl.drawArrays(gl.TRIANGLES, 0, 3); if (!warming) gl.disable(gl.SCISSOR_TEST);
}

/* ---------- เดินเรื่อง ---------- */
const NEXT = [$('fwd').title, $('fwd').dataset.more]; let more = false;
const track = $('track'), root = document.scrollingElement, calm = matchMedia('(prefers-reduced-motion:reduce)');
let t = 0, playing = false, last = 0, raf = 0, slow = 0, late = false, fences = [], sent = 0, pos = 0, vel = 0, idle = 0, rested = false, bad = 0, half = false, beat = false;
const top0 = () => track.getBoundingClientRect().top + root.scrollTop - (parseFloat(getComputedStyle(stage).top) || 0);      // ฉากเริ่มค้างจอที่ระยะเลื่อนนี้ (หักหัวเว็บที่ค้างด้านบน)
let start = 0, held = false, dirty = false;           // dirty = เพิ่งวาดล่วงหน้าทับผ้าใบ เฟรมถัดไปต้องวาดคืน ห้ามข้าม
// แตะหรือเลื่อนก่อนเล่นรวดเดียวจนจบ ระหว่างเล่นหน้าไม่เลื่อน จบแล้วเลื่อนต่อได้ตามปกติ (ผู้ใช้ตั้งลดการเคลื่อนไหวไว้: ขึ้นภาพจบเลย)
// จำความละเอียดที่เครื่องนี้วาดทันไว้ใช้ครั้งหน้า เริ่มสูงกว่าที่จำไว้เล็กน้อย เผื่อครั้งก่อนเครื่องแค่ยุ่ง
const FITS = 'bo-opening-fit', remember = () => { try { localStorage.setItem(FITS, scale.toFixed(2)); } catch { /* โหมดส่วนตัว */ } };
function frame(now) {
  raf = requestAnimationFrame(frame);
  // ให้การ์ดจอมีงานค้างได้ไม่เกิน 3 เฟรม: เบราว์เซอร์แจ้งว่าวาดเสร็จช้ากว่าจริง 1-2 เฟรม ถ้าให้ค้างแค่ 2 เครื่องที่วาดทันก็โดนข้ามเฟรมจนเดินไม่สม่ำเสมอ
  while (fences.length && fences[0][0].clientWaitSync(fences[0][1], 0, 0) !== fences[0][0].TIMEOUT_EXPIRED) { const [g, f] = fences.shift(); g.deleteSync(f); }
  if (fences.length > 2 && !dirty) { late = true; return; }
  if (!playing && !vel) half = false; else if (half && !dirty && (beat = !beat)) return;             // เครื่องวาดไม่ทันทุกเฟรม: วาดเฟรมเว้นเฟรมให้เท่ากันตลอด ดีกว่าวาดบ้างข้ามบ้าง
  dirty = false;
  if (sent && !lite) {
    const gap = now - sent;
    // ลดความละเอียดสุดแล้วยังต่ำกว่าราว 11 เฟรมต่อวินาทีต่อเนื่อง = เครื่องไม่ไหว สลับเป็นโหมดเบา
    if (Q !== 'high' && scale <= .42 && gap > 90) { if (++bad > 40) return toLite('เฟรมตก'); } else bad = Math.max(0, bad - 2);
    slow = late && gap > 20 ? slow + 1 : Math.max(0, slow - .1);
    // วาดไม่ทันจอติดกันราวหนึ่งในสี่วินาที ลดความละเอียดทันที (ไม่ต้องจองผ้าใบใหม่ จึงไม่สะดุด) ไม่ปล่อยให้เฟรมเดินไม่สม่ำเสมอค้างไว้ทั้งฉาก
    if (slow > 6) {                                 // ช่วงกล่องลดที่ sharp ช่วงน้ำมันลดที่ scale · ยังเตรียมช่วงถัดไปอยู่ เครื่องช้าเพราะงานเตรียม ไม่ลดจนเบลอ
      const low = upto >= END ? .4 : .65, box = t < T.hand[0]; slow = 0;
      if (box && sharp > .7) sharp = Math.max(.7, sharp * .88); else if (!box && scale > low) { scale = Math.max(low, scale * .85); if (t > T.blIn[0]) sharp = Math.max(.7, sharp * .92); remember(); } else if (playing || vel) half = true;
    }
  }
  late = false;
  // กำลังเล่นเอง: หน้าไม่ขยับ · เครื่องหน่วงจนเบราว์เซอร์เลื่อนหน้าไปเองก่อนถามเรา (ล้อ นิ้ว คีย์บอร์ด) ดึงกลับ · กดลิงก์ไปหัวข้ออื่นไม่ถูกดึง
  if (firstLock()) { pinned = true; if (root.scrollTop !== start) root.scrollTop = start; }
  else if (movie()) { pinned = atTop() || pinned && now - pushed < 900; if (pinned && root.scrollTop !== start) root.scrollTop = start; } else pinned = false;
  if (root.scrollTop > start + track.offsetHeight) { last = now; return; }        // เลื่อนพ้นฉากแล้ว ไม่ต้องวาด
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  const reeled = clip && lite && reel(dt);
  if (playing && !reeled) {
    if (aim !== null) {                                                                           // เลื่อนเอง: วิ่งไปหยุดที่ฉากที่เลือก เดินหน้าหรือย้อนก็ได้
      go += (1 - go) * (1 - Math.exp(-5 * dt)); const d = aim - pos, step = dt * (d > 0 ? 4.4 : 5.8) * rate(pos) * go; pos = Math.abs(d) <= step ? aim : pos + Math.sign(d) * step;
      yaw = (yaw - Math.round(yaw / 6.2832) * 6.2832) * Math.exp(-9 * dt); pitch *= Math.exp(-9 * dt); vy = 0;
    } else if (hurry) pos += dt * 32; else { pace += ((lite || upto >= END ? 1 : clamp((upto - pos) / 2.6, .1, 1)) - pace) * (1 - Math.exp(-4 * dt)); pos += dt * SPEED * pace * rate(pos); }                                          // hurry = กดข้าม: กรอผ่านแบบเร็วให้เห็นต่อเนื่อง ไม่ตัดภาพ
    pos = Math.min(pos, END); if (!lite && upto < END) pos = Math.min(pos, upto + .02);      // ชิ้นถัดไปยังไม่พร้อม: หยุดรอ ไม่กระโดดข้าม
    if (pos >= END && t > END - .04 && !(aim < END && aim !== null)) {      // ภาพถึงฉากจบจริงแล้วจึงปลดล็อกการเลื่อน
      playing = false; auto = 3; aim = null; finishIntro(); if (!lite) try { localStorage.removeItem(SLOW); } catch { /* โหมดส่วนตัว */ } }
    else if (pos === aim && Math.abs(t - pos) < .02) { playing = false; auto = 2; aim = null; arrived = now; $('next').classList.remove('wait'); }
  }
  let goal = pos; if (reeled) { t = pos; vel = 0; }
  if (lite && ready && !locked && goal <= upto && t <= upto) to3D();                             // 3D พร้อมเมื่อไรสลับทันที แม้กำลังเลื่อนอยู่
  if (!lite && upto < END) {                                                                    // เลยช่วงที่ 3D พร้อม: ต่อด้วยภาพนิ่งไปก่อน รอที่ขอบจนภาพนิ่งโหลดเสร็จ
    // รอนานผิดปกติเท่านั้นจึงโหลดภาพนิ่ง ปกติภาพนิ่งจะแย่งเน็ตกับ 3D ช่วงถัดไป
    const next = stall > 5 && pic(FLIP.findIndex(v => v > upto + .5));
    if (goal > upto - .05) { stall += t > upto - .3 ? dt : 0; if (stall > 6 && next?.ok) toStill(); else goal = upto; } else stall = 0;
  }
  const gap = goal - t, far = Math.abs(gap), cap = hurry ? 99 : aim !== null ? 6 : (lite ? 4 : SPEED * 1.08) + Math.max(0, far - 2.5) * .45;
  vel += (clamp(gap * 3.75, -cap, cap) - vel) * (1 - Math.exp(-15 * dt));                       // ออกตัวและหยุดแบบนุ่ม
  const dv = vel * dt; if (far < .002 || dv * gap > 0 && Math.abs(dv) >= far) { t = goal; vel = 0; } else t += dv;
  // ของที่ลอยเองค่อยๆ หยุดหลังผู้ใช้หยุดนิ่งราว 4 วินาที: ไม่กวนสายตาตอนอ่าน (WCAG 2.2.2) และไม่เปลืองแบต
  idle = playing || vel || drag || Math.abs(vy) > .05 ? 0 : idle + dt; live += dt * (1 - io(ramp(idle, 3.2, 4.6)));
  if (idle > 5 && !drag) { if (rested) return; rested = ready && upto >= END; } else rested = false;

  if (t < T.morph[1]) yaw = pitch = vy = 0;
  if (!drag) { yaw += vy * dt; vy *= Math.exp(-3 * dt); if (Math.abs(vy) < .05) { yaw += (Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI - yaw) * (1 - Math.exp(-1.1 * dt)); pitch *= Math.exp(-1.6 * dt); } }
  if (t < END - .02 && !hurry) ended = now;
  crisp = !playing && !vel;
  render(t);
  const g = !ready || lite ? null : cv.style.visibility !== 'hidden' ? gl : un && cu.style.visibility !== 'hidden' ? un.renderer.getContext() : null;
  sent = g ? now : 0; if (g) { fences.push([g, g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0)]); g.flush(); }
}
/* ---------- รอ Action ก่อนเล่นฉากเปิด ----------
   แสดงภาพแรกจนกว่าผู้ชมแตะ กดเริ่ม หรือเลื่อนลงครั้งแรก
   การเล่นรอบแรกล็อกการเลื่อนจนถึงภาพจบ (ปุ่มข้ามยังเป็นทางออกที่พาไปภาพจบ)
   0 = รอ Action/โหลด · 1 = กำลังเล่น · 2 = พักหลังจบรอบแรก · 3 = จบ */
let aim = null, arrived = 0, go = 1;                       // aim = จุดหยุดที่ผู้ใช้เลื่อนไป (null = เล่นเอง)
let auto = 0, asked = false, hurry = false, ended = 0, skipped = -1e9;      // ended = เวลาที่ภาพจบขึ้นครบ
let firstDone = false, askedAt = 0, queuedHash = '';
/** @type {number | ReturnType<typeof setTimeout>} */
let startPoll = 0;
/** @type {number | ReturnType<typeof setTimeout>} */
let lockTimer = 0;
function releaseIntro() {
  clearTimeout(lockTimer); lockTimer = 0;
  document.documentElement.classList.remove('opening-scroll-lock');
  pinned = false;
}
function finishIntro() {
  clearInterval(startPoll); startPoll = 0;
  document.documentElement.classList.add('opening-done'); dispatchEvent(new Event('opening:done'));      // แถบซื้อล่างจอขึ้นตั้งแต่ตอนนี้ (Base.astro)
  firstDone = true; stage.classList.remove('await-start'); $('next').classList.remove('wait'); releaseIntro();
  // An intentional in-page CTA is honored only after the opening has ended.
  if (queuedHash) { const hash = queuedHash; queuedHash = ''; requestAnimationFrame(() => { location.hash = hash; }); }
}
function lockIntro() {
  if (firstDone) return;
  pinned = true; document.documentElement.classList.add('opening-scroll-lock');
  clearTimeout(lockTimer);
  // Recover if media/3D cannot finish (never trap a shopper on a stalled page).
  lockTimer = setTimeout(() => {
    if (firstDone) return;
    // Do not ask unfinished 3D assets to render the final frame.
    if (clip) drop();
    if (!lite && !whole3()) toStill();
    t = pos = END; vel = 0; aim = null; playing = false; hurry = false; auto = 3; ended = performance.now();
    finishIntro(); render(END);
  }, 45000);
}
const firstLock = () => asked && !firstDone && auto < 3 && (atTop() || pinned);
const whole3 = () => locked || ready && upto >= END;
function show() {
  if (auto === 3) return;
  stage.classList.remove('await-start'); $('next').classList.remove('wait');
  if (lite && ready && t <= upto) to3D(); auto = 1; playing = true; aim = null; hurry = false; if (!vel) pace = .15;
}
function resume() {
  if (auto === 2 && firstDone) return show();
  if (auto !== 0 || asked) return;
  asked = true; askedAt = performance.now(); $('next').classList.add('wait');
  lockIntro(); clip?.fore?.prime?.(); awaitAction();
}
function awaitAction() {
  if (!asked || auto || startPoll) return;
  startPoll = setInterval(() => {
    if (auto) { clearInterval(startPoll); startPoll = 0; return; }
    const s = (performance.now() - askedAt) / 1000;
    if (clip && !clip.on && s < 6) { if (clip.ready(s)) clip.show(); else return; }
    const box = ready && (upto > T.near[0] || upto > T.lid[0] && s > 1.8);
    // Wait only after an actual action; retain the existing light-mode fallback if loading is slow.
    if (document.hidden || !(s > (clip?.on ? .15 : .25) && (whole3() || box && performance.now() > 1400) || s > 6)) return;
    clearInterval(startPoll); startPoll = 0; show();
  }, 50);
}
function skip() {
  if (performance.now() - skipped < 900) return;      // ดับเบิลคลิกปุ่มข้าม: ครั้งที่สองไม่นับ ไม่เลื่อนหน้าหนีไปเอง
  if (t >= END - .05) { document.querySelector('.opening-info,#after')?.scrollIntoView({ behavior: 'smooth' }); return; }
  skipped = performance.now(); if (!firstDone && !asked) resume();
  stage.classList.remove('await-start'); $('next').classList.remove('wait');
  if (lite && ready && t <= upto) to3D(); auto = 1; aim = null; hurry = playing = true;
}
$('skip').onclick = skip; $('next').onclick = resume; $('prev').onclick = () => step(-1); $('fwd').onclick = () => t >= END - .05 ? skip() : step(1);
for (const id of ['buy', 'price']) $(id).addEventListener('click', e => {
  if (firstDone || calm.matches || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const hash = $(id).getAttribute('href'); if (!hash?.startsWith('#')) return;
  e.preventDefault(); queuedHash = hash; resume();
});

/* ---------- เลื่อนดูทีละฉาก ----------
   ระหว่างเล่นเองรอบแรก เลื่อนไม่ได้ (กะพริบปุ่มข้ามให้รู้ว่าข้ามได้) · เล่นจบ พัก หรือกดปุ่มลูกศรแล้ว จึงเลื่อนได้
   เลื่อนลงหนึ่งครั้ง = ไปฉากถัดไป · เลื่อนขึ้นหนึ่งครั้ง = ย้อนฉากก่อนหน้า
   ฉากสุดท้ายแล้วเลื่อนลง = หน้าเว็บเลื่อนต่อตามปกติ (ค้างภาพจบไว้ REST ms แรงเลื่อนที่เหลือจะได้ไม่พาข้ามกล่องที่เพิ่งประกอบเสร็จ) */
const STOPS = [0, 4.12, 6.3, 8, 10.6, 13.15, END], REST = 900;
let stepped = 0, pinned = false, pushed = -1e9;           // pinned = หน้าถูกตรึงอยู่ที่ฉาก, pushed = ผู้ใช้พยายามเลื่อนล่าสุดเมื่อไร
const atTop = () => Math.abs(root.scrollTop - start) < 24;
const movie = () => auto === 1 && aim === null;                                                     // กำลังเล่นเองอยู่
// ก่อนรอบแรกจบ การเลื่อนครั้งแรกจะเริ่มฉาก ไม่เลื่อนหน้าออกจากฉาก
const holding = () => (atTop() || pinned) && (!firstDone || auto < 3 || !hurry && performance.now() - ended < REST);
/** @type {ReturnType<typeof setTimeout>} */
let nudge;
function hint() { clearTimeout(nudge); $('skip').classList.add('hey'); nudge = setTimeout(() => $('skip').classList.remove('hey'), 700); }
// เลื่อนอยู่ในตะกร้า เมนู หรือกล่องที่เลื่อนในตัวเอง ไม่ใช่เลื่อนฉาก
const inner = el => { for (; el instanceof Element && el !== document.body; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true; return !!document.querySelector('dialog:modal'); };
function step(dir) {
  if (auto === 0) { if (dir > 0) resume(); return; }
  if (!firstDone) { hint(); return; }
  const from = aim ?? t, to = dir > 0 ? STOPS.find(v => v > from + .4) : STOPS.findLast(v => v < from - .6);
  if (to === undefined) return;
  if (dir < 0 && clip?.on) clip.rewind();
  if (lite && ready && t <= upto) to3D();
  if (!playing && !vel) go = .1; pos = t; aim = to; hurry = false; auto = 1; playing = true; stepped = performance.now();
}
// หมุนหนึ่งครั้ง = หนึ่งฉาก: ทัชแพดส่งแรงเฉื่อยต่ออีกราวหนึ่งวินาทีหลังยกนิ้ว ไม่นับซ้ำ แต่ถ้าหมุนเมาส์ค้างไว้ก็ไปต่อทีละฉาก
let spin = 0, sum = 0, size = 0, used = false;
function wheel(e) {
  if (e.ctrlKey || !e.deltaY || atTop() && inner(e.target)) return;
  pushed = performance.now();
  if (!firstDone && (atTop() || pinned)) {
    if (auto === 0 && e.deltaY > 0) { if (e.cancelable) e.preventDefault(); resume(); return; }
   if (firstLock()) { if (e.cancelable) e.preventDefault(); hint(); return; }
  }
  if (e.deltaY > 0 && e.cancelable && holding()) e.preventDefault();                              // เรื่องยังไม่จบ หน้าเว็บไม่ไหลพ้นฉาก
  const now = performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? H : 1), big = Math.abs(d), fresh = now - spin > (big < size ? 450 : 180);      // แรงเฉื่อยเบาลงเรื่อยๆ จึงไม่นับเป็นการปัดครั้งใหม่แม้เครื่องหน่วง
  if (fresh || d * sum < 0) { sum = 0; used = false; }
  spin = now; sum += d; const steady = big >= Math.max(20, size); size = big;
  if (!atTop() && !pinned || d > 0 && auto === 3) { used = true; arrived = now; return; }                    // เลื่อนหน้าเว็บอยู่ ไม่ใช่เลื่อนฉาก
  if (used && !(aim === null && now - arrived > 700 && steady) || Math.abs(sum) < 24 || now - stepped < 500) return;
  used = true; sum = 0; if (movie()) hint(); else step(Math.sign(d));
}
if (!calm.matches) {
  addEventListener('wheel', wheel, { passive: false, capture: true });                             // capture: ต้องได้สิทธิ์ก่อนตัวเลื่อนช้าของเว็บ (src/lib/slow-wheel.ts)
  addEventListener('keydown', e => {
    if (/^( |Page|Arrow|End|Home)/.test(e.key)) pushed = performance.now();
    if (/** @type {any} */(e.target).closest?.('a,button,input,textarea,select,dialog,[role=dialog]') || inner(e.target)) return;
    const down = [' ', 'PageDown', 'ArrowDown', 'End'].includes(e.key);
    if (!firstDone && auto === 0 && atTop() && down) { e.preventDefault(); resume(); return; }
    if (firstLock() && (down || ['PageUp','ArrowUp','Home'].includes(e.key))) { e.preventDefault(); hint(); return; }
    if ((movie() || auto === 3) && holding() && down) { e.preventDefault(); hint(); }
  });
  let p0 = null;
  stage.addEventListener('touchstart', e => { p0 = e.touches.length > 1 || !atTop() ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, did: false }; }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (!p0 || e.touches.length > 1) { p0 = null; return; }
    const dx = e.touches[0].clientX - p0.x, dy = p0.y - e.touches[0].clientY;
    if (firstLock() && Math.abs(dy) >= Math.abs(dx)) { if (e.cancelable) e.preventDefault(); p0.did = true; return; }
    if (Math.abs(dx) > Math.abs(dy) || !(dy > 0 ? p0.did || holding() : t > .6)) return;           // ปัดข้างหมุนกล่อง · จบแล้วปัดขึ้น = เลื่อนหน้า · ฉากแรกปัดลง = ดึงเพื่อโหลดใหม่ตามปกติ
    pushed = performance.now(); if (e.cancelable) e.preventDefault();
    if (!p0.did && Math.abs(dy) > (auto === 0 ? 12 : 32) && !(dy > 0 && auto === 3)) { p0.did = true; if (movie()) hint(); else step(Math.sign(dy)); }
  }, { passive: false });
}
let press0 = null;
stage.addEventListener('pointerdown', e => { press0 = e.isPrimary && !/** @type {any} */(e.target).closest('a,button,input') ? [e.clientX, e.clientY, performance.now()] : null; });
stage.addEventListener('pointercancel', () => { press0 = null; });
stage.addEventListener('pointerup', e => {
  const p = press0; press0 = null; if (!p || calm.matches || !raf || auto === 3 || hurry) return;
  if (Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 10 || performance.now() - p[2] > 400) return;
  if (auto === 1 && !firstDone) { hint(); return; }
  if (auto === 1) { $('next').classList.remove('wait'); auto = 2; playing = false; aim = null; } else resume();
});
cv.onpointerdown = e => { if (t < T.morph[1]) return; drag = [e.clientX, e.clientY]; vy = 0; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e => {
  if (!drag) return;
  const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY];
  yaw -= dx * .009; vy = -dx * .35; pitch = clamp(pitch - dy * .006, -.7, .6);
};
cv.onpointerup = cv.onpointercancel = () => { drag = null; };

/* ---------- โหมดเบา ----------
   ภาพนิ่ง 13 ภาพที่ถ่ายจากฉาก 3D ค่อยๆ เปลี่ยนตามเรื่อง ปุ่มกด การเลื่อน และข้อความใช้ได้เหมือนเดิม ใช้แค่การจางภาพจึงลื่นแม้เครื่องช้า
   - ทุกเครื่องเริ่มที่โหมดนี้ กดได้ทันทีไม่ต้องรอ 3D โหลดเสร็จ พอ 3D พร้อมและผู้ใช้หยุดนิ่ง จึงสลับให้
   - ไม่ใช้จำนวนคอร์ตัดสิน เพราะ iPhone อาจรายงานน้อยกว่าจริง ใช้การจับเวลาวาดจริงแทน
   - อยู่โหมดนี้ตลอด (locked): เปิดประหยัดเน็ต, เน็ตช้า, แรมไม่เกิน 2 GB, ครั้งก่อนโหลดแล้วค้าง, วาด 3D ไม่ได้, วัดแล้วเครื่องไม่ไหว */
const FLIP = [0, 2.4, 4.1, 4.8, 6.2, 7.5, 8.9, 10.1, 11.3, 12.9, 13.7, 15.9, 17.2, END], pics = {};
const Q = /[?&]q=(high|low)\b/.exec(location.search)?.[1], FLAG = 'bo-opening-build', SLOW = 'bo-opening-slow2';      // SLOW = "ครั้ง,เวลา" ที่เครื่องนี้วาดไม่ทัน ครบ 2 ครั้งใน 1 วันจึงใช้แบบเบาทันที (ครั้งเดียวอาจแค่เปิดหลายแท็บหรืออัดจอ)
try { if (Q !== 'high') scale = clamp(+localStorage.getItem(FITS) * 1.1 || 1, .4, 1); } catch { /* โหมดส่วนตัว */ }
const strong = document.documentElement.dataset.qs === '1';                                          // เครื่องแรง (ดู qualityScript): ไม่จำว่าช้า ลอง 3D ใหม่ทุกครั้ง
const slowed = () => { try { const [k, at] = (localStorage.getItem(SLOW) || '').split(','); return Date.now() - +at < 864e5 ? +k : 0; } catch { return 0; } };
// เว็บตั้งระดับ low เพราะเบราว์เซอร์รายงาน 2g อย่างเดียว (4G สัญญาณอ่อนก็รายงานแบบนี้) ตัวเครื่องยังไหว จึงแสดง 3D ได้
function onlyNet() {
  const n = navigator, c = n.connection || {}; if (c.effectiveType !== '2g' || c.saveData || n.deviceMemory <= 2 || n.hardwareConcurrency <= 2) return false;
  try { return JSON.parse(localStorage.getItem('bo-q2') || 'null')?.q !== 'low'; } catch { return true; }
}
let tries = 0;                                    // โหลดค้างติดกันกี่ครั้ง สองครั้งขึ้นไปจึงใช้ภาพนิ่ง
function weak() {
  const n = navigator, c = n.connection || {}; let crashed = false;
  try { const [at, k] = (localStorage.getItem(FLAG) || '').split(',').map(Number); tries = at > 0 && Date.now() - at < 18e5 ? (k || 0) + 1 : 0; crashed = tries > 1; if (crashed) localStorage.removeItem(FLAG); } catch { /* โหมดส่วนตัว */ }
  if (calm.matches) return 'ลดการเคลื่อนไหว';
  if (Q) return Q === 'low' && 'q=low';
  // ทุกเครื่อง: เล่นวิดีโอที่อัดจากฉาก 3D เดียวกัน · 3D สดต้องเตรียมการ์ดจอหลายวินาทีและแทรกระหว่างเล่น จึงกระตุกแม้บนคอม · ดู 3D สดได้ที่ ?q=high
  // จอสัดส่วนที่วิดีโอไม่พอดี (fits) ยังใช้ 3D สด
  if (!c.saveData && fits()) return TOUCH ? 'มือถือ' : 'คอม';
  if (document.documentElement.dataset.q === 'low' && !onlyNet()) return 'เว็บตั้งระดับ low';
  if (c.saveData || c.effectiveType === 'slow-2g') return 'เน็ตช้าหรือประหยัดเน็ต';           // ไม่นับ 2g กับ 3g เพราะเบราว์เซอร์รายงานแบบนั้นบ่อยทั้งที่ใช้ 4G สัญญาณอ่อน
  if (n.deviceMemory <= 1) return 'เครื่องสเปกต่ำ';
  if (!strong && slowed() > 1) return 'สองครั้งก่อนวาดไม่ทัน';
  return crashed && 'ครั้งก่อนโหลดค้าง';
}
const flag = on => { try { on ? localStorage.setItem(FLAG, `${Date.now()},${tries}`) : localStorage.removeItem(FLAG); } catch { /* โหมดส่วนตัว */ } };
let locked = false, why = '';
// เปิดหน้าเว็บด้วย ?info เพื่อดูว่าเครื่องนี้ใช้โหมดไหน เพราะอะไร
function info() { if (!/[?&]info\b/.test(location.search)) return; const p = $('info') || stage.appendChild(Object.assign(document.createElement('p'), { id: 'info' })); p.style.cssText = 'position:absolute;left:8px;top:8px;margin:0;padding:6px 10px;background:#fff;color:#000;z-index:9;font-size:20px'; const g = gl?.getExtension('WEBGL_debug_renderer_info'); p.textContent = `${locked ? (clip?.on ? 'วิดีโอ: ' : 'ภาพนิ่ง: ') + why : upto >= END ? '3D ครบ' : ready ? '3D ช่วงแรก' : 'กำลังเตรียม 3D'} · ${ready3.toFixed(0)}ms · ${scale.toFixed(2)}/${sharp.toFixed(2)} · เริ่ม 3D ${(when / 1000).toFixed(1)}s ครบ ${(whole / 1000).toFixed(1)}s · ${g ? gl.getParameter(g.UNMASKED_RENDERER_WEBGL) : ''}`; }
function pic(i) {
  const k = (L.wide ? 'w' : 'p') + i; if (i < 1 || i >= FLIP.length) return null;
  if (!pics[k]) { const el = /** @type {any} */(new Image()); el.alt = ''; el.decoding = 'async'; el.src = still('l-' + k); if (k === 'p9' || k === 'p10') el.style.objectPosition = '50% 0'; else if (!L.wide && i > 10) el.style.objectPosition = '50% 25%'; pics[k] = el; $('still').append(el); el.decode().then(() => { el.ok = true; if (lite) render(t); }, () => {}); }
  return pics[k];
}
// เปลี่ยนภาพเมื่อเลยครึ่งทางไปจังหวะถัดไป โดยภาพใหม่จางขึ้นทับภาพเดิมช่วงสั้นๆ หยุดเลื่อนตรงไหนจึงเห็นภาพเดียวชัดๆ เสมอ ไม่ค้างเป็นภาพซ้อน
let cur = null, top = 1;
function flip(t) {
  let i = FLIP.findLastIndex((v, k) => t >= (k ? (FLIP[k - 1] + v) / 2 : -1));
  if (t > 0 || locked) for (let k = 0; k < (locked || playing ? 3 : 2); k++) pic(i + k);    // โหลดล่วงหน้าเฉพาะภาพถัดไป ประหยัดเน็ต
  while (i > 0 && !pic(i).ok) i--;                                                         // ภาพยังมาไม่ถึง ค้างภาพก่อนหน้าไว้ ไม่ขึ้นจอว่าง
  const el = pic(i), old = cur; if (el === old) return;
  cur = el;
  if (!el) { old.className = ''; return; }                                                 // กลับไปฉากแรก: จางภาพออก เห็นภาพพี่บินที่อยู่ข้างหลัง
  if (old) old.className = '';                                                             // ภาพเดิมจางออกพร้อมกัน ไม่เห็นซ้อนสองภาพ
  el.style.zIndex = ++top; void el.offsetWidth; el.className = 'on';
  setTimeout(() => { for (const o of Object.values(pics)) if (o !== cur) o.className = 'off'; }, 420);
}
function toStill() { stage.classList.remove('cut'); lite = true; stage.classList.add('lite'); gaps(); render(t); }
function to3D() { stage.classList.toggle('cut', Math.abs(vel) > .05); lite = false; bad = slow = 0; stage.classList.remove('lite'); gaps(); }
function toLite(reason) {
  if (locked) return; locked = true; why = reason;
  if (/^(เฟรมตก|วาดหนึ่งเฟรม)/.test(reason)) try { localStorage.setItem(SLOW, `${slowed() + 1},${Date.now()}`); } catch { /* โหมดส่วนตัว */ }
  info(); ready = false; fences = []; flag(false); sleep(); console.info('ฉากเปิดตัว: โหมดเบา', reason);
  lite = true; render(t); later(); film0();
  const swap = () => { stage.classList.add('lite'); gaps(); for (const g of [gl, un?.renderer.getContext()]) g?.getExtension('WEBGL_lose_context')?.loseContext(); un = flow = press = null; };
  const first = pic(FLIP.findLastIndex((v, k) => t >= (k ? (FLIP[k - 1] + v) / 2 : -1))); if (first && !first.ok) first.decode().then(swap, swap); else swap();       // รอภาพพร้อมก่อนค่อยสลับ จอไม่วูบ
}

/* ---------- วิดีโอ ----------
   เครื่องที่วาด 3D ไม่ไหวแต่เน็ตไม่ช้ามาก: เล่นวิดีโอที่อัดจากฉาก 3D (clip-p.mp4 จอตั้ง, clip-w.mp4 จอกว้าง ไม่มีตัวหนังสือ) แทนภาพนิ่ง
   ข้อความกับปุ่มเป็นของหน้าเว็บจริง เดินตามเวลาของวิดีโอ จึงคมและแปลภาษาได้ · โหลดไม่ทันหรือเบราว์เซอร์ไม่ให้เล่น กลับไปใช้ภาพนิ่ง
   แก้จังหวะ ท่า หรือพื้นหลังของฉากแล้วต้องอัดวิดีโอใหม่ */
const REEL = [0];                                 // เวลาในเรื่องของแต่ละเฟรม (60 เฟรมต่อวินาที) ออกตัวไวและหยุดนุ่ม
for (let v = 0, k = 1; v < END - .004; k++) { v = Math.min(END, v + SPEED * rate(v) / 60 * (.3 + .7 * io(ramp(k, 0, 14))) * Math.min(1, (END - v) / .8 + .06)); REEL.push(v); }
REEL.push(END);
const story = s => { const q = clamp(s * 60, 0, REEL.length - 1), i = Math.min(REEL.length - 2, Math.floor(q)); return mix(REEL[i], REEL[i + 1], q - i); };
const moment = v => { const i = REEL.findIndex(x => x >= v); return i < 1 ? 0 : (i - (REEL[i] - v) / (REEL[i] - REEL[i - 1])) / 60; };
var clip = null;
function fits() { const a = W / H; return L.wide ? a >= 1.5 && a <= 3 : a >= .4 && a <= .74; }      // จอสัดส่วนที่วิดีโอเต็มจอได้โดยไม่โดนตัดจนเสียภาพ
// ภาพแรกของฉากเป็นภาพนิ่งเฟรมแรกของวิดีโอ (#m0) · ไม่ได้ใช้วิดีโอ: โหลดภาพแยกชิ้น (พี่บิน ใบไม้) มาแทน แล้วจึงเอาภาพนิ่งออก
const OPEN = matchMedia('(max-aspect-ratio:66/100),(min-aspect-ratio:142/100)');
let split = false;
function pieces() {
  if (split) return; split = true; $('m1').alt = $('m0').alt; document.querySelectorAll('#stage source[data-off]').forEach(el => el.remove());
  $('m1').decode().catch(() => {}).then(() => stage.classList.remove('pre'));
}
let taped = false;                               // เบราว์เซอร์ไม่ให้ <video> เล่นเอง (iPhone โหมดประหยัดแบต): ถอดภาพเองจากไฟล์เดียวกัน ลื่นเท่ากัน (tape.js)
// หนึ่งไฟล์วิดีโอ: ปกติใช้ <video> · เบราว์เซอร์ไม่ให้เล่นเองใช้ tape.js · lost = เล่นไม่ได้, primed = พร้อมให้เลื่อนไปเฟรมที่ต้องการ
/** @returns {any} <video> หรือ canvas ที่สั่งเล่นได้เหมือนกัน */
function open(name, primed, lost) {
  const src = film(name), el = /** @type {any} */ (taped ? createTape(src) : Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', disablePictureInPicture: true, src })); el.setAttribute('muted', ''); el.setAttribute('playsinline', '');
  el.addEventListener('error', lost);
  // Preload is allowed, but neither a native video nor the tape may play before user intent.
  let priming = false;
  // เน็ตมือถือ: Chrome ไม่ยอมโหลดวิดีโอล่วงหน้า (ได้แค่ส่วนหัวไฟล์) จึงค้างกลางฉาก · ดึงทั้งไฟล์เองระหว่างรอการแตะ มาครบก่อนก็เล่นจากไฟล์นั้น
  const early = !taped && !asked && auto === 0 && /** @type {any} */(navigator).connection?.type === 'cellular' && new AbortController();
  if (early) {
    el.preload = 'none';
    fetch(src, { signal: early.signal }).then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(b => { if (priming || clip?.fore !== el) return; el.src = URL.createObjectURL(b); el.preload = 'auto'; }).catch(() => {});
  }
  /** @type {any} */(el).prime = () => {
    if (priming) return; priming = true; if (early) early.abort();
    el.play().then(primed, e => { if (e.name === 'NotAllowedError') lost(e); else primed(); });
  };
  if (asked || auto > 0) /** @type {any} */(el).prime();
  return el;
}
const shut = (el, lost) => { el.removeEventListener('error', lost); el.pause(); el.removeAttribute('src'); el.load(); el.remove(); };
const barred = e => e.name === 'NotAllowedError' && !taped && canTape();                          // โหมดประหยัดแบตไม่ให้เล่นเอง: ถอดภาพเองแทน (เบราว์เซอร์เก่าใช้ภาพนิ่ง)
/* เดินหน้าใช้ clip-p / clip-w ย้อนกลับใช้ clip-pr / clip-wr (เฟรมชุดเดียวกันเรียงกลับหลัง) เบราว์เซอร์เล่นวิดีโอถอยหลังเองไม่ได้
   สองไฟล์อยู่ที่เฟรมเดียวกันก่อนสลับเสมอ จึงมองไม่เห็นรอยต่อ */
const LAST = REEL.length - 1, spot = (c, el, v) => { const k = Math.round(moment(v) * 60); return (el === c.back ? LAST - k : k) / 60 + .003; }, seek = (c, el, v) => { el.currentTime = spot(c, el, v); };
const where = (c, el) => story(el === c.back ? LAST / 60 - el.currentTime : el.currentTime);
function film0() {
  const c = navigator.connection || {}, wide = L.wide;
  if (clip || calm.matches || c.saveData || c.effectiveType === 'slow-2g' && !Q || !fits()) return;
  const snap = Object.assign(document.createElement('canvas'), { width: wide ? 1920 : 720, height: wide ? 836 : 1328 }), name = 'clip-' + (wide ? 'w' : 'p');
  /** @type {any} */ const me = clip = { v: null, fore: null, back: null, snap, wide, on: false, jump: null, turn: null, wait: 0, end: null, ready: s => me.primed && (me.fore.readyState > 3 || me.fore.readyState > 2 && s > 2),
    // เริ่มใช้วิดีโอ: เลื่อนไปจังหวะเดียวกับที่ดูอยู่ก่อน แล้วจางขึ้นทับ
    show() { if (me.on) return; me.on = true; stage.classList.add('reel'); pos = t; seat(me.v, t); me.v.currentTime = moment(t); me.v.className = 'on'; setTimeout(() => { if (clip === me) stage.classList.remove('pre'); }, 400); if (cur) { cur.className = ''; cur = null; } info(); },
    // วิดีโอมาครบทั้งไฟล์แล้ว: เน็ตว่าง จึงเริ่มโหลดภาพจบและภาพของส่วนถัดไป (src/lib/ahead.ts) ไม่แย่งเน็ตกับวิดีโอที่กำลังเล่น
    full() { const el = me.fore, b = el.buffered; return b ? el.duration > 0 && b.length > 0 && b.end(b.length - 1) >= el.duration - .1 : el.readyState > 3; },
    // ภาพจบความละเอียดสูง (ฉากเดียวกัน กล่องใช้ลายพิมพ์จากโมเดล BETA OIL ใน Drive): วิดีโอกว้างแค่ 720 / 1920 จุด ตัวหนังสือบนกล่องจึงเบลอตอนหยุดนิ่ง · โหลดเมื่อวิดีโอมาครบ กดข้าม หรือวิดีโอสะดุด
    sharpen() { if (clip !== me || me.end || me.asked) return; me.asked = true; const el = Object.assign(new Image(), { alt: '', src: img(name.replace('clip', 'end') + '.webp') }); el.dataset.end = ''; el.decode().then(() => { if (clip !== me || me.end) return; seat(el, END); $('still').append(el); void el.offsetWidth; me.end = el; }, () => {}); },
    // ไฟล์ย้อนกลับ (0.8-1.4 MB): คอมโหลดหลังเล่นจบรอบแรก · มือถือโหลดเมื่อกดย้อนจริงเท่านั้น ไม่แย่งเน็ตกับภาพที่กำลังเลื่อนไปถึง
    rewind() {
      if (me.back) return; /** @type {any} */ const b = me.back = open(name + 'r', () => { if (me.v !== b) { b.pause(); seek(me, b, pos); } b.primed = true; }, me.noBack); $('still').insertBefore(b, snap);
    },
    noBack: () => { const b = me.back; if (!b) return; if (me.v === b) return drop(); me.back = null; shut(b, me.noBack); },
    lost: e => { if (clip !== me) return; drop(); if (e && barred(e)) { taped = true; film0(); } } };
  me.v = me.fore = open(name, () => { me.primed = true; if (!me.on) { me.v.pause(); me.v.currentTime = moment(t); } }, me.lost); $('still').append(me.v, snap);
}
// จอตั้งที่เตี้ยกว่าวิดีโอถูกตัดขอบบนล่าง: ช่วงพี่บินยึดขอบบน (หัวไม่ชนชื่อสินค้า) แล้วค่อยเลื่อนลงมาเกือบกลางตอนกล่องออกจากมือ
const seat = (el, v) => put(el, clip.wide ? '50% 50%' : `50% ${(32 * io(ramp(v, 1.2, 4))).toFixed(1)}%`, 'object-position');
function drop() { if (!clip) return; const { fore, back, snap, end, lost, noBack } = clip; clip = null; snap.remove(); end?.remove(); stage.classList.remove('hop', 'reel'); shut(fore, lost); if (back) shut(back, noBack); pos = t; info(); render(t); if (!taped && canTape()) setTimeout(() => clip || pieces(), 50); else pieces(); }
// กลับทิศ: ให้อีกไฟล์ไปอยู่เฟรมเดียวกันก่อน แล้วสลับ · คืน true = สลับแล้ว, false = รออยู่, null = ใช้ไม่ได้ (ไฟล์ยังไม่มา)
function turn(c, dt) {
  const old = c.v, el = old === c.back ? c.fore : c.back; if (!el || el === c.back && !el.primed) return null;
  if (!c.turn) { old.pause(); const k = Math.floor(old.currentTime * 60 + .01); pos = story((old === c.back ? LAST - k : k) / 60); c.turn = { s: 0 }; if (Math.abs(el.currentTime - spot(c, el, pos)) > .02) seek(c, el, pos); }
  if (el.seeking || el.readyState < 2) { if ((c.turn.s += dt) < 1.2) return false; c.turn = null; return null; }
  c.turn = null; seat(el, pos); el.style.zIndex = 9999; old.style.zIndex = 9998; el.className = 'on cut'; old.classList.add('cut'); c.v = el; c.wait = 0;
  setTimeout(() => { if (c.v !== old) old.className = ''; }, 150); return true;
}
// หนึ่งเฟรมของโหมดวิดีโอ: คืน true = วิดีโอเป็นคนเดินเรื่อง
function reel(dt) {
  const c = clip;
  if (c.wide !== L.wide) { drop(); film0(); return false; }                                        // หมุนจอ: ใช้ภาพนิ่งไปก่อนจนวิดีโอของสัดส่วนใหม่พร้อม
  if (!c.asked && (c.full() || hurry || c.wait > .8)) { if (c.full()) dispatchEvent(new Event('opening:buffered')); c.sharpen(); }
  c.end?.classList.toggle('on', (c.jump ? !!c.jump.go : !playing) && pos >= END);                                  // เรื่องหยุดที่ภาพจบ: ภาพคมขึ้นทับเฟรมสุดท้าย เล่นต่อเมื่อไรก็จางออก
  if (!c.on) { if (auto === 0 || !c.ready(9)) return false; c.show(); }                              // วิดีโอมาทีหลัง: สลับกลางเรื่องได้
  const j = c.jump, stop = hurry ? END : aim ?? END;
  if (j) {                                                                                       // กดข้าม (หรือไฟล์ย้อนกลับยังไม่มา): ค้างภาพเดิมไว้ข้างบนจนภาพใหม่พร้อม แล้วจางภาพกับข้อความเข้าหากันพร้อมกัน จอจึงไม่ว่าง
    j.s += dt;
    if (!j.go) {
      if (j.s < .05 || (c.v.seeking || c.v.readyState < 2) && !(c.end && j.b >= END) && j.s < 5) return true;      // เน็ตช้า: วิดีโอช่วงท้ายยังมาไม่ถึง ใช้ภาพจบได้เลย ปุ่มข้ามจึงตอบทันที
      j.go = true; j.s = 0; pos = j.b; seat(c.v, pos); stage.classList.add('hop'); c.snap.className = '';
    }
    if (j.s < .4) return true;
    c.jump = null; stage.classList.remove('hop'); if (stop !== j.b) return true;
  }
  if (!playing) { if (!c.v.paused) c.v.pause(); return true; }
  const far = Math.abs(stop - pos), to = stop < pos ? -1 : 1; let leap = hurry && far > .02;
  if (!leap && far > .02 && to !== (c.v === c.back ? -1 : 1)) { const ok = turn(c, dt); if (ok === false) return true; if (ok === null) leap = true; }
  const v = c.v;
  if (leap) {
    c.turn = null; v.pause(); if (v.readyState > 1) { c.snap.getContext('2d').drawImage(v, 0, 0, c.snap.width, c.snap.height); seat(c.snap, pos); c.snap.className = 'on'; }
    seek(c, v, stop); c.jump = { b: stop, s: 0 }; return true;
  }
  if (far > .02) {
    const speed = aim === null ? 1 : far < .35 ? .8 : far > 7 ? 2.4 : far > 3.6 ? 1.8 : 1.4;         // เลื่อนรวดหลายฉาก: วิ่งเร็วขึ้น แล้วผ่อนก่อนหยุด
    if (v.playbackRate !== speed) v.playbackRate = speed;
    if (v.paused && !v.ended && !c.ask) { c.ask = true; v.play().then(() => { c.ask = false; }, e => { c.ask = false; if (e.name !== 'AbortError') c.lost(e); }); }
    const was = pos, now = where(c, v); pos = to > 0 ? v.ended ? END : Math.max(pos, now) : v.ended ? 0 : Math.min(pos, now); seat(v, pos);
    c.wait = Math.abs(pos - was) > 1e-4 ? 0 : c.wait + dt; if (c.wait > 2.5 && aim === null && !firstDone) hurry = true;      // วิดีโอค้างรอเน็ต: ไปภาพจบเลย ลูกค้าไม่ติดอยู่กับภาพนิ่ง
    if (c.wait > 6) { drop(); return false; }   // เน็ตสะดุดนาน: ต่อด้วยภาพนิ่ง
  }
  if ((stop - pos) * to <= .02) {
    pos = stop; v.pause(); playing = false; hurry = false; aim = null; if (stop < END) { auto = 2; arrived = performance.now(); $('next').classList.remove('wait'); } else { auto = 3; finishIntro(); if (!TOUCH) setTimeout(() => { if (clip === c) c.rewind(); }, 500); }
    const rest = v === c.back ? c.fore : c.back; if (rest && (rest !== c.back || rest.primed)) seek(c, rest, stop);          // เตรียมอีกทิศไว้ที่เฟรมเดียวกัน กลับทิศได้ทันที
  }
  return true;
}
for (const c of [cv, cu]) c.addEventListener('webglcontextlost', e => { e.preventDefault(); toLite('การ์ดจอหลุด'); });
addEventListener('pagehide', () => { flag(false); releaseIntro(); });
addEventListener('pageshow', () => { if (asked && !firstDone && atTop()) lockIntro(); });

const ro = new ResizeObserver(() => { start = top0(); idle = 0; layout(); render(t); }); ro.observe(stage);
addEventListener('load', () => { start = top0(); });
// โหลดโค้ดไม่ได้: ลองซ้ำหนึ่งครั้ง
const code = f => f().catch(() => new Promise(r => setTimeout(r, 900)).then(f));
// เว็บอัปเดตระหว่างที่หน้านี้เปิดค้าง ไฟล์ชุดเก่าจึงหายไป: โหลดหน้าใหม่ให้หนึ่งครั้ง เฉพาะตอนที่ผู้ใช้ยังไม่ได้แตะหรือเลื่อน (นอกนั้นใช้ภาพนิ่งต่อ ไม่ขัดจังหวะ)
async function renew() {
  const r = await fetch(import.meta.url, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
  if (r?.status !== 404 || scrollY > 40 || t > 0 || navigator.userActivation?.hasBeenActive) return;
  try { if (Date.now() - (+sessionStorage.renewed || 0) < 6e5) return; sessionStorage.renewed = Date.now(); } catch { return; }
  location.reload();
}
async function build() {
  // ดึงทุกไฟล์พร้อมกัน แต่เตรียมการ์ดจอทีละช่วง: ช่วงแกะกล่องเสร็จก่อนก็ใช้ได้เลย ไม่ต้องรอทั้งเรื่อง
  /** @type {(v?: unknown) => void} */ let open; const first = new Promise(r => { open = r; });
  let got; const mine = new Promise(r => { got = r; });                                            // ไฟล์ของช่วงแกะกล่องมาครบก่อน ค่อยโหลดไฟล์ของช่วงถัดไป (สำคัญกับเน็ตช้า)
  wake(); const early = Object.fromEntries(BOX.map(n => { const p = grab(pick(n)); p.catch(() => {}); return [n, p]; }));
  let last; const late = new Promise(r => { last = r; });                                          // ไฟล์ของฉากจบ
  const u = code(() => import('./unbox.js')).then(m => m.createUnbox(cu, got, early, late)), f = mine.then(() => code(() => import('./flow.js'))).then(m => m.createFlow());
  const p = mine.then(() => code(() => import('./press.js'))).then(m => m.createPress(f.then(x => x.rope))), g = setup(mine, late, first), all = Promise.all([f, p]);
  all.then(last, last); late.then(later); g.catch(() => {}); all.catch(() => {});                              // ข้อผิดพลาดไปจัดการตอน await ด้านล่าง
  const rest = async () => { const end = performance.now() + (lite ? 0 : auto === 1 ? 24 : 1200); do await new Promise(r => setTimeout(r, 4)); while (!locked && performance.now() < end && (playing || Math.abs(vel) > .01)); await quiet(); return !locked; };       // รอจังหวะผู้ใช้หยุดเลื่อน แต่รอไม่นาน ไม่อย่างนั้นคนที่เลื่อนต่อเนื่องจะไม่ได้เห็น 3D
  // tiny: วาดล่วงหน้าแค่มุมจอ 2 จุด การ์ดจอเตรียม shader ครบเหมือนวาดเต็มแต่แทบไม่กินเวลา ใช้ตอนเรื่องกำลังเล่นอยู่
  let tiny = false;
  const clip = on => { const r = un.renderer; r.setScissorTest(on); if (on) r.setScissor(0, 0, 2, 2); if (on) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 2, 2); } else gl.disable(gl.SCISSOR_TEST); };
  const draw = v => { warming = true; if (tiny) clip(true); try { render(v); } finally { warming = false; if (tiny) clip(false); } };
  const back = () => { if (!lite && playing) dirty = true; else if (!lite) { if (!keep) unKey = ''; render(t); } };                                    // วาดช่วงที่กำลังดูทับคืนก่อนขึ้นจอ
  // วัดความแรงของเครื่อง: ไม่ไหวแน่ = อยู่โหมดเบา ไหวบ้าง = ลดความละเอียดตั้งแต่ต้น ไม่ต้องปรับกลางทางให้สะดุด
  // จับเวลาด้วย fence: ถามการ์ดจอเป็นระยะว่าวาดเสร็จหรือยัง หน้าเว็บจึงไม่ค้างระหว่างรอ (readPixels ทำให้ค้างจนกว่าการ์ดจอจะว่าง)
  let js = 0;                                       // เวลาที่ซีพียูใช้สั่งวาดหนึ่งเฟรม
  const paint = async (v, n = 1) => {
    const a = performance.now(); for (let k = 0; k < n; k++) draw(v); js = (performance.now() - a) / n;
    const g = cv.style.visibility !== 'hidden' ? gl : un.renderer.getContext(); back(); await done(g); return performance.now() - a;
  };
  // เวลาของการ์ดจอล้วนๆ: วาด 3 เฟรมลบด้วยวาดเฟรมเดียว เวลารอคิวและเวลาซีพียูจึงหักกันไป (ไม่อย่างนั้นเครื่องที่ซีพียูยุ่งจะโดนลดความคมทั้งที่การ์ดจอไหว)
  const cost = async v => {
    await paint(v); let ms = 1e9;
    for (let k = 0; k < (auto === 1 ? 1 : 2) && ms > 16 && !locked; k++) { const one = await paint(v), three = await paint(v, 3); ms = Math.min(ms, Math.max(0, (three - one) / 2 - js)); }
    return ms;
  };
  // ลดความละเอียดทีละขั้นจนวาดทัน ใช้ภาพนิ่งเฉพาะเครื่องที่ลดสุดแล้วยังวาดไม่ไหวจริงๆ
  const again = async (v, ms) => { if (ms <= 100 || Q === 'high') return ms; await new Promise(r => setTimeout(r, 1500)); return locked ? ms : cost(v); };      // ช้าเกินเกณฑ์: พักแล้ววัดซ้ำก่อนตัดสิน
  let c = 99;                                       // เวลาวาดช่วงกล่องหนึ่งเฟรม (ms)
  // วัดครั้งเดียวแล้วคำนวณความละเอียดที่วาดทันเลย ไม่วัดวนซ้ำ (เรื่องกำลังเล่นอยู่) ถ้ายังหนักไป frame() ลดให้อีกระหว่างเล่น
  const fit = async v => {
    if (!await rest()) return false;
    if (c < 5 || playing) return warm([v]);                                                       // การ์ดจอแรงพอ หรือเรื่องกำลังเล่นอยู่: ไม่วัด ให้ frame() ปรับเองตามจริง
    let ms = await again(v, await cost(v)); if (locked) return false;
    if (ms > 20 && scale > .4) { const k = Math.max(.4 / scale, clamp(Math.sqrt(16 / ms), .4, .9)); scale *= k; ms *= k * k; }
    ready3 = Math.max(ready3, ms); if (ms > 100 && Q !== 'high') { toLite(`วาดหนึ่งเฟรมใช้ ${Math.round(ms)} ms`); return false; }
    return true;
  };
  const warm = async list => { for (const v of list) { if (!await rest()) return false; keep = true; tiny = playing; try { await paint(v); } finally { keep = tiny = false; } } return rest(); };

  un = await u; if (locked) return; un.size(W, H, L.half, DPR()); await new Promise(r => setTimeout(r));      // จองผ้าใบแยกจากการวาดครั้งแรก
  if (!await rest()) return;
  // กล่องพร้อมก่อนก็ขึ้น 3D เลย ส่วนอื่นตามมาทีละชิ้น · เครื่องที่วาดกล่องช้าอยู่ภาพนิ่งต่อจนวัดความแรงเสร็จ
  await paint(1); let quick = await paint(1) < 40;
  const live3 = v => { if (locked || !quick) return; upto = v; if (!ready) { ready = true; when = performance.now(); } info(); };
  live3(T.lid[0] - .05);
  if (!await rest()) return;
  c = await cost(T.rise[0] - .1); if (c > 16) { sharp = clamp(Math.sqrt(16 / c), .6, 1); c = await again(T.rise[0] - .1, await cost(T.rise[0] - .1)); if (locked) return; }
  if (c > 16) scale = Math.min(scale, clamp(Math.sqrt(16 / c) * 1.2, .5, 1));                                       // เดาความละเอียดช่วงน้ำมันจากช่วงกล่องไว้ก่อน
  if (c > 100 && Q !== 'high') return toLite(`วาดหนึ่งเฟรมใช้ ${Math.round(c)} ms`);
  quick = c < 60 || Q === 'high';                                                       // เครื่องช้า: อยู่ภาพนิ่งต่อจนวัดครบทั้งเรื่อง
  live3(T.rise[0] - .03);
  await un.prepare(1); if (locked) return;                                                          // ซอง แผงยา และเม็ด
  if (!await warm([T.turn[0], T.tear[1], T.pop[0] - .2, T.near[0] + .4])) return;
  live3(T.hand[0] - .02);

  [flow, press] = await all; if (locked) return;
  flow.scene.add(press.group);
  for (const x of [...Object.values(flow.tex), ...press.textures]) { if (!await rest()) return; un.renderer.initTexture(x); await un.settle(); }
  for (const s of [flow.scene, press.merge.scene]) { if (locked) return; await un.prime(s); }
  if (locked) return;
  if (!await rest()) return; layoutPour();
  if (!await warm([T.hand[1] - .1, TB + .2])) return;
  if (ready) { upto = T.pan[0]; info(); }                                                         // พร้อมช่วงไหน เล่นต่อถึงช่วงนั้นได้เลย
  if (!await fit(TB + 1.4) || !await warm([T.head[1] - .5])) return;
  if (ready) { upto = T.pool[0] - .05; info(); }
  open();                                                                                           // ก้อนน้ำมันใช้ท้ายเรื่อง เตรียมหลังสุด ไม่แย่งการ์ดจอกับช่วงบีบเม็ด
  await un.prepare(2); await g; if (locked) return; glOK = true;
  if (!await fit(T.pool[1] + .2)) return;
  // วาดล่วงหน้าทุกช่วง ให้การ์ดจอเตรียม shader ครบ จะได้ไม่สะดุดตอนเลื่อนถึง
  if (!await warm([T.pan2[1] - .3, T.morph[1], END])) return;
  flag(false); upto = END; ready = true; whole = performance.now(); info(); sleep();
}
var ready3 = 0;                                   // เวลาวาดเฟรมที่หนักสุด (ms)
// ภาพที่ใช้ช่วงหลัง โหลดหลังภาพแรกขึ้นแล้ว ไม่แย่งเน็ตกัน
const later = () => {
  document.querySelectorAll('#stage img[data-src]').forEach((/** @type {any} */ el) => { el.src = el.dataset.src; el.removeAttribute('data-src'); });
  BEANS.forEach(({ el, f }) => { if (!el.src) { el.src = still(f); $('beans').append(el); } });              // เม็ดลอยมีเฉพาะฉากจบ จึงโหลดหลังไฟล์ 3D
};
await new Promise(r => setTimeout(r));                       // แบ่งงานตอนเปิดหน้าเป็นสองก้อน
start = top0(); layout(); stage.classList.add('lite');
why = weak() || ''; locked = !!why; info(); if (locked) film0(); if (!clip || !OPEN.matches) pieces(); if (calm.matches || locked && !clip) later();
const openingRoot = stage.closest('[data-opening]');
if (openingRoot) openingRoot.dataset.openingReady = '1';
if (calm.matches) { track.classList.add('still'); $('cue').hidden = true; t = pos = END; auto = 3; finishIntro(); layout(); render(END); }
else {
  render(t); const run = () => { raf = requestAnimationFrame(n => { last = n; sent = 0; frame(n); }); }; run();
  // บอกหน้าเว็บว่าเรื่องหยุดเล่นแล้ว: งานจัดวางส่วนใต้จอรออันนี้ ไม่แทรกระหว่างเล่น (src/lib/lay-later.ts)
  const tell = setInterval(() => { if (auto > 1 && !playing) { clearInterval(tell); dispatchEvent(new Event('opening:rest')); } }, 200);
  // เลื่อนพ้นฉากแล้วหยุดลูปทั้งหมด ส่วนอื่นของหน้าได้ใช้เครื่องเต็มที่ · เผื่อระยะไว้เล็กน้อย กลับมาถึงฉากก็วาดต่อทันที
  let seen = true; new IntersectionObserver(es => { const on = es.at(-1).isIntersecting; away.on = !on; if (on === seen || held) return; seen = on; cancelAnimationFrame(raf); if (on) run(); }, { rootMargin: '25% 0px' }).observe(track);
  addEventListener('scroll', () => { away.at = performance.now(); }, { passive: true });
  // Honor an action captured while this module was still loading.
  if (openingRoot?.dataset.openingIntent === '1' && atTop()) resume();
  else if (!asked) releaseIntro();
  if (openingRoot) delete openingRoot.dataset.openingIntent;
  $(split ? 'm1' : 'm0').decode().catch(() => {}).then(awaitAction);
  // รอภาพแรกขึ้นก่อน แล้วค่อยเริ่มโหลด 3D
  if (!locked) for (const f of [() => import('./unbox.js')]) f().catch(() => {});      // ดึงโค้ด 3D ไว้ก่อน
  if (!locked) $('m1').decode().catch(() => {}).then(() => { flag(true); return build(); }).catch(e => { toLite(e.message); renew(); });
}
// ใช้ตรวจภาพทีละจังหวะ: มีเฉพาะตอน npm run dev หรือ PUBLIC_LAB=1 npm run build ไม่ขึ้นเว็บจริง
if (import.meta.env.DEV || import.meta.env.PUBLIC_LAB) /** @type {any} */(window).scene = { reel: REEL, frame: v => { t = REEL[Math.min(v, REEL.length - 1)]; live = v / 60; render(t); }, pose: v => unbox(v), rate, seek: v => { t = v; live = v; render(v); }, hold: (q = 1) => { held = true; cancelAnimationFrame(raf); fences = []; scale = q; sharp = 1; if (ready) to3D(); }, get scale() { return scale; }, get t() { return t; }, get ready() { return upto >= END || locked; }, get upto() { return locked ? -1 : upto; }, get mode() { return (lite ? clip?.on ? 'video ' : 'lite ' : '3d ') + why + ' ' + ready3.toFixed(0) + 'ms'; } };
