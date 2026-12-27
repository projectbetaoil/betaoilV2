// หน้าตาอวัยวะ 3D "แบบสมจริง" ตามส่วน anatomy ของเว็บต้นแบบที่ลูกค้าส่งมา (27 ธ.ค. 2569): เนื้อเยื่อฉ่ำ มีแสงสะท้อนจากไฟสตูดิโอ ภาพผิวจริงจากโมเดล
// คู่กับกรอบภาพอาการในหน้าเว็บ (organVessel.ts) · ใช้กับหุ่นใน bodyLite.ts
// ทำให้เบา: ไม่มี environment map และเงา · แสงสะท้อนคำนวณจากกล่องไฟในสูตร · ลายเนื้อเยื่ออ่านจากภาพลายแผ่นเดียวที่สร้างตอนเปิด
import * as THREE from 'three';

// เส้นเลือดบนผิวอวัยวะ: ความหนา (เท่า) และรัศมีเล็กสุดที่ยังแสดง (ตัดเส้นฝอยออก ให้ดูไม่รก)
export const ARTERY = { k: 1, min: 70 };

// แต่ละเนื้อเยื่อ: สีหลัก สีรอง ลาย (1 หลอดเลือด 2 เนื้อเรียบมีจ้ำ 3 กลีบเล็กของปอด 4 เส้นใยกล้ามเนื้อ 5 ก้อนย่อยแบบต่อม 6 กระดูก) ความสว่าง ความเงา
interface Tissue { a: string; b: string; kind: number; lit?: number; wet?: number }
const TISSUE: Record<string, Tissue> = {
  Brain: { a: '#ffffff', b: '#8a4a44', kind: 0, lit: 1.5, wet: .55 },
  Heart: { a: '#ffffff', b: '#6a1a16', kind: 0, lit: 2.2 },
  Liver: { a: '#9c3d2c', b: '#64201a', kind: 2, lit: 1.25 },
  Kidney: { a: '#ffffff', b: '#6a2018', kind: 0, lit: 1.9 },
  Lungs: { a: '#eda39d', b: '#b9635f', kind: 3, wet: .7 },
  Stomach: { a: '#e08a78', b: '#b04c40', kind: 4 },
  Esophagus: { a: '#d98a78', b: '#a8523f', kind: 4 },
  Duodenum: { a: '#dd8570', b: '#a9483c', kind: 4 },
  Pancreas: { a: '#efbd7c', b: '#bf7440', kind: 5, wet: .8 },
  Adrenal: { a: '#eab95e', b: '#b87d30', kind: 5, wet: .6 },
  Airway: { a: '#f1dcc6', b: '#d09a86', kind: 2, wet: .6 },
  Bone: { a: '#f4e8cd', b: '#cdb084', kind: 6, wet: .35 },
  Cartilage: { a: '#dcebf2', b: '#a3c2d3', kind: 6, wet: 1 },
  artery: { a: '#c52a22', b: '#8a1712', kind: 1, lit: 1.15 },
  vein: { a: '#5a5fa0', b: '#393a72', kind: 1, lit: 1.15 },
  gall: { a: '#8a9a48', b: '#56642a', kind: 2 },
};

// ภาพผิวละเอียด โหลดตามหลังหลังหุ่นขึ้นจอแล้ว
const DETAIL: Record<string, { color?: string; normal: string; bump: number }> = {
  Heart: { color: 'heart-color', normal: 'heart-normal', bump: .8 },
  Brain: { color: 'brain-color', normal: 'brain-normal', bump: 1 },
  Kidney: { normal: 'kidney-normal', bump: .6 },
};

// ภาพลายต่อกันได้ทุกด้าน: R = ขอบเซลล์, G = จ้ำนุ่ม, B = ระยะจากกลางเซลล์
function grainTexture() {
  const S = 256, N = 16, d = new Uint8Array(S * S * 4);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pts = Array.from({ length: N * N }, () => [rnd(), rnd()]);
  const grids = [4, 8, 16, 32].map((n) => ({ n, v: Array.from({ length: n * n }, rnd) }));
  const ease = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const px = x / S * N, py = y / S * N, ix = Math.floor(px), iy = Math.floor(py); let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((iy + j + N) % N) * N + (ix + i + N) % N], q = Math.hypot(ix + i + p[0] - px, iy + j + p[1] - py);
      if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q;
    }
    let f = 0, w = .5;
    for (const { n, v } of grids) {
      const gx = x / S * n, gy = y / S * n, i = Math.floor(gx), j = Math.floor(gy), u = ease(gx - i), t = ease(gy - j), at = (a: number, b: number) => v[(b % n) * n + a % n];
      f += w * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - t) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * t); w *= .55;
    }
    d.set([Math.min(255, (d2 - d1) * 420), Math.min(255, f * 235), Math.min(255, d1 * 255), 255], (y * S + x) * 4);
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function material(t: Tissue, grain: THREE.Texture, map: THREE.Texture | null) {
  map?.updateMatrix();
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true;
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, defines: { KIND: t.kind, ...(map ? { MAP: 1 } : {}) },
    uniforms: {
      md: { value: new THREE.Vector4(1, 1, 1, 0) }, cA: { value: new THREE.Color(t.a) }, cB: { value: new THREE.Color(t.b) }, op: { value: 1 }, lit: { value: t.lit ?? 1 }, wet: { value: t.wet ?? 1 },
      tMap: { value: map }, tNor: { value: flat }, bump: { value: 0 }, tGrain: { value: grain }, uvT: { value: map?.matrix ?? new THREE.Matrix3() },
    },
    vertexShader: `uniform mat3 uvT; varying vec3 vN, vV, vP, vO; varying vec2 vU;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = normalize(mat3(modelMatrix) * normal); vP = w.xyz;
        #ifdef MAP
          vU = (uvT * vec3(uv, 1.)).xy;
        #endif
        vN = mat3(viewMatrix) * vO; vec4 v = viewMatrix * w; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 cA, cB; uniform vec4 md; uniform float op, lit, wet, bump; uniform sampler2D tMap, tNor, tGrain; varying vec3 vN, vV, vP, vO; varying vec2 vU;
      vec3 grain(float s){ vec3 b = abs(vO); b *= b; b /= b.x + b.y + b.z; return texture2D(tGrain, vP.yz * s).rgb * b.x + texture2D(tGrain, vP.zx * s + .37).rgb * b.y + texture2D(tGrain, vP.xy * s + .71).rgb * b.z; }
      // กล่องไฟสตูดิโอที่สะท้อนบนผิวฉ่ำ
      float box(vec3 r, vec3 l, vec2 s){ float k = dot(r, l); vec3 x = normalize(cross(vec3(0., 1., 0.), l)), y = cross(l, x); vec2 q = abs(vec2(dot(r, x), dot(r, y)) / max(k, .01)); vec2 e = smoothstep(s * 1.5, s * .55, q); return e.x * e.y * step(.01, k); }
      void main(){ vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.) n = -n;
        vec3 q0 = dFdx(-vV), q1 = dFdy(-vV); vec3 n0 = n; float h = 0.; vec3 c = cA;
        #ifdef MAP
          c = texture2D(tMap, vU).rgb * cA;
          { vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 a = cross(q1, n), b = cross(n, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d == 0. ? 0. : inversesqrt(d);
            vec3 m = texture2D(tNor, vU).xyz * 2. - 1.; m.xy *= bump; n = normalize(T * (m.x * k) + B * (m.y * k) + n * m.z); }
        #endif
        vec3 g = grain(9.), f = grain(38.);
        #if KIND == 0
          c *= .82 + .36 * g.g;
        #elif KIND == 1
          c = mix(cB, cA, smoothstep(.25, .7, g.g * .5 + f.g * .5)); h = f.g * .25;
        #elif KIND == 2
          c = mix(cB, cA, smoothstep(.22, .72, g.g)); c *= .94 + .1 * smoothstep(0., .5, f.r); h = g.g * .5;
        #elif KIND == 3
          { vec3 l = grain(5.); float e = smoothstep(.3, .0, l.r); c = mix(cB, cA, smoothstep(.15, .7, g.g)); c = mix(c, cB * .62, e * .3); c = mix(c, cB * .5, smoothstep(.62, .8, f.g) * .25); h = -e * .2 + f.g * .25; }
        #elif KIND == 4
          { float s = texture2D(tGrain, vec2(vP.x * 60. + vP.z * 60., vP.y * 7.)).g, u = texture2D(tGrain, vec2(vP.x * 8., vP.y * 70. + vP.z * 30.)).g; c = mix(cB, cA, smoothstep(.2, .75, g.g * .5 + s * .3 + u * .2)); h = s * .35 + u * .3; }
        #elif KIND == 5
          { vec3 l = grain(7.); c = mix(cB, cA, smoothstep(.0, .45, l.r) * .75 + .25 * f.g); h = (1. - l.b) * 1.5 + f.g * .2; }
        #else
          c = mix(cB, cA, smoothstep(.12, .6, g.g * .6 + f.g * .4)); h = f.g * .15;
        #endif
        { float dx = dFdx(h), dy = dFdy(h); vec3 a = cross(q1, n), b = cross(n, q0); float d = dot(q0, a); n = normalize(abs(d) * n - .0011 * sign(d) * (dx * a + dy * b)); }
        c = mix(c, md.rgb * (.35 + 1.1 * dot(c, vec3(.3, .5, .2))), md.a * .8); // สีตามอาการ (organTags.ts)
        vec3 L = normalize(vec3(-.45, .7, .75)), R = reflect(-v, normalize(mix(n0, n, .3))); float nl = dot(n, L), nv = max(dot(n, v), 0.);
        vec3 deep = c * mix(vec3(1.25, .5, .42), vec3(1.), .35); // แสงซึมใต้ผิวด้านเงา
        vec3 o = c * vec3(1., .96, .9) * max(nl, 0.) * 1.15 + deep * smoothstep(-.7, .5, nl) * .42 + c * (.24 + .12 * n.y);
        o += c * vec3(.75, .88, 1.) * pow(1. - nv, 2.5) * max(dot(n, normalize(vec3(.8, .25, -.4))), 0.) * 1.6; // ไฟขอบ
        o *= lit;
        float F = .04 + .7 * pow(1. - nv, 5.);
        float s = box(R, normalize(vec3(-.5, .62, .6)), vec2(.3, .42)) * 7. + box(R, normalize(vec3(.85, .3, .42)), vec2(.13, .7)) * 3. + (.35 + .45 * R.y) * .55;
        o += vec3(1., .98, .95) * F * max(s, 0.) * wet;
        o += vec3(1., .95, .9) * pow(max(dot(n, normalize(L + v)), 0.), 24.) * .1 * wet;
        float p = max(o.r, max(o.g, o.b)); if (p > .72) o *= (1. - .0784 / (p - .44)) / p; // ส่วนสว่างไม่ขาวจนหาย
        o = mix(o, vec3(dot(o, vec3(.3, .55, .15))), .1 * smoothstep(.3, .9, p));
        gl_FragColor = vec4(o, op);
        #include <colorspace_fragment>
      }`,
  });
}

// เปลี่ยนวัสดุของทุกชิ้นในหุ่น (ยกเว้นผิวกาย) เป็นเนื้อเยื่อสมจริง
export function applyLook(groups: Map<string, THREE.Mesh[]>) {
  const grain = grainTexture();
  for (const [g, meshes] of groups) meshes.forEach((m, i) => {
    const map = (m.material as THREE.MeshStandardMaterial).map;
    // ตับมีหลายชิ้น: ชิ้นแรกคือตัวตับ ชิ้นที่ไม่มีภาพผิวคือหลอดเลือดดำ ที่เหลือคือถุงน้ำดีกับท่อ
    const key = g === 'Vein' || (g === 'Liver' && !map) ? 'vein' : g === 'Liver' && i ? 'gall' : g in TISSUE ? g : 'artery';
    const mt = material(TISSUE[key], grain, TISSUE[key].kind === 0 ? map : null);
    m.material = mt;
    // ฉากจางเข้าออกด้วย material.opacity: ส่งต่อให้ shader
    m.onBeforeRender = () => { mt.uniforms.op.value = mt.opacity; mt.uniformsNeedUpdate = true; };
  });
}

// โหลดภาพผิวละเอียดของหัวใจ สมอง ไต แล้วสลับเข้าไป (ระหว่างรอใช้ภาพเล็กในไฟล์หุ่น)
export function loadDetail(groups: Map<string, THREE.Mesh[]>, done: () => void) {
  const loader = new THREE.TextureLoader();
  const load = (name: string, set: (t: THREE.Texture) => void, color: boolean) => loader.load(`/models/body/tex/${name}.webp`, (t) => {
    t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace; set(t); done();
  });
  for (const [g, d] of Object.entries(DETAIL)) {
    const us = (groups.get(g) ?? []).map((m) => (m.material as THREE.ShaderMaterial).uniforms);
    if (d.color) load(d.color, (t) => us.forEach((u) => { u.tMap.value = t; }), true);
    load(d.normal, (t) => us.forEach((u) => { u.tNor.value = t; u.bump.value = d.bump; }), false);
  }
}
