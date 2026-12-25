// หน้าตาของอวัยวะ 3D 3 แบบ (ลูกค้าขอ 25 ธ.ค. 2569: สมจริง · การ์ตูน · เข้าใจง่าย) ใช้กับหุ่นใน bodyLite.ts
//  real = ผิวฉ่ำมีรอยนูนและลายละเอียด แสงสะท้อนจากห้องสตูดิโอ
//  toon = สีสดไล่เงาเป็นชั้น เส้นขอบเข้ม มีหน้าตา
//  easy = สีเรียบอ่อน ให้เส้นเลือดเด่นที่สุด (คู่กับเลข 1 2 3 ในหน้าเว็บ)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type Look = 'real' | 'toon' | 'easy';
type Organ = 'Brain' | 'Heart' | 'Liver' | 'Kidney';
const isOrgan = (g: string): g is Organ => g === 'Brain' || g === 'Heart' || g === 'Liver' || g === 'Kidney';

// เส้นเลือดบนผิวอวัยวะ: ความหนา (เท่า) และรัศมีเล็กสุดที่ยังแสดง
export const ARTERY: Record<Look, { k: number; min: number }> = { real: { k: .72, min: 0 }, toon: { k: 1.2, min: 70 }, easy: { k: 1.6, min: 70 } };

const NOISE = `
float oh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float on(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(oh(i), oh(i + vec3(1,0,0)), f.x), mix(oh(i + vec3(0,1,0)), oh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(oh(i + vec3(0,0,1)), oh(i + vec3(1,0,1)), f.x), mix(oh(i + vec3(0,1,1)), oh(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

// ---------- สมจริง ----------
// gain/lift ปรับความสว่างของภาพผิวเดิมที่มืดเกินจริง · mott = ความเข้มของลายด่างบนผิว · bump = ผิวขรุขระละเอียด
const REAL: Record<Organ, { tint: number; gain: number; lift: number; mott: number; bump: number; rough: number; coat: number; tex?: string; n?: number }> = {
  Brain: { tint: 0xf6cdd3, gain: 1.04, lift: .94, mott: .14, bump: .1, rough: .5, coat: .45, tex: 'brain', n: 1.5 },
  Heart: { tint: 0xffd2c4, gain: 1.28, lift: .74, mott: .2, bump: .12, rough: .42, coat: .6, tex: 'heart', n: 1.3 },
  Liver: { tint: 0xffb096, gain: 1.75, lift: .78, mott: .3, bump: .14, rough: .4, coat: .55 },
  Kidney: { tint: 0xffae98, gain: 1.3, lift: .8, mott: .3, bump: .16, rough: .42, coat: .55 },
};

function realMaterial(src: THREE.MeshStandardMaterial, o: Organ, onTexture: () => void) {
  const r = REAL[o];
  const m = new THREE.MeshPhysicalMaterial({ color: src.color.clone().multiply(new THREE.Color(r.tint)), map: src.map, roughness: r.rough, metalness: 0, clearcoat: r.coat, clearcoatRoughness: .22, envMapIntensity: .55, side: THREE.DoubleSide });
  if (r.tex && src.map) {
    // ภาพผิวกับรอยนูนละเอียด (1024) โหลดตามมาทีหลัง ระหว่างนั้นใช้ภาพเล็กในไฟล์หุ่นไปก่อน
    const load = (n: string, srgb: boolean) => {
      const t = new THREE.Texture(); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
      t.wrapS = src.map!.wrapS; t.wrapT = src.map!.wrapT; t.offset.copy(src.map!.offset); t.repeat.copy(src.map!.repeat); t.rotation = src.map!.rotation; t.channel = src.map!.channel;
      const i = new Image(); i.onload = () => { t.image = i; t.needsUpdate = true; if (srgb) m.map = t; else { m.normalMap = t; m.normalScale.setScalar(r.n!); m.needsUpdate = true; } onTexture(); }; i.src = `/images/body3d/${r.tex}-${n}.webp`;
    };
    load('c', true); load('n', false);
  }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vOP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = `varying vec3 vOP;\n${NOISE}` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(${r.lift.toFixed(2)})) * ${r.gain.toFixed(2)};
        float mo = on(vOP * 95.) * .55 + on(vOP * 240.) * .3 + on(vOP * 620.) * .15;
        diffuseColor.rgb *= 1. + (mo - .5) * ${(r.mott * 2).toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, .82, .8), smoothstep(.45, .75, on(vOP * 60. + 7.)) * ${(r.mott * 1.6).toFixed(2)});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q = vOP * 900.; float h = on(q); vec3 gr = vec3(on(q + vec3(.6,0,0)) - h, on(q + vec3(0,.6,0)) - h, on(q + vec3(0,0,.6)) - h);
          normal = normalize(normal - (viewMatrix * vec4(gr, 0.)).xyz * ${r.bump.toFixed(2)}); }`)
      // แสงลอดเนื้อเยื่อที่ขอบ: เนื้อจริงขอบจะอมแดงอุ่น ไม่ดำ
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float f = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, .38, .3) * f * .55; }`);
  };
  m.customProgramCacheKey = () => `real-${o}`;
  return m;
}

// ---------- การ์ตูน / เข้าใจง่าย ----------
const FLAT: Record<'toon' | 'easy', Record<Organ | 'art' | 'vein' | 'other', [string, string]>> = {
  //            สีสว่าง     สีเงา
  toon: { Brain: ['#ffa9bd', '#e8718f'], Heart: ['#ff5a5f', '#cf2f45'], Liver: ['#d9704f', '#a84634'], Kidney: ['#e5766a', '#b64a4b'], art: ['#e3172b', '#a80d20'], vein: ['#5b8def', '#3a62bd'], other: ['#ffcf8a', '#e8a552'] },
  easy: { Brain: ['#fbd9d3', '#e9b3ab'], Heart: ['#f9c3bd', '#e5958f'], Liver: ['#eec0a8', '#d2957c'], Kidney: ['#f0bfb0', '#d59484'], art: ['#e0202c', '#b01020'], vein: ['#86aee8', '#5c86c6'], other: ['#f6e2bd', '#dfc18c'] },
};

function flatMaterial(look: 'toon' | 'easy', cols: [string, string], map: THREE.Texture | null, center: THREE.Vector3 | null) {
  const u = { cA: { value: new THREE.Color(cols[0]) }, cB: { value: new THREE.Color(cols[1]) }, op: { value: 1 }, ctr: { value: center ?? new THREE.Vector3() }, tMap: { value: map }, uvT: { value: map ? (map.updateMatrix(), map.matrix) : new THREE.Matrix3() } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, defines: { ...(map ? { FOLD: 1 } : {}), ...(center ? { SMOOTH: 1 } : {}), ...(look === 'toon' ? { TOON: 1, FA: '.13', FB: '.2' } : { FA: '.2', FB: '.34' }) },
    vertexShader: `uniform vec3 ctr; uniform mat3 uvT; varying vec3 vN, vV; varying vec2 vU;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vec3 n = normalize(mat3(modelMatrix) * normal);
        #ifdef SMOOTH
          n = normalize(mix(n, normalize(w.xyz - ctr), .55));
        #endif
        vU = (uvT * vec3(uv, 1.)).xy;
        vN = mat3(viewMatrix) * n; vec4 v = viewMatrix * w; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 cA, cB; uniform float op; uniform sampler2D tMap; varying vec3 vN, vV; varying vec2 vU;
      void main(){ vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.) n = -n;
        float d = dot(n, normalize(vec3(-.45, .7, .75))) * .5 + .5, f = 1. - max(dot(n, v), 0.);
        #ifdef TOON
          float w = fwidth(d) + .004; vec3 c = mix(cB * .8, cB, smoothstep(.34 - w, .34 + w, d)); c = mix(c, cA, smoothstep(.56 - w, .56 + w, d));
          float s = pow(max(dot(n, normalize(vec3(-.35, .55, .8))), 0.), 60.); c = mix(c, vec3(1.), smoothstep(.45, .55, s) * .75);
        #else
          vec3 c = mix(cB, cA, smoothstep(.2, .8, d)); c = mix(c, vec3(1.), pow(f, 3.) * .35);
        #endif
        #ifdef FOLD
          // ร่องสมองจากภาพผิวเดิม → เส้นหยักเรียบๆ
          vec3 t = texture2D(tMap, vU).rgb; float k = smoothstep(FA, FB, dot(t, vec3(.3, .5, .2)));
          #ifdef TOON
            c = mix(cB * .82, c, k);
          #else
            c = mix(cB * .93, c, k);
          #endif
        #endif
        gl_FragColor = vec4(c, op);
        #include <colorspace_fragment>
      }`,
  });
  return m;
}
const syncOpacity = (m: THREE.Mesh) => { m.onBeforeRender = () => { const mt = m.material as THREE.ShaderMaterial; mt.uniforms.op.value = mt.opacity; mt.uniformsNeedUpdate = true; }; };

// เส้นขอบการ์ตูน: ก้อนเดิมขยายออกเล็กน้อย เห็นเฉพาะด้านหลัง ความหนาคงที่บนจอ
function outline(m: THREE.Mesh, px: number) {
  const mt = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { op: { value: 1 }, px: { value: px } },
    vertexShader: `uniform float px; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(mat3(modelViewMatrix) * normal); v.xyz += n * px * -v.z * .001; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float op; void main(){ gl_FragColor = vec4(.2, .05, .07, op); }` });
  const o = new THREE.Mesh(m.geometry, mt); m.updateWorldMatrix(true, false); o.applyMatrix4(m.matrixWorld); syncOpacity(o);
  return o;
}

// หน้าตา: ตา แก้ม ปาก วางบนผิวด้านหน้า · u v = ตำแหน่งในกรอบอวัยวะ (-1..1) · s = ขนาดเทียบความสูง
const FACES: Partial<Record<Organ, { u: number; v: number; s: number }[]>> = {
  Brain: [{ u: 0, v: .12, s: .95 }], Heart: [{ u: .02, v: -.18, s: .8 }], Liver: [{ u: -.4, v: .16, s: .72 }], Kidney: [{ u: -.72, v: .02, s: .56 }, { u: .72, v: .02, s: .62 }],
};
// วงรีของหน้า (พิกัดโลก) ให้เส้นเลือดเว้นไว้ ไม่พาดทับตากับปาก
export function faceZones(g: string, meshes: THREE.Mesh[]) {
  const box = new THREE.Box3(); meshes.forEach((m) => box.expandByObject(m));
  const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(.5);
  return (FACES[g as Organ] ?? []).map((f) => ({ x: c.x + f.u * h.x, y: c.y + f.v * h.y - .03 * h.y * f.s, rx: h.y * f.s * .58, ry: h.y * f.s * .3 }));
}
function face(meshes: THREE.Mesh[], f: { u: number; v: number; s: number }) {
  const box = new THREE.Box3(); meshes.forEach((m) => box.expandByObject(m));
  const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(.5), ray = new THREE.Raycaster(), S = h.y * f.s;
  const g = new THREE.Group(), x0 = c.x + f.u * h.x, y0 = c.y + f.v * h.y;
  const z = (x: number, y: number) => { ray.set(new THREE.Vector3(x, y, box.max.z + .1), new THREE.Vector3(0, 0, -1)); const r = ray.intersectObjects(meshes, false)[0]; return r ? r.point.z : c.z; };
  const zf = Math.max(z(x0, y0), z(x0 - S * .3, y0), z(x0 + S * .3, y0), z(x0, y0 - S * .2));
  const add = (geo: THREE.BufferGeometry, col: string, x: number, y: number, dz: number, sx: number, sy: number) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col })); m.position.set(x0 + x * S, y0 + y * S, zf + dz * S); m.scale.set(sx * S, sy * S, .03 * S); g.add(m);
  };
  const ball = new THREE.SphereGeometry(1, 20, 14);
  for (const e of [-1, 1]) {
    add(ball, '#2b1216', e * .27, .04, .03, .085, .115);
    add(ball, '#ffffff', e * .27 - .025, .085, .06, .032, .038);
    add(ball, '#ff7f96', e * .46, -.12, .02, .09, .055);
  }
  const mouth = new THREE.TorusGeometry(1, .22, 8, 24, Math.PI); mouth.rotateZ(Math.PI);
  add(mouth, '#2b1216', 0, -.08, .03, .105, .095);
  return g.children.slice() as THREE.Mesh[];
}

// ใส่หน้าตาให้ทุกชิ้นในหุ่น · คืนชิ้นเสริม (เส้นขอบ หน้าตา) ให้ฉากเอาไปจางเข้าออกพร้อมอวัยวะ
export function applyLook(look: Look, o: { scene: THREE.Scene; renderer: THREE.WebGLRenderer; groups: Map<string, THREE.Mesh[]>; onTexture: () => void }) {
  const extra: { mesh: THREE.Mesh; grp: string; only?: boolean }[] = [];
  if (look === 'real') {
    const pm = new THREE.PMREMGenerator(o.renderer); const env = pm.fromScene(new RoomEnvironment(), .03).texture; pm.dispose();
    for (const [g, ms] of o.groups) for (const m of ms) {
      const src = m.material as THREE.MeshStandardMaterial;
      if (isOrgan(g) && src.map) m.material = realMaterial(src, g, o.onTexture);
      else m.material = new THREE.MeshPhysicalMaterial({ color: g.endsWith('Art') ? 0xa5161a : src.color.clone().multiplyScalar(1.25), map: src.map, roughness: .4, clearcoat: .6, clearcoatRoughness: .2, envMapIntensity: .55, side: THREE.DoubleSide });
      const mt = m.material as THREE.MeshPhysicalMaterial; mt.envMap = env; mt.forceSinglePass = true;
    }
    return extra;
  }
  for (const [g, ms] of o.groups) ms.forEach((m, i) => {
    const src = m.material as THREE.MeshStandardMaterial, organ = isOrgan(g) && (g !== 'Liver' || i === 0);
    const pal = FLAT[look], key = organ ? g as Organ : /Art/.test(g) ? 'art' : g === 'Vein' || (g === 'Liver' && !src.map) ? 'vein' : 'other';
    let ctr: THREE.Vector3 | null = null;
    if (organ && g === 'Brain') ctr = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
    m.material = flatMaterial(look, pal[key], g === 'Brain' ? src.map : null, ctr); (m.material as THREE.ShaderMaterial).forceSinglePass = true; syncOpacity(m);
    if (look === 'toon' && (organ || g === 'Liver')) extra.push({ mesh: outline(m, 2.6), grp: g, only: true });
  });
  if (look === 'toon') for (const [g, fs] of Object.entries(FACES)) for (const f of fs) for (const mesh of face(o.groups.get(g) ?? [], f)) extra.push({ mesh, grp: `${g}Face`, only: true });
  return extra;
}
