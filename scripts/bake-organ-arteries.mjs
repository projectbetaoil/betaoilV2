// วางเส้นเลือดให้แตกแขนงบนผิวสมอง หัวใจ ตับ ไต (หน้า /body/3d/) แล้วเก็บเป็นพิกัดไว้ใน src/data/organArteries.json
// คำนวณล่วงหน้าที่นี่ (ยิงเส้นตรงจากด้านหน้าไปชนผิวโมเดล) เครื่องลูกค้าจึงไม่ต้องคำนวณเอง
// ใช้: node scripts/bake-organ-arteries.mjs   (รันใหม่เมื่อเปลี่ยน body-lite.glb หรือแนวเส้นด้านล่าง)
// แนวเส้นเป็นภาพจำลองให้เข้าใจง่าย ไม่ใช่ตำแหน่งเส้นเลือดตามกายวิภาคจริงทุกเส้น
import { writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(new URL('../public/models/body/body-lite.glb', import.meta.url).pathname);

// เลขสุ่มแบบกำหนดเมล็ด: รันกี่ครั้งก็ได้ผลเหมือนเดิม
let seed = 7;
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

function triangles(group, side) {
  const out = [];
  for (const n of doc.getRoot().listNodes()) {
    if (n.getExtras().group !== group || !n.getMesh()) continue;
    const M = n.getWorldMatrix();
    for (const p of n.getMesh().listPrimitives()) {
      const a = p.getAttribute('POSITION'), ix = p.getIndices(), v = [], w = [];
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); w.push([0, 1, 2].map((k) => M[k] * v[0] + M[4 + k] * v[1] + M[8 + k] * v[2] + M[12 + k])); }
      for (let i = 0; i < ix.getCount(); i += 3) out.push([w[ix.getScalar(i)], w[ix.getScalar(i + 1)], w[ix.getScalar(i + 2)]]);
    }
  }
  return side ? out.filter((t) => Math.sign(t[0][0]) === side) : out;
}

// ผิวด้านหน้าสุดที่ตำแหน่ง x, y (ไม่ชน = null)
const surface = (tris) => (x, y) => {
  let best = null;
  for (const [a, b, c] of tris) {
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-14) continue;
    const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const z = u * a[2] + v * b[2] + (1 - u - v) * c[2]; if (best === null || z > best) best = z;
  }
  return best;
};

const catmull = (P, n) => {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [P[i - 1] ?? P[i], P[i], P[i + 1], P[i + 2] ?? P[i + 1]];
    for (let j = 0; j < n; j++) { const t = j / n; out.push([0, 1].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); }
  }
  out.push(P.at(-1)); return out;
};

function bake({ group, side, trunks, r, twigs, focus }) {
  const tris = triangles(group, side), hit = surface(tris);
  const xs = tris.flat().map((p) => p[0]), ys = tris.flat().map((p) => p[1]);
  const min = (a) => a.reduce((m, v) => Math.min(m, v), 9), max = (a) => a.reduce((m, v) => Math.max(m, v), -9);
  const cx = (min(xs) + max(xs)) / 2, cy = (min(ys) + max(ys)) / 2, hx = (max(xs) - min(xs)) / 2, hy = (max(ys) - min(ys)) / 2;
  const lines = [];
  const lay = (uv, r0, r1) => {
    // ตัดปลายที่หลุดขอบอวัยวะ แล้วเกลี่ยความลึกให้เส้นไม่ตกร่องลึกแบบหักมุม
    const pts = []; for (const [u, v] of uv) { const x = cx + u * hx, y = cy + v * hy, z = hit(x, y); if (z === null) break; pts.push([x, y, z]); }
    if (pts.length < 4) return null;
    for (let k = 0; k < 2; k++) for (let i = 1; i < pts.length - 1; i++) pts[i][2] = Math.max(pts[i][2], (pts[i - 1][2] + pts[i + 1][2]) / 2);
    lines.push({ r: [r0, r1].map((v) => Math.round(v * hy * 1e5)), p: pts.flatMap((p) => p.map((v) => Math.round(v * 1e4))) });
    return pts;
  };
  const grow = (from, ang, len, r0, depth) => {
    const uv = [from]; let [u, v] = from, a = ang; const n = 7, bend = rnd(-.22, .22);
    for (let i = 0; i < n; i++) { a += bend + rnd(-.28, .28); u += Math.cos(a) * len / n; v += Math.sin(a) * len / n; uv.push([u, v]); }
    if (!lay(uv, r0, r0 * .35) || !depth) return;
    for (const [i, s] of [[2, 1], [4, -1]]) grow(uv[i], ang + s * rnd(.5, .95), len * rnd(.5, .7), r0 * .62, depth - 1);
  };
  for (const [w, ...P] of trunks) {
    const uv = catmull(P, 5); lay(uv, r * w, r * w * .5);
    let s = 1;
    for (let i = 4; i < uv.length - 1; i += twigs.every) {
      const [a, b] = [uv[i], uv[i + 1]], d = Math.atan2(b[1] - a[1], b[0] - a[0]);
      grow(a, d + s * rnd(.55, 1.05), rnd(...twigs.len), r * w * .55, twigs.depth); s = -s;
    }
  }
  const f = focus && [cx + focus[0] * hx, cy + focus[1] * hy];
  return { lines, focus: f && [...f, hit(...f)].map((v) => Math.round(v * 1e4)) };
}

const mirror = (T) => T.map(([w, ...P]) => [w, ...P.map(([u, v]) => [-u, v])]);
const brainHalf = [
  [1, [0, -.55], [.05, -.3], [.14, .02], [.2, .38], [.32, .74]],
  [.85, [.07, -.24], [.32, -.08], [.55, .12], [.72, .44]],
  [.7, [.32, -.08], [.56, -.2], [.84, -.22]],
];
const kidneyHalf = [[1, [-.3, -.05], [-.05, .1], [.1, .4], [.15, .72]], [1, [-.3, -.05], [0, -.15], [.12, -.45], [.05, -.78]], [.8, [-.05, .02], [.3, .05], [.62, .1]]];
const join = (...a) => ({ lines: a.flatMap((x) => x.lines), focus: a.find((x) => x.focus).focus });
const out = {
  brain: bake({ group: 'Brain', r: .03, twigs: { every: 4, len: [.3, .45], depth: 1 }, focus: [.42, .0],
    trunks: [[1.25, [0, -.97], [.01, -.8], [0, -.55]], ...brainHalf, ...mirror(brainHalf)] }),
  heart: bake({ group: 'Heart', r: .028, twigs: { every: 4, len: [.3, .45], depth: 1 }, focus: [.2, -.12],
    trunks: [[1.1, [.05, .28], [.15, .08], [.22, -.2], [.36, -.5], [.5, -.78]], [1, [-.3, .12], [-.48, -.1], [-.42, -.36], [-.18, -.58], [.1, -.75]]] }),
  liver: bake({ group: 'Liver', r: .032, twigs: { every: 4, len: [.25, .4], depth: 1 }, focus: [-.3, .12],
    trunks: [[1.1, [.05, -.3], [-.12, -.02], [-.35, .16], [-.62, .22]], [.9, [-.05, -.15], [.2, .1], [.45, .25], [.7, .35]], [.8, [-.2, .06], [-.38, -.18], [-.55, -.35]]] }),
  kidney: join(bake({ group: 'Kidney', side: 1, r: .032, twigs: { every: 5, len: [.25, .4], depth: 0 }, trunks: kidneyHalf, focus: [.05, .3] }), bake({ group: 'Kidney', side: -1, r: .032, twigs: { every: 5, len: [.25, .4], depth: 0 }, trunks: mirror(kidneyHalf) })),
};
const file = new URL('../src/data/organArteries.json', import.meta.url);
writeFileSync(file, JSON.stringify(out) + '\n');
for (const k in out) console.log(k, out[k].lines.length, 'เส้น', out[k].focus);
