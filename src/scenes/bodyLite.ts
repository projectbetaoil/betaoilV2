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
import { applyLook, faceZones, ARTERY, type Look } from './organLook';
import arteries from '@/data/organArteries.json';

export type BodyKey = 'all' | 'brain' | 'neck' | 'heart' | 'liver' | 'kidney' | 'hand';
interface Opts {
  hotspots?: Record<string, HTMLElement>;
  onSelect?: (k: BodyKey) => void;
  onReady?: () => void;
  // หน้าตาอวัยวะ (organLook.ts)
  look?: Look;
  onError?: (e: unknown) => void;
  // จุดบนเส้นเลือดของอวัยวะที่เลือกอยู่ (px ในพื้นที่วาด) ให้หน้าเว็บวาดวงซูมต่อจากจุดนี้ · null = ไม่ได้ดูอวัยวะ · view = ภาพฉาก อ่านได้เฉพาะตอนถูกเรียก
  // name = ที่ว่างบนอวัยวะสำหรับวางเลข 1 (แบบเข้าใจง่าย)
  onSpot?: (p: { x: number; y: number } | null, view: HTMLCanvasElement, name?: { x: number; y: number }) => void;
}

const URL_MODEL = '/models/body/body-lite.glb';
// ส่วนที่ไฮไลต์เมื่อเลือกแต่ละจุด + ความทึบของผิวในมุมนั้น
const GROUPS: Record<Exclude<BodyKey, 'all'>, { parts: string[]; skin: number; radius?: number }> = {
  brain: { parts: ['Brain', 'brainArt', 'BrainFace'], skin: 0 },
  neck: { parts: ['HeadArteries', 'ArteryBranches', 'Artery'], skin: .3, radius: .16 },
  heart: { parts: ['Heart', 'heartArt', 'HeartFace'], skin: 0 },
  liver: { parts: ['Liver', 'liverArt', 'LiverFace'], skin: 0 },
  kidney: { parts: ['Kidney', 'Adrenal', 'kidneyArt', 'KidneyFace'], skin: 0 },
  hand: { parts: ['LimbArteries'], skin: .3, radius: .22 },
};

// จุดที่ซูมเข้าไปในเส้นเลือด: สมอง หัวใจ ตับ ไต มาจาก organArteries.json · ท้ายทอยกับมือใช้เส้นเลือดที่มีในหุ่นอยู่แล้ว
const SPOTS: Partial<Record<BodyKey, THREE.Vector3>> = { neck: new THREE.Vector3(.0285, 1.478, -.128), hand: new THREE.Vector3(.435, 1.1, -.01) };
for (const [k, a] of Object.entries(arteries)) SPOTS[k as BodyKey] = new THREE.Vector3().fromArray(a.focus!).multiplyScalar(1e-4);

// ที่วางเลข 1 บนอวัยวะ (แบบเข้าใจง่าย)
const NAMES: Record<Exclude<BodyKey, 'all'>, THREE.Vector3> = { brain: new THREE.Vector3(-.024, 1.715, -.1), neck: new THREE.Vector3(-.045, 1.46, -.1), heart: new THREE.Vector3(-.012, 1.31, -.07), liver: new THREE.Vector3(.055, 1.205, -.09), kidney: new THREE.Vector3(-.075, 1.14, -.12), hand: new THREE.Vector3(.5, 1.03, 0) };
// เส้นเลือดแตกแขนงบนผิวอวัยวะ: พิกัดเตรียมไว้แล้ว (scripts/bake-organ-arteries.mjs) ที่นี่แค่ทำเป็นท่อปลายเรียวแล้วรวมเป็นชิ้นเดียว
type Line = { r: number[]; p: number[] };
// การ์ตูน: ตัดช่วงเส้นเลือดที่พาดทับหน้าออก
function aroundFace(lines: Line[], zones: ReturnType<typeof faceZones>, min: number): Line[] {
  const hit = (x: number, y: number) => zones.some((z) => ((x * 1e-4 - z.x) / z.rx) ** 2 + ((y * 1e-4 - z.y) / z.ry) ** 2 < 1);
  return lines.filter((l) => l.r[0] >= min).flatMap((l) => {
    const out: Line[] = []; let run: number[] = [];
    const end = () => { if (run.length >= 12) out.push({ r: l.r, p: run }); run = []; };
    for (let i = 0; i < l.p.length; i += 3) { if (hit(l.p[i], l.p[i + 1])) end(); else run.push(l.p[i], l.p[i + 1], l.p[i + 2]); }
    end(); return out;
  });
}
// จุดกลางเส้นเลือดที่ใกล้จุดเดิมที่สุด (หลังตัดช่วงที่ทับหน้าออก)
function nearest(lines: Line[], to: THREE.Vector3) {
  const best = to.clone(), p = new THREE.Vector3(); let d = Infinity;
  for (const l of lines) for (let i = 3; i < l.p.length - 3; i += 3) { p.fromArray(l.p, i).multiplyScalar(1e-4); const e = p.distanceTo(to); if (e < d) { d = e; best.copy(p); } }
  return best;
}
function arteryMesh(all: { r: number[]; p: number[] }[], k: number, min: number) {
  const lines = all.filter((l) => l.r[0] >= min);
  const geos = lines.map(({ r, p }) => {
    const pts = Array.from({ length: p.length / 3 }, (_, i) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).multiplyScalar(1e-4));
    const seg = pts.length * 2, sides = 6, curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, seg, 1, sides);
    // TubeGeometry รัศมีเท่ากันทั้งเส้น: ย่อแต่ละวงเข้าหาแกนให้ปลายเรียว
    const pos = g.attributes.position, nor = g.attributes.normal, c = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const rad = (r[0] + (r[1] - r[0]) * i / seg) * 1e-5 * k; curve.getPointAt(i / seg, c);
      for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; pos.setXYZ(n, c.x + nor.getX(n) * rad, c.y + nor.getY(n) * rad, c.z + nor.getZ(n) * rad); }
    }
    return g;
  });
  const out = mergeGeometries(geos); geos.forEach((g) => g.dispose());
  return out;
}

export function mountBodyLite(root: HTMLElement, opts: Opts = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ขนาดพื้นที่วาด: จำไว้ อัปเดตตอนเปลี่ยนขนาดจอเท่านั้น (อ่านขนาดหลังขยับจุดกระพริบทุกเฟรมจะบังคับให้เบราว์เซอร์คำนวณหน้าใหม่ = กระตุก)
  const look: Look = opts.look ?? 'real';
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

  const homeView = () => {
    const tanV = Math.tan(camera.fov * Math.PI / 360), a = camera.aspect;
    const s = bodyBox.getSize(new THREE.Vector3()), c = bodyBox.getCenter(new THREE.Vector3());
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
    const fh = Math.max(.3, (H() - 2 * inset.y - (inset.y ? 90 : 0)) / H()), fw = Math.max(.35, (W() - 2 * inset.x) / W());
    const tanV = Math.tan(camera.fov * Math.PI / 360);
    const d = Math.max(s.y * .62 / (tanV * fh), s.x * .62 / (tanV * camera.aspect * fw), .32) + s.z / 2;
    goal.tgt.copy(c); goal.pos.set(c.x, c.y + s.y * .08, c.z + d);
  };

  function setInset(x: number, y: number) {
    // แผงเปลี่ยนขนาด (ฟอนต์โหลดเสร็จ หมุนจอ): จัดมุมกล้องใหม่ให้พอดีพื้นที่ที่เหลือ
    const changed = Math.abs(x - inset.x) > 1 || Math.abs(y - inset.y) > 1;
    inset.x = x; inset.y = y;
    if (changed && bodyBox.isEmpty() === false) { if (cur === 'all') homeView(); else focusView(cur); flying = true; } if (reduced) { insetNow.x = x; insetNow.y = y; applyInset(); } kick(); }
  // snap: ข้ามการบินกล้องและการจาง (ใช้ตอนเปิดหน้ามาที่อวัยวะเลย จะได้ไม่เห็นทั้งร่างซ้อนกับอวัยวะระหว่างบิน)
  let snap = false;
  // จุดหนึ่ง → อีกจุด: ซูมออกมาทั้งร่างก่อน แล้วค่อยซูมเข้าจุดใหม่ (wireframe 23 ธ.ค. 2569) · via = จุดที่รอซูมเข้า
  let via: Exclude<BodyKey, 'all'> | null = null;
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
    for (const [k, a] of Object.entries(arteries)) {
      const { k: thick, min } = ARTERY[look], G = k[0].toUpperCase() + k.slice(1);
      const lines = look === 'toon' ? aroundFace(a.lines, faceZones(G, groupMeshes.get(G) ?? []), min) : a.lines;
      if (look === 'toon') SPOTS[k as BodyKey] = nearest(lines, SPOTS[k as BodyKey]!);
      const m = new THREE.Mesh(arteryMesh(lines, thick, min), new THREE.MeshStandardMaterial({ color: 0xd8262a }));
      m.renderOrder = 6; m.userData.grp = `${k}Art`; m.userData.op = 1;
      scene.add(m); allParts.push(m); groupMeshes.set(`${k}Art`, [m]);
    }
    for (const { mesh, grp, only } of applyLook(look, { scene, renderer, groups: groupMeshes, onTexture: () => kick() })) {
      mesh.renderOrder = grp.endsWith('Face') ? 7 : 5; mesh.userData.grp = grp; mesh.userData.op = only ? 0 : 1; mesh.userData.only = only;
      scene.add(mesh); allParts.push(mesh);
    }
    bodyBox = skin ? new THREE.Box3().setFromObject(skin) : new THREE.Box3().setFromObject(rootObj);
    const A = (rootObj.userData.anchors || gltf.parser.json.scenes?.[0]?.extras?.anchors || {}) as Record<string, number[]>;
    for (const k in A) anchors[k] = new THREE.Vector3().fromArray(A[k]);
    homeView(); camera.position.copy(goal.pos); controls.target.copy(goal.tgt); controls.update();
    // คอมไพล์ shader ทั้งหมดก่อนโชว์ (เครื่องที่รองรับจะคอมไพล์ขนานกัน ไม่ค้างจอ)
    // คอมไพล์ทั้งแบบทึบและแบบโปร่ง (ตอนเลือกอวัยวะ ส่วนอื่นจะจางเป็นแบบโปร่ง ถ้าไม่เตรียมไว้ มือถือจะค้างตอนกดครั้งแรก)
    const setTr = (tr: boolean) => { for (const m of allParts) { const mt = m.material as THREE.MeshStandardMaterial; mt.transparent = tr; mt.depthWrite = !tr; mt.needsUpdate = true; } };
    try { setTr(true); await renderer.compileAsync(scene, camera); } catch { /* ไม่รองรับก็ข้าม */ }
    setTr(false);
    try { await renderer.compileAsync(scene, camera); } catch { /* ไม่รองรับก็ข้าม */ }
    select('all');
    opts.onReady?.();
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
      const on = g ? g.parts.includes(m.userData.grp) : !m.userData.only;
      const to = on ? 1 : m.userData.only ? 0 : .07;
      let op = m.userData.op as number;
      if (Math.abs(op - to) > .005) { op += (to - op) * kf; busy = true; } else op = to;
      m.userData.op = op;
      const mat = m.material as THREE.MeshStandardMaterial;
      const tr = op < .999;
      if (mat.transparent !== tr) { mat.transparent = tr; mat.depthWrite = !tr; mat.needsUpdate = true; }
      mat.opacity = op; m.visible = op > .02;
    }
    renderer.render(scene, camera);
    // จุดกระพริบ (ฉายตำแหน่ง 3D ลงจอ) แสดงเฉพาะมุมทั้งร่าง
    const hs = opts.hotspots;
    if (hs) for (const k in hs) {
      const el = hs[k], a = anchors[k];
      if (!a || cur !== 'all') { el.hidden = true; continue; }
      tmp.copy(a).project(camera); el.hidden = tmp.z > 1;
      const tf = `translate(${((tmp.x + 1) / 2 * W()).toFixed(1)}px,${((1 - tmp.y) / 2 * H()).toFixed(1)}px)`;
      if (el.style.transform !== tf) el.style.transform = tf;
    }
    const spot = cur === 'all' ? null : SPOTS[cur];
    if (opts.onSpot) {
      if (!spot) opts.onSpot(null, renderer.domElement);
      else { const px = (v: THREE.Vector3) => { tmp.copy(v).project(camera); return { x: (tmp.x + 1) / 2 * W(), y: (1 - tmp.y) / 2 * H() }; }; opts.onSpot(px(spot), renderer.domElement, px(NAMES[cur as Exclude<BodyKey, 'all'>])); }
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

  return { select, setInset, release, dispose, resume, home: () => select('all'), get current() { return cur; } };
}
