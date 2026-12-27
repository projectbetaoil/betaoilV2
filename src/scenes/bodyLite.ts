// หุ่นแก้ว 3D แบบเบา (หน้า /body/3d/)
// รูปทรงทั้งหมดถูกจัดเตรียมไว้ล่วงหน้าเป็นไฟล์เดียว public/models/body/body-lite.glb (~0.76 MB, meshopt · ลดรายละเอียดด้วย gltf-transform simplify --ratio 0.5 --error 0.0005 แล้ว meshopt ใหม่ 23 ธ.ค. 2569)
// ด้วย scripts/bake-body.cjs + scripts/bake-body-pack.mjs จากฉากต้นแบบตัวเต็ม (src/scenes/innerBody.js)
// ทำให้ลื่น:
//  - ไม่คำนวณรูปทรงตอนเปิด ไม่มีเงา ไม่มี post-processing ไม่มี environment map
//  - วัสดุมาตรฐาน + fresnel เล็กๆ ที่ผิว (shader สั้น คอมไพล์เร็ว) และคอมไพล์ล่วงหน้าก่อนโชว์
//  - วาดเฉพาะตอนมีอะไรขยับ (กล้องบิน หมุน เฟด) นิ่งแล้วหยุดวาด · pixel ratio ไม่เกิน 1.5
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { applyLook, loadDetail, ARTERY } from './organLook';
import baked from '@/data/organArteries.json';
import { extraArteries, extraParts } from './organExtras';

const arteries = { ...baked, ...extraArteries };

export type BodyKey = 'all' | 'brain' | 'neck' | 'heart' | 'lung' | 'stomach' | 'liver' | 'pancreas' | 'kidney' | 'knee' | 'hand' | 'skin';
interface Opts {
  onSelect?: (k: BodyKey) => void;
  onReady?: () => void;
  onError?: (e: unknown) => void;
  // ตำแหน่งบนจอของทุกจุดในมุมทั้งร่าง (ทุกเฟรมที่ฉากขยับ) ให้หน้าเว็บลากเส้นไปหาป้ายชื่อ
  onHots?: (p: Record<string, { x: number; y: number }>) => void;
  // จุดบนเส้นเลือดของอวัยวะที่เลือกอยู่ (px ในพื้นที่วาด) ให้หน้าเว็บวาดวงซูมต่อจากจุดนี้ · null = ไม่ได้ดูอวัยวะ
  onSpot?: (p: { x: number; y: number } | null) => void;
}

const URL_MODEL = '/models/body/body-lite.glb';
// ส่วนที่ไฮไลต์เมื่อเลือกแต่ละจุด + ความทึบของผิวในมุมนั้น
const GROUPS: Record<Exclude<BodyKey, 'all'>, { parts: string[]; skin: number; radius?: number }> = {
  brain: { parts: ['Brain', 'brainArt'], skin: 0 },
  neck: { parts: ['HeadArteries', 'ArteryBranches', 'Artery'], skin: .3, radius: .16 },
  heart: { parts: ['Heart', 'heartArt'], skin: 0 },
  liver: { parts: ['Liver', 'liverArt'], skin: 0 },
  kidney: { parts: ['Kidney', 'Adrenal', 'kidneyArt'], skin: 0 },
  hand: { parts: ['LimbArteries'], skin: .3, radius: .22 },
  lung: { parts: ['Lungs', 'Airway', 'lungArt'], skin: 0 },
  stomach: { parts: ['Stomach', 'Esophagus', 'stomachArt'], skin: 0 },
  pancreas: { parts: ['Pancreas', 'Duodenum', 'pancreasArt'], skin: 0 },
  knee: { parts: ['Bone', 'Cartilage'], skin: .3, radius: .13 },
  skin: { parts: ['LimbArteries'], skin: 1, radius: .13 },
};

// อวัยวะที่ปั้นเพิ่มซ้อนกับของเดิม: มุมทั้งร่างให้จางหรือซ่อนไว้ จะได้ไม่บังหัวใจและตับ
const HOME_OP: Record<string, number> = { Liver: .5, Stomach: .4, Pancreas: .4, Kidney: .5, Adrenal: .4, liverArt: 0, kidneyArt: 0, Lungs: .22, Airway: .4, lungArt: 0, Esophagus: 0, Duodenum: 0, stomachArt: 0, pancreasArt: 0, Bone: 0, Cartilage: 0 };
// ตำแหน่งจุดที่ไม่มีในไฟล์หุ่น (จุดของไตเลื่อนลงให้พ้นตับและตับอ่อน)
const ANCHORS: Record<string, [number, number, number]> = { lung: [-.078, 1.36, -.05], stomach: [.062, 1.21, -.06], pancreas: [-.012, 1.138, -.09], kidney: [-.066, 1.088, -.125], knee: [.137, .5, -.08], skin: [-.31, 1.225, -.09] };

// จุดที่ซูมเข้าไปในเส้นเลือด: สมอง หัวใจ ตับ ไต มาจาก organArteries.json · ท้ายทอยกับมือใช้เส้นเลือดที่มีในหุ่นอยู่แล้ว
const SPOTS: Partial<Record<BodyKey, THREE.Vector3>> = { neck: new THREE.Vector3(.0285, 1.478, -.128), hand: new THREE.Vector3(.435, 1.1, -.01), knee: new THREE.Vector3(.137, .492, -.095), skin: new THREE.Vector3(-.29, 1.235, -.09) };
for (const [k, a] of Object.entries(arteries)) SPOTS[k as BodyKey] = new THREE.Vector3().fromArray(a.focus!).multiplyScalar(k in extraArteries ? 1 : 1e-4);

// เส้นเลือดแตกแขนงบนผิวอวัยวะ: พิกัดเตรียมไว้แล้ว (scripts/bake-organ-arteries.mjs) ที่นี่แค่ทำเป็นท่อปลายเรียวแล้วรวมเป็นชิ้นเดียว
function arteryMesh(lines: { r: number[]; p: number[] }[]) {
  const kept = lines.filter((l) => l.r[0] >= ARTERY.min), geos: THREE.BufferGeometry[] = kept.map(({ r, p }) => {
    const pts = Array.from({ length: p.length / 3 }, (_, i) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).multiplyScalar(1e-4));
    const seg = pts.length * 2, sides = 10, curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, seg, 1, sides);
    // TubeGeometry รัศมีเท่ากันทั้งเส้น: ย่อแต่ละวงเข้าหาแกนให้ปลายเรียว
    const pos = g.attributes.position, nor = g.attributes.normal, c = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const rad = (r[0] + (r[1] - r[0]) * i / seg) * 1e-5 * ARTERY.k; curve.getPointAt(i / seg, c);
      for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; pos.setXYZ(n, c.x + nor.getX(n) * rad, c.y + nor.getY(n) * rad, c.z + nor.getZ(n) * rad); }
    }
    return g;
  });
  // ปลายเส้นและรอยต่อเป็นมน ไม่เห็นหน้าตัดเหลี่ยม
  for (const { r, p } of kept) for (const [i, rad] of [[0, r[0]], [p.length / 3 - 1, r[1]]]) { const s = new THREE.SphereGeometry(rad * 1e-5 * ARTERY.k, 10, 8); s.translate(p[i * 3] * 1e-4, p[i * 3 + 1] * 1e-4, p[i * 3 + 2] * 1e-4); geos.push(s); }
  const out = mergeGeometries(geos); geos.forEach((g) => g.dispose());
  return out;
}

export function mountBodyLite(root: HTMLElement, opts: Opts = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ขนาดพื้นที่วาด: จำไว้ อัปเดตตอนเปลี่ยนขนาดจอเท่านั้น (อ่านขนาดหลังขยับจุดกระพริบทุกเฟรมจะบังคับให้เบราว์เซอร์คำนวณหน้าใหม่ = กระตุก)
  let sw = root.clientWidth || 1, sh0 = root.clientHeight || 1;
  const W = () => sw, H = () => sh0;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  // มือถือ/แท็บเล็ต (จอสัมผัส) จอละเอียดมาก: วาดที่ 1.5 เท่าพอ (ลบรอยหยักขอบด้วย antialias) วาดเฉพาะตอนมีอะไรขยับ
  const touch = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 1.75));
  renderer.setSize(W(), H());
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  root.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x8a7350, 1.6));
  const key = new THREE.DirectionalLight(0xfff3e6, 2.2); key.position.set(-1.5, 2.5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe6ff, 1.6); rim.position.set(2, 1.5, -3); scene.add(rim);

  const camera = new THREE.PerspectiveCamera(30, W() / H(), .05, 40);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false; controls.minDistance = .3; controls.maxDistance = 14; // จอเตี้ยที่ต้องถอยกล้องไกลให้หุ่นพอดีพื้นที่ว่าง (เดิม 7 ทำให้หุ่นล้นแผง)

  // ---------- วาดเฉพาะตอนจำเป็น ----------
  let running = false, settleFrames = 0;
  const kick = () => { settleFrames = 30; if (!running && !document.hidden) { running = true; requestAnimationFrame(frame); } };
  controls.addEventListener('change', kick);

  // ---------- สถานะ ----------
  let cur: BodyKey = 'all';
  const goal = { pos: new THREE.Vector3(), tgt: new THREE.Vector3() };
  let flying = false;
  const groupMeshes = new Map<string, THREE.Mesh[]>();
  const allParts: THREE.Mesh[] = [];
  let skin: THREE.Mesh | null = null, skinMat: THREE.MeshStandardMaterial | null = null;
  const anchors: Record<string, THREE.Vector3> = {};
  let bodyBox = new THREE.Box3();
  // พื้นที่ที่แผงข้อมูลบังอยู่ (px): x = ครึ่งความกว้างแผงด้านขวา, y = ครึ่งความสูงแผงด้านล่าง → เลื่อนภาพให้อวัยวะอยู่กลางพื้นที่ที่เหลือ
  const inset = { x: 0, y: 0 }, insetNow = { x: 0, y: 0 };
  const applyInset = () => { if (insetNow.x || insetNow.y) camera.setViewOffset(W(), H(), insetNow.x, insetNow.y, W(), H()); else camera.clearViewOffset(); };

  let crop = 1; // ส่วนของหุ่นจากหัวลงมาที่อยากให้เห็นในมุมทั้งร่าง (มือถือซูมครึ่งบน)
  const homeView = () => {
    const tanV = Math.tan(camera.fov * Math.PI / 360), a = camera.aspect;
    const s = bodyBox.getSize(new THREE.Vector3()), c = bodyBox.getCenter(new THREE.Vector3());
    s.y *= crop; c.y = bodyBox.max.y - s.y / 2;
    // พื้นที่ที่แผงด้านล่าง/ด้านข้างไม่ได้บัง (มือถือ: แผงเลือกจุดอยู่ครึ่งล่าง หุ่นต้องพอดีครึ่งบน)
    // inset.y > 0 (มือถือ): เว้นหัวจอ 64px ให้ปุ่มกลับ/ชื่อหน้า ด้วย (หน้าเลื่อนศูนย์กลางลงตามที่หน้าเว็บส่งมา)
    const fh = Math.max(.3, (H() - 2 * inset.y - (inset.y ? 128 : 0)) / H()), fw = Math.max(.35, (W() - 2 * inset.x) / W());
    const d = Math.max((s.y / 2 * 1.1) / (tanV * fh), (s.x * .92 / 2 * 1.06) / (tanV * a * fw)) + .25;
    const dir = new THREE.Vector3(-.5, 0, .866);
    goal.tgt.set(c.x, c.y, c.z); goal.pos.copy(dir).multiplyScalar(d).add(new THREE.Vector3(c.x, c.y + .05, c.z));
  };
  const focusView = (k: Exclude<BodyKey, 'all'>) => {
    const g = GROUPS[k]; const box = new THREE.Box3();
    if (g.radius && anchors[k]) box.setFromCenterAndSize(anchors[k], new THREE.Vector3(g.radius * 2, g.radius * 2, g.radius * 2));
    else for (const n of g.parts) for (const m of groupMeshes.get(n) || []) box.expandByObject(m);
    if (box.isEmpty()) return homeView();
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const fh = Math.max(.3, (H() - 2 * inset.y - (inset.y ? 36 : 0)) / H()), fw = Math.max(.35, (W() - 2 * inset.x) / W());
    const tanV = Math.tan(camera.fov * Math.PI / 360);
    const d = Math.max(s.y * .62 / (tanV * fh), s.x * .62 / (tanV * camera.aspect * fw), .32) + s.z / 2;
    goal.tgt.copy(c); goal.pos.set(c.x, c.y + s.y * .08, c.z + d);
    if (k === 'neck') goal.pos.set(c.x - d * .8, c.y + s.y * .1, c.z - d * .6); // ท้ายทอย: มองจากด้านหลังเฉียงๆ
  };

  function setInset(x: number, y: number, c = 1) {
    // แผงเปลี่ยนขนาด (ฟอนต์โหลดเสร็จ หมุนจอ): จัดมุมกล้องใหม่ให้พอดีพื้นที่ที่เหลือ
    const changed = Math.abs(x - inset.x) > 1 || Math.abs(y - inset.y) > 1 || c !== crop;
    inset.x = x; inset.y = y; crop = c;
    if (changed && bodyBox.isEmpty() === false) { if (cur === 'all') homeView(); else focusView(cur); flying = true; } if (reduced) { insetNow.x = x; insetNow.y = y; applyInset(); } kick(); }
  // snap: ข้ามการบินกล้องและการจาง (ใช้ตอนเปิดหน้ามาที่อวัยวะเลย จะได้ไม่เห็นทั้งร่างซ้อนกับอวัยวะระหว่างบิน)
  let snap = false;
  // จุดหนึ่ง → อีกจุด: ซูมออกมาทั้งร่างก่อน แล้วค่อยซูมเข้าจุดใหม่ (wireframe 23 ธ.ค. 2569) · via = จุดที่รอซูมเข้า
  let via: Exclude<BodyKey, 'all'> | null = null;
  // สีของอวัยวะตามอาการ (null = สีปกติ)
  const mood = new THREE.Color(); let moodTo = 0;
  const setMood = (m: [string, number] | null) => { if (m) mood.set(m[0]); moodTo = m?.[1] ?? 0; kick(); };
  function select(k: BodyKey, instant = false) {
    via = null;
    if (!instant && !reduced && k !== 'all' && cur !== 'all' && cur !== k) {
      via = k; cur = 'all'; homeView(); flying = true; opts.onSelect?.(k); kick(); return;
    }
    cur = k;
    if (instant) { insetNow.x = inset.x; insetNow.y = inset.y; applyInset(); snap = true; }
    if (k === 'all') homeView(); else focusView(k);
    flying = true;
    if (reduced || instant) { camera.position.copy(goal.pos); controls.target.copy(goal.tgt); flying = false; controls.update(); }
    opts.onSelect?.(k);
    kick();
  }

  // ---------- โหลดโมเดล ----------
  let dead = false; // dispose() แล้ว
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(URL_MODEL, async (gltf) => {
    if (dead) return;
    const rootObj = gltf.scene; scene.add(rootObj);
    rootObj.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const grp = (m.userData.group || m.parent?.userData.group || m.name) as string;
      const src = m.material as THREE.MeshStandardMaterial;
      if (grp === 'Skin') {
        skin = m;
        skinMat = new THREE.MeshStandardMaterial({ color: 0x8fc3f2, roughness: .35, metalness: 0, transparent: true, depthWrite: false, side: THREE.FrontSide });
        skinMat.onBeforeCompile = (sh) => {
          sh.uniforms.uFade = { value: 1 }; skinMat!.userData.sh = sh;
          sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
            float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.7);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.82,.92,1.), fres*.5) + vec3(.03,.08,.16)*fres;
            gl_FragColor.a = clamp(.3 + .66*fres, 0., .92) * uFade;`);
        };
        m.material = skinMat; m.renderOrder = 10;
        // เขียนความลึกของผิวก่อน: โพรงปากกับเบ้าตาด้านในจะไม่ซ้อนขึ้นมาเป็นแผ่นสี่เหลี่ยมบนหน้า (transparent = วาดหลังอวัยวะที่จางอยู่ ไม่บังมัน)
        const front = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })); front.renderOrder = 9; front.raycast = () => {}; queueMicrotask(() => m.add(front));
        return;
      }
      const mat = new THREE.MeshStandardMaterial({ color: src.color, map: src.map, roughness: grp === 'Brain' ? .6 : .38, metalness: 0, side: THREE.DoubleSide, transparent: false });
      // ตอนจางเป็นแบบโปร่ง three.js จะวาดสองด้านแยกสองรอบ (เท่ากับวาดซ้ำ): ให้วาดรอบเดียวพอ ภาพแทบไม่ต่าง
      mat.forceSinglePass = true;
      m.material = mat; m.renderOrder = 5; m.userData.grp = grp; m.userData.op = 1;
      allParts.push(m);
      if (!groupMeshes.has(grp)) groupMeshes.set(grp, []);
      groupMeshes.get(grp)!.push(m);
    });
    for (const [g, geo] of extraParts()) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
      m.renderOrder = 5; m.userData.grp = g; m.userData.op = 1;
      scene.add(m); allParts.push(m); groupMeshes.set(g, [...(groupMeshes.get(g) ?? []), m]);
    }
    for (const [k, a] of Object.entries(arteries)) {
      const m = new THREE.Mesh(arteryMesh(a.lines), new THREE.MeshStandardMaterial());
      m.renderOrder = 6; m.userData.grp = `${k}Art`; m.userData.op = 1;
      scene.add(m); allParts.push(m); groupMeshes.set(`${k}Art`, [m]);
    }
    applyLook(groupMeshes);
    bodyBox = skin ? new THREE.Box3().setFromObject(skin) : new THREE.Box3().setFromObject(rootObj);
    const A = (rootObj.userData.anchors || gltf.parser.json.scenes?.[0]?.extras?.anchors || {}) as Record<string, number[]>;
    for (const [k, v] of Object.entries({ ...A, ...ANCHORS })) anchors[k] = new THREE.Vector3().fromArray(v);
    homeView(); camera.position.copy(goal.pos); controls.target.copy(goal.tgt); controls.update();
    // คอมไพล์ shader ทั้งหมดก่อนโชว์ (เครื่องที่รองรับจะคอมไพล์ขนานกัน ไม่ค้างจอ)
    // คอมไพล์ทั้งแบบทึบและแบบโปร่ง (ตอนเลือกอวัยวะ ส่วนอื่นจะจางเป็นแบบโปร่ง ถ้าไม่เตรียมไว้ มือถือจะค้างตอนกดครั้งแรก)
    const setTr = (tr: boolean) => { for (const m of allParts) { const mt = m.material as THREE.MeshStandardMaterial; mt.transparent = tr; mt.depthWrite = !tr; mt.needsUpdate = true; } };
    try { setTr(true); await renderer.compileAsync(scene, camera); } catch { /* ไม่รองรับก็ข้าม */ }
    setTr(false);
    try { await renderer.compileAsync(scene, camera); } catch { /* ไม่รองรับก็ข้าม */ }
    select('all');
    opts.onReady?.();
    loadDetail(groupMeshes, () => { if (!dead) kick(); });
  }, undefined, (e) => opts.onError?.(e));

  // ---------- เฟรม ----------
  const tmp = new THREE.Vector3();
  let last = performance.now();
  function frame(now: number) {
    if (gone) { running = false; return; }
    const dt = Math.min((now - last) / 1000, .05); last = now;
    let busy = false;
    if (flying) {
      const k = 1 - Math.pow(.004, dt);
      camera.position.lerp(goal.pos, k); controls.target.lerp(goal.tgt, k);
      if (via && camera.position.distanceTo(goal.pos) < .25) { const n = via; cur = n; via = null; focusView(n); }
      else if (camera.position.distanceTo(goal.pos) < .002 && controls.target.distanceTo(goal.tgt) < .002) flying = false;
      busy = true;
    }
    if (Math.abs(insetNow.x - inset.x) > .5 || Math.abs(insetNow.y - inset.y) > .5) {
      const k = 1 - Math.pow(.004, dt); insetNow.x += (inset.x - insetNow.x) * k; insetNow.y += (inset.y - insetNow.y) * k; applyInset(); busy = true;
    } else if (insetNow.x !== inset.x || insetNow.y !== inset.y) { insetNow.x = inset.x; insetNow.y = inset.y; applyInset(); }
    busy = controls.update() || busy;
    // เฟดผิวและอวัยวะที่ไม่ได้เลือก
    const g = cur === 'all' ? null : GROUPS[cur];
    const kf = reduced || snap ? 1 : Math.min(1, dt * 6); snap = false;
    if (skinMat?.userData.sh) {
      const u = skinMat.userData.sh.uniforms.uFade; const to = g ? g.skin : 1;
      if (Math.abs(u.value - to) > .005) { u.value += (to - u.value) * kf; busy = true; } else u.value = to;
      skin!.visible = u.value > .01;
    }
    for (const m of allParts) {
      const to = !g ? HOME_OP[m.userData.grp] ?? 1 : g.parts.includes(m.userData.grp) ? 1 : g.skin ? .07 : 0; // ดูอวัยวะเดี่ยว: ซ่อนส่วนอื่นให้หมด ภาพจะไม่รก
      let op = m.userData.op as number;
      if (Math.abs(op - to) > .005) { op += (to - op) * kf; busy = true; } else op = to;
      m.userData.op = op;
      const mat = m.material as THREE.MeshStandardMaterial;
      const tr = op < .999;
      if (mat.transparent !== tr) { mat.transparent = tr; mat.depthWrite = !tr; mat.needsUpdate = true; }
      mat.opacity = op; m.visible = op > .02;
    }
    // ย้อมสีอวัยวะตามอาการที่กด เส้นเลือดย้อมครึ่งเดียว
    for (const m of allParts) {
      const v = (m.material as THREE.ShaderMaterial).uniforms?.md?.value as THREE.Vector4 | undefined; if (!v) continue;
      const to = g?.parts.includes(m.userData.grp) ? moodTo * (/Art/.test(m.userData.grp) ? .5 : 1) : 0;
      if (moodTo) v.set(mood.r, mood.g, mood.b, v.w);
      if (Math.abs(v.w - to) > .004) { v.w += (to - v.w) * kf; busy = true; } else v.w = to;
    }
    renderer.render(scene, camera);
    // ตำแหน่งจุดบนตัว (ฉายตำแหน่ง 3D ลงจอ) เฉพาะมุมทั้งร่าง
    if (opts.onHots && cur === 'all') {
      const at: Record<string, { x: number; y: number }> = {};
      for (const k in anchors) { tmp.copy(anchors[k]).project(camera); at[k] = { x: (tmp.x + 1) / 2 * W(), y: (1 - tmp.y) / 2 * H() }; }
      opts.onHots(at);
    }
    const spot = cur === 'all' ? null : SPOTS[cur];
    if (opts.onSpot) {
      if (!spot) opts.onSpot(null);
      else { tmp.copy(spot).project(camera); opts.onSpot({ x: (tmp.x + 1) / 2 * W(), y: (1 - tmp.y) / 2 * H() }); }
    }
    if (busy) settleFrames = 30; else settleFrames--;
    if (settleFrames > 0 && !document.hidden && !gone) requestAnimationFrame(frame); else running = false;
  }

  const onResize = () => { sw = root.clientWidth || 1; sh0 = root.clientHeight || 1; camera.aspect = W() / H(); applyInset(); camera.updateProjectionMatrix(); renderer.setSize(W(), H()); if (!flying) { if (cur === 'all') homeView(); else focusView(cur); flying = true; } kick(); };
  addEventListener('resize', onResize);
  const onVisible = () => { if (!document.hidden) { last = performance.now(); kick(); } };
  document.addEventListener('visibilitychange', onVisible);
  renderer.domElement.addEventListener('pointerdown', () => { flying = false; if (via) { cur = via; via = null; } });

  // ออกจากหน้า: หยุดวาดทันที ไม่แย่งเครื่องตอนเบราว์เซอร์สลับกลับหน้าเดิม
  let gone = false;
  function release() {
    if (gone) return; gone = true; settleFrames = 0;
    removeEventListener('resize', onResize);
    renderer.domElement.style.display = 'none'; // ไม่ต้องประกอบภาพ 3D ในเฟรมสุดท้าย
  }

  // เลิกใช้ถาวร (โหลดไม่สำเร็จ แล้วผู้ใช้กดลองใหม่): คืนหน่วยความจำและการ์ดจอ ไม่ให้ canvas เก่าค้างทุกครั้งที่ลอง
  function dispose() {
    if (dead) return; dead = true; release();
    document.removeEventListener('visibilitychange', onVisible);
    controls.dispose();
    scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mat of [m.material].flat() as THREE.MeshStandardMaterial[]) { mat.map?.dispose(); mat.dispose(); }
    });
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  }

  // กลับมาหน้านี้จากแคชของเบราว์เซอร์ (กดไปข้างหน้า): วาดต่อได้เลย
  function resume() { if (!gone || dead) return; gone = false; renderer.domElement.style.display = ''; addEventListener('resize', onResize); last = performance.now(); kick(); }

  return { select, setMood, setInset, release, dispose, resume, home: () => select('all'), get current() { return cur; } };
}
