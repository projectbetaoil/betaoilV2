// @ts-nocheck
import { img } from './assets.js';
// ค่าที่ทุกช่วงใช้ร่วมกัน แยกไว้ต่างหากเพื่อให้เครื่องสเปกต่ำไม่ต้องโหลด three.js
export const PILL = { cx: 256, cy: 370, long: 64, thick: 53 };
export const BURST = .26;                      // น้ำมันพุ่งที่สัดส่วนนี้ของช่วงบีบ
export const GRAVITY = 300;                    // แรงโน้มถ่วง (พิกเซล/วินาที^2) น้อย = น้ำมันหนืดช้าแบบสโลว์โมชัน
export const NOZZLE = [-74, -1];               // ปากรอยแตก: ปลายนิ้วด้านซ้าย

// ผู้ใช้เลื่อนพ้นฉากไปแล้วและกำลังเลื่อนส่วนอื่นอยู่: งานเตรียมการ์ดจอรอไว้ก่อน ไม่แย่งเครื่องกัน
export const away = { on: false, at: 0 };
export const quiet = async () => { while (away.on && performance.now() - away.at < 500) await new Promise(r => setTimeout(r, 120)); };

// โหลดไฟล์ เน็ตสะดุดก็ลองซ้ำหนึ่งครั้ง · ปล่อยทีละไฟล์ ไม่ยิงหลายสิบไฟล์ในงานก้อนเดียว
let queue = Promise.resolve();
const kept = new Map();                             // ไฟล์ที่ใช้ทั้งสองผ้าใบ (ลายกล่อง) โหลดครั้งเดียว ไม่พึ่งแคชของเบราว์เซอร์
export const grab = async (url, opt) => {
  if (!kept.has(url)) { const p = load(url, opt); p.catch(() => kept.delete(url)); kept.set(url, p); }
  return (await kept.get(url)).clone();
};
const load = async (url, opt) => {
  await (queue = queue.then(() => new Promise(r => setTimeout(r))));
  for (let k = 0; ; k++) {
    const r = await fetch(url, opt).catch(() => null); if (r?.ok) return r;
    if (k) throw new Error('โหลดไฟล์ไม่ได้ ' + url.split('/').pop());
    await new Promise(r => setTimeout(r, 900));
  }
};

// แตกไฟล์ภาพในเธรดแยก (decode.js) ถ้าใช้ไม่ได้ก็ทำในหน้านี้แทน
let hand = null, id = 0; const wait = new Map();
export function wake() {
  if (hand !== null) return; hand = false;
  try {
    hand = new Worker(new URL('./decode.js', import.meta.url), { type: 'module' });
    hand.onmessage = ({ data }) => { wait.get(data.id)?.(data.out); wait.delete(data.id); };
    hand.onerror = () => { hand = false; for (const f of wait.values()) f(); wait.clear(); };
  } catch { hand = false; }
}
export const rest = () => { kept.clear(); if (hand) hand.terminate(); hand = null; for (const f of wait.values()) f(); wait.clear(); };
export const bitmap = async (blob, opt) => {
  wake();
  const out = hand && await new Promise(r => { wait.set(++id, r); hand.postMessage({ id, blob, opt }); });
  return out || (await import('./decode.js')).work(blob, opt);
};

// ไฟล์ภาพที่กล่อง 3D ต้องใช้ เริ่มโหลดพร้อมโค้ด 3D ไม่รอให้โค้ดมาถึงก่อน
export const SMALL = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700;
// มือถือใช้ไฟล์ m-… ที่ย่อให้พอดีจอเล็ก รวมแล้วเบากว่าชุดเต็มราวครึ่งหนึ่ง
const LIGHT_FILES = /^(index|index-n|thumb|thumb-n|front-1654|back-1024|blister|pouch|s-(?!drop).*)$/;
export const pick = n => { if (SMALL && LIGHT_FILES.test(n)) n = 'm-' + n; return img(`${n}.webp`); };
export const BOX = ['studio', 'front-r', 'front-1654', 'front-n', 'left', 'right', 'top', 'bottom'];

export const LIGHT = `
float soft(vec3 d,vec3 c,vec2 s,float e){       // กล่องไฟสตูดิโอ
  vec3 x=normalize(cross(vec3(0,1,.001),c)),y=cross(c,x);float z=dot(d,c);
  if(z<=0.)return 0.;vec2 q=abs(vec2(dot(d,x),dot(d,y))/z);
  return smoothstep(s.x+e,s.x-e,q.x)*smoothstep(s.y+e,s.y-e,q.y);
}
vec3 env(vec3 d){
  float b=d.y+.22*sin(d.x*4.+1.)+.12*sin(d.x*9.+d.z*5.);
  vec3 c=mix(vec3(.30,.13,.012),vec3(1.,.86,.52),smoothstep(-.55,.15,b));
  c=mix(c,vec3(.42,.20,.02),.75*smoothstep(.16,.24,b)*smoothstep(.46,.34,b));c=mix(c,vec3(1.,.93,.70),smoothstep(.5,.8,b));
  c+=vec3(1.,.96,.86)*2.6*soft(d,normalize(vec3(-.55,.75,.55)),vec2(.42,.26),.08);
  c+=vec3(1.,.93,.78)*1.9*soft(d,normalize(vec3(.95,.15,.35)),vec2(.13,.75),.07);
  c+=vec3(1.,.95,.80)*1.5*soft(d,normalize(vec3(-.9,.0,-.5)),vec2(.2,.8),.12);
  c+=vec3(1.,.90,.62)*1.5*exp(-9.*(1.-max(dot(d,normalize(vec3(.1,.2,-1.))),0.)));   // ไฟหลัง
  return c;
}
vec3 gelcap(vec3 rd,vec3 n){                     // เปลือกซอฟต์เจลทึบสีเหลืองทองแบบเม็ดจริง: เนื้อแน่น เงานุ่มแบบเจล ไม่ใสเห็นทะลุ
  vec3 K=normalize(vec3(-.45,.7,.75)),r=reflect(rd,n);float l=dot(n,K),v=max(dot(n,-rd),0.),F=.035+.5*pow(1.-v,5.);
  vec3 b=mix(vec3(.50,.155,.004),vec3(.98,.46,.018),smoothstep(-.75,.55,l));b=mix(b,vec3(1.12,.62,.055),.6*smoothstep(.35,1.,l));
  b+=vec3(.42,.17,.008)*.6*pow(max(dot(n,normalize(vec3(.42,-.62,.45))),0.),2.2);     // แสงซึมในเนื้อเจลด้านล่าง
  b*=mix(vec3(.66,.52,.40),vec3(1.),smoothstep(.0,.62,v));
  float s=soft(r,normalize(vec3(-.45,.62,.7)),vec2(.22,.34),.07),s2=soft(r,normalize(vec3(.75,.25,.6)),vec2(.05,.42),.07);
  float glow=soft(r,normalize(vec3(-.35,.5,.8)),vec2(.35,.45),.7);
  return b+vec3(1.,.96,.84)*(s*.95+s2*.38+glow*.12+F*.22*(.3+.7*smoothstep(-.2,.6,r.y)));
}
// เนื้อน้ำมัน: n ผิวหน้า, m ผิวหลัง (ชี้ออก), L ระยะที่แสงเดินในเนื้อ, vC สี
vec3 oilShade(vec3 rd,vec3 n,vec3 m,float L,vec3 vC){
  float v=max(dot(n,-rd),0.),F=.035+.965*pow(1.-v,5.),k=1.-v;vec3 r=refract(rd,n,1./1.45),e=refract(r,-m,1.45);if(dot(e,e)<.01)e=reflect(r,-m);
  vec3 ab=exp(-(1.-vC)*(1.35+3.2*(1.-exp(-L*3.2))+2.6*k*k*k));                                            // ยิ่งหนายิ่งเข้ม ขอบเข้มแบบแก้ว
  vec3 c=env(e)*ab*1.18+vC*vC*vec3(.24,.20,.08)*(1.-exp(-L*7.));
  c+=vC*vec3(1.,.8,.4)*.55*pow(max(dot(n,normalize(vec3(.35,-.65,.5))),0.),4.);          // แสงลอดมารวมด้านล่าง
  c=mix(c,c*vC*1.32,.55);                                                               // สีทองอิ่มขึ้น ไม่ออกน้ำตาล
  vec3 q=reflect(rd,n);c=mix(c,env(q),min(F,.55));
  float s=soft(q,normalize(vec3(-.35,.72,.6)),vec2(.60,.12),.04)+.45*soft(q,normalize(vec3(.75,.12,.62)),vec2(.07,.6),.05);
  return c+vec3(1.,.97,.88)*s*1.05;
}
vec3 tone(vec3 c){c=max(c,0.);c=mix(c,1.-exp(-c*1.25),smoothstep(.55,1.2,max(c.r,max(c.g,c.b))));return pow(c,vec3(1./2.2));}`;
