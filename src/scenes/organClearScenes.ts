// ภาพที่ทำใหม่ให้ดูครั้งเดียวรู้เรื่อง และไม่ซ้ำกับภาพข้างๆ (ลูกค้าขอ 27 ธ.ค. 2569 "อยากให้มันดูแตกต่างกันมากกว่านี้")
// ไตปกติ/ไตป่วย · น้ำตาลสูง/น้ำตาลตก · ไขมันในเลือด · เม็ดเลือดขาวจับเชื้อโรค
// ⚠ อย.: ไตปกติกับไตป่วยเป็นคนละอาการ ไม่ใช่ภาพก่อนและหลังทาน ห้ามวางคู่กันหรือเล่นต่อกันในหน้าเว็บ
import { N, blob, path, trace, type Scene } from './organVesselScenes';
import { dot, fill, line, shape } from './organSignScenes';
type G = CanvasRenderingContext2D;
const T = (P: number[][]) => trace(P.map(([x, y]) => [x, y, 0]));
const rgba = (c: number[], a: number) => `rgb(${c.join(' ')} / ${a})`;
const fade = (u: number, k = 6) => Math.min(1, u * k, (1 - u) * k);
const disc = (g: G) => { g.arc(0, 0, 1.03, 0, 7); g.closePath(); };

// ---------- ไตผ่าครึ่ง ----------
const KID = [[-.28, -1.04], [.3, -1.1], [.86, -.78], [1.06, -.1], [.94, .56], [.46, 1.04], [-.16, 1.02], [-.6, .72], [-.52, .34], [-.28, .1], [-.3, -.14], [-.54, -.34], [-.66, -.74]];
// ไตที่ป่วยนาน: เล็กลง ผิวขรุขระ
const SICK = KID.flatMap((p, i) => { const n = KID[(i + 1) % KID.length]; return [p, [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]]; }).map(([x, y], i) => { const z = i % 2 ? .7 : .86; return [.12 + (x - .12) * z, y * z]; });
const CONES = [[-2.05, .66], [-1.42, .72], [-.74, .66], [-.06, .62], [.62, .64], [1.3, .7], [1.92, .66]]; // กลีบเนื้อไตชั้นใน
const mid = [.16, .0];
const cut = (g: G, sick: boolean, t: number) => {
  const c = sick ? { cone: '#8f7364', edge: '#6e574b', ray: 'rgb(60 44 36 / .4)', cup: '#cbb48e', rim: '#95805f' } : { cone: '#c8323f', edge: '#9c1f30', ray: 'rgb(255 190 180 / .55)', cup: '#ffe7ae', rim: '#d9a84e' };
  const z = sick ? .8 : 1; g.lineCap = g.lineJoin = 'round';
  // กรวยไตรับปัสสาวะ แล้วลงท่อไต
  const tube = T([[mid[0], 0], [-.18, .12], [-.5, .3], [-.72, .62], [-.78, 1.3]]);
  for (const [w, col] of [[.2, c.rim], [.14, c.cup]] as const) { path(g, tube); line(g, w * z, col); for (const [a] of CONES) { g.beginPath(); g.moveTo(mid[0] - .1, 0); g.lineTo(mid[0] + Math.cos(a) * .3 * z, Math.sin(a) * .3 * z); line(g, w * z * .8, col); } }
  for (const [a, r] of CONES) {
    g.save(); g.translate(mid[0], mid[1]); g.rotate(a); g.scale(z, z);
    g.beginPath(); blob(g, [[.24, -.03], [.42, -.15], [r + .08, -.22], [r + .16, 0], [r + .08, .22], [.42, .15], [.24, .03]]); line(g, .03, c.edge); const q = g.createLinearGradient(.24, 0, r + .15, 0); q.addColorStop(0, c.edge); q.addColorStop(1, c.cone); g.fillStyle = q; g.fill();
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(.32, i * .012); g.lineTo(r + .06, i * .07); line(g, .014, c.ray); }
    g.restore();
  }
  // ตัวกรองเล็กๆ เรียงรอบขอบไต: ไตป่วยเหลือที่ทำงานน้อย
  const P = sick ? SICK : KID, m = sick ? 21 : 17; for (let i = 0; i < m; i++) {
    const f = (i / (m - 1)) * (sick ? 18 : 8) , j = Math.floor(f), u = P[j], v = P[Math.min(P.length - 1, j + 1)], px = u[0] + (v[0] - u[0]) * (f - j), py = u[1] + (v[1] - u[1]) * (f - j), d = sick ? .8 : .85;
    const x = mid[0] + (px - mid[0]) * d, y = py * d, ok = !sick || i % 7 === 3, r = ok ? .062 + .004 * Math.sin(t * 3 + i) : .045;
    dot(g, x, y, r + .018, ok ? '#fff0e6' : '#b5a293'); dot(g, x, y, r, ok ? '#e02a3a' : '#7b685c');
  }
};
const CUPS = CONES.map(([a, r]) => T([[mid[0] + Math.cos(a) * (r + .2), Math.sin(a) * (r + .2)], [mid[0] + Math.cos(a) * .3, Math.sin(a) * .3], [-.18, .12], [-.5, .3], [-.72, .62], [-.78, 1.2]]));

// ---------- หลอดเลือดซูมใกล้ ----------
const TUBE = [{ p: [[-1.35, .22, .56], [-.45, .06, .56], [.45, -.06, .56], [1.35, -.22, .56]] }], LANE = trace(TUBE[0].p);
// ตำแหน่งขวางหลอดเลือดของแต่ละก้อน กระจายไม่เรียงเป็นแถว
const lane = (i: number) => .88 * ((Math.abs(Math.sin(i * 127.1 + 4)) * 43758.5) % 1) - .44;
const cube = (g: G, x: number, y: number, s: number, turn: number, a = 1) => { if (a < .02) return; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(turn); g.beginPath(); g.roundRect(-s, -s, s * 2, s * 2, s * .3); line(g, s * .42, '#7d9cbd'); const q = g.createLinearGradient(-s, -s, s, s); q.addColorStop(0, '#fff'); q.addColorStop(.55, '#f3f8fd'); q.addColorStop(1, '#c6d9ec'); g.fillStyle = q; g.fill(); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(-s * .6 + (i % 2) * s * .7, -s * .6 + (i >> 1) * s * .7, s * .3, s * .3); g.restore(); };
const cubes = (g: G, t: number, n: number, a: (i: number) => number) => { for (let i = 0; i < n; i++) { const u = (t * .045 + i * .618) % 1, p = LANE[Math.round(u * N)], d = lane(i); cube(g, p.x + p.nx * d, p.y + p.ny * d, .075, i + t * .2, a(i)); } };

// ---------- เม็ดเลือดขาว ----------
const germ = (g: G, x: number, y: number, r: number, a: number, turn: number) => { if (a <= .02) return; g.save(); g.globalAlpha = a; g.lineCap = 'round'; for (let i = 0; i < 10; i++) { const q = i * .628 + turn; g.beginPath(); g.moveTo(x + Math.cos(q) * r * .9, y + Math.sin(q) * r * .9); g.lineTo(x + Math.cos(q) * r * 1.4, y + Math.sin(q) * r * 1.4); line(g, r * .16, '#2f7a33'); dot(g, x + Math.cos(q) * r * 1.45, y + Math.sin(q) * r * 1.45, r * .18, '#2f7a33'); } dot(g, x, y, r, '#4fae4a'); g.restore(); };
// s = ยื่นแขนโอบเชื้อโรค 0-1 (ด้านขวา)
const eater = (g: G, x: number, y: number, r: number, t: number, s: number) => {
  const at = (z: number) => { g.beginPath(); for (let i = 0; i <= 120; i++) { const q = i / 120 * Math.PI * 2, a = Math.abs(q > Math.PI ? q - Math.PI * 2 : q), d = r * z * (1 + .045 * Math.sin(q * 6 + t * 1.4) + s * (.56 * Math.exp(-(((a - .72) / .34) ** 2)) - .16 * Math.exp(-((a / .3) ** 2)))); g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d); } g.closePath(); };
  at(1.1); fill(g, 'rgb(90 100 170 / .22)'); at(1); g.lineJoin = 'round'; line(g, .05, '#7f8cc6'); const q = g.createRadialGradient(x - r * .4, y - r * .5, r * .1, x, y, r * 1.4); q.addColorStop(0, '#ffffff'); q.addColorStop(.6, '#eef0fb'); q.addColorStop(1, '#c3cae8'); g.fillStyle = q; g.fill();
  for (let i = 0; i < 9; i++) dot(g, x + Math.cos(i * 2.4) * r * (.5 + i % 3 * .14), y + Math.sin(i * 2.4) * r * (.5 + i % 3 * .14), r * .035, '#b0a6dc');
  for (const [u, v, z] of [[-.42, -.2, .27], [-.2, .16, .27], [-.5, .28, .22]]) dot(g, x + u * r, y + v * r, z * r, '#8175c4');
};

export const CLEAR: Record<string, Scene> = {
  // อยากดูแลไต: ไตสมบูรณ์ ตัวกรองครบ ปัสสาวะใสไหลลงท่อ
  kidneycare: {
    cells: 0, tint: '#ee8a80', routes: [], outline: (g) => blob(g, KID),
    live: (g, _k, t) => { cut(g, false, t); for (let i = 0; i < 21; i++) { const u = (t * .11 + i / 21) % 1, p = CUPS[i % 7][Math.round(u * N)]; dot(g, p.x, p.y, .03, rgba([240, 176, 30], fade(u))); } },
  },
  // โรคไต: ไตฝ่อเล็กลง ผิวขรุขระ สีซีดคล้ำ ตัวกรองเหลือน้อย ของเสียค้างในเนื้อไต · เส้นประ = ขนาดเดิม
  ckd: {
    cells: 0, tint: '#b8a294', rim: ['#6d5a50', '#9d877a', '#c9b5a6'], routes: [], outline: (g) => blob(g, SICK),
    ghost: (g) => blob(g, KID),
    live: (g, k, t) => {
      cut(g, true, t);
      for (const [x, y, r] of [[.62, -.56, .12], [.78, .2, .1], [-.02, .72, .1]]) { shape(g, [[x - r, y], [x - r * .3, y - r * .7], [x + r, y - r * .2], [x + r * .5, y + r * .8], [x - r * .5, y + r * .6]], 'rgb(236 224 210 / .75)'); }
      for (let i = 0; i < 26; i++) { const a = i * 2.4, d = .16 + (i * 37 % 26) / 26 * .5; dot(g, .16 + Math.cos(a) * d + .015 * Math.sin(t + i), Math.sin(a) * d * 1.15 + .015 * Math.cos(t * 1.1 + i), .034 + (i % 3) * .01, rgba([66, 58, 24], k * Math.min(1, Math.max(0, k * 30 - i)))); }
    },
  },
  // น้ำตาลในเลือดสูง: ก้อนน้ำตาลอัดแน่นหลอดเลือด
  sugarhigh: { cells: 9, tint: '#f1b39a', outline: disc, routes: TUBE, live: (g, k, t) => cubes(g, t, 44, (i) => i < 6 ? 1 : Math.min(1, Math.max(0, k * 44 - i + 4))) },
  // น้ำตาลตก: ก้อนน้ำตาลเหลือก้อนเดียว ที่เหลือเป็นรอยว่าง
  hypo: { cells: 7, tint: '#c3cbe0', rim: ['#4f618f', '#8296c4', '#c4d2ee'], outline: disc, routes: TUBE, live: (g, k, t) => {
    cubes(g, t, 9, (i) => i ? 1 - k : 1);
    g.save(); g.setLineDash([.05, .045]); for (let i = 1; i < 9; i++) { const u = (t * .045 + i * .618) % 1, p = LANE[Math.round(u * N)], d = lane(i); g.save(); g.translate(p.x + p.nx * d, p.y + p.ny * d); g.rotate(i + t * .2); g.beginPath(); g.rect(-.075, -.075, .15, .15); line(g, .02, rgba([70, 96, 150], .8 * k)); g.restore(); } g.restore();
  } },
  // ไขมันในเลือดสูง: ตัดขวางหลอดเลือด เห็นไขมันพอกเป็นวงจนรูแคบลง
  lipid: { cells: 0, tint: '#f0a49a', outline: disc, routes: [], live: (g, k, t, ball) => {
    for (const [r, c] of [[.98, '#d4766f'], [.94, '#ee9a93'], [.84, '#c65f5c'], [.8, '#f6b9b0'], [.72, '#fff1ee']] as const) { g.beginPath(); g.arc(0, 0, r, 0, 7); fill(g, c); }
    for (let i = 0; i < 40; i++) { const a = i * .157; g.beginPath(); g.moveTo(Math.cos(a) * .86, Math.sin(a) * .86); g.lineTo(Math.cos(a + .1) * .92, Math.sin(a + .1) * .92); line(g, .02, 'rgb(150 40 44 / .4)'); }
    const hole = .72 - .34 * k, cx = .1 * k, cy = -.12 * k;
    g.save(); g.beginPath(); g.arc(0, 0, .72, 0, 7); g.clip(); g.beginPath(); g.arc(0, 0, .74, 0, 7); g.arc(cx, cy, hole, 0, 7, true); fill(g, '#eda524');
    for (let i = 0; i < 230; i++) { const a = i * 2.4, r = .74 * Math.sqrt((i + 1) / 230), x = Math.cos(a) * r, y = Math.sin(a) * r, e = Math.hypot(x - cx, y - cy) - hole; if (e < .02) continue; const s = Math.min(.062, .03 + e * .2); g.drawImage(ball as CanvasImageSource, x - s, y - s, s * 2, s * 2); }
    g.restore();
    for (let i = 0; i < 7; i++) { const a = i < 6 ? i * 1.047 + t * .25 : 0, d = i < 6 ? hole * .6 : 0, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, r = hole * .24; g.beginPath(); g.ellipse(x, y, r, r * .82, a, 0, 7); fill(g, '#cf2231'); dot(g, x, y, r * .78, '#e2424a'); g.beginPath(); g.ellipse(x, y, r * .4, r * .32, a, 0, 7); fill(g, '#ab1427'); }
  } },
  // ภูมิคุ้มกัน: เม็ดเลือดขาวตัวใหญ่ยื่นแขนโอบเชื้อโรคที่เข้ามา
  immune: { cells: 4, tint: '#eda79b', outline: disc, routes: [{ p: [[-1.35, .26, .7], [-.45, .06, .7], [.45, -.06, .7], [1.35, -.26, .7]] }], live: (g, _k, t) => {
    // เชื้อเข้ามา → แขนโอบ → เข้าไปอยู่ในตัว → จางหาย แล้วเริ่มใหม่ (ภาพนิ่งหยุดที่จังหวะกำลังโอบ)
    const u = (t * .12 + .42) % 1, near = Math.min(1, u / .4), arm = Math.max(0, Math.min(1, (u - .15) / .25, (.86 - u) / .2)), inside = Math.max(0, Math.min(1, (u - .55) / .2));
    const x = 1.15 - .68 * near - .34 * inside, y = -.3 + .32 * near;
    eater(g, -.24, .02, .5, t, arm); if (inside > .5) dot(g, x, y, .17, rgba([214, 220, 246], (inside - .5) * 2));
    germ(g, x, y, .14 * (1 - .3 * inside), Math.min(1, u * 10, (1 - u) * 6), t * .5);
    for (const [a, b, o] of [[.5, .5, 1], [.66, -.52, 3]]) germ(g, a + .03 * Math.sin(t + o), b + .03 * Math.cos(t * 1.2 + o), .085, .95, t * .3 + o);
  } },
};
