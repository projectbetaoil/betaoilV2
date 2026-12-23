// @ts-nocheck
// ฉากเปิดตัว Beta Oil เรื่องเดียวต่อกัน: พี่บินถือกล่อง > เปิดกล่อง > ฉีกซอง > ดึงแผง > แกะเม็ด > มือบีบเม็ด > น้ำมันไหลเป็นเกลียว 3 ไขมันดี > แตกกระจาย > รวมเป็นกล่อง
// unbox.js = กล่อง ซอง แผง · press.js = มือบีบเม็ด · flow.js = เกลียวน้ำมันกับส่วนผสม · oil.js = เนื้อน้ำมัน · ไฟล์นี้ = จังหวะ และก้อนน้ำมันที่กลายเป็นกล่อง (shader)
// พิกัด: หน่วยโลก ระนาบ z=0 ตรงกับจอ ทุกส่วนใช้พิกัดเดียวกัน จึงส่งต่อกันได้พอดี
import { img } from './assets.js';
import { LIGHT, PILL, BURST, NOZZLE, GRAVITY, BOX, grab, bitmap, wake, rest as sleep, away, quiet } from './base.js';
import { TALL } from './coil.js';
const still = n => img(`${n}.webp`);
const $ = id => document.getElementById(id);
const END = 22.2;                  // ความยาวฉาก (วินาที) เดินตามการเลื่อน: เลื่อนสุดราง = จบฉาก
const PER_SEC = 44;                // ระยะเลื่อนต่อ 1 วินาทีของฉาก (% ของความสูงจอ) มาก = ต้องเลื่อนนานขึ้น
const MAX_SPEED = 2.1;            // ฉากวิ่งเร็วสุดกี่เท่าของเวลาจริง แม้เลื่อนเมาส์แรง (ถ้าเลื่อนนำไปไกล จะเร่งตามเองไม่ให้รอนาน)
const HOLD = 60;                   // ระยะเลื่อนท้ายราง ให้ภาพจบค้างไว้ก่อนไปส่วนถัดไป
/* ---------- จังหวะของฉาก แก้ตัวเลขตรงนี้ได้เลย (วินาที) ---------- */
const T = {
  boxOut: [.3, 1.95],              // กล่องลอยออกจากมือพี่บิน
  man1:   [.9, 1.75],             // ภาพพี่บินจางลง
  lid:    [2.2, 2.95],             // เปิดฝา
  rise:   [2.8, 3.75],             // ซองลอยขึ้นจากกล่อง
  boxOff: [3.45, 4.25],            // กล่องเลื่อนลงพ้นจอ
  turn:   [3.6, 4.5],              // ซองหมุนตั้งตรง
  tear:   [4.7, 5.35, 5.95],       // เริ่มฉีก, ขาด, แถบปลิวพ้นไป
  up:     [5.5, 6.45],             // แผงเลื่อนขึ้นจากซอง
  pouchOff: [6.15, 6.9],           // ซองเลื่อนลง
  center: [6.25, 7.0],             // แผงเข้ากลางจอ
  pop:    [7.2, 8.3],              // เม็ดหลุดจากแผง ลอยไปที่ปลายนิ้วพี่บิน
  blOff:  [7.6, 8.3],              // แผงเลื่อนออก
  man2:   [7.5, 8.2, 8.95, 9.55],  // พี่บินใกล้ๆ กลางจอ: เข้า, เต็ม, เริ่มออก, หาย
  near:   [8.95, 9.8],             // เม็ดลอยเข้าหากล้อง
  hand:   [9.15, 9.95],            // มือพี่บินเข้ามาจับเม็ด
  press:  [9.98, 13.5],            // บีบเม็ดจนน้ำมันพุ่ง
  pan:    [13.2, 15.2],           // กล้องไหลลงตามน้ำมัน
  head:   [14.45, 16.35, 17],     // น้ำมันไหลเป็นเกลียว: หัวสายถึงต้นเกลียว, สุดเกลียว, ถึงก้อน
  tail:   [16.7, 17.72],            // ปลายสายไหลตามลงมา
  title:  [14.9, 15.6, 16.7, 17.05],// ข้อความ 3 ไขมันดี
  label:  [15.4, 15.85, 16.25],      // ป้าย: คาโนลา รำข้าว มะกอก
  pan2:   [16.8, 17.8],           // กล้องไหลลงต่อ
  pool:   [17.05, 17.8],           // น้ำมันรวมเป็นก้อน
  crash:  17.8,                    // น้ำมันแตกกระจาย
  morph:  [18.68, 19.8],           // ก้อนกลายเป็นทรงกล่อง
  print:  [19, 20.1],            // ลายกล่องขึ้นจากล่างขึ้นบน
  cream:  [13.4, 14.9],            // พื้นหลังเปลี่ยนเป็นครีม
  tan:    [18.7, 20],            // พื้นหลังฉากจบ
  bubble: [18.7, 18.85, 19],     // ลูกแก้ว: รวงข้าว คาโนลา มะกอก
  blIn:   [19.3, 20.3],            // แผงยาเลื่อนออกมาข้างกล่อง
  move:   [20.4, 21.4],            // ย่อเข้ากลางจอ เว้นที่ให้ชื่อด้านบนกับปุ่มด้านล่าง
  copy:   20.9,                    // ข้อความขึ้น
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const io = x => x * x * (3 - 2 * x);
const out = x => 1 - (1 - x) ** 3;
const inOut = x => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
const mix = (a, b, k) => a + (b - a) * k;
const spring = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-5.5 * x) * Math.cos(9.5 * x) * (1 - x);

/* ---------- shader ---------- */
const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;
const FS = `#version 300 es
precision highp float;
uniform vec4 uBall;uniform vec2 uRes;uniform float uHalf,uT,uRad,uWob,uPrint,uLight,uS,uFlow,uFloor;
uniform vec3 uB,uC,uCap,uCapR;uniform float uCapA,uGel;uniform int uNd;uniform vec4 uD[18];uniform mat3 uRot;
uniform sampler2D tF,tK,tG,tL,tR,tU,tB;
out vec4 o;
const float EYE=9.;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float rbox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
// เม็ดซอฟต์เจล: ทรงรี บีบแล้วแบน
float capsule(vec3 p){
  vec3 q=p-uCap;float c=cos(uCapA),s=sin(uCapA);q.xy=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);
  float a=length(q/uCapR),b=length(q/(uCapR*uCapR));return a*(a-1.)/max(b,1e-4)*.8;
}
float map(vec3 p){
  vec3 q=uRot*(p-uC);
  float d=uRad<0.?50.:rbox(q,uB,uRad);
  if(uFlow>.5){
    d+=uWob*sin(3.6*q.x+uT*2.6)*sin(3.9*q.y-uT*2.1)*sin(3.3*q.z+uT*1.7);
    for(int i=0;i<uNd;i++)if(uD[i].w>.004)d=smin(d,length(p-uD[i].xyz)-uD[i].w,.14);
    if(uGel>0.)d=smin(d,capsule(p),.10);
  }
  return d;
}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);
  return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}
${LIGHT}
vec3 oil(vec3 p,vec3 rd,vec3 n){
  float F=.04+.96*pow(1.-max(dot(n,-rd),0.),5.);
  vec3 r=refract(rd,n,1./1.45);float t=.03;
  for(int i=0;i<12;i++){float d=-map(p+r*t);if(d<.004)break;t+=max(d*1.25,.012);}
  vec3 x=p+r*t,m=-nrm(x,.012);
  if(uFlow>.5)m=normalize(m+.16*vec3(sin(x.y*5.+x.x*3.+uT*1.9),sin(x.x*4.-x.y*3.-uT*1.5),0.));   // กระแสน้ำมันวนข้างใน
  vec3 e=refract(r,m,1.45);
  if(dot(e,e)<.01)e=reflect(r,m);
  vec3 tint=vec3(.99,.70,.10);
  vec3 ab=exp(-(1.-tint)*mix(vec3(1.9+t*3.4),vec3(1.2+t*2.2),uLight));
  vec3 c=env(e)*ab*1.35+tint*tint*.20*(1.-exp(-t*3.));
  return mix(c,env(reflect(rd,n)),clamp(F,0.,1.));
}
vec4 face(vec3 q,vec3 n,float px){              // ลายพิมพ์จริงของกล่อง
  vec3 h=vec3(1.,.714,.1149)*uS,k=q/h*.5,a=abs(n);float g=0.;vec3 c;
  float L=log2(max(1.,px*1654./(2.*uS)));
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
  if(al>0.){
    vec3 p=ro+rd*bt,n=nrm(p,mix(.0035,.006,uFlow));
    float pr=0.,edge=0.;
    if(uPrint>0.){vec3 q=uRot*(p-uC);
      float y=q.y/(1.43*uS)+.5+.05*sin(q.x*5.+uT*3.)+.03*sin(q.x*11.-uT*4.);
      float k=uPrint*1.3-.15-y;pr=smoothstep(-.015,.015,k);edge=exp(-abs(k)*26.)*step(uPrint,.999);}
    vec3 c=vec3(0);
    if(pr<1.){
      float gm=uGel>0.?uGel*smoothstep(.09,.01,capsule(p)):0.;
      if(gm<1.)c+=oil(p,rd,n)*(1.-pr)*(1.-gm);
      if(gm>0.)c+=gelcap(rd,n)*gm;
    }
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
const TOUCH = matchMedia('(pointer:coarse)').matches, SMALL = TOUCH && Math.min(screen.width, screen.height) < 700, DPR = () => Math.min(devicePixelRatio || 1, TOUCH ? 1.6 : 2, Math.max(1, Math.sqrt(3.2e6 / (W * H))));      // จอใหญ่ละเอียดสูง: คุมจำนวนจุดรวม ไม่ให้การ์ดจอในคอมทั่วไปวาดไม่ทัน
const NAMES = ['tF', 'tK', 'tG', 'tL', 'tR', 'tU', 'tB'];
const done = async g => { const f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); do await new Promise(r => setTimeout(r)); while (!locked && !g.isContextLost() && g.clientWaitSync(f, 0, 0) === g.TIMEOUT_EXPIRED); g.deleteSync(f); };      // รอการ์ดจอโดยหน้าเว็บไม่ค้าง
async function setup(files, after) {
  await new Promise(r => setTimeout(r));
  gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');      // เปิดตั้งแต่ต้น: ถ้ารอจนการ์ดจอมีงานค้าง หน้าเว็บจะค้างรอ
  await files;
  const bmps = await Promise.all(TEX.map(async n => {
    const r = await grab(img(`${n}.webp`));
    return bitmap(await r.blob());
  }));
  await after;                                                     // โหลดภาพรอไว้ก่อน ส่วนงานหนักของการ์ดจอให้ช่วงแกะกล่องได้ใช้ก่อน
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(), v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
  gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
  const px = gl.getExtension('KHR_parallel_shader_compile');       // รอคอมไพล์โดยไม่ค้างหน้าเว็บ
  if (px) while (!gl.getProgramParameter(pr, px.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 16));
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(f) || gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['uBall', 'uRes', 'uHalf', 'uT', 'uRad', 'uWob', 'uPrint', 'uLight', 'uS', 'uFlow', 'uFloor', 'uB', 'uC', 'uD', 'uRot', 'uCap', 'uCapR', 'uCapA', 'uGel', 'uNd']) U[n] = gl.getUniformLocation(pr, n);
  for (const [i, b] of bmps.entries()) {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(pr, NAMES[i]), i); b.close(); await done(gl);
  }
}

/* ---------- การจัดวาง ---------- */
const BUB = [$('b0'), $('b1'), $('b2')], LAB = [...$('list').children];
// ภาพพี่บินเป็นภาพถ่ายต้นฉบับ ทำแค่ย่อขยายและขยับทั้งภาพ ไม่แตะใบหน้า
const PH = 4651 / 3184;
const HELD = [.5305, .3835, .1975];              // กล่องในภาพ: กึ่งกลาง x, y และความกว้าง (สัดส่วนของภาพ)
const FACE = .542;                               // กึ่งกลางใบหน้าในภาพ
let W = 0, H = 0, L = null;
// จุดหยุดของแต่ละช่วง (วินาที) แตะที่ฉากหรือที่ป้าย "เลื่อนลง" หนึ่งครั้ง = เดินไปจุดถัดไป
const CH = [0, 4.55, 7.1, 9.95, 13.2, 16.6, END];
/* หัวเรื่องตัวใหญ่หลังสินค้า: [เริ่มขึ้น, เริ่มหาย] ข้อความอยู่ใน HTML (.hd) */
const ACTS = [[-1, 1.5], [3.7, 5.5], [6.4, 7.7], [9.3, 11.3], [T.copy, 99]], HD = [...document.querySelectorAll('.hd')];
/* ซอฟต์เจลลอยอยู่หลังฉาก: ใกล้ = ใหญ่ ชัด เลื่อนเร็ว */
const rnd = i => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); };
const BEANS = Array.from({ length: 10 }, (_, i) => {
  const d = rnd(i + 3), [f, k] = d < .3 ? ['gel-b2', 598 / 380] : d < .55 ? ['gel-b1', 452 / 380] : ['gel', 1], el = new Image();
  el.src = still(f); el.alt = ''; el.className = 'bean'; el.decoding = 'async'; $('beans').append(el);
  return { el, d, k, x: (i % 2 ? .03 : .76) + rnd(i + 20) * .16, y: (i + rnd(i)) / 10, r: rnd(i + 9) * 360 };
});
function layout() {
  W = stage.clientWidth; H = stage.clientHeight;
  const asp = W / H, wide = asp > 1.28, half = wide ? 2.2 : Math.max(2.2, 1.55 / asp), hw = half * asp;
  document.documentElement.classList.toggle('tall', !wide);
  const k = Math.min(1, hw / 1.55);
  // man = [กึ่งกลาง x, ขอบบน y, กว้าง]
  const held = m => [m[0] + (HELD[0] - .5) * m[2], m[1] - HELD[1] * m[2] * PH, HELD[2] * m[2] / 2];
  const w1 = wide ? 3.35 : 3.05 * k, man1 = [-(HELD[0] - .5) * w1, wide ? 1.98 : Math.min(half * .22 + 1.5 * k, half - (H * .03 + 38 + W * .185) * 2 * half / H), w1];
  const w2 = wide ? 9 * half / 2.2 : 7.2 * k, man2 = [-(FACE - .5) * w2, wide ? half * .9 : half * .66, w2];
  // มือ: เม็ดอยู่ที่ (px,py) ของจอ ขอบขวาของภาพต้องพ้นขอบจอเสมอ
  const px = wide ? .6 : .5, py = wide ? .44 : .42, sc = Math.max(W * (1 - px) / 224 * 1.06, H * .6 / 480);      // sc = จุดจอต่อพิกเซลของภาพมือ (224 = ระยะจากกลางเม็ดถึงขอบขวาของภาพ)
  // เกลียว: พอดีจอ, D = ระยะที่กล้องไหลลงแต่ละช่วง
  const pu = H / 2 / half, bot = H - 200, u = wide ? Math.min(.00318 * half / 2.2, 2 * hw * .95 / 850) : Math.min(2 * hw * .86, 5) / 820, top = 62 + 2.15 * clamp(W * .1, 38, 66) + 50 * u * pu, sy0 = wide ? -.02 : (H / 2 - (top + bot) / 2) / pu, D = wide ? 2 * half + 1.2 : 1.14 * half, D2 = wide ? D : 1.3 * half + .75;
  // ฉากจบ: กล่องกลาง ลูกแก้วสามลูก แผงยา ตามภาพหน้าเว็บ
  const e0 = Math.min(1.12, hw / 2.35), e1 = wide ? Math.min(e0, .84 * half / 2.2) : Math.min(hw / 1.22, half * .55 - .5);
  L = { half, hw, wide, D2, coil: wide ? undefined : TALL(clamp(((bot - top) / pu / u - 90) / 2.25, 195, 340)), man1, man2, b0: held(man1), fx: px, fy: py, sc, u, sy0, D, e0, e1, c0: [0, wide ? .1 : half * .3], c1: [0, wide ? -.3 : half * .0],
    face: [0, wide ? -1.55 * half / 2.2 : man2[1] - 3.35 * k, .26], pouchH: Math.min(3.05, hw * 1.95) };
  L.px = H / 2 / half; unKey = ''; gaps();
}
// ช่องว่างกลางหัวเรื่องเท่าขนาดสินค้าที่เห็นจริง (โหมดเบาใช้ภาพนิ่ง 1440x900 ขยายเต็มฉาก จึงใหญ่กว่า)
function gaps() { stage.style.setProperty('--u', `${L.px}px`); stage.style.setProperty('--v', `${lite ? Math.max(W / 1440, H / 900) * 450 / 2.2 : L.px}px`); }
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
/* ช่วงแกะกล่อง */
const blisterPose = t => {
  const S = L.pouchH * .86, u = inOut(ramp(t, ...T.up)), c = inOut(ramp(t, ...T.center)), o = ramp(t, ...T.blOff) ** 2;
  const pop = Math.sin(Math.PI * ramp(t, T.pop[0] - .12, T.pop[0] + .2));
  return { x: mix(0, L.wide ? 1.2 : 0, 0) + o * (L.hw + 1.6), y: pouchY(t) - .06 * L.pouchH + u * L.pouchH * .62 * (1 - c) + mix(0, -pouchY(t) + .06 * L.pouchH, c),
    z: mix(-.16, 0, c) - pop * .12, s: mix(S, S * 1.08, c), ry: -.12 + .34 * Math.sin(ramp(t, 6.3, 7.3) * Math.PI) - o * .7, rx: -.05 - pop * .08, rz: .02 - o * .25 };
};
const pouchY = t => mix(0, -.24 * L.pouchH, inOut(ramp(t, T.up[0] - .3, T.up[1]))) - ramp(t, ...T.pouchOff) ** 2 * (L.half + L.pouchH * .8);
function unbox(t) {
  const f = inOut(ramp(t, ...T.boxOut)), S = Math.min(1, L.hw / 1.24), off = ramp(t, ...T.boxOff) ** 2;
  const rest = mix(L.b0[1], -.62 * S, f), by = rest - off * (L.half + 1.2);
  const r = inOut(ramp(t, ...T.rise)), tn = inOut(ramp(t, ...T.turn)), ps = mix(1.84 * S, L.pouchH, tn);
  const box = t < T.boxOff[1] && { x: L.b0[0] * (1 - f), y: by, z: 0, s: mix(L.b0[2], S, f), ry: Math.sin(f * Math.PI) * -.55 + .22 * f, rx: .3 * f };
  const pouch = t > T.lid[0] && t < T.pouchOff[1] && {
    // ซองเลื่อนออกตามแนวเอียงของกล่อง (เอียงเข้าหากล้อง .3) จึงอยู่หน้าฝาที่พับไปข้างหลังเสมอ ไม่ทะลุฝา
    x: 0, y: mix(rest + .02 + r * 1.36 * S, pouchY(t), tn), z: mix((.02 + r * 1.36 * S) * Math.tan(.3 * f), .1, inOut(ramp(t, 4, 4.55))), s: ps,
    rz: mix(Math.PI / 2, 0, tn), ry: mix(.0, .1, tn) + Math.sin(tn * Math.PI) * .45, rx: mix(.3, 0, tn) };
  if (pouch && tn < 1) { const a = .22 * (1 - tn); pouch.ry += a; }
  const bl = t > T.tear[0] && t < T.blOff[1] && blisterPose(t);
  const fl = f * (1 - ramp(t, 7.12, 7.3)), up = Math.sin(live * 1.1) * .022 * fl;                 // ลอยเบาๆ ตลอด หยุดก่อนเม็ดหลุด ให้เม็ดออกตรงช่อง
  for (const o of [box, pouch, bl]) if (o) { o.y += up; o.ry += Math.sin(live * .8) * .05 * fl; }
  const [a, b, c] = T.tear;
  return { box, pouch, blister: bl, lid: inOut(ramp(t, ...T.lid)), tear: io(ramp(t, a, b)) + ramp(t, b, c), popped: t >= T.pop[0],
    shade: ramp(t, T.boxOut[0], T.boxOut[1]) * (1 - ramp(t, 8, 8.4)) };
}
/* เม็ด: จากแผง > ลอยมาหน้าพี่บิน > เข้าหากล้อง ให้พอดีกับเม็ดในมือ */
const wx = x => (x - W / 2) / L.px, wy = y => (H / 2 - y) / L.px;
function capsulePose(t) {
  const b = un ? un.capAt(blisterPose(T.pop[0])) : [.3, .8, .1], r0 = (un ? un.capR.x : .096) * blisterPose(T.pop[0]).s;
  const a = inOut(ramp(t, ...T.pop)), n = inOut(ramp(t, ...T.near)), arc = Math.sin(a * Math.PI), F = L.face;
  const X = wx(L.px0), Y = wy(L.py0), long = PILL.long * L.sc / L.px, thick = PILL.thick * L.sc / L.px, z = b[2] * (1 - a) + arc * .8, R = mix(r0, F[2], a) + arc * .1;
  return { p: [mix(mix(b[0], F[0], a), X, n), mix(mix(b[1], F[1], a) + arc * .2, Y, n) + .02 * Math.sin(live * 1.6) * a * (1 - n), z],
    r: [mix(R, long, n), mix(R * .6, thick, n), mix(R * .62, thick, n)], a: mix(arc * 2.2 + .5 * a, Math.PI / 2, n) };
}
/* มือบีบเม็ด > น้ำมันพุ่ง > สายเดียวกันไหลเป็นเกลียว > แยกสามสายถักลงมารวมเป็นก้อน */
const TB = mix(T.press[0], T.press[1], BURST);                 // วินาทีที่น้ำมันพุ่ง
const layoutPour = () => { L.px0 = W * L.fx; L.py0 = H * L.fy; pour(T.press[0]); };      // คำนวณแนวสายน้ำมันไว้ก่อน
function pour(t) {
  const tall = !L.wide, p0 = tall ? .3 * io(ramp(t, T.pan[0] - 1.3, T.pan[0])) : 0, p1 = p0 + (1 - (tall ? .3 : 0)) * io(ramp(t, ...T.pan)), p2 = inOut(ramp(t, ...T.pan2)), u = L.u, h = L.sc / L.px, X = wx(L.px0), Y = wy(L.py0), lift = L.half * .16, rise = io(ramp(t, TB, TB + 1.6)) * lift, c = h / u;
  // กล้องเลื่อนเฉียงตามสายน้ำมัน: แนวที่น้ำมันตกจากนิ้วกลายเป็นหัวเกลียวพอดี จึงเป็นสายเดียวตลอด
  const shift = (886 - 520) * u - (X + (NOZZLE[0] - 38) * h);
  // พิกัดของสาย: หน่วยเดียวกับภาพเกลียว จุดเริ่ม = รอยแตกของเม็ด โค้งพ้นปลายนิ้วแล้วตกตรง
  const toPx = (x, y) => [x / u + 520, 690 - y / u], at = (x, y, w) => [...toPx(X + shift + (NOZZLE[0] + x) * h, Y + lift + (NOZZLE[1] + y) * h + L.D - L.sy0), w * c];
  const a1 = at(-38, -130, 10), y0 = a1[1], top = L.coil?.[0] ?? [886, 118, 33], mid = f => [886 + (tall ? Math.min(20, (top[1] - y0) * .035) * Math.sin(f * Math.PI * 1.5) : 0), mix(y0, top[1], f), mix(a1[2], top[2], f * f)], end = toPx(L.c0[0], L.c0[1] - L.D2 - L.sy0), last = L.coil?.at(-1);
  flow.build([at(4, 1, 6), at(-6, 0, 9.5), at(-17, -5, 12), at(-27, -18, 12.5), at(-34, -42, 12), at(-37.4, -80, 11), a1, mid(.4), mid(.75)], tall ? [[mix(last[0], end[0], .5) - 40, mix(last[1], end[1], .3), 33], [end[0] - 34, mix(last[1], end[1], .55), 32], [end[0] + 12, mix(last[1], end[1], .8), 31], [end[0], end[1], 31]] : [[660, 1285, 32], [630, 1345, 31], [mix(630, end[0], .75), mix(1345, end[1], .22), 31], [end[0] - 26, mix(1345, end[1], .50), 31], [end[0] + 8, mix(1345, end[1], .78), 30], [end[0], end[1], 30]], L.coil);
  const [a, b, len] = flow.span, [h1, h2, h3] = T.head;
  // หัวสายตกตามแรงโน้มถ่วงจนพ้นจอ แล้วกล้องค่อยไหลตามลงไปทันกันที่หัวเกลียว
  const e = Math.max(0, t - TB - .5), below = (H - L.py0) / L.sc + 90, fell = Math.min((14 * e + .5 * GRAVITY * e * e) * c, below * c) / len;
  // จอตั้ง: น้ำมันม้วนเป็นห่วงอยู่ใต้นิ้วตั้งแต่ก่อนกล้องไหลลง จึงไม่มีจังหวะที่จอเห็นแค่เส้นตรง
  const s0 = TB + .35, s1 = T.pan[0] - .75, full = mix(a, b, .62);
  const head = tall && t < h2 ? (t < s1 ? a * ramp(t, s0, s1) ** 1.6 : t < T.pan[0] ? mix(a, full, 1 - (1 - ramp(t, s1, T.pan[0])) ** 1.6) : mix(full, b, io(ramp(t, T.pan[0], h2 - .6)))) : t < h1 ? mix(Math.min(fell, a), a, io(ramp(t, T.pan[0], h1))) : t < h2 ? mix(a, b, ramp(t, h1, h2)) : mix(b, 1, ramp(t, h2, h3) ** 1.2);
  flow.pose({ u, x: -(1 - p1) * shift, y: L.sy0 - (1 - p1) * L.D + p2 * L.D2 + (rise - lift) * (1 - p1), head, tail: ramp(t, ...T.tail) ** 1.4, spin: t * 1.2, turn: (.12 + .05 * Math.sin(live * .6) + p2 * .5) * io(ramp(t, T.pan[1], T.pan[1] + 1.4)), out: ramp(t, T.pan2[0] - .1, T.pan2[1]), live, flow: t * .16 + live * .05 });
  press.pose({ show: t < T.pan[1], x: X + p1 * shift, y: Y + rise + p1 * L.D + (tall ? io(ramp(p1, .7, 1)) * L.half * .9 : 0), u: h, q: ramp(t, ...T.press), t, tb: TB, into: out(ramp(t, ...T.hand)), off: wx(W) - X + .3, pill: capsulePose(t), live });
}

// เขียน style เฉพาะตอนค่าเปลี่ยน เบราว์เซอร์จะได้ไม่ต้องคำนวณหน้าใหม่ทุกเฟรม
const BG = [document.querySelector('.cream'), document.querySelector('.tan')], seen = new Map();
function put(el, v, p = 'opacity') { const k = seen.get(el) || seen.set(el, {}).get(el); if (k[p] !== v) { k[p] = v; el.style.setProperty(p, v); } }
let lite = true;                                  // true = แสดงภาพนิ่งแทน 3D
let keep = false;                                 // วาดล่วงหน้าเพื่อเตรียม shader อย่างเดียว: ใช้ผ้าใบขนาดเดิม (เปลี่ยนขนาดผ้าใบแต่ละครั้งหน้าเว็บค้างหลายสิบ ms)
let warming = false;                              // กำลังวาดล่วงหน้าอยู่หลังภาพนิ่ง ห้ามแตะข้อความและภาพบนหน้า
function render(t) {
  const mv = inOut(ramp(t, ...T.move)), cx = mix(L.c0[0], L.c1[0], mv), S = mix(L.e0, L.e1, mv), cream = io(ramp(t, ...T.cream)), tan = io(ramp(t, ...T.tan));
  const settle = ramp(t, T.morph[1], T.morph[1] + .8);
  const cy = mix(L.c0[1], L.c1[1], mv) + Math.sin(live * 1.2) * .012 * settle - (1 - inOut(ramp(t, ...T.pan2))) * L.D2 * (t < T.pan2[1] ? 1 : 0);
  L.px0 = W * L.fx; L.py0 = H * L.fy;
  if (!warming) {
  put(BG[0], cream.toFixed(3)); put(BG[1], tan.toFixed(3));

  /* ภาพพี่บิน */
  const m1 = lite ? (cur ? .98 : t > T.man1[1] && upto ? 1 : 0) : ramp(t, ...T.man1), m2i = ramp(t, T.man2[0], T.man2[1]), m2o = ramp(t, T.man2[2], T.man2[3]);
  photo($('m1'), L.man1, 1 - io(m1), 1 + .05 * io(m1));
  photo($('m2'), L.man2, io(m2i) * (1 - io(m2o)), 1 + .03 * ramp(t, T.man2[0], T.man2[3]) + .12 * m2o ** 2);

  /* ลูกแก้วส่วนผสม: ผุดจากก้อนน้ำมันออกไปล้อมกล่อง */
  // จอตั้ง: ตอนจบขยายกล่องให้เด่น แล้วเรียงส่วนผสมไว้บนกับล่างแทนด้านข้าง
  const E = L.wide ? 0 : mv, big = Math.max(L.e0, L.e1), at = [[-1.42, .72, 1.34], [-1.3, -.86, .9], [1.22, -.9, 1.3]], up = [[-.66, .98, .98], [-.66, -1.0, .74], [.62, -.98, 1.02]];
  at.map((a, i) => a.map((v, j) => mix(v, up[i][j], E))).forEach(([x, y, d], i) => {
    const r = ramp(t, T.bubble[i], T.bubble[i] + 1.1), k = out(r), el = BUB[i], w = d * S * L.px, f = .02 * Math.sin(live * .9 + i * 2.1) * settle;
    el.style.visibility = r > 0 ? '' : 'hidden'; if (r <= 0) return;
    put(el, `${1.34 * big * L.px}px`, 'width'); el.style.opacity = Math.min(1, r * 4);
    el.style.transform = `translate(${sx(cx + x * S * k)}px,${sy(cy + y * S * k + Math.sin(k * Math.PI) * .25 + f)}px) translate(-50%,-50%) scale(${Math.max(.01, spring(r) * S * d / big / 1.34)}) rotate(${(1 - k) * 40 + Math.sin(live * .7 + i) * 1.5}deg)`;
  });

  /* ข้อความช่วงเกลียว */
  const ti = out(ramp(t, T.title[0], T.title[1])), to = io(ramp(t, T.title[2], T.title[3]));
  $('fat').style.opacity = ti * (1 - to); $('fat').style.visibility = ti > 0 && to < 1 ? '' : 'hidden';
  $('fat').style.setProperty('--y', `${(1 - ti) * 26 - to * 60}px`);
  $('list').style.visibility = t > T.label[0] && to < 1 ? '' : 'hidden'; $('list').style.setProperty('--y', `${-to * 60}px`); $('list').style.setProperty('--a', ramp(t, T.label[0], T.label[0] + .4) * (1 - to));
  LAB.forEach((el, i) => put(el, (out(ramp(t, T.label[i], T.label[i] + .6)) * (1 - to)).toFixed(3), '--k'));

  $('copy').classList.toggle('off', t < T.copy);
  [...$('copy').children].forEach((el, i) => put(el, out(ramp(t, T.copy + i * .14, T.copy + .7 + i * .14)).toFixed(3), '--o'));
  HD.forEach((el, i) => { const [a, b] = ACTS[i], o = io(ramp(t, a, a + .55)) * (1 - io(ramp(t, b, b + .5))); put(el, o.toFixed(3)); put(el, o > 0 ? 'visible' : 'hidden', 'visibility'); put(el, `0 ${((1 - o) * 60).toFixed(1)}px`, 'translate'); });
  const float = Math.max(1 - ramp(t, 8.6, 9.4), ramp(t, T.move[0], T.move[1]));
  put($('beans'), float.toFixed(3)); put($('beans'), float > 0 ? 'visible' : 'hidden', 'visibility');
  if (float > 0) BEANS.forEach(({ el, d, k, x, y, r }, i) => {
    const w = (L.wide ? .03 + d * d * .055 : .06 + d * d * .1) * W * k, p = t / END * 1.2;
    const yy = (((y - p * (.5 + d * 1.6) - live * .012 * (1 + d)) % 1.3) + 1.3) % 1.3 - .15;
    put(el, `${w.toFixed(1)}px`, 'width'); el.style.transform = `translate(${x * W}px,${yy * H}px) rotate(${r + p * 260 * (i % 2 ? 1 : -1) + Math.sin(live * .5 + i) * 6}deg)`;
  });
  const sk = $('skip').classList, over = t >= END - .05; sk.toggle('on', auto === 1 && t < END - .5 || over && !vel); sk.toggle('more', over);
  $('cue').classList.toggle('on', !playing && Math.abs(vel) < .05 && t < T.morph[0]);
  cv.classList.toggle('grab', t >= T.morph[1]);
  if (lite) flip(t);
  }
  if (lite && !warming) return;

  /* แกะกล่อง เกลียวน้ำมัน และแผงยาตอนจบ (three.js) */
  const ub = un && t > T.boxOut[0] && t < T.blOff[1], sp = un && flow && press && t > T.hand[0] && t < T.tail[1], fin = un && t > T.blIn[0];
  cu.style.visibility = ub || sp || fin ? '' : 'hidden';
  if (un) {                                       // เปลี่ยนความละเอียดเฉพาะตอนผ้าใบซ่อนอยู่ระหว่างช่วง จึงไม่สะดุดให้เห็น
    const oil = t > T.blOff[1] && t < T.tail[1], d = DPR() * (oil ? Math.max(scale, .5) : sharp), key = [W, H, d].join();
    if (key !== unKey && !(keep && unKey)) { un.size(W, H, L.half, d); un.renderer.clear(); unKey = key; }
  }
  if (ub || sp || fin) {
    if (ub) un.render(unbox(t));
    else if (sp) { const cut = L.wide ? T.pan[1] - .3 : T.pan[1] - 1.15; pour(t); press.before(un.renderer, un.camera, L.half, 1 - io(ramp(t, cut, cut + .3)), live); if (press.merge.mesh.visible && t < cut) flow.rope.mesh.visible = false; un.renderer.render(flow.scene, un.camera); }
    else {
      const e = L.wide ? 0 : mv, k = out(ramp(t, ...T.blIn)), b = Math.sin(live * .8) * .02 * settle;
      un.render({ box: null, pouch: null, lid: 0, tear: 0, popped: false, shade: k * .8,
        blister: { x: cx + mix(mix(.5, 1.66, k), .56, e) * S, y: cy + (mix(.1, .86, e) + b) * S, z: -.35, s: mix(1.62, 1.3, e) * S, rz: -.16 * k + Math.sin(live * .6) * .01, ry: -.25 + (1 - k) * -1 + Math.sin(live * .5) * .06, rx: -.05 } });
    }
  }


  /* เม็ดและน้ำมัน (shader) */
  if (!glOK) return;
  const pill = t >= T.pop[0] && t <= T.hand[0], on = pill || t >= T.pool[0];
  cv.style.visibility = on ? '' : 'hidden';
  if (!on) return;
  const flowing = t < T.morph[1] + .5, solo = pill;
  // ใช้ขนาดเดียวทุกช่วง เพราะการเปลี่ยนขนาดผ้าใบกลางฉากทำให้สะดุด · ฉากจบหยุดนิ่งแล้วค่อยวาดเต็มความละเอียด
  const dpr = DPR(), q = crisp && t >= END - .01 ? dpr * Math.max(scale, .95) : Math.min(dpr, 1.5) * scale;
  const w = Math.max(1, Math.round(W * q)), h = Math.max(1, Math.round(H * q));
  if ((cv.width !== w || cv.height !== h) && !(keep && cv.width > 300)) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }

  const cap = capsulePose(t), gel = pill ? 1 : 0;
  const g = ramp(t, ...T.pool), m0 = ramp(t, ...T.morph), m = spring(m0);
  const burst = Math.sin(Math.PI * io(ramp(t, T.crash, T.crash + 1.05)));       // ตอนแตก เนื้อน้ำมันในก้อนหายไปอยู่ในหยด แล้วค่อยกลับมารวม
  const r0 = g <= 0 ? -.6 : mix(.02, .6, 1 - (1 - g) ** 2) * (1 - .5 * burst) * L.e0;
  const hs = [1 * S, .714 * S, .1149 * S], rEnd = .012 * S, rad = m0 > 0 ? Math.max(rEnd, mix(r0, rEnd, m)) : r0;
  // น้ำมันแตกกระจายรอบก้อน: ก่อนกลายเป็นกล่อง
  const crown = (t0, pow) => {
    const e = Math.max(0, t - t0);
    return Array.from({ length: 18 }, (_, i) => {
      const h = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5; return v - Math.floor(v); };        // สุ่มแบบคงที่ เลื่อนกลับแล้วได้ภาพเดิม
      const a = i * 2.399 + h(1) * .9, sp = pow * (.55 + .75 * h(2)), up = pow * (-.15 + 1.25 * h(3)), k = Math.min(1, L.hw / 2.2), back = ramp(e, .55 + h(4) * .12, 1.0);
      const fx = Math.cos(a) * sp * e * k, fy = up * e - 1.5 * e * e, fz = Math.sin(a) * sp * e * .5;
      return [cx + fx * (1 - back), cy + fy * (1 - back), fz * (1 - back), (.035 + .15 * h(5) ** 2.2) * Math.min(1, e * 8) * (1 - back * .5) * (1 - ramp(e, .95, 1.02))];
    }).flat();
  };
  const drops = crown(T.crash, 2.5);
  const sway = settle * Math.sin(live * .7) * .05;
  const turn = mix(-1.15, 0, out(ramp(t, T.morph[0], T.morph[1] + .6)));       // หมุนเข้าที่ระหว่างแปลงร่าง
  gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uHalf, L.half); gl.uniform1f(U.uT, live);           // ผิวน้ำมันไหวต่อเนื่องแม้หยุดเลื่อน
  gl.uniform3f(U.uB, ...hs.map(v => Math.max(0, m * (v - rEnd))));
  gl.uniform1f(U.uRad, rad); gl.uniform1f(U.uWob, .085 * g * (1 - out(ramp(t, T.morph[0], T.morph[1] + .3))));
  gl.uniform1f(U.uS, S);
  gl.uniform1f(U.uPrint, ramp(t, ...T.print)); gl.uniform1f(U.uLight, 1);
  gl.uniform1f(U.uFlow, flowing ? 1 : 0); gl.uniform1f(U.uFloor, g);
  gl.uniform3f(U.uC, cx, cy, 0);
  gl.uniform3fv(U.uCap, cap.p); gl.uniform3fv(U.uCapR, cap.r); gl.uniform1f(U.uCapA, cap.a); gl.uniform1f(U.uGel, gel);
  gl.uniform1i(U.uNd, solo || t <= T.crash ? 0 : drops.length / 4);
  gl.uniform4fv(U.uD, drops);
  if (solo) gl.uniform4f(U.uBall, ...cap.p, Math.max(...cap.r) * 1.05 + .03);
  else {
    let R = Math.hypot(...hs.map(v => Math.max(0, m * (v - rEnd)))) + Math.max(0, rad) + .14;
    if (flowing && t > T.crash) for (let i = 0; i < drops.length; i += 4) if (drops[i + 3] > .004) R = Math.max(R, Math.hypot(drops[i] - cx, drops[i + 1] - cy, drops[i + 2]) + drops[i + 3] + .08);
    gl.uniform4f(U.uBall, cx, cy, 0, R);
  }
  gl.uniformMatrix3fv(U.uRot, false, rot(turn + mix(.5, .42, mv) * m + yaw + sway, mix(.12, .08, mv) * m + pitch));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/* ---------- เลื่อนเมาส์ = เดินเรื่อง ---------- */
const track = $('track'), root = document.scrollingElement, calm = matchMedia('(prefers-reduced-motion:reduce)');
let until = END, t = 0, playing = false, last = 0, raf = 0, slow = 0, late = false, fences = [], sent = 0, pos = 0, vel = 0, free = false, idle = 0, rested = false, rush = null, bad = 0;
const perSec = () => (track.offsetHeight - stage.offsetHeight) * PER_SEC / (END * PER_SEC + HOLD);   // วัดจากรางจริง จอเตี้ยแค่ไหนก็เลื่อนถึงฉากจบ
const top0 = () => track.getBoundingClientRect().top + root.scrollTop - (parseFloat(getComputedStyle(stage).top) || 0);      // ฉากเริ่มค้างจอที่ระยะเลื่อนนี้ (หักหัวเว็บที่ค้างด้านบน)
let start = 0, held = false;
/* มือถือ (SWIPE): หน้าไม่เลื่อนระหว่างเล่นเรื่อง ภาพเดินตามนิ้ว ปล่อยนิ้วแล้วเล่นต่อจนจบช่วงนั้น ปัดหนึ่งครั้ง = หนึ่งช่วง จบเรื่องแล้วหน้าจึงเลื่อนต่อตามปกติ
   ไม่ผูกกับระยะเลื่อน เพราะแรงเฉื่อยของ iPhone พาหน้าไปไกลหลายจอ ภาพตามไม่ทันแล้วหลุดไปส่วนถัดไปกลางเรื่อง */
const SWIPE = TOUCH && !calm.matches;
const toScroll = v => SWIPE ? root.scrollTop : start + v * perSec();
const fromScroll = () => SWIPE ? pos : clamp((root.scrollTop - start) / perSec(), 0, END);
function frame(now) {
  raf = requestAnimationFrame(frame);
  // ให้การ์ดจอมีงานค้างได้ไม่เกิน 2 เฟรม (ถ้ารอทีละเฟรม เครื่องที่วาดทันก็ยังโดนข้ามเฟรมจนไม่สม่ำเสมอ)
  while (fences.length && fences[0][0].clientWaitSync(fences[0][1], 0, 0) !== fences[0][0].TIMEOUT_EXPIRED) { const [g, f] = fences.shift(); g.deleteSync(f); }
  if (fences.length > 1) { late = true; return; }
  if (sent && !lite) {
    const gap = now - sent;
    // ลดความละเอียดสุดแล้วยังต่ำกว่าราว 11 เฟรมต่อวินาทีต่อเนื่อง = เครื่องไม่ไหว สลับเป็นโหมดเบา
    if (Q !== 'high' && scale <= .42 && gap > 90) { if (++bad > 40) return toLite('เฟรมตก'); } else bad = Math.max(0, bad - 2);
    slow = late && gap > 20 ? slow + 1 : Math.max(0, slow - .1);
    // ปรับความละเอียดตอนภาพหยุดนิ่ง จะได้ไม่สะดุดระหว่างเล่น ยกเว้นช้ามากจริงๆ
    if (slow > (playing || vel ? (TOUCH ? 24 : 40) : 6)) { if (t < T.blOff[1] || t > T.blIn[0]) sharp = Math.max(.7, sharp * .92); if (scale > .4) scale = Math.max(.4, scale * .8); slow = 0; }
  }
  late = false;
  if (root.scrollTop > start + track.offsetHeight) { last = now; return; }        // เลื่อนพ้นฉากแล้ว ไม่ต้องวาด
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (playing) {
    // rush = แตะข้ามช่วง: กรอผ่านแบบเร็วให้เห็นต่อเนื่อง ไม่ตัดภาพ
    if (rush === null) pos += dt * (auto === 1 ? (pos > LIST[0] && pos < LIST[1] ? 1 : 2.05) : SWIPE ? (until - pos > 5.7 ? 1.35 : 1) : lite ? 2 : until < END || step ? STEP_SPEED : 1); else { const d = rush - pos, s = dt * (d < 0 ? 9 : hurry ? 32 : 6); if (Math.abs(d) <= s) { pos = rush; rush = null; } else pos += Math.sign(d) * s; }
    pos = clamp(pos, 0, until); if (!lite && upto < END) pos = Math.min(pos, upto + .02);      // ชิ้นถัดไปยังไม่พร้อม: หยุดรอ ไม่กระโดดข้าม
    // ตอนเล่นเองไม่ขยับหน้าเว็บทุกเฟรม (เปลืองแรงมือถือและจอสั่นได้) ตั้งตำแหน่งเลื่อนให้ตรงตอนผู้ใช้กลับมาคุมเอง
    const moved = SWIPE ? 0 : root.scrollTop - parked; if (Math.abs(moved) > 2 && rush === null) { sync(); root.scrollTop += moved; parked = root.scrollTop; playing = false; }
    else if (pos >= until && rush === null) { sync(); playing = false; if (until >= END) auto = 3; }
  }
  // ตามตำแหน่งเลื่อนแบบนุ่ม ล้อเมาส์ที่ขยับทีละขั้นจึงไม่กระตุก
  let goal = playing ? pos : fromScroll();
  if (lite && ready && !locked && goal <= upto && t <= upto) to3D();                             // 3D พร้อมเมื่อไรสลับทันที แม้กำลังเลื่อนอยู่
  if (!lite && upto < END) {                                                                    // เลยช่วงที่ 3D พร้อม: ต่อด้วยภาพนิ่งไปก่อน รอที่ขอบจนภาพนิ่งโหลดเสร็จ
    const next = t > 1 && [4, 5, 6].map(pic);
    if (goal > upto) { stall += t > upto - .1 ? dt : 0; if (stall > .8 && next && next[0].ok) toStill(); else goal = upto; } else stall = 0;
  }
  // เลื่อนเร็วจนฉากกำลังพ้นจอ: ไล่ให้ทันฉากจบ ไม่ให้เห็นภาพค้างกลางเรื่อง
  const gap = goal - t, far = Math.abs(gap), cap = free || rush !== null || !SWIPE && root.scrollTop > toScroll(END) + 40 ? 99 : (lite ? 4 : MAX_SPEED) + Math.max(0, far - 2.5) * .45;
  vel += (clamp(gap * 3.75, -cap, cap) - vel) * (1 - Math.exp(-15 * dt));                       // ออกตัวและหยุดแบบนุ่ม
  const dv = vel * dt; if (far < .002 || dv * gap > 0 && Math.abs(dv) >= far) { t = goal; vel = 0; free = false; } else t += dv;
  // ของที่ลอยเองค่อยๆ หยุดหลังผู้ใช้หยุดนิ่งราว 4 วินาที: ไม่กวนสายตาตอนอ่าน (WCAG 2.2.2) และไม่เปลืองแบต
  idle = playing || vel || drag || Math.abs(vy) > .05 ? 0 : idle + dt; live += dt * (1 - io(ramp(idle, 3.2, 4.6)));
  if (idle > 5 && !drag && !queued) { if (rested) return; rested = ready && upto >= END; } else rested = false;

  if (t < T.morph[1]) yaw = pitch = vy = 0;
  if (!drag) { yaw += vy * dt; vy *= Math.exp(-3 * dt); if (Math.abs(vy) < .05) { yaw += (Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI - yaw) * (1 - Math.exp(-1.1 * dt)); pitch *= Math.exp(-1.6 * dt); } }
  if (t < END - .02 && !hurry) ended = now;
  crisp = !playing && !vel;
  render(t);
  const g = !ready || lite ? null : cv.style.visibility !== 'hidden' ? gl : un && cu.style.visibility !== 'hidden' ? un.renderer.getContext() : null;
  sent = g ? now : 0; if (g) { fences.push([g, g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0)]); g.flush(); }
}
function jump(v) { root.scrollTop = toScroll(v); }
let parked = 0;                                   // ตำแหน่งเลื่อนที่พักไว้ระหว่างฉากเล่นเอง
function sync() { root.scrollTop = toScroll(pos); parked = root.scrollTop; }
function stop() { if (auto === 1) auto = 3; rush = null; if (playing) { sync(); playing = false; } }
/* ---------- กดดำเนินเรื่อง (ไม่ต้องเลื่อน) ----------
   ป้าย "เลื่อนลง" หรือแตะที่ฉาก = เดินไปหนึ่งช่วง · กดซ้ำระหว่างเล่น = กรอไปจบช่วงนั้นเลย · แตะริมซ้าย (มือถือ) = ย้อนหนึ่งช่วง · เลื่อนเองได้ตลอด */
const STEP_SPEED = 1.25;
let step = false;                                 // กำลังเล่นทีละช่วง (ไม่ใช่เล่นทั้งเรื่อง)
function play(to = END, one = false) { if (!playing) { pos = fromScroll(); parked = root.scrollTop; } until = to; step = one; playing = true; }
// กดก่อน 3D โหลดเสร็จ: รอให้พร้อมก่อนสั้นๆ จะได้เห็นภาพเคลื่อนไหวจริงตั้งแต่ต้น นานเกินนั้นเล่นด้วยโหมดเบาไปก่อน
let queued = 0;
function whenReady(go) {
  const at = fromScroll(), able = () => ready && (upto >= END || upto > at + .9);
  if (able() || locked || playing) { if (able() && lite && !playing) to3D(); return go(); }
  if (queued) return;
  const end = performance.now() + (TOUCH ? 1500 : 3000); $('next').classList.add('wait');
  queued = setInterval(() => { if (!able() && !locked && !playing && performance.now() < end) return; clearInterval(queued); queued = 0; $('next').classList.remove('wait'); if (able() && lite) to3D(); if (!playing) go(); }, 50);
}
/* ---------- เล่นเองเมื่อเปิดหน้า ----------
   เล่นครบทั้งเรื่องราว 12 วินาที (ช่วงบอกน้ำมัน 3 ชนิดช้าลงให้อ่านทัน) จบแล้วจึงเลื่อนหน้าต่อ มีปุ่มข้ามตลอด แตะที่ภาพ = พัก/เล่นต่อ
   0 = ยังไม่เริ่ม · 1 = กำลังเล่น · 2 = พัก · 3 = จบหรือผู้ใช้คุมเอง (ปัด แตะ เลื่อน เดินทีละช่วงแบบเดิม) */
let auto = 0, asked = false;
const whole3 = () => locked || ready && upto >= END;
const start1 = () => { if (auto === 2) return show(); asked = true; $('next').classList.add('wait'); };      // กดหรือปัดก่อนพร้อม: จำไว้ พร้อมเมื่อไรเล่นทันที
const LIST = [14.8, 16.8];
function show() { if (auto === 3 || calm.matches) return; if (lite && ready && t <= upto) to3D(); auto = 1; rush = null; play(END); }
function autoplay() {
  const from = performance.now(), id = setInterval(() => {
    if (auto || t > .1 || Math.abs(root.scrollTop - start) > 24) { clearInterval(id); if (!auto) auto = 3; return; }
    const s = (performance.now() - from) / 1000;      // ให้เวลาอ่านหัวข้อแรกก่อน และรอ 3D พร้อมครบทั้งเรื่อง ไม่เตรียมการ์ดจอแทรกตอนเล่น (ต้นเหตุหลักของการสะดุด) · รอนานสุด 10 วินาที ผู้ใช้กดเองรอ 4
    if (document.hidden || !(s > 1.6 && whole3() || s > (asked ? 4 : 10))) return;
    clearInterval(id); $('next').classList.remove('wait'); show();
  }, 100);
}
function skip() { if (t >= END - .05) { document.querySelector('.opening-info,#after')?.scrollIntoView({ behavior: 'smooth' }); return; } auto = 3; ended = -1e9; hurry = true; play(END); rush = END; free = true; }
let hurry = false;                                // กดข้าม: ไม่ต้องค้างภาพจบ
let nudge = 0;
function hint() { clearTimeout(nudge); $('skip').classList.add('hey'); nudge = setTimeout(() => $('skip').classList.remove('hey'), 700); }      // ปัดระหว่างเล่น: กะพริบปุ่มข้ามให้รู้ว่าข้ามได้
$('skip').onclick = skip;
function next() { if (auto === 0 || auto === 2) return start1(); whenReady(advance); }
function advance() {
  if (playing && step) { if (rush === null) rush = until; return; }
  play(CH.find(v => v > (playing ? pos : fromScroll()) + .15) ?? END, true);
}
function prev() { const from = playing ? pos : fromScroll(), to = [...CH].reverse().find(v => v < from - .5) ?? 0; play(to, true); rush = to; }
$('next').onclick = next;
// ปัดบนฉาก (มือถือ): y0/p0 = จุดเริ่มของนิ้วและของเรื่อง · own = นิ้วนี้คุมเรื่อง (null = ยังไม่รู้ทิศ)
let grip = null, ended = 0;                       // ended = เวลาที่ภาพจบขึ้นครบ
const REST = 900;                                 // ค้างภาพจบไว้เท่านี้ (ms) ก่อนยอมให้ปัดเลื่อนไปส่วนถัดไป คนที่ปัดรัวจะได้เห็นกล่องประกอบเสร็จ
if (SWIPE) {
  stage.addEventListener('touchstart', e => {
    grip = e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, at: playing ? until : pos, p: pos, own: null, dy: 0, wait: pos >= END - .02 && performance.now() - ended < REST };
  }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (!grip || e.touches.length > 1) { grip = null; return; }
    const { clientX: x, clientY: y } = e.touches[0], dy = grip.y - y;
    // เล่นเองอยู่: ปัดลงไม่ข้ามเรื่อง (ปัดขึ้นยังย้อนดูเองได้) · ยังไม่เริ่มหรือพักอยู่: ปัดลง = เล่น
    if (auto < 3 && grip.y > y - 4 && Math.abs(root.scrollTop - start) < 24) { if (e.cancelable) e.preventDefault(); if (dy > 24 && !grip.told) { grip.told = true; if (auto === 1) hint(); else start1(); } return; }
    if (grip.wait && grip.y > y && Math.abs(root.scrollTop - start) < 24) { if (e.cancelable) e.preventDefault(); return; }
    if (grip.own === null) {
      if (Math.abs(dy) < 4 && Math.abs(grip.x - x) < 4) { if (e.cancelable && (dy > 0 ? pos < END : pos > 0) && Math.abs(root.scrollTop - start) < 24) e.preventDefault(); return; }
      grip.own = e.cancelable && Math.abs(dy) >= Math.abs(grip.x - x) && Math.abs(root.scrollTop - start) < 24 && (dy > 0 ? pos < END - .02 : pos > .02);
      if (grip.own) { auto = 3; playing = false; rush = null; grip.p = pos; grip.y = y; }
    }
    if (!grip.own) return;
    e.preventDefault(); grip.dy = grip.y - y;
    pos = clamp(grip.p + grip.dy / H * 1.5, 0, END);                 // ลากช้าๆ ภาพเดินตามนิ้ว ลากกลับก็ย้อน
  }, { passive: false });
  const lift = e => {
    const g = grip; grip = null; if (!g?.own || e.touches.length) return;
    if (g.dy > 16) play(CH.find(v => v > Math.max(g.at, pos - .3) + .3) ?? END, true);
    else if (g.dy < -16) { const to = [...CH].reverse().find(v => v < g.p - .5) ?? 0; play(to, true); rush = to; }
  };
  for (const n of ['touchend', 'touchcancel']) stage.addEventListener(n, lift, { passive: true });
}
let press0 = null;
stage.addEventListener('pointerdown', e => { press0 = e.isPrimary && !e.target.closest('a,button,input') ? [e.clientX, e.clientY, performance.now()] : null; });
stage.addEventListener('pointercancel', () => { press0 = null; });
stage.addEventListener('pointerup', e => {
  const p = press0; press0 = null; if (!p || calm.matches || !raf || t >= T.morph[0]) return;
  if (Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 10 || performance.now() - p[2] > 400) return;
  if (auto === 1) { auto = 2; playing = false; if (!SWIPE) sync(); return; }
  if (!L.wide && e.clientX < W * .25 && t > .5) { auto = 3; prev(); } else next();
});
if (!SWIPE) for (const n of ['wheel', 'touchmove']) addEventListener(n, stop, { passive: true });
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
const FLIP = [0, 2.95, 4.55, 5.5, 7.1, 8.7, 9.95, 11.6, 13.2, 15.2, 16.6, 18.2, 19.4, 22.2], pics = {};
const Q = /[?&]q=(high|low)\b/.exec(location.search)?.[1], FLAG = 'bo-opening-build';
let tries = 0;                                    // โหลดค้างติดกันกี่ครั้ง สองครั้งขึ้นไปจึงใช้ภาพนิ่ง
function weak() {
  const n = navigator, c = n.connection || {}; let crashed = false;
  try { const [at, k = 0] = (localStorage.getItem(FLAG) || '').split(','); tries = at > 0 && Date.now() - at < 18e5 ? +k + 1 : 0; crashed = tries > 1; if (crashed) localStorage.removeItem(FLAG); } catch { /* โหมดส่วนตัว */ }
  if (calm.matches) return 'ลดการเคลื่อนไหว';
  if (Q) return Q === 'low' && 'q=low';
  if (document.documentElement.dataset.q === 'low') return 'เว็บตั้งระดับ low';
  if (c.saveData || /2g$/.test(c.effectiveType || '')) return 'เน็ตช้าหรือประหยัดเน็ต';           // ไม่นับ 3g เพราะเบราว์เซอร์รายงาน 3g บ่อยทั้งที่ใช้ wifi
  if (n.deviceMemory <= 1) return 'เครื่องสเปกต่ำ';
  return crashed && 'ครั้งก่อนโหลดค้าง';
}
const flag = on => { try { on ? localStorage.setItem(FLAG, `${Date.now()},${tries}`) : localStorage.removeItem(FLAG); } catch { /* โหมดส่วนตัว */ } };
let locked = false, why = '';
// เปิดหน้าเว็บด้วย ?info เพื่อดูว่าเครื่องนี้ใช้โหมดไหน เพราะอะไร
function info() { if (!/[?&]info\b/.test(location.search)) return; const p = $('info') || stage.appendChild(Object.assign(document.createElement('p'), { id: 'info' })); p.style.cssText = 'position:absolute;left:8px;top:8px;margin:0;padding:6px 10px;background:#fff;color:#000;z-index:9;font-size:20px'; const g = gl?.getExtension('WEBGL_debug_renderer_info'); p.textContent = `${locked ? 'ภาพนิ่ง: ' + why : upto >= END ? '3D ครบ' : ready ? '3D ช่วงแรก' : 'กำลังเตรียม 3D'} · ${ready3.toFixed(0)}ms · ${scale.toFixed(2)}/${sharp.toFixed(2)} · เริ่ม 3D ${(when / 1000).toFixed(1)}s ครบ ${(whole / 1000).toFixed(1)}s · ${g ? gl.getParameter(g.UNMASKED_RENDERER_WEBGL) : ''}`; }
function pic(i) {
  const k = (L.wide ? 'w' : 'p') + i; if (i < 1 || i >= FLIP.length) return null;
  if (!pics[k]) { const el = new Image(); el.alt = ''; el.decoding = 'async'; el.src = still('l-' + k); if (k === 'p9' || k === 'p10') el.style.objectPosition = '50% 0'; pics[k] = el; $('still').append(el); el.decode().then(() => { el.ok = true; if (lite) render(t); }, () => {}); }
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
  if (locked) return; locked = true; why = reason; info(); ready = false; fences = []; flag(false); sleep(); console.info('ฉากเปิดตัว: โหมดเบา', reason);
  lite = true; render(t); later();
  const swap = () => { stage.classList.add('lite'); gaps(); for (const g of [gl, un?.renderer.getContext()]) g?.getExtension('WEBGL_lose_context')?.loseContext(); un = flow = press = null; };
  const first = pic(FLIP.findLastIndex((v, k) => t >= (k ? (FLIP[k - 1] + v) / 2 : -1))); if (first && !first.ok) first.decode().then(swap, swap); else swap();       // รอภาพพร้อมก่อนค่อยสลับ จอไม่วูบ
}
for (const c of [cv, cu]) c.addEventListener('webglcontextlost', e => { e.preventDefault(); toLite('การ์ดจอหลุด'); });
addEventListener('pagehide', () => flag(false));

track.style.setProperty('--len', `${END * PER_SEC + HOLD}`);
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
  let open; const first = new Promise(r => { open = r; });
  let got; const mine = new Promise(r => { got = r; });                                            // ไฟล์ของช่วงแกะกล่องมาครบก่อน ค่อยโหลดไฟล์ของช่วงถัดไป (สำคัญกับเน็ตช้า)
  wake(); const early = Object.fromEntries(BOX.map(n => { const p = grab(img(`${n}.webp`)); p.catch(() => {}); return [n, p]; }));
  const u = code(() => import('./unbox.js')).then(m => m.createUnbox(cu, got, early)), f = mine.then(() => code(() => import('./flow.js'))).then(m => m.createFlow());
  const p = mine.then(() => code(() => import('./press.js'))).then(m => m.createPress(f.then(x => x.rope), SMALL)), g = setup(mine, first), all = Promise.all([f, p, g, mine.then(later)]);
  all.catch(() => {});                              // ข้อผิดพลาดไปจัดการตอน await ด้านล่าง
  const rest = async () => { const end = performance.now() + (lite ? 0 : auto === 1 ? 250 : 1200); do await new Promise(r => setTimeout(r, 4)); while (!locked && performance.now() < end && (playing || Math.abs(vel) > .01)); await quiet(); return !locked; };       // รอจังหวะผู้ใช้หยุดเลื่อน แต่รอไม่นาน ไม่อย่างนั้นคนที่เลื่อนต่อเนื่องจะไม่ได้เห็น 3D
  const draw = v => { warming = true; try { render(v); } finally { warming = false; } };
  const back = () => { if (!lite) { if (!keep) unKey = ''; render(t); } };                                    // วาดช่วงที่กำลังดูทับคืนก่อนขึ้นจอ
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
    for (let k = 0; k < 3 && ms > 16 && !locked; k++) { const one = await paint(v), three = await paint(v, 3); ms = Math.min(ms, Math.max(0, (three - one) / 2 - js)); }
    return ms;
  };
  // ลดความละเอียดทีละขั้นจนวาดทัน ใช้ภาพนิ่งเฉพาะเครื่องที่ลดสุดแล้วยังวาดไม่ไหวจริงๆ
  const again = async (v, ms) => { if (ms <= 100 || Q === 'high') return ms; await new Promise(r => setTimeout(r, 1500)); return locked ? ms : cost(v); };      // ช้าเกินเกณฑ์: พักแล้ววัดซ้ำก่อนตัดสิน
  const fit = async v => {
    let ms = 0;
    for (let k = 0; k < 3; k++) {
      if (!await rest()) return false;
      ms = await cost(v); if (ms <= 20 || scale <= .4) break;
      scale = Math.max(.4, scale * clamp(Math.sqrt(16 / ms), .4, .9));
    }
    ms = await again(v, ms); if (locked) return false;
    ready3 = Math.max(ready3, ms); if (ms > 100 && Q !== 'high') { toLite(`วาดหนึ่งเฟรมใช้ ${Math.round(ms)} ms`); return false; }
    return true;
  };
  const warm = async list => { for (const v of list) { if (!await rest()) return false; keep = true; try { await paint(v); } finally { keep = false; } } return rest(); };

  un = await u; if (locked) return; un.size(W, H, L.half, DPR() * sharp); await new Promise(r => setTimeout(r));      // จองผ้าใบแยกจากการวาดครั้งแรก
  if (!await rest()) return;
  // กล่องพร้อมก่อนก็ขึ้น 3D เลย ซองกับแผงยาตามมาทีละชิ้น · เครื่องที่วาดกล่องช้าอยู่ภาพนิ่งต่อจนวัดความแรงเสร็จ
  await paint(1); const quick = await paint(1) < 40;
  const live3 = v => { if (locked || !quick) return; upto = v; if (!ready) { ready = true; when = performance.now(); } info(); };
  live3(T.lid[0] - .05);
  await un.prepare(1); if (locked) return; keep = true; try { await paint(3); } finally { keep = false; } live3(T.tear[0] - .04);
  await un.prepare(2); if (locked) return; keep = true; try { await paint(5.2); } finally { keep = false; } live3(CH[2] + .02);
  if (!await rest()) return;
  let c = await cost(3.4); if (c > 16) { sharp = clamp(Math.sqrt(16 / c), .6, 1); c = await again(3.4, await cost(3.4)); if (locked) return; }
  if (c > 100 && Q !== 'high') return toLite(`วาดหนึ่งเฟรมใช้ ${Math.round(c)} ms`);
  if (!await warm([3, 5.2])) return;
  if (c < 60 || Q === 'high') { upto = CH[2] + .02; if (!ready) when = performance.now(); ready = true; info(); }                                // เครื่องช้า: อยู่ภาพนิ่งต่อจนวัดครบทั้งเรื่อง
  open();

  [flow, press] = await all; if (locked) return;
  flow.scene.add(press.group);
  for (const x of [...Object.values(flow.tex), ...press.textures]) { if (!await rest()) return; un.renderer.initTexture(x); await un.settle(); }
  for (const s of [flow.scene, press.merge.scene]) { if (locked) return; await un.prime(s); }
  if (locked) return;
  glOK = true;
  if (!await rest()) return; layoutPour();
  if (!await warm([T.hand[1] - .1, TB + .2])) return;
  for (const v of [TB + 1.4, T.crash + .5]) if (!await fit(v)) return;
  // วาดล่วงหน้าทุกช่วง ให้การ์ดจอเตรียม shader ครบ จะได้ไม่สะดุดตอนเลื่อนถึง
  if (!await warm([8.6, T.head[1] - .5, T.pan2[1] - .3, T.morph[1], END])) return;
  flag(false); upto = END; ready = true; whole = performance.now(); info(); sleep();
}
var ready3 = 0;                                   // เวลาวาดเฟรมที่หนักสุด (ms)
// ภาพที่ใช้ช่วงหลัง โหลดหลังภาพแรกขึ้นแล้ว ไม่แย่งเน็ตกัน
const later = () => document.querySelectorAll('#stage img[data-src]').forEach(el => { el.src = el.dataset.src; el.removeAttribute('data-src'); });
await new Promise(r => setTimeout(r));                       // แบ่งงานตอนเปิดหน้าเป็นสองก้อน
start = top0(); layout(); stage.classList.add('lite');
why = weak() || ''; locked = !!why; info(); if (locked || calm.matches) later();
if (calm.matches) { track.classList.add('still'); $('cue').hidden = true; t = END; layout(); render(END); }
else {
  t = fromScroll(); render(t); const run = () => { raf = requestAnimationFrame(n => { last = n; sent = 0; frame(n); }); }; run();
  // เลื่อนพ้นฉากแล้วหยุดลูปทั้งหมด ส่วนอื่นของหน้าได้ใช้เครื่องเต็มที่ · เผื่อระยะไว้เล็กน้อย กลับมาถึงฉากก็วาดต่อทันที
  let seen = true; new IntersectionObserver(es => { const on = es.at(-1).isIntersecting; away.on = !on; if (on === seen || held) return; seen = on; cancelAnimationFrame(raf); if (on) run(); }, { rootMargin: '25% 0px' }).observe(track);
  addEventListener('scroll', () => { away.at = performance.now(); }, { passive: true });
  $('m1').decode().catch(() => {}).then(autoplay);
  // รอภาพแรกขึ้นก่อน แล้วค่อยเริ่มโหลด 3D
  if (!locked) for (const f of [() => import('./unbox.js')]) f().catch(() => {});      // ดึงโค้ด 3D ไว้ก่อน
  if (!locked) $('m1').decode().catch(() => {}).then(() => { flag(true); return build(); }).catch(e => { toLite(e.message); renew(); });
}
// ใช้ตรวจภาพทีละจังหวะ
window.scene = { seek: v => { t = v; live = v; render(v); }, hold: (q = 1) => { held = true; cancelAnimationFrame(raf); fences = []; scale = q; sharp = 1; if (ready) to3D(); }, get scale() { return scale; }, get t() { return t; }, get ready() { return upto >= END || locked; }, get upto() { return locked ? -1 : upto; }, get mode() { return (lite ? 'lite ' : '3d ') + why + ' ' + ready3.toFixed(0) + 'ms'; } };
