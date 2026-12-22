// @ts-nocheck
// ช่วงบีบเม็ด: มือพี่บิน (ภาพนิ่งความละเอียดสูงบนผิวนูน 3 มิติ) + เม็ดซอฟต์เจล 3D + น้ำมันพุ่ง 3D
// พิกัดในไฟล์นี้: พิกเซลของภาพมือต้นฉบับ จุดศูนย์กลาง = กลางเม็ด แกน y ชี้ขึ้น แล้วคูณ u เป็นหน่วยโลก
import { img } from './assets.js';
import * as THREE from 'three';
import { LIGHT, PILL, BURST, GRAVITY, NOZZLE } from './base.js';
import { createMerge } from './oil.js';

const PIECES = [{ n: 'index', box: [176, 60, 480, 345], pivot: [185, 150] }, { n: 'thumb', box: [164, 372, 480, 792], pivot: [200, -230] }];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ramp = (t, a, b) => clamp((t - a) / (b - a)), io = x => x * x * (3 - 2 * x), mix = (a, b, k) => a + (b - a) * k, out = x => 1 - (1 - x) ** 3;
const rnd = (i, n) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5; return v - Math.floor(v); };       // สุ่มแบบคงที่ เลื่อนกลับแล้วได้ภาพเดิม

/* น้ำมันจากรอยแตก: แรงดันดันออกไปทางซ้ายก่อน แล้วอ่อนลงจนไหลลงอย่างเดียว
   ทุกจุดในสายคือน้ำมันที่ออกจากปากรอยแตกคนละเวลา ความหนาคิดจากปริมาณที่คงที่ (ไหลเร็ว = บาง) สายจึงต่อเนื่องและเรียวเอง */
const SEG = 64, DRAG = .9, V0 = 24;
const JETS = [
  // มุม, ความเร็วแรก, รัศมี, เริ่ม, นาน, ลึก
  { a: 176, v: 165, r: 14, d: .13, dur: 1.6, z: 10 },
].map(j => ({ ...j, a: j.a * Math.PI / 180 }));
const at = (vx, vy, vz, age) => { const d = (1 - Math.exp(-DRAG * age)) / DRAG; return [vx * d, vy * d - .5 * GRAVITY * age * age, vz * d]; };
const drops = Array.from({ length: 6 }, (_, i) => {
  const a = mix(140, 205, rnd(i, 11)) * Math.PI / 180, v = 215 + 120 * rnd(i, 12);
  return { v: [Math.cos(a) * v, Math.sin(a) * v, (rnd(i, 13) - .4) * 120], d: .02 + rnd(i, 14) * .22, r: 1.6 + 2.6 * rnd(i, 15) ** 2 };
});

export async function createPress(getRope, small) {
  // แตกไฟล์ภาพนอกเธรดหลัก หน้าเว็บจึงไม่สะดุดตอนส่งภาพเข้าการ์ดจอ
  const load = async (n, srgb) => {
    const r = await fetch(img(`${n}.webp`)); if (!r.ok) throw new Error(n);
    const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' }));
    t.flipY = false; if (srgb) t.anisotropy = 8; t.needsUpdate = true; return t;
  };
  const group = new THREE.Group(), hand = new THREE.Group(), textures = [];

  /* ---------- มือ ---------- */
  const shared = { uGap: { value: 62 }, uHalf: { value: 53 }, uPX: { value: 0 }, uGlow: { value: 0 }, uIn: { value: 0 }, uSoft: { value: 9 } };
  const tick = () => new Promise(r => setTimeout(r));          // แบ่งงานเป็นก้อนสั้นๆ หน้าเว็บไม่ค้าง
  const pieces = await Promise.all(PIECES.map(async ({ n, box: [x0, y0, x1, y1], pivot }, k) => {
    const [map, nor, hei] = await Promise.all([load((small ? 'm-' : '') + n, true), load((small ? 'm-' : '') + n + '-n'), load(n + '-h')]); textures.push(map, nor, hei);
    const w = x1 - x0, h = y1 - y0, ex = 70; await tick(); const g = new THREE.PlaneGeometry(w + ex, h, 110, 150); await tick(); g.translate((x0 + x1 + ex) / 2 - PILL.cx, PILL.cy - (y0 + y1) / 2, 0);
    await tick(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, Math.min(.9985, uv.getX(i) * (w + ex) / w));      // ขอบขวายืดต่อออกไปนอกจอ
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...shared, uMove: { value: 0 }, map: { value: map }, nor: { value: nor }, hei: { value: hei }, uSide: { value: k ? -1 : 1 } },
      vertexShader: `uniform sampler2D hei;uniform float uSide,uGap,uMove,uSoft;varying vec2 vUv;varying vec3 vP,vX,vY,vZ;varying vec2 vL;
        void main(){vUv=uv;vec3 p=position;p.z+=texture2D(hei,uv).r*62.;float y0=PY;                 // เนื้อปลายนิ้วนุ่ม: กดโดนเม็ดแล้วแบนแนบเป็นหน้ากว้าง ไม่บุ๋มเป็นหลุม
        float d=uSide*(y0+uMove)-uGap;d=max(d,0.)+uSoft*log(1.+exp(-abs(d)/uSoft));p.y+=uSide*(d-(uSide*(y0+uMove)-uGap));
        vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vX=normalize(modelMatrix[0].xyz);vY=normalize(modelMatrix[1].xyz);vZ=normalize(modelMatrix[2].xyz);vL=p.xy;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `${LIGHT}
        uniform sampler2D map,nor;uniform float uSide,uGap,uHalf,uPX,uGlow,uIn,uMove,uSoft;varying vec2 vUv,vL;varying vec3 vP,vX,vY,vZ;
        void main(){
          vec4 t=texture2D(map,vUv);t.a=smoothstep(.04,.98,t.a);if(t.a<=0.)discard;vec3 q=texture2D(nor,vUv).rgb;vec2 e=q.rg*2.-1.;
          vec3 n=normalize(vX*e.x+vY*e.y+vZ*sqrt(max(.05,1.-dot(e,e)))),rd=normalize(vP-vec3(0,0,9)),K=normalize(vec3(-.45,.7,.75)),H=normalize(K-rd),r=reflect(rd,n);
          vec3 c=pow(t.rgb,vec3(2.2));float l=dot(n,K),v=max(dot(n,-rd),0.);
          c*=.80+.42*smoothstep(-.35,1.,l);
          c+=c*vec3(1.,.62,.30)*.30*pow(1.-v,2.);                                         // แสงทองลอดขอบนิ้ว
          c+=vec3(1.,.93,.84)*(pow(max(dot(n,H),0.),34.)*.085+q.b*(.16*soft(r,normalize(vec3(-.35,.75,.6)),vec2(.22,.16),.05)+.05*pow(1.-v,3.)));     // เงาผิวและเงาเล็บ
          // เงาสัมผัสกับเม็ด และแสงสีทองที่สะท้อนจากน้ำมัน
          vec2 d=vec2(max(abs(vL.x-uPX)-uHalf*.8,0.),max(uSide*(vL.y+uMove)-uGap-uSoft*.7,0.));float o=exp(-d.x*d.x/900.-d.y*d.y/90.);
          c*=mix(vec3(1.),vec3(.66,.50,.36),o*uIn*.8);c+=t.rgb*vec3(1.,.55,.08)*uGlow*.16*exp(-dot(vL-vec2(-80.,0.),vL-vec2(-80.,0.))/9000.);
          gl_FragColor=vec4(tone(c),t.a);
        }` }));
    m.renderOrder = 5; m.position.set(pivot[0], pivot[1], 0); g.translate(-pivot[0], -pivot[1], 0);
    m.material.vertexShader = m.material.vertexShader.replace('PY', `p.y+(${pivot[1].toFixed(1)})`).replace('vL=p.xy;', `vL=p.xy+vec2(${pivot[0].toFixed(1)},${pivot[1].toFixed(1)});`);
    hand.add(m); return m;
  }));

  /* ---------- เม็ด: บีบแล้วแบน ปูดออกทางปลายนิ้ว ---------- */
  const sg = new THREE.SphereGeometry(1, 96, 64), pu = { A: { value: new THREE.Vector4(53, 64, 53, 1) }, uB: { value: 0 }, uTear: { value: 0 }, uSeam: { value: 0 }, uWrk: { value: 0 } };
  const pill = new THREE.Mesh(sg, new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { ...pu, uLip: { value: 0 } },
    vertexShader: `uniform vec4 A;uniform float uB,uWrk;varying vec3 vP,vN,vQ;varying float vA;
      vec3 P(float u,float v){                      // u ตามยาว 0..pi, v รอบตัว
        float x=-cos(u),r=pow(max(sin(u),1e-4),A.w),b=1.+uB*exp(-pow((x+.62)/.36,2.));
        r*=1.-uWrk*(.06*sin(v*3.+x*4.)+.025*sin(v*5.-x*8.)+.035*sin(x*9.+v*2.))*smoothstep(-1.,-.7,x);        // เปลือกย่นเมื่อน้ำมันออกไปแล้ว
        return vec3(x*A.x,cos(v)*r*A.y*b,sin(v)*r*A.z*mix(1.,b,.3));
      }
      void main(){float u=clamp(acos(clamp(-position.x,-1.,1.)),.02,3.1216),v=atan(position.z,position.y);
        vec3 p=P(u,v),n=cross(P(u+.01,v)-P(u-.01,v),P(u,v+.01)-P(u,v-.01));if(dot(n,p-vec3(p.x*.8,0.,0.))<0.)n=-n;vA=v;vQ=p;
        vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*n);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `${LIGHT}
      varying vec3 vP,vN,vQ;varying float vA;uniform vec4 A;uniform float uTear,uSeam,uLip;
      void main(){vec3 d=normalize(vP-vec3(0,0,9)),n=normalize(vN);
        float e=vA-1.75,m=exp(-e*e/.0016)*uSeam;n=normalize(n+vec3(0.,1.,0.)*m*clamp(e*18.,-1.,1.)*.35);          // ตะเข็บของซอฟต์เจล
        vec3 c=gelcap(d,n)*(1.-.16*m);
        // รอยแตกที่ปลายเม็ด: ปากแผลไม่เรียบ ขอบเปลือกหนา ข้างในเป็นน้ำมัน
        vec2 q=vec2((vQ.x+A.x-3.)/15.,(vQ.y+1.)/11.);float a=atan(q.y,q.x),k=length(q)/max(uTear*(1.+.07*sin(a*3.+1.)+.03*sin(a*7.)),1e-3);
        if(uTear>0.){float w=max(fwidth(k),.02);vec3 in_=oilShade(d,n,vec3(n.xy,-n.z),.25,vec3(.99,.60,.04))*.62;
          c=mix(c,c*1.18+vec3(.10,.07,.02),smoothstep(1.34,1.12,k));c*=1.-.16*smoothstep(.22,.0,abs(k-1.38));c=mix(c,in_,smoothstep(1.+w,1.-w,k));}
        // รอบวาดซ้ำทับน้ำมัน: ขอบเปลือกด้านในบังน้ำมันไว้ จึงเห็นว่าน้ำมันออกมาจากข้างในเม็ด
        float al=1.;if(uLip>.5){al=uTear>0.?smoothstep(1.,1.+max(fwidth(k),.03),k)*smoothstep(-.05,.35,q.x)*step(vQ.x,-A.x*.45):0.;if(al<.004)discard;}
        gl_FragColor=vec4(tone(c),al);}` }));
  pill.frustumCulled = false; hand.add(pill);
  const lip = new THREE.Mesh(sg, pill.material.clone()); lip.frustumCulled = false; lip.renderOrder = 8; pill.add(lip);
  Object.assign(lip.material, { uniforms: { ...pu, uLip: { value: 1 } }, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth });

  const rope = await getRope;                       // โหลดภาพมือไปพร้อมกับเกลียว ไม่ต้องรอกัน
  const ROPE = 200, merge = createMerge(JETS.length * SEG + drops.length + ROPE + 60); merge.mesh.renderOrder = 7;
  group.add(hand, merge.mesh);
  const v3 = new THREE.Vector3();
  return {
    group, textures, merge,
    before(renderer, camera, half, op, live) { merge.render(renderer, camera, half, op, live, group.visible && group.userData.on); },
    // o: x,y ตำแหน่งกลางเม็ดในโลก · u หน่วยโลกต่อพิกเซล · q ความคืบหน้าการบีบ 0..1 · t เวลา · tb เวลาที่น้ำมันพุ่ง · into มือเข้ามา 0..1 · pill ท่าของเม็ด
    pose(o) {
      group.visible = o.show; if (!o.show) return;
      const q = o.q, press = io(ramp(q, 0, BURST * .92)), pop = io(ramp(q, BURST, BURST + .55)), h = mix(mix(62, 25, press), 15, pop), i = 1 - o.into, u = o.u;
      hand.position.set(o.x, o.y, 0); hand.scale.setScalar(u);
      const yaw = mix(-.07, .05, io(q)) + Math.sin(o.live * .55) * .018 + i * .35; hand.rotation.set(Math.sin(o.live * .4) * .012, yaw, 0);
      const dent = mix(7, 22, press), m0 = 44 - h + dent, m1 = 34 - h + dent, sx = i * o.off / u + 26 * press, shake = Math.sin(o.t * 70) * .5 * ramp(q, BURST * .5, BURST) * (1 - ramp(q, BURST, BURST + .04));
      pieces[0].position.set(PIECES[0].pivot[0] + sx, PIECES[0].pivot[1] - m0 + i * 60 + shake, 0); pieces[0].rotation.z = i * -.12; pieces[0].material.uniforms.uMove.value = -m0;
      pieces[1].position.set(PIECES[1].pivot[0] + sx, PIECES[1].pivot[1] + m1 - i * 60 - shake, 0); pieces[1].rotation.z = i * .10; pieces[1].material.uniforms.uMove.value = m1;
      const half = mix(mix(53, 88, press), 80, pop), px = mix(mix(0, -12, press), -13, pop);
      shared.uGap.value = h - mix(9, 14, press); shared.uSoft.value = mix(3, 9, press); shared.uHalf.value = half; shared.uPX.value = px; shared.uIn.value = o.into * o.into; shared.uGlow.value = pop;
      // เม็ด: ก่อนมือจับใช้ท่าที่ลอยเข้ามา หลังจากนั้นยึดกับนิ้ว
      const p = o.pill, k = q > 0 ? 1 : 0; pill.rotation.z = k ? .035 * press : p.a - Math.PI / 2;
      if (k) { pill.position.set(px, 0, 0); pu.A.value.set(half, h * (1 + .06 * press), mix(53, 60, press), mix(1, .62, press)); }
      else { hand.updateMatrixWorld(); pill.position.copy(hand.worldToLocal(v3.set(...p.p))); pu.A.value.set(p.r[1] / u, p.r[0] / u, p.r[2] / u, 1); }
      pu.uB.value = mix(.62 * io(ramp(q, BURST * .25, BURST)), .42, pop); pu.uSeam.value = press; pu.uWrk.value = pop;
      pu.uTear.value = io(ramp(q, BURST - .012, BURST + .09));

      /* น้ำมันไหล */
      const T = o.t - o.tb, on = T > 0; group.userData.on = on; if (!on) return;
      const cx = hand.position.x, cy = hand.position.y, ox = cx + (px - half + 4) * u, oy = cy + NOZZLE[1] * u;
      merge.start();
      // หยดที่ปูดตรงปากรอยแตก: โตขึ้น หย่อนลง แล้วเลี้ยงสายที่ไหล
      const sw = io(ramp(T, 0, .42)), sag = io(ramp(T, .12, .9)), br = 1 + .04 * Math.sin(o.live * 2.3);
      merge.add(ox + 1 * u, oy, .1, 7.5 * sw * u, 1, 0, 0); merge.add(ox - (5 + 3 * sag) * u, oy - (1 + 3 * sag) * u, .1, 9.5 * sw * br * u, 1, 0, 0); merge.add(ox - (9 + 8 * sag) * u, oy - (3 + 11 * sag) * u, .1, 10.5 * sw * u, 0, 1, 0);
      const X = new Float32Array(SEG), Y = new Float32Array(SEG), Z = new Float32Array(SEG);
      const strand = (n, radius) => { for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dy = Y[b] - Y[a], d = Math.hypot(dx, dy) || 1e-6, g = d / (b - a); merge.add(X[i], Y[i], Z[i], radius(i, g), dx / d, dy / d, Math.max(1e-5, g)); } };
      for (const l of JETS) {
        const e = T - l.d; if (e <= 0) continue;
        const t1 = Math.min(e, l.dur), dt = t1 / (SEG - 1), cut = io(ramp(e, l.dur - .1, l.dur + .45)), grow = io(ramp(e, 0, .16)) * (1 - io(ramp(T, 1.9, 2.4)));      // ตอนท้ายกลืนเข้าสายหลัก
        for (let i = 0; i < SEG; i++) { const tau = i * dt, k = Math.exp(-tau / .27), p = at(Math.cos(l.a) * l.v * k - V0, Math.sin(l.a) * l.v * k, l.z * k, e - tau); const join = (1 - k) ** 2 * ramp(e, .3, 1.1); X[i] = mix(ox + p[0] * u, cx + (NOZZLE[0] - 38 * (1 - Math.exp(Math.min(0, p[1]) / 26))) * u, join); Y[i] = oy + p[1] * u; Z[i] = p[2] * u; }
        strand(SEG, (i, g) => {
          const f = i / (SEG - 1), v = g / u / Math.max(dt, 1e-5), thin = Math.sqrt(clamp(85 / Math.max(v, 1), .10, 1)), neck = 1 - .35 * Math.exp(-(((X[i] - ox) / u) ** 2 + ((Y[i] - oy) / u) ** 2) / 200), tip = 1 + .75 * Math.exp(-(((f - .015) / .05) ** 2));
          return l.r * u * io(ramp(thin, .36, .55)) * grow * thin * neck * tip * mix(1, clamp((1 - f) * 2.6), cut);
        });
      }
      for (const l of drops) {
        const e = T - l.d; if (e <= 0) continue;
        const p = at(...l.v, e), k = Math.exp(-DRAG * e), vx = l.v[0] * k, vy = l.v[1] * k - GRAVITY * e, v = Math.hypot(vx, vy) || 1;
        merge.add(ox + p[0] * u, oy + p[1] * u, p[2] * u, l.r * u * io(ramp(e, 0, .25)), vx / v, vy / v, 0, Math.min(.35, v / 1500));
      }
      // สายหลัก (ท่อ 3D ใน flow.js) ร่วมผิวเดียวกันด้วย จุดต่อจึงเนียน
      const D = rope.data, step = (rope.N - 1) / (ROPE - 1), g = i => Math.round(i * step) * 4;
      if (rope.mesh.visible) for (let i = 0; i < ROPE; i++) { const a = g(Math.max(0, i - 1)), b = g(Math.min(ROPE - 1, i + 1)), c = g(i), dx = D[b] - D[a], dy = D[b + 1] - D[a + 1], d = Math.hypot(dx, dy) || 1e-6; merge.add(D[c], D[c + 1], D[c + 2], D[c + 3], dx / d, dy / d, Math.max(1e-5, d / (i && i < ROPE - 1 ? 2 : 1))); }
    },
  };
}
