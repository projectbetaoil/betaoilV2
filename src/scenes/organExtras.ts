// อวัยวะที่ไม่มีในไฟล์หุ่น body-lite.glb: ปอด กระเพาะ ตับอ่อน ข้อเข่า (เพิ่ม 25 ธ.ค. 2569 ให้แนะนำได้ครบทุกผลิตภัณฑ์)
// ปั้นด้วยสูตร ไม่ต้องโหลดไฟล์เพิ่ม · พิกัดเมตรเดียวกับหุ่น (+x = ซ้ายของร่างกาย, +z = ด้านหน้า) · รูปแบบเข้าใจง่าย ไม่ใช่สัดส่วนทางการแพทย์
import * as THREE from 'three';

type V = [number, number, number];
type Surface = (u: number, a: number) => V; // u 0→1 ตามยาว, a = มุมรอบตัว
export interface Line { r: number[]; p: number[] } // เส้นเลือดบนผิว: หน่วยเดียวกับ organArteries.json

// ผิวปิดรอบตัวจากฟังก์ชัน
function skinOf(f: Surface, nu: number, na: number) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j < na; j++) pos.push(...f(i / nu, j / na * Math.PI * 2));
  for (let i = 0; i < nu; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + (j + 1) % na, c = a + na, d = b + na; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// ท่ออวบตามเส้นกลาง [x, y, z, รัศมี]
function sweep(P: number[][], bump: (u: number, a: number) => number = () => 0, dome = 0): Surface { // dome = จำนวนช่วงแรกที่ไล่รัศมีเป็นเส้นตรง (ปลายมนเป็นโดม)
  const c = new THREE.CatmullRomCurve3(P.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return (u, a) => {
    const q = u * (P.length - 1), i = Math.min(P.length - 2, Math.floor(q)), k = q - i, s = i < dome ? k : k * k * (3 - 2 * k), r = (P[i][3] + (P[i + 1][3] - P[i][3]) * s) * (1 + bump(u, a));
    const o = c.getPoint(u), t = c.getTangent(u), n = new THREE.Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize(), b = t.clone().cross(n);
    return [o.x + (n.x * Math.cos(a) + b.x * Math.sin(a)) * r, o.y + (n.y * Math.cos(a) + b.y * Math.sin(a)) * r, o.z + (n.z * Math.cos(a) + b.z * Math.sin(a)) * r];
  };
}
// ปอดหนึ่งข้าง s = -1 ขวา, 1 ซ้าย (ข้างซ้ายเว้าให้หัวใจ) · ด้านในแบน ฐานกว้าง มีร่องแบ่งกลีบ
const lung = (s: 1 | -1): Surface => (u, a) => {
  const p = Math.sqrt(Math.max(0, u < .8 ? 1 - (1 - u / .8) ** 2 : 1 - ((u - .8) / .2) ** 2)), c = Math.cos(a), z = Math.sin(a);
  const inner = c < 0 ? .55 - (s > 0 ? .3 * Math.exp(-(((u - .68) / .2) ** 2)) : 0) : 1;
  const fold = 1 - .05 * Math.exp(-(((u - .52 - .12 * z) / .014) ** 2));
  return [s * (.046 + .026 * u + .06 * p * c * inner * fold), 1.43 - .205 * u + .012 * Math.max(0, u - .8) * 5 * (1 - c * .6 * p), -.118 + .068 * p * z * fold];
};

const STOMACH = sweep([[.057, 1.272, -.1, .001], [.057, 1.2705, -.1, .012], [.057, 1.265, -.1, .022], [.058, 1.255, -.1, .03], [.059, 1.238, -.1, .036], [.062, 1.215, -.1, .037], [.054, 1.175, -.095, .033], [.028, 1.146, -.09, .025], [-.002, 1.142, -.09, .017], [-.022, 1.152, -.092, .011], [-.032, 1.158, -.094, .006]], undefined, 5);
// ตำแหน่งบนตัวกระเพาะ (ใต้โดมด้านบน) สำหรับวางเส้นเลือด
const BELLY: Surface = (u, a) => STOMACH((7 * u + 3) / 10, a);
const PANCREAS = sweep([[-.044, 1.116, -.108, .001], [-.036, 1.122, -.108, .018], [-.02, 1.134, -.106, .017], [0, 1.142, -.104, .0115], [.03, 1.147, -.108, .013], [.06, 1.156, -.116, .012], [.085, 1.166, -.124, .008], [.096, 1.17, -.127, .001]],
  (u, a) => .1 * Math.sin(u * 58 + 2 * Math.cos(a)) * Math.sin(a * 4 + u * 20) + .05 * Math.sin(u * 31 + a * 3));
const L = lung(1), R = lung(-1);
const KNEE = .137;

// [กลุ่ม, รูปทรง]
export const extraParts = (): [string, THREE.BufferGeometry][] => [
  ['Lungs', skinOf(L, 60, 36)], ['Lungs', skinOf(R, 60, 36)],
  ['Airway', skinOf(sweep([[0, 1.475, -.13, .008], [0, 1.42, -.127, .008], [0, 1.372, -.124, .008], [.02, 1.35, -.122, .0065], [.05, 1.334, -.12, .005]], (u) => .1 * Math.sin(u * 90)), 60, 12)],
  ['Airway', skinOf(sweep([[0, 1.376, -.124, .007], [-.02, 1.352, -.122, .0065], [-.05, 1.334, -.12, .005]]), 16, 12)],
  ['Stomach', skinOf(STOMACH, 72, 36)],
  ['Esophagus', skinOf(sweep([[.004, 1.34, -.128, .008], [.008, 1.295, -.122, .008], [.022, 1.26, -.108, .009], [.045, 1.24, -.1, .01]]), 24, 12)],
  ['Pancreas', skinOf(PANCREAS, 96, 28)],
  ['Duodenum', skinOf(sweep([[-.012, 1.166, -.1, .01], [-.046, 1.168, -.104, .0115], [-.068, 1.145, -.108, .0115], [-.068, 1.108, -.11, .0115], [-.044, 1.086, -.112, .0115], [-.006, 1.09, -.112, .01]]), 40, 16)],
  ['Bone', skinOf(sweep([[.122, .82, -.115, .013], [.13, .66, -.12, .013], [KNEE, .56, -.125, .017], [KNEE, .53, -.125, .029], [KNEE, .51, -.125, .031], [KNEE, .497, -.125, .012]], (u, a) => u > .7 ? .14 * Math.cos(2 * a + Math.PI) : 0), 48, 24)],
  ['Bone', skinOf(sweep([[KNEE, .486, -.125, .012], [KNEE, .478, -.125, .03], [KNEE, .455, -.125, .021], [.141, .36, -.135, .012], [.148, .2, -.15, .011]], (u, a) => u < .3 ? .14 * Math.cos(2 * a + Math.PI) : 0), 48, 24)],
  ['Bone', skinOf(sweep([[.168, .466, -.142, .003], [.168, .456, -.142, .009], [.17, .42, -.144, .005], [.172, .2, -.156, .005]]), 24, 10)],
  ['Bone', skinOf(sweep([[KNEE, .544, -.086, .001], [KNEE, .532, -.084, .014], [KNEE, .514, -.084, .014], [KNEE, .5, -.088, .001]]), 16, 18)],
  ['Cartilage', skinOf(sweep([[KNEE, .4985, -.125, .02], [KNEE, .495, -.125, .031], [KNEE, .489, -.125, .031], [KNEE, .4855, -.125, .02]]), 8, 24)],
];

// เส้นเลือดบนผิว: เดินตามผิวจาก (u, a) หนึ่งไปอีกจุด
const on = (f: Surface, w: number, from: [number, number], to: [number, number], bend = 0): Line => {
  const p: number[] = []; for (let i = 0; i <= 9; i++) { const k = i / 9; p.push(...f(from[0] + (to[0] - from[0]) * k + bend * Math.sin(Math.PI * k), from[1] + (to[1] - from[1]) * k).map((v) => Math.round(v * 1e4))); }
  return { r: [w, Math.max(72, w * .5)], p };
};
export const extraArteries: Record<string, { lines: Line[]; focus: V }> = {
  lung: {
    lines: [L, R].flatMap((f) => [on(f, 170, [.5, 2.5], [.3, .5], -.03), on(f, 170, [.52, 2.5], [.86, .5], .05), on(f, 140, [.42, 1.7], [.16, 1.2]), on(f, 130, [.5, 2.2], [.58, .3], .02), on(f, 130, [.68, 1.6], [.9, 1.5]), on(f, 120, [.36, 1], [.46, .2])]),
    focus: L(.62, 1.15),
  },
  stomach: {
    lines: [on(BELLY, 170, [.18, 2.2], [.92, 1.5]), on(BELLY, 170, [.12, -1.5], [.9, -1.4]), ...[.3, .42, .54].flatMap((u) => [on(BELLY, 110, [u, 1.95], [u + .06, .7], .02), on(BELLY, 110, [u + .04, -1.4], [u + .08, -.3], -.02)])],
    focus: BELLY(.46, -.5),
  },
  pancreas: { lines: [on(PANCREAS, 150, [.28, -1.25], [.95, -1.2]), on(PANCREAS, 110, [.12, .3], [.34, -.6]), ...[.45, .6, .74].map((u) => on(PANCREAS, 90, [u, -1.2], [u + .05, .1]))], focus: PANCREAS(.6, 0) },
};
