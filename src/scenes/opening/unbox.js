// กล่องเปิดฝาด้านข้าง (ขวา) ซองเลื่อนออกทางนั้น ฉีกซอง แผงเลื่อนขึ้น เม็ดหลุดจากแผง และแผงยาข้างกล่องตอนจบ (three.js)
// ใช้พิกัดเดียวกับ scene.js: กล้องอยู่ที่ z=9 ระนาบ z=0 ตรงกับจอ กล่องขนาดเต็มกว้าง 2 หน่วย
import { modelsUrl } from './assets.js';
import * as THREE from 'three';
import { LIGHT, grab, bitmap, quiet, pick } from './base.js';

const W = 2, H = 1.428, D = .2298, TH = .009;

// แสงสะท้อนของสตูดิโอ อบไว้ล่วงหน้าเป็นภาพ ที่มาอยู่ใน studio-source.js (ครึ่งบน = สี ครึ่งล่าง = เลขยกกำลังของความสว่าง) เครื่องผู้ใช้จึงไม่ต้องคำนวณเอง
async function studio(file) {
  const { data: o, w, h } = await bitmap(await (await file).blob(), 'light');
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.HalfFloatType, /** @type {any} */(THREE.CubeUVReflectionMapping), THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter);
  t.needsUpdate = true; return t;
}
const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let k = 0; k < u.length; k++) u[k] = b.charCodeAt(k); return u.buffer; };
const floats = a => { const o = new Float32Array(a.length); for (let k = 0; k < o.length; k++) o[k] = a[k] / 32767; return o; };
function geometry(e) {                                    // models.json: ตำแหน่ง/ทิศผิว/uv แบบจำนวนเต็ม
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(floats(new Int16Array(bytes(e.p))), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(e.n)), 3, true));
  if (e.u) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(e.u)), 2, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(e.i)), 1));
  return g;
}

const tick = () => new Promise(r => setTimeout(r)).then(quiet);          // คืนจังหวะให้หน้าเว็บตอบสนองระหว่างงานแต่ละก้อน
const TEAR = .418;                                       // แนวฉีกซอง (สัดส่วนจากกึ่งกลาง ซองสูง 1)
const OUT = 1;                                           // เม็ดที่ถูกแกะ: แถวบน ช่องขวา
/** @typedef {[number, number, number]} Vec3 */
export async function createUnbox(canvas, loaded, early, late) {
  await tick();
  // ภาพมาถึงเมื่อไรค่อยเติม: กล่องขึ้นจอได้เลยโดยไม่ต้องรอภาพของแผงยา
  // after = รอไฟล์ชุดก่อนหน้าก่อน: เน็ตช้าจะได้ไม่แบ่งกำลังไปให้ไฟล์ที่ยังไม่ใช้
  const got = new Map(), load = (n, after) => {
    const t = new THREE.Texture(); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const job = (async () => {
      await after; const r = await (early[n] || grab(pick(n)));
      t.image = await bitmap(await r.blob(), { imageOrientation: 'flipY' }); t.needsUpdate = true;
    })();
    job.catch(() => {}); got.set(t, job); return t;
  };
  const light = studio(early.studio); light.catch(() => {});
  const arrived = list => Promise.all(list.map(t => got.get(t)));
  const printed = ['front-1654', 'front-r', 'front-n', 'left', 'right', 'top', 'bottom'].map(n => load(n)), [front, frontR, frontN, left, right, top, bottom] = printed;
  const faces = Promise.all([light, arrived(printed)]); faces.catch(() => {});
  const mj = faces.then(() => grab(modelsUrl)).then(r => r.json()); mj.catch(() => {});
  const back = load('back-1024', late), pouchTex = load('pouch', faces), blTex = load('blister', faces), hole = faces.then(() => grab(pick('blister-open'))).then(async r => bitmap(await r.blob(), { imageOrientation: 'flipY' })); hole.catch(() => {});
  Promise.all([mj, hole, arrived([pouchTex, blTex])]).then(loaded, () => {});       // กล่อง > ซองกับแผง > ช่วงบีบเม็ด (loaded) > หลังกล่องใช้ตอนจบ จึงมาหลังสุด (late)
  frontR.colorSpace = frontN.colorSpace = THREE.NoColorSpace;
  // ภาพของโมเดล (glTF) นับ v จากบนลงล่าง จึงพลิกกลับ
  // แผงที่แกะเม็ดบนขวาแล้ว: วาดรอยฟอยล์ขาดทับภาพแผงเดิม ไม่ต้องโหลดภาพแผงอีกทั้งใบ
  const blOpen = new THREE.CanvasTexture(document.createElement('canvas')); blOpen.flipY = false; blOpen.colorSpace = THREE.SRGBColorSpace; blOpen.anisotropy = 8;
  for (const t of [pouchTex, blTex, blOpen]) { t.repeat.y = -1; t.offset.y = 1; }
  blTex.repeat.x = blOpen.repeat.x = .965;       // ตัดขอบขาวด้านขวาของไฟล์ภาพแผง

  // ระหว่างรอไฟล์ภาพ เปิดการ์ดจอกับสร้างรูปทรงของกล่องไปก่อน ภาพมาถึงก็ขึ้นจอได้เลย
  const context = canvas.getContext('webgl2', { alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
  if (!context) throw new Error('no webgl2'); await tick();
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.debug.checkShaderErrors = false;                  // การถามข้อผิดพลาดของ shader ทำให้หน้าเว็บค้างรอการ์ดจอ
  await tick();
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 30);
  camera.position.z = 9;
  const gl = /** @type {WebGL2RenderingContext} */ (renderer.getContext());
  // รอการ์ดจอทำงานที่ค้างให้หมดแบบไม่ค้างหน้าเว็บ ถามค่าใดๆ ระหว่างที่มีงานค้าง เบราว์เซอร์จะหยุดรอทั้งหน้า
  const settle = async () => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); do await new Promise(r => setTimeout(r)); while (!gl.isContextLost() && gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED); gl.deleteSync(f); await quiet(); };
  const known = new Set(), prime = async (s, roots = [s]) => {              // คอมไพล์ shader เบื้องหลังทีละชิ้น แล้วอ่านรายชื่อตัวแปรทีละตัวก่อนวาดจริง
    const jobs = [], mats = new Set(), all = []; roots.forEach(q => q.traverse(o => { const m = o.material && [o.material].flat(); if (m && m.some(x => !mats.has(x))) { m.forEach(x => mats.add(x)); all.push(o); } }));
    for (const o of all) {
      const kids = o.children, mat = o.material; o.children = [];
      for (const m of new Set([mat].flat())) { o.material = m; try { jobs.push(renderer.compileAsync(o, camera, s).catch(() => {})); } finally { o.material = mat; } await tick(); }
      o.children = kids;
    }
    await Promise.all(jobs); await settle();                              // คอมไพล์เสร็จแล้วแต่คิวการ์ดจออาจยังมีงานอื่น ถามทันทีหน้าเว็บจะค้างรอ
    for (const p of [...renderer.info.programs]) if (!known.has(p)) { known.add(p); p.getUniforms(); p.getAttributes(); await settle(); }
  };
  scene.environmentIntensity = .95;
  const key = new THREE.DirectionalLight(0xfff3e0, 1.1); key.position.set(-2, 3, 4);
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0xcdbb94, .35));

  /* ---------- กล่อง: กระดาษแข็งพิมพ์ลาย ผนัง 5 ด้าน ปลายขวาเปิดได้: ฝาพร้อมลิ้น และหูพับบนล่าง ---------- */
  // ผิวพิมพ์: ขอบพับมน กระดาษไม่เรียบสนิท ตัวอักษรนูนเงาตาม front-n / front-r
  const print = (map, at, axis, extra = {}) => {
    const m = new THREE.MeshPhysicalMaterial({ map, roughness: .4, clearcoat: .55, clearcoatRoughness: .2, specularIntensity: .6, ...extra });
    m.onBeforeCompile = s => {
      s.uniforms.uAt = { value: new THREE.Vector3(...at) }; s.uniforms.uAx = { value: new THREE.Vector3(...axis) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uAt;varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position+uAt;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAx;uniform mat3 normalMatrix;varying vec3 vB;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 eD=vec3(${W / 2},${H / 2},${D / 2})-abs(vB),eK=(1.-uAx)*smoothstep(vec3(.03),vec3(0.),eD);float eM=max(eK.x,max(eK.y,eK.z));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.90,.82),.30*smoothstep(.72,1.,eM));                       // ขอบพับถลอกจางๆ
          diffuseColor.rgb*=mix(.95,1.05,smoothstep(-.75,.6,vB.y));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 eN=eK*eK*sign(vB)*.85+(1.-uAx)*.012*vec3(sin(vB.y*3.1+vB.x*1.7),sin(vB.x*2.6+1.),0.);normal=normalize(normal+normalMatrix*eN);`)
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal=normalize(clearcoatNormal+normalMatrix*eN);');
      if (extra.roughnessMap) s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor=.6*smoothstep(.34,.12,roughnessFactor)*smoothstep(.12,.40,diffuseColor.r-diffuseColor.b);');      // ตัวอักษรฟอยล์
    };
    m.customProgramCacheKey = () => 'print' + !!extra.roughnessMap;
    return m;
  };
  // เนื้อกระดาษด้านใน: เยื่อกระดาษละเอียด มืดลงตามความลึก (สีที่จุดยอด)
  await tick(); const pc = document.createElement('canvas'); pc.width = pc.height = 256; const pg2 = pc.getContext('2d'), pi = pg2.createImageData(256, 256);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < pi.data.length; k += 4) { const v = 243 + rnd() * 12; pi.data[k] = pi.data[k + 1] = pi.data[k + 2] = v; pi.data[k + 3] = 255; }
  pg2.putImageData(pi, 0, 0); for (let k = 0; k < 150; k++) { pg2.strokeStyle = `rgba(${rnd() > .5 ? '120,100,70' : '255,255,255'},${.03 + rnd() * .06})`; pg2.beginPath(); const x = rnd() * 256, y = rnd() * 256, r = rnd() * 6.3, l = 4 + rnd() * 12; pg2.moveTo(x, y); pg2.quadraticCurveTo(x + Math.cos(r) * l, y + Math.sin(r) * l, x + Math.cos(r + .5) * l * 1.6, y + Math.sin(r + .5) * l * 1.6); pg2.stroke(); }
  await tick(); const paper = new THREE.CanvasTexture(pc); paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.colorSpace = THREE.SRGBColorSpace; paper.anisotropy = 4;
  const board = new THREE.MeshStandardMaterial({ map: paper, bumpMap: paper, bumpScale: .22, color: '#fbf6ea', roughness: .95, vertexColors: true });
  const tint = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const v = f(p.getX(k), p.getY(k), p.getZ(k), k); c[k * 3] = v; c[k * 3 + 1] = v ** 1.12; c[k * 3 + 2] = v ** 1.35; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const wall = (w, h, d, x, y, z, side, map, extra) => {         // side = ลำดับด้านที่มีลายพิมพ์ของ BoxGeometry
    const g = new THREE.BoxGeometry(w, h, d, 14, 1, 1), n = g.attributes.normal, m = Array(6).fill(board), ax = [0, 0, 0]; ax[side >> 1] = 1; m[side] = print(map, [x, y, z], ax, extra);
    if (side > 3) { m[1] = m[2] = m[3] = new THREE.MeshStandardMaterial({ color: '#dcb80f', roughness: .5 }); }                                      // สันพับ: ลายพิมพ์ต่อเนื่อง ไม่เห็นเนื้อกระดาษ
    tint(g, (a, b, c, k) => n.getX(k) > .5 ? .98 : .16 + .70 * Math.exp((a + x - W / 2) / .3));           // ยิ่งลึกจากปากกล่องยิ่งมืด
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o;
  };
  await tick();
  const box = new THREE.Group(), i = TH / 2;
  box.add(
    wall(W, H, TH, 0, 0, D / 2 - i, 4, front, { roughnessMap: frontR, normalMap: frontN, normalScale: new THREE.Vector2(.7, .7), roughness: 1 }), wall(W, H, TH, 0, 0, -D / 2 + i, 5, back),
    wall(TH, H, D - 2 * TH, -W / 2 + i, 0, 0, 1, left),
    wall(W - TH, TH, D - 2 * TH, i, H / 2 - i, 0, 2, top), wall(W - TH, TH, D - 2 * TH, i, -H / 2 + i, 0, 3, bottom));

  await tick();
  /* แผ่นฝา: แผ่นกระดาษหนาที่โค้งตามรอยพับ คำนวณแนวพับใหม่ตามมุมเปิด
     half(s) = ครึ่งความกว้างที่ระยะ s · map(w,p,q) = วางลงในกล่อง (w ตามแนวสัน, p เข้าหาในกล่อง, q ระยะยื่นออกจากปากกล่อง) */
  const flap = (len, half, map, outer, uv, ao) => {
    const A = 36, B = 16, V = (A + 1) * (B + 1), mk = mat => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3)); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m; };
    const s = Array.from({ length: A + 1 }, (_, k) => len * k / A), at = (k, j) => (j / B * 2 - 1) * half(s[k]);
    const out_ = mk(outer), in_ = mk(board), U = new Float32Array(V * 2), U2 = new Float32Array(V * 2), C = new Float32Array(V * 3);
    for (let k = 0; k <= A; k++) for (let j = 0; j <= B; j++) { const q = k * (B + 1) + j, w = at(k, j), v = ao(s[k], w); U.set(uv(w, s[k]), q * 2); U2.set([w * 1.1 + .3, s[k] * 1.1 + .2], q * 2); C.set([v, v ** 1.12, v ** 1.35], q * 3); }
    out_.geometry.setAttribute('uv', new THREE.BufferAttribute(U, 2)); in_.geometry.setAttribute('uv', new THREE.BufferAttribute(U2, 2)); in_.geometry.setAttribute('color', new THREE.BufferAttribute(C, 3));
    // สันกระดาษรอบขอบ เห็นความหนา
    const rim = []; for (let k = 0; k <= A; k++) rim.push(k * (B + 1)); for (let j = 1; j <= B; j++) rim.push(A * (B + 1) + j); for (let k = A - 1; k >= 0; k--) rim.push(k * (B + 1) + B);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rim.length * 6), 3)); const ei = []; for (let k = 0; k < rim.length - 1; k++) ei.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3); eg.setIndex(ei);
    const edge = new THREE.Mesh(eg, new THREE.MeshStandardMaterial({ color: '#fbf7ec', roughness: .9, side: THREE.DoubleSide })); edge.frustumCulled = false;
    const g = /** @type {THREE.Group & { pose: (angle: (s: number) => number) => void }} */ (new THREE.Group()); g.add(out_, in_, edge);
    let wound = false;
    g.pose = angle => {                                  // angle(s) = ทิศของแผ่นที่ระยะ s: 0 ปิดราบ, PI/2 ตั้งตรง
      let p = 0, h = 0; const P = out_.geometry.attributes.position, Q = in_.geometry.attributes.position, a = [], ds = len / A;
      for (let k = 0; k <= A; k++) { const r = angle(s[k]); if (k) { const m = angle(s[k] - ds / 2); p += Math.cos(m) * ds; h += Math.sin(m) * ds; } a.push([p, h, r]); }
      a.forEach(([p, h, r], k) => { for (let j = 0; j <= B; j++) { const q = k * (B + 1) + j, w = at(k, j); P.setXYZ(q, .../** @type {Vec3} */ (map(w, p, h))); Q.setXYZ(q, .../** @type {Vec3} */ (map(w, p + Math.sin(r) * TH, h - Math.cos(r) * TH))); } });
      if (!wound) {                                     // เรียงจุดให้ด้านนอกหันออก ด้านในหันเข้า
        const v = k => new THREE.Vector3().fromBufferAttribute(P, k), o = v(0), n = v(B + 1).sub(o).cross(v(1).sub(o)), inward = new THREE.Vector3().fromBufferAttribute(Q, 0).sub(o), flip = n.dot(inward) > 0;
        const tri = f => { const t = []; for (let k = 0; k < A; k++) for (let j = 0; j < B; j++) { const q = k * (B + 1) + j, a = q, b = q + B + 1, c = q + 1, d = b + 1; f ? t.push(a, c, b, b, c, d) : t.push(a, b, c, c, b, d); } return t; };
        out_.geometry.setIndex(tri(flip)); in_.geometry.setIndex(tri(!flip)); wound = true;
      }
      const E = eg.attributes.position; rim.forEach((q, k) => { E.setXYZ(k * 2, P.getX(q), P.getY(q), P.getZ(q)); E.setXYZ(k * 2 + 1, Q.getX(q), Q.getY(q), Q.getZ(q)); });
      for (const o of [out_, in_, edge]) { o.geometry.attributes.position.needsUpdate = true; o.geometry.computeVertexNormals(); }
    };
    box.add(g); return g;
  };
  const plain = new THREE.MeshPhysicalMaterial({ map: right, roughness: .4, clearcoat: .55, clearcoatRoughness: .2 }), TL = .26, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const lid = flap(D + TL, s => { const q = s - D; return q < 0 ? H / 2 - .004 : H / 2 - .012 - .05 * sm(0, .05, q) - (q > TL - .1 ? .1 * (1 - Math.sqrt(Math.max(0, 1 - ((q - TL + .1) / .1) ** 2))) : 0); },
    (w, p, q) => [W / 2 + q, w, -D / 2 + p], plain, (w, s) => [Math.max(.03, 1 - s / D), w / H + .5],
    (s, w) => (1 - .32 * Math.exp(-s / .05)) * (1 - .30 * Math.exp(-(((s - D) / .013) ** 2))) * (s > D ? .95 : 1) * (1 - .06 * (w / H * 2) ** 4));
  await tick();
  const side = y => flap(.34, s => D / 2 - .012 - .035 * sm(.03, .10, s) - .03 * s / .34 - (s > .30 ? .04 * (1 - Math.sqrt(Math.max(0, 1 - ((s - .30) / .04) ** 2))) : 0),
    (w, p, q) => [W / 2 - TH * 1.6 + q, y * (H / 2 - p), w], plain, () => [.02, .04], s => 1 - .4 * Math.exp(-s / .06));
  const ears = [side(-1)]; await tick(); ears.push(side(1)); await tick();
  // k = 0 ปิด .. 1 เปิดสุด: ลิ้นฝาชี้ตรงเข้าในกล่องจนพ้นขอบหน้า แล้วค่อยคลี่ออก จึงไม่ทะลุผนังหน้า จากนั้นหูพับบนล่างกางตาม
  let lidAt = -1;
  const openLid = k => {
    if (k === lidAt) return; lidAt = k;
    const a = k * 1.98, un = sm(.6, 1, k), t = -Math.PI / 2 * (1 - un) + (a - .42) * un, e = sm(.5, 1, k) * 2.35;
    lid.pose(s => s < .02 ? Math.PI / 2 + (a - Math.PI / 2) * sm(-.004, .02, s) : s < D - .012 ? a - .10 * un * Math.sin(Math.PI * s / D) : a + (t - a) * sm(D - .012, D + .012, s) + .28 * un * Math.max(0, s - D) / TL);
    ears.forEach((o, n) => o.pose(s => Math.PI / 2 + (e * (n ? 1.04 : 1) - Math.PI / 2) * sm(-.004, .02, s) - .22 * s / .34 * un));
  };
  lid.pose(() => Math.PI / 2); await tick(); for (const o of ears) { o.pose(() => Math.PI / 2); await tick(); }      // จัดแนวพับครั้งแรกทีละแผ่น
  openLid(0); await tick();

  /* ---------- ซอง: ตัวซองกับแถบที่ฉีกใช้รูปทรงเดียวกัน ตัดกันที่แนวฉีก ---------- */
  const pg = new THREE.BufferGeometry();                    // รูปทรงซองกับแผงยามากับ models.json เติมใน prepare
  const foil = strip => {
    const m = new THREE.MeshPhysicalMaterial({ map: pouchTex, roughness: .34, metalness: .08, clearcoat: .6, clearcoatRoughness: .08, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position*.5;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float jag=${TEAR}+.004*sin(vP.x*60.)+.003*sin(vP.x*143.+1.)+.002*sin(vP.x*331.);
          if(vP.y${strip ? '<' : '>'}jag)discard;`)
        .replace('#include <map_fragment>', '#include <map_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb=vec3(.74,.74,.72);if(abs(vP.y-jag)<.0022)diffuseColor.rgb=vec3(.93,.92,.88);');
    };
    m.customProgramCacheKey = () => 'foil' + strip;
    return m;
  };
  const pouch = new THREE.Group(), body = new THREE.Mesh(pg, foil(false)), strip = new THREE.Mesh(pg, foil(true));
  body.scale.setScalar(.5); strip.scale.setScalar(.5);
  const peel = new THREE.Group(); peel.position.set(.315, TEAR, 0); strip.position.set(-.315, -TEAR, 0); peel.add(strip);
  pouch.add(body, peel);

  /* ---------- แผงยา: เม็ดบนขวาแยกไว้ ซ่อนเมื่อหลุดออกไป ---------- */
  await tick();
  const K = .5007, blister = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ map: blTex, roughness: .38, metalness: .35 });
  const plate = new THREE.Mesh(new THREE.BufferGeometry(), face);
  const plateBack = new THREE.Mesh(plate.geometry, new THREE.MeshStandardMaterial({ color: '#c9c9c9', roughness: .4, metalness: .5, side: THREE.BackSide }));
  // เม็ดทุกเม็ดใช้ผิวเจลเดียวกับเม็ดในมือ ขนาดและตำแหน่งทับเม็ดในภาพถ่ายพอดี ฐานอยู่ที่ผิวแผงจึงไม่เหลื่อมเป็นขอบซ้อนตอนแผงเอียง
  const CAP = new THREE.Vector3(.186, .121, .125), CZ = -.086, spots = [.672, .311, -.0385, -.39, -.7495].flatMap(y => [[-.2475, y], [.2455, y]]);
  const gel = new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { R: { value: CAP } },
    vertexShader: `uniform vec3 R;varying vec3 vP,vN;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position*R,1.);vP=w.xyz;vN=mat3(modelMatrix)*(position/R);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `${LIGHT}
      varying vec3 vP,vN;void main(){gl_FragColor=vec4(tone(gelcap(normalize(vP-vec3(0,0,9)),normalize(vN))),1.);}` });
  const ball = new THREE.SphereGeometry(1, 40, 28), pills = at => {
    const m = new THREE.InstancedMesh(ball, gel, at.length), q = new THREE.Matrix4(); at.forEach(([x, y], k) => m.setMatrixAt(k, q.makeTranslation(x, y, CZ))); m.frustumCulled = false; return m;
  };
  const caps = pills(spots.filter((_, k) => k !== OUT)), one = pills([spots[OUT]]);
  await tick();
  const dome = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: '#eef4ff', transparent: true, opacity: .2, roughness: .05, depthWrite: false }));
  blister.add(plate, plateBack, caps, one, dome); blister.children.forEach(o => o.scale.setScalar(K));

  // เม็ดที่หลุดออกจากแผง: ผิวเจลเดียวกัน ขึ้นแทนเม็ดในช่องพอดีตำแหน่งและขนาด
  const capC = new THREE.Vector3(...spots[OUT], CZ).multiplyScalar(K), v = new THREE.Vector3();
  const capR = { value: new THREE.Vector3(1, 1, 1) }, capsule = new THREE.Mesh(new THREE.SphereGeometry(1, 80, 56), new THREE.ShaderMaterial({ toneMapped: false, uniforms: { R: capR }, vertexShader: gel.vertexShader.replace('instanceMatrix*', ''), fragmentShader: gel.fragmentShader }));
  capsule.frustumCulled = false;

  /* ---------- เงานุ่มหลังวัตถุ ---------- */
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const g2 = sc.getContext('2d');
  const gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(96,58,6,.5)'); gr.addColorStop(.55, 'rgba(96,58,6,.2)'); gr.addColorStop(1, 'rgba(96,58,6,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
  const dot = new THREE.CanvasTexture(sc), shade = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: dot, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = -1; return m; };
  const sh = { box: shade(), pouch: shade(), blister: shade() };
  scene.add(box, pouch, capsule, blister, ...Object.values(sh));

  const put = (o, p) => { o.visible = !!p; if (p) { o.position.set(p.x, p.y, p.z || 0); o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); o.scale.setScalar(p.s); } };
  const shadow = (m, p, w, h, k) => { m.visible = !!p && k > .01; if (m.visible) { m.position.set(p.x + .12 * p.s, p.y - .2 * p.s, -1.1); m.scale.set(w * p.s, h * p.s, 1); m.rotation.z = p.rz || 0; m.material.opacity = k; } };
  camera.updateMatrixWorld();
  // เตรียมการ์ดจอทีละชิ้นตามลำดับเรื่อง: 0 กล่อง, 1 ซอง แผงยา และเม็ด, 2 หลังกล่อง (ใช้ตอนหมุนกล่องในฉากจบ)
  /** ชิ้นหลัก · ชิ้นที่ต้องเตรียมไปพร้อมกัน · ภาพผิวที่ต้องรอ @type {[THREE.Object3D | null, THREE.Object3D[], THREE.Texture[]][]} */
  const parts = [[box, [sh.box], printed], [pouch, [sh.pouch, blister, sh.blister, capsule], [pouchTex, blTex, blOpen]], [null, [], [back]]];
  let stocked = false;                                      // ซองกับแผงยาพร้อมหรือยัง: ก่อนนั้นไม่วาด ไม่อย่างนั้นการ์ดจอต้องคอมไพล์ผิวฟอยล์กลางเฟรมแรก
  const prepare = async k => {
    const [o, extra, maps] = parts[k];
    if (!k) { scene.environment = await light; for (const t of [scene.environment, paper, dot]) { renderer.initTexture(t); await settle(); } }
    else if (k === 1) {
      const e = await mj; await tick(); body.geometry = strip.geometry = geometry(e.pouch[0]); await tick();
      const h = /** @type {ImageBitmap} */ (await hole); await got.get(blTex); const c = /** @type {any} */(blOpen.image), b = /** @type {any} */(blTex.image), z = b.width / 512; c.width = b.width; c.height = b.height;
      const g = c.getContext('2d'); g.drawImage(b, 0, 0); g.drawImage(h, 256 * z, (884 - 220) * z, 200 * z, 148 * z); blOpen.needsUpdate = true; await tick();
      plate.geometry = plateBack.geometry = geometry(e.blister[0]); await tick(); dome.geometry = geometry(e.blister[1]);
      await tick();
    }
    if (o) await prime(scene, [o, ...extra]);
    for (const t of maps) { await got.get(t); renderer.initTexture(t); await settle(); }
    if (k === 1) stocked = true;
  };
  await prepare(0);

  return {
    renderer, camera, prime, settle, prepare, capR: CAP.clone().multiplyScalar(K),
    size(w, h, half, dpr) {
      renderer.setDrawingBufferSize(w, h, dpr);
      camera.fov = 2 * Math.atan(half / 9) * 180 / Math.PI; camera.aspect = w / h; camera.updateProjectionMatrix();
    },
    // ตำแหน่งเม็ดที่จะหลุดในโลกจริง เมื่อแผงอยู่ในท่า p
    capAt(p) { put(blister, p); blister.updateMatrixWorld(); v.copy(capC); blister.localToWorld(v); return [v.x, v.y, v.z]; },
    render(s) {
      put(box, s.box); put(pouch, stocked && s.pouch); put(blister, stocked && s.blister); openLid(s.lid);
      if (s.pouch) {
        const q = s.tear, fly = Math.max(0, q - 1);          // 0..1 ฉีกจากซ้ายไปขวา, 1..2 แถบหลุดปลิวออก
        peel.rotation.set(0, -Math.min(1, q) * .5 - fly * 1.2, -Math.min(1, q) * .42 - fly * 1.1);
        peel.position.set(.315 + fly * 1.1, TEAR + fly * .35 - fly * fly * 1.5, .02 + fly * .5); peel.visible = q < 1.99;
      }
      one.visible = !s.popped; face.map = s.popped ? blOpen : blTex;
      const c = s.capsule; capsule.visible = !!c; if (c) { capsule.position.fromArray(c.p); capsule.rotation.z = c.a; capR.value.fromArray(c.r); }
      shadow(sh.box, s.box, 2.9, 2.2, s.shade); shadow(sh.pouch, s.pouch, 1.15, 1.6, s.shade * .8); shadow(sh.blister, s.blister, 1.1, 1.6, s.shade * .8);
      renderer.autoClear = !s.over; renderer.render(scene, camera); renderer.autoClear = true;
    },
  };
}
