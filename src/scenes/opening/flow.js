// @ts-nocheck
// เกลียวน้ำมัน: ท่อน้ำมัน 3 มิติตามภาพ "3 ไขมันดี" ส่วนผสมลอยอยู่ตามเกลียวคนละความลึก ปลายเกลียวสายเดิมค่อยๆ บิดเป็นสามสัน (น้ำมัน 3 ชนิด) ไหลลงมารวมเป็นหยดเดียว
// พิกัดในไฟล์นี้: พิกเซลของภาพต้นฉบับ (จุดกลาง 520,690) แล้วค่อยย่อด้วย u เป็นหน่วยโลกของ scene.js
import { img } from './assets.js';
import * as THREE from 'three';
import { createTubes } from './oil.js';
const CX = 520, CY = 690, N = 1100;                      // N = ความละเอียดตามยาวของสาย
// จุดบนเกลียว [x, y, ครึ่งความกว้าง]
const PATH = [[886,118,33],[902,193,33],[914,259,33],[874,315,33],[813,348,32],[747,369,33],[679,375,36],[610,376,40],[541,376,44],[472,376,47],[403,378,50],[336,385,54],[270,403,57],[198,433,54],[160,483,49],[189,546,45],[249,580,39],[317,596,34],[382,617,31],[449,632,29],[517,645,29],[585,654,31],[653,663,33],[717,678,38],[793,690,47],[860,716,51],[855,773,40],[800,806,36],[728,817,39],[660,832,41],[595,848,42],[528,861,44],[460,874,48],[393,890,50],[327,909,53],[263,936,54],[217,989,49],[242,1051,44],[303,1085,40],[369,1104,36],[433,1128,34],[500,1147,35],[562,1166,35],[616,1190,34],[652,1230,33]];
// ส่วนผสม [ไฟล์, x, y, กว้าง, ลึก, เอียง, พลิก, อยู่ตรงไหนของเกลียว 0..1]
const ITEMS = [
  ['flower-c', 335, 232, 215, -60, 0, 1, .2], ['olive-a', 730, 290, 370, 235, 0, 1, .1], ['rice-a', 470, 318, 230, 225, .05, 1, .16], ['grain-a', 620, 178, 170, -90, 0, 1, .12],
  ['grain-b', 370, 488, 160, -40, 0, 1, .3], ['flower-a', 582, 620, 315, 170, 0, 1, .42], ['rice-c', 800, 582, 205, -70, 0, 1, .47], ['olive-b', 260, 735, 262, 110, 0, 1, .36],
  ['grain-a', 655, 755, 150, 60, .25, -1, .55], ['rice-b', 215, 872, 215, 60, 0, 1, .7], ['flower-c', 425, 1030, 190, 90, .15, -1, .82], ['rice-a', 650, 970, 205, 70, 0, 1, .66],
  ['olive-c', 735, 1105, 338, 160, 0, 1, .92], ['grain-b', 318, 1180, 160, 40, -.05, 1, .86],
  ['drop', 510, 86, 66, 40, 0, 1, .06], ['drop', 818, 455, 58, 120, 0, 1, .26], ['drop', 160, 778, 48, 90, 0, 1, .62], ['drop', 862, 878, 64, 60, 0, 1, .6], ['drop', 218, 296, 34, 40, 0, 1, .22], ['drop', 460, 746, 26, 60, 0, 1, .5], ['drop', 168, 1088, 28, 80, 0, 1, .78], ['drop', 898, 570, 22, 30, 0, 1, .46]];
// ส่วนผสมของจอตั้ง [ไฟล์, ตำแหน่งบนเกลียว 0..1, เยื้อง x, เยื้อง y, กว้าง, ลึก, เอียง, พลิก]
const TALL_ITEMS = [['flower-c', .13, -60, -95, 215, -60, 0, 1], ['olive-a', .06, -20, -10, 300, 235, 0, 1], ['rice-a', .2, 20, -60, 215, 225, .05, 1], ['grain-a', .1, -120, -80, 160, -90, 0, 1],
  ['grain-b', .3, 95, 60, 160, -40, 0, 1], ['flower-a', .4, 10, -10, 285, 170, 0, 1], ['rice-c', .47, -40, 66, 195, -70, 0, 1], ['olive-b', .56, -30, 5, 262, 110, 0, 1],
  ['grain-a', .63, 40, 76, 150, 60, .25, -1], ['rice-b', .7, -30, 40, 205, 60, 0, 1], ['flower-c', .84, 30, -5, 190, 90, .15, -1], ['rice-a', .78, 60, 70, 200, 70, 0, 1],
  ['olive-c', .95, 120, 30, 280, 160, 0, 1], ['grain-b', .9, -90, 60, 160, 40, -.05, 1],
  ['drop', .03, -70, -60, 60, 40, 0, 1], ['drop', .24, -60, 30, 52, 120, 0, 1], ['drop', .34, 40, -60, 40, 90, 0, 1], ['drop', .44, 70, 50, 56, 60, 0, 1], ['drop', .6, -60, -40, 34, 40, 0, 1], ['drop', .74, -50, -30, 28, 60, 0, 1], ['drop', .88, 90, -50, 30, 80, 0, 1], ['drop', .5, 60, -40, 24, 30, 0, 1]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const back = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;

export async function createFlow() {
  // แตกไฟล์ภาพนอกเธรดหลัก หน้าเว็บจึงไม่สะดุดตอนส่งภาพเข้าการ์ดจอ
  const load = async n => {
    const r = await fetch(img(`${n}.webp`)); if (!r.ok) throw new Error(n);
    const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' }));
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
  };
  const names = [...new Set(ITEMS.map(i => 's-' + i[0]))], tex = Object.fromEntries(await Promise.all(names.map(async n => [n, await load(n)])));
  const scene = new THREE.Scene();

  await new Promise(r => setTimeout(r));
  const rope = createTubes(1, N, 48); scene.add(rope.mesh); await new Promise(r => setTimeout(r));

  /* ---------- ส่วนผสม ---------- */
  const quad = new THREE.PlaneGeometry(1, 1);
  const items = ITEMS.map(([n, x, y, w, z, r, f, at]) => {
    const im = tex['s-' + n].image, m = new THREE.Mesh(quad, new THREE.MeshBasicMaterial({ map: tex['s-' + n], transparent: true, depthWrite: false, toneMapped: false }));
    m.userData = { x: x - CX, y: CY - y, z, w, h: w * im.height / im.width, r, f, at, drop: n === 'drop' }; scene.add(m); return m;
  });

  const wide = items.map(m => m.userData), tall = TALL_ITEMS.map(([n, at, dx, dy, w, z, r, f]) => { const im = tex['s-' + n].image; w *= .84; return { dx, dy, z, w, h: w * im.height / im.width, r, f, at, drop: n === 'drop' }; });
  let key = '', S = null;                                       // S = สายน้ำมันทั้งสาย ตั้งแต่เม็ดจนถึงก้อน (จุดแบ่งระยะเท่ากัน)
  // pre/post = จุดต่อหัวและท้ายเกลียว (พิกัดภาพ) ให้ต่อกับน้ำมันจากเม็ดและก้อนที่จะเป็นกล่อง
  function build(pre, post, path = PATH) {
    const k = JSON.stringify([pre, post, path.length, path[1]]); if (k === key) return; key = k;
    const P = [...pre, ...path, ...post], c = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0] - CX, CY - p[1], p[2])), false, 'centripetal'); c.arcLengthDivisions = 2500;
    const pts = c.getSpacedPoints(N - 1), near = ([x, y]) => { let q = 0, bd = 1e9; pts.forEach((p, i) => { const d = (p.x - x + CX) ** 2 + (CY - p.y - y) ** 2; if (d < bd) { bd = d; q = i; } }); return q / (N - 1); };
    // ความลึก: ช่วงที่ไหลไปทางซ้ายอยู่หน้า ไปทางขวาอยู่หลัง เหมือนเกลียวรอบแกนตั้ง
    const z = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1; return -(b.x - a.x) / d * 165; });
    for (let r = 0; r < 90; r++) for (let i = 1; i < N - 1; i++) z[i] = (z[i - 1] + 2 * z[i] + z[i + 1]) / 4;
    S = { pts, z, len: c.getLength(), a: near(path[0]), b: near(path[path.length - 1]) };
    // จอตั้งใช้ภาพส่วนผสมชุดเดิม (ลำดับไฟล์เดียวกัน) แต่วางตามเกลียวของตัวเอง
    items.forEach((m, i) => { const o = tall[i]; if (path === PATH) { m.userData = wide[i]; return; } const q = pts[Math.round((S.a + (S.b - S.a) * o.at) * (N - 1))]; m.userData = Object.assign(o, { x: q.x + o.dx, y: q.y - o.dy }); });
  }
  return {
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
          const fall = clamp((S.a * S.len - l) / 260) * clamp(l / 200); w *= 1 + fall * (.07 * Math.sin(l * .011 - s.live * 3.1) + .04 * Math.sin(l * .026 - s.live * 5.3));     // น้ำมันที่ตกลงมาหนาบางเป็นจังหวะ ไหลลงเรื่อยๆ
          const lob = io(clamp((l - bl + 260) / 620)); w *= 1 + .12 * lob + .55 * Math.exp((l - S.len) / 70);     // บานออกตรงที่รวมเข้าก้อน
          const e = hp - l, h = l - tp, R = w * 1.3;
          if (s.head < 1) { if (e < R) w *= Math.sqrt(Math.max(0, 1 - (1 - e / R) ** 2)); w *= 1 + .3 * Math.exp(-(((e - R) / (R * 1.1)) ** 2)); }   // หัวหยดอวบกลม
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
