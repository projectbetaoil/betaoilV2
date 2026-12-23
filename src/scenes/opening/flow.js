// @ts-nocheck
// เกลียวน้ำมัน: ท่อน้ำมัน 3 มิติตามภาพ "3 ไขมันดี" ส่วนผสมลอยอยู่ตามเกลียวคนละความลึก ปลายเกลียวสายเดิมค่อยๆ บิดเป็นสามสัน (น้ำมัน 3 ชนิด) ไหลลงมารวมเป็นหยดเดียว
// พิกัดในไฟล์นี้: พิกเซลของภาพต้นฉบับ (จุดกลาง 520,690) แล้วค่อยย่อด้วย u เป็นหน่วยโลกของ scene.js
import * as THREE from 'three';
import { grab, bitmap, pick } from './base.js';
import { createTubes } from './oil.js';
const CX = 520, CY = 690, N = 1100;                      // N = ความละเอียดตามยาวของสาย
// ส่วนผสม [ไฟล์, ตำแหน่งบนเกลียว 0..1, เยื้อง x, เยื้อง y, กว้าง, ลึก, เอียง, พลิก]
const ITEMS = [['flower-c', .2, -175, -45, 185, -60, 0, 1], ['olive-a', .3, 165, -35, 250, 200, 0, 1], ['rice-a', .4, -190, -20, 190, 190, .05, 1], ['grain-a', .26, -30, -120, 130, -90, 0, 1],
  ['grain-b', .46, 150, 20, 130, -40, 0, 1], ['flower-a', .56, 190, 10, 225, 170, 0, 1], ['rice-c', .62, 40, -120, 165, -70, 0, 1], ['olive-b', .7, -185, 30, 205, 110, 0, 1],
  ['grain-a', .66, 170, 90, 120, 60, .25, -1], ['rice-b', .8, 165, 10, 175, 60, 0, 1], ['flower-c', .9, -150, -10, 165, 90, .15, -1], ['rice-a', .97, -130, 75, 165, 70, 0, 1],
  ['olive-c', .94, 150, 55, 225, 160, 0, 1], ['grain-b', .84, -40, 95, 130, 40, -.05, 1],
  ['drop', .1, -60, -20, 50, 40, 0, 1], ['drop', .34, 80, -90, 46, 120, 0, 1], ['drop', .44, -95, 70, 36, 90, 0, 1], ['drop', .52, 95, -80, 48, 60, 0, 1], ['drop', .6, -90, -40, 32, 40, 0, 1], ['drop', .74, 85, 40, 28, 60, 0, 1], ['drop', .88, 80, -60, 30, 80, 0, 1], ['drop', .16, 70, 20, 26, 30, 0, 1]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const back = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;

export async function createFlow() {
  // แตกไฟล์ภาพนอกเธรดหลัก หน้าเว็บจึงไม่สะดุดตอนส่งภาพเข้าการ์ดจอ
  const load = async n => {
    const r = await grab(pick(n));
    const t = new THREE.Texture(await bitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' }));
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
  };
  const names = [...new Set(ITEMS.map(i => 's-' + i[0]))], tex = Object.fromEntries(await Promise.all(names.map(async n => [n, await load(n)])));
  const scene = new THREE.Scene();

  await new Promise(r => setTimeout(r));
  const rope = createTubes(1, N, 48); scene.add(rope.mesh); await new Promise(r => setTimeout(r));

  /* ---------- ส่วนผสม ---------- */
  const quad = new THREE.PlaneGeometry(1, 1);
  const items = ITEMS.map(([n, at, dx, dy, w, z, r, f]) => {
    const im = tex['s-' + n].image, m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: tex['s-' + n], transparent: true, depthWrite: false, toneMapped: false }));
    m.userData = { dx, dy, z, w0: w, k: im.height / im.width, r, f, at }; scene.add(m); return m;
  });
  let key = '', S = null;                                       // S = สายน้ำมันทั้งสาย ตั้งแต่เม็ดจนถึงก้อน (จุดแบ่งระยะเท่ากัน)
  // pre/post = จุดต่อหัวและท้ายเกลียว (พิกัดภาพ) ให้ต่อกับน้ำมันจากเม็ดและก้อนที่จะเป็นกล่อง
  function build(pre, post, path, size) {
    const k = JSON.stringify([pre, post, path[0], path[20], size]); if (k === key) return; key = k;
    const P = [...pre, ...path, ...post], c = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0] - CX, CY - p[1], p[2])), false, 'centripetal'); c.arcLengthDivisions = 2500;
    const pts = c.getSpacedPoints(N - 1), near = ([x, y]) => { let q = 0, bd = 1e9; pts.forEach((p, i) => { const d = (p.x - x + CX) ** 2 + (CY - p.y - y) ** 2; if (d < bd) { bd = d; q = i; } }); return q / (N - 1); };
    // ความลึก: ช่วงที่ไหลไปทางซ้ายอยู่หน้า ไปทางขวาอยู่หลัง เหมือนเกลียวรอบแกนตั้ง
    const z = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1; return -(b.x - a.x) / d * 165; });
    for (let r = 0; r < 90; r++) for (let i = 1; i < N - 1; i++) z[i] = (z[i - 1] + 2 * z[i] + z[i + 1]) / 4;
    S = { pts, z, len: c.getLength(), a: near(path[0]), b: near(path[path.length - 1]) };
    items.forEach(({ userData: o }) => { const q = pts[Math.round((S.a + (S.b - S.a) * o.at) * (N - 1))]; o.x = q.x + o.dx * size; o.y = q.y - o.dy * size; o.w = o.w0 * size; o.h = o.w * o.k; });
  }
  return {
    // จุดบนสายที่ความสูง y (หน่วยโลก) นับจากปลายล่าง: [x, y, รัศมี] · ไม่มีน้ำมันแล้ว = null
    end(y) {
      if (!rope.mesh.visible && !S) return null; const D = rope.data;
      for (let i = N - 12; i > 0; i -= 3) if (D[i * 4 + 1] >= y) return [D[i * 4], D[i * 4 + 1], D[i * 4 + 3]];
      return D[3] >= 0 && D[(N - 12) * 4 + 3] ? [D[0], D[1], D[3]] : null;
    },
    scene, tex, rope, build, get span() { return S && [S.a, S.b, S.len]; },
    // s: u ขนาดโลกต่อพิกเซล, x,y ตำแหน่งกลาง, head/tail 0..1 ของทั้งสาย, turn มุมหมุนรอบแกนตั้ง, out ส่วนผสมไหลตามลงไปรวม
    pose(s) {
      const c = Math.cos(s.turn), d = Math.sin(s.turn), hp = s.head * S.len, tp = s.tail * S.len, bl = S.b * S.len, step = S.len / (N - 1);
      rope.mesh.visible = s.head > 0 && hp > tp + 1;
      if (rope.mesh.visible) {
        for (let i = 0; i < N; i++) {
          // หัวกับท้ายสาย: กระจายจุดเฉพาะช่วงที่มีน้ำมัน หัวหยดจึงกลมเสมอ
          const l = tp + (hp - tp) * i / (N - 1), q = l / step, j = Math.min(N - 2, Math.floor(q)), f = q - j, a = S.pts[j], b = S.pts[j + 1];
          const X = mixn(a.x, b.x, f), Z = mixn(S.z[j], S.z[j + 1], f); let w = mixn(a.z, b.z, f) * .86;
          const fall = clamp((S.a * S.len - l) / 260) * clamp(l / 200); w *= 1 + fall * (.035 * Math.sin(l * .011 - s.live * 5) + .02 * Math.sin(l * .026 - s.live * 7)); w *= 1 + .05 * Math.sin(l * .0125 - s.live * 5.5) * clamp((hp - l) / 300);      // คลื่นหนาบางวิ่งตามสายลงไป ให้เห็นว่ากำลังไหล
              // น้ำมันที่ตกลงมาหนาบางเป็นจังหวะ ไหลลงเรื่อยๆ
          const lob = io(clamp((l - bl + 260) / 620)); w *= 1 + .12 * lob + .55 * Math.exp((l - S.len) / 70);     // บานออกตรงที่รวมเข้าก้อน
          const e = hp - l, h = l - tp, R = w * 1.3;
          if (s.head < 1) { if (e < R) w *= Math.sqrt(Math.max(0, 1 - (1 - e / R) ** 2)); w *= 1 + (.3 + .55 * s.bead) * Math.exp(-(((e - R) / (R * 1.1)) ** 2)); }   // หัวหยดอวบกลม
          // หยดแรกหนัก ดึงสายข้างหลังให้ยืดบาง พอน้ำมันไหลตามมาเต็มสายจึงหนาเท่ากัน
          if (s.bead > 0) w *= 1 - .5 * s.bead * io(clamp((e - R * 1.6) / (R * 2))) * io(clamp(h / (R * 3)));
          if (s.tail > 0) w *= Math.sqrt(Math.min(1, h / mixn(340, 90, s.tail)));                                     // ท้ายสายเรียวลง
          rope.set(0, i, s.x + (X * c + Z * d) * s.u, s.y + mixn(a.y, b.y, f) * s.u, (-X * d + Z * c) * s.u, w * s.u, l * s.u, lob, l * .0105 - s.live * .55 - s.spin);
        }
        rope.done(s.flow, s.live);
      }
      const prog = (s.head - S.a) / (S.b - S.a), end = S.pts[N - 1];
      items.forEach((m, i) => {
        const o = m.userData, k = clamp((prog - o.at) * 7), g = clamp(s.out * 1.55 - (1 - o.at) * .5), f = g * g * (3 - 2 * g), e = back(k) * (1 - .55 * f) * (1 - clamp((g - .82) / .18)); m.visible = e > .002; if (!m.visible) return;
        // ตอนจบ: ส่วนผสมหมุนวนตามสายน้ำมันลงไปรวมในก้อนเดียวกัน
        const b = s.live * (.7 + (i % 5) * .11) + i * 1.9, w = i * 2.4 + g * 5, R = 210 * Math.sin(Math.PI * Math.min(1, f * 1.02)) * (1 - f * .4);
        const x = mixn(o.x * c + o.z * d, end.x, f) + Math.cos(w) * R, z = mixn(-o.x * d + o.z * c, 0, f) + Math.sin(w) * R, y = mixn(o.y, end.y, f ** 1.25) + (1 - k) * 90 + Math.sin(b) * 7;
        m.position.set(s.x + x * s.u, s.y + y * s.u, z * s.u); m.rotation.set(Math.sin(b * .8) * .12, s.turn * .55 + Math.cos(b * .7) * .16 + (1 - k) * 1.2, o.r + Math.sin(b * .6) * .05 + (1 - k) * -.7 + f * (i % 2 ? 1.6 : -1.6));
        m.scale.set(o.w * s.u * e * o.f, o.h * s.u * e, 1); m.material.side = THREE.DoubleSide; m.renderOrder = 10 + z * .01;
      });
    },
  };
}
const io = x => x * x * (3 - 2 * x);
const mixn = (a, b, k) => a + (b - a) * k;
