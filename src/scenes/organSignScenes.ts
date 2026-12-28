// ภาพซูมของแต่ละอาการ (กดอาการในแท็บ "อาการ" แล้วภาพเปลี่ยนตาม · จับคู่ที่ pic ใน src/data/body.ts)
// เป็นภาพจำลองของสาเหตุหนึ่งที่พบได้ อิงข้อความ note/facts ของอาการนั้น ไม่ใช่การวินิจฉัย และไม่มีภาพ "ดีขึ้นหลังทาน"
// อาการที่ใช้ภาพหลักของอวัยวะ (memory, neck, liver, hand) อยู่ใน organVesselScenes.ts
import { SCENES, HEX, NERVE, N, blob, filters, hexes, mix, neurons, path, spark, trace, type Scene } from './organVesselScenes';
type G = CanvasRenderingContext2D;
type RGB = [number, number, number];

const { brain, heart, liver, kidney, hand } = SCENES;
const MAIN = trace(heart.routes[0].p);
// เส้นหนา = ท่อกลม: ไล่จากขอบเข้มเข้ากลางสว่าง
export const line = (g: G, w: number, col: string) => {
  g.lineWidth = w; g.strokeStyle = col; g.stroke(); if (w < .09 || col.includes('/')) return;
  g.strokeStyle = 'rgb(255 255 255 / .16)'; for (const k of [.7, .42, .18]) { g.lineWidth = w * k; g.stroke(); }
};
export const fill = (g: G, col: string) => { g.fillStyle = col; g.fill(); };
// แสงเงาของลูกกลม วาดเก็บไว้ครั้งเดียวแล้วแปะทับทุกเม็ด (สว่างบนซ้าย มืดขอบล่างขวา ทิศเดียวกับแสงของอวัยวะ 3D)
let gloss: HTMLCanvasElement | null = null;
const ball = () => {
  if (gloss) return gloss; gloss = document.createElement('canvas'); gloss.width = gloss.height = 128; const g = gloss.getContext('2d')!; g.translate(64, 64); g.scale(64, 64);
  let q = g.createRadialGradient(-.3, -.36, .1, 0, 0, 1); q.addColorStop(0, 'rgb(60 10 20 / 0)'); q.addColorStop(.6, 'rgb(60 10 20 / .05)'); q.addColorStop(1, 'rgb(60 10 20 / .34)'); g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fillStyle = q; g.fill();
  q = g.createRadialGradient(-.36, -.42, 0, -.36, -.42, .62); q.addColorStop(0, 'rgb(255 255 255 / .8)'); q.addColorStop(.3, 'rgb(255 255 255 / .34)'); q.addColorStop(1, 'rgb(255 255 255 / 0)'); g.fillStyle = q; g.fill();
  return gloss;
};
export const dot = (g: G, x: number, y: number, r: number, col: string) => {
  g.beginPath(); g.arc(x, y, r, 0, 7); fill(g, col);
  if (r < .026) return; const a = col.includes('/') ? parseFloat(col.split('/')[1]) : 1; if (a < .1) return;
  const was = g.globalAlpha; g.globalAlpha = was * a; g.drawImage(ball(), x - r, y - r, r * 2, r * 2); g.globalAlpha = was;
};
export const shape = (g: G, P: number[][], col: string) => { g.beginPath(); blob(g, P); fill(g, col); };
// แสงฟุ้งวงรี สี c จางออกขอบ
export const glow = (g: G, x: number, y: number, rx: number, ry: number, c: RGB, a: number, turn = 0) => {
  if (a <= .01) return; g.save(); g.translate(x, y); g.rotate(turn); g.scale(rx, ry);
  const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgb(${c.join(' ')} / ${a})`); q.addColorStop(.5, `rgb(${c.join(' ')} / ${a * .7})`); q.addColorStop(1, `rgb(${c.join(' ')} / 0)`);
  g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fillStyle = q; g.fill(); g.restore();
};
// ขีดรอบจุดที่ปวด
export const rays = (g: G, x: number, y: number, r: number, a: number, col: RGB = [255, 240, 230]) => { g.lineCap = 'round'; for (let i = 0; i < 8; i++) { const q = i * .785 + .39; g.beginPath(); g.moveTo(x + Math.cos(q) * r, y + Math.sin(q) * r); g.lineTo(x + Math.cos(q) * (r + .1), y + Math.sin(q) * (r + .1)); line(g, .035, `rgb(${col.join(' ')} / ${a})`); } };
// น้ำ: ระดับ y มีคลื่นเบาๆ
export const water = (g: G, y: number, t: number, col: string, top: string) => {
  const wave = () => { for (let x = -1.3; x <= 1.31; x += .1) g.lineTo(x, y + Math.sin(x * 5 + t * 1.6) * .025); };
  g.beginPath(); wave(); g.lineTo(1.3, 1.3); g.lineTo(-1.3, 1.3); g.closePath(); fill(g, col); g.beginPath(); wave(); line(g, .035, top);
};
// หยดน้ำ
export const drop = (g: G, x: number, y: number, r: number, col: string) => { g.beginPath(); g.moveTo(x, y - r * 1.7); g.quadraticCurveTo(x + r * 1.15, y - r * .2, x + r, y + r * .25); g.arc(x, y + r * .25, r, 0, Math.PI); g.quadraticCurveTo(x - r * 1.15, y - r * .2, x, y - r * 1.7); fill(g, col); const s = r * 1.02; g.drawImage(ball(), x - s, y + r * .25 - s, s * 2, s * 2); };

// หลอดเลือดสมอง: เส้นหลักจากล่างแตกขึ้นสองข้าง
const ARTERY = [
  { p: [[0, 1.2, .15], [0, .5, .15], [-.12, .05, .14], [-.5, -.3, .11], [-.72, -.9, .08]] },
  { p: [[0, 1.2, .15], [0, .5, .15], [.12, .05, .14], [.46, -.26, .12], [.62, -.98, .08]] },
];
// หูชั้นใน: ท่อครึ่งวงกลม 3 ท่อ กับท่อก้นหอย
const ring = (x: number, y: number, a: number, b: number, turn: number) => Array.from({ length: 41 }, (_, i) => { const q = i / 40 * Math.PI * 2, u = Math.cos(q) * a, v = Math.sin(q) * b; return [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)]; });
const CANALS = [ring(-.12, -.52, .2, .36, -.25), ring(.26, -.42, .19, .36, .5), ring(.12, -.1, .42, .15, .12)];
const SNAIL = Array.from({ length: 70 }, (_, i) => { const q = i / 69 * 13, r = .3 * (1 - i / 78); return [.02 + Math.cos(q + 3.6) * r, .42 + Math.sin(q + 3.6) * r]; });
// กล้ามเนื้อบ่า: จากคอแผ่ออกไหล่สองข้าง
const TRAP = Array.from({ length: 21 }, (_, i) => { const k = (i - 10) / 10, s = Math.sign(k), a = Math.abs(k); return trace([[k * .34, -1.2, 0], [k * .36, -.6, 0], [k * .5 + s * a * .08, -.12, 0], [s * (a * 1.0), .18 + (1 - a) * .62, 0], [s * a * 1.45, .42 + (1 - a) * 1.1, 0]]); });
// หลอดลมแตกแขนงในปอด
export const AIRWAY = [[[0, -1.1], [0, -.45]], ...[-1, 1].flatMap((s) => [[[0, -.45], [s * .22, -.22], [s * .46, 0]], [[s * .46, 0], [s * .5, -.3], [s * .52, -.56]], [[s * .46, 0], [s * .7, .08], [s * .84, .3]], [[s * .46, 0], [s * .46, .3], [s * .5, .6]]])].map((P) => trace(P.map(([x, y]) => [x, y, 0])));
export const SACS = [-1, 1].flatMap((s) => [[.52, -.6], [.84, .32], [.5, .64], [.68, -.12]].map(([x, y]) => [s * x, y]));
// ท่อน้ำดี: สองแขนงรวมลงท่อเดียว
const BILE = [[[-1.1, -.5], [-.5, -.32], [-.1, -.02], [.02, .3], [.04, 1.1]], [[1.1, -.6], [.5, -.4], [.12, -.04], [.02, .3], [.04, 1.1]]].map((P) => trace(P.map(([x, y]) => [x, y, 0])));

// เท้าบวม: ขอบผิว กล้ามเนื้อ และถุงน้ำใต้ผิว
const SWELL = [[-.36, -1.14], [.56, -1.14], [.66, -.6], [.7, -.05], [.82, .4], [.86, .86], [.58, 1.06], [.1, .98], [-.4, 1.04], [-1.0, 1.06], [-1.2, .92], [-1.14, .66], [-.82, .5], [-.56, .22], [-.48, -.2], [-.46, -.7]];
const FLESH = [[-.12, -1.4], [.42, -1.4], [.42, -.4], [.46, .16], [.62, .5], [.64, .86], [.3, .92], [-.3, .9], [-.95, .96], [-1.02, .8], [-.66, .64], [-.3, .4], [-.16, .1], [-.14, -.4]];
const POOL = [[-.3, -.72, .06], [-.28, -.46, .045], [-.32, -.24, .07], [-.29, .0, .055], [-.38, .16, .075], [-.5, .36, .07], [-.34, .3, .04], [-.7, .52, .06], [-.86, .62, .045], [-1.0, .74, .045], [.54, -.66, .05], [.55, -.4, .06], [.56, -.16, .05], [.62, .1, .065], [.68, .32, .05], [.74, .56, .055], [.75, .8, .05]];

export const SIGNS: Record<string, Scene> = {
  // ---------- สมอง ----------
  // เวียนหัว บ้านหมุน: น้ำในหูชั้นในหมุนวน
  ear: {
    cells: 0, tint: '#f8d3bf', routes: [], away: true,
    live: (g, k, t) => {
      g.lineCap = g.lineJoin = 'round'; const go = (P: number[][]) => { g.beginPath(); P.forEach(([x, y]) => g.lineTo(x, y)); };
      for (const [w, col] of [[.17, '#8a62bb'], [.125, '#d9c2f0']] as const) { for (const P of CANALS) { go(P); line(g, w, col); } go(SNAIL); line(g, w * .72, col); }
      dot(g, .06, .08, .15, '#8a62bb'); dot(g, .06, .08, .115, '#d9c2f0');
      // น้ำในท่อหมุนเร็วขึ้นเมื่อเสียสมดุล
      CANALS.forEach((P, j) => { for (let i = 0; i < 6; i++) { const u = (t * (.12 + .3 * k) + i / 6 + j * .1) % 1; for (let q = 0; q < 5; q++) { const [x, y] = P[Math.floor(((u - q * .022 + 1) % 1) * 40)]; dot(g, x, y, .036 - q * .005, `rgb(24 110 200 / ${.95 - q * .18})`); } } });
      // ขอบใบหู
      path(g, trace([[-.6, -.5, 0], [-.3, -.92, 0], [.3, -.94, 0], [.74, -.56, 0], [.68, .06, 0], [.4, .44, 0], [.3, .74, 0]])); line(g, .05, '#dd9f86');
      // เส้นหมุนรอบหูชั้นใน
      for (const a of [0, 2.1, 4.2]) { g.beginPath(); g.arc(.06, -.25, .62, a + t * .9, a + t * .9 + 1.2); line(g, .045, `rgb(179 38 30 / ${.75 * k})`); }
    },
    outline: (g) => { blob(g, [[.05, -1.14], [.72, -1.08], [1.04, -.5], [.92, .12], [.6, .5], [.46, .92], [.02, 1.16], [-.42, 1.0], [-.5, .6], [-.42, .3], [-.74, .16], [-.72, -.14], [-.86, -.5], [-.62, -1.0]]); },
  },
  // หน้ามืด: เลือดขึ้นไปเลี้ยงสมองน้อยลง ภาพมืดจากขอบเข้ามา
  faint: {
    cells: 8, tint: brain.tint, routes: ARTERY, outline: brain.outline, keep: (_t, i) => i % 4 ? 0 : 1,
    live: (g, k, t) => { const q = g.createRadialGradient(0, .1, .2, 0, .1, 1.15), a = k * (.88 + .1 * Math.sin(t * 1.5)); q.addColorStop(0, 'rgb(40 28 60 / 0)'); q.addColorStop(.55, `rgb(40 28 60 / ${a * .55})`); q.addColorStop(1, `rgb(28 18 46 / ${a})`); g.fillStyle = q; g.fillRect(-1.3, -1.3, 2.6, 2.6); },
  },
  // นอนไม่หลับ: กลางคืนแล้วแต่สัญญาณในสมองยังวิ่งถี่
  awake: {
    cells: 0, tint: '#323a72', routes: [], outline: brain.outline,
    tissue: (g) => { for (const [x, y] of [[-.05, -.62], [.78, -.12], [-.86, -.1], [.36, .5], [-.3, .58]]) dot(g, x, y, .022, '#fff6cf'); dot(g, -.02, -.3, .17, '#ffe48a'); dot(g, .07, -.35, .15, '#323a72'); },
    live: (g, _k, t) => { neurons(g, 0, t, undefined, 1.05, [176, 160, 232]); neurons2(g, t); },
  },
  // สโตรก: ลิ่มเลือดอุดหลอดเลือดสมอง เนื้อสมองส่วนที่ขาดเลือดคล้ำลง
  stroke: {
    cells: 8, tint: brain.tint, routes: ARTERY, outline: brain.outline, keep: (t, i) => i >= 8 && t > .56 ? 0 : 1,
    live: (g, k, t) => {
      glow(g, .68, -.55, .62, .66, [84, 74, 104], .85 * k);
      const s = .75 + .25 * k; for (const [x, y, r] of [[.34, -.13, .13], [.45, -.24, .14], [.25, -.04, .1], [.42, -.1, .09]]) { dot(g, x, y, r * s, '#5e0a17'); dot(g, x - .02, y - .02, r * s * .72, '#8c1424'); }
      rays(g, .36, -.15, .3 + .03 * Math.sin(t * 5), k, [179, 38, 30]);
    },
  },
  // ---------- ท้ายทอย ----------
  // ตึงคอ บ่า ไหล่: กล้ามเนื้อบ่าตึงเป็นแถบสองข้าง
  shoulder: {
    cells: 0, tint: '#d9756b', routes: [],
    live: (g, k, t) => {
      g.lineCap = 'butt'; for (const [w, col] of [[.12, '#b84a45'], [.085, '#e58d80'], [.028, '#f6b9ab']] as const) for (const f of TRAP) { path(g, f); line(g, w, col); }
      const a = k * (.85 + .15 * Math.sin(t * 3)); for (const s of [-1, 1]) { glow(g, s * .6, .12, .5, .2, [190, 16, 28], a, s * .42); glow(g, s * .26, -.42, .13, .42, [190, 16, 28], a * .8); }
      // ลูกศรดึงออกสองข้าง = ตึง
      g.lineCap = g.lineJoin = 'round'; for (const s of [-1, 1]) { const d = .04 * Math.sin(t * 3); g.beginPath(); g.moveTo(s * .42, .06); g.lineTo(s * (.78 + d), .22); g.moveTo(s * (.66 + d), .26); g.lineTo(s * (.78 + d), .22); g.lineTo(s * (.71 + d), .09); line(g, .045, `rgb(255 244 236 / ${k})`); }
    },
    outline: (g) => { blob(g, [[-.42, -1.08], [.42, -1.08], [.46, -.6], [.5, -.3], [1.12, -.02], [1.18, .7], [.95, .98], [-.95, .98], [-1.18, .7], [-1.12, -.02], [-.5, -.3], [-.46, -.6]]); },
  },
  // ---------- หัวใจ ----------
  // เจ็บแน่นหน้าอก: หลอดเลือดหัวใจตีบจนเลือดผ่านแทบไม่ได้ กล้ามเนื้อหัวใจด้านล่างขาดเลือด
  angina: {
    cells: 9, tint: heart.tint, outline: heart.outline, keep: (t, i) => i < 9 && t > .5 ? .12 : 1,
    routes: [{ p: heart.routes[0].p, fat: [{ t: .5, side: 1, h: .98, w: .1 }, { t: .5, side: -1, h: .98, w: .1 }] }, heart.routes[1], heart.routes[2]],
    live: (g, k, t) => { glow(g, .5, .5, .5, .62, [92, 66, 104], .8 * k); rays(g, .3, -.2, .34 + .03 * Math.sin(t * 5), k, [179, 38, 30]); },
  },
  // ใจสั่น: หัวใจเต้นเร็วไม่สม่ำเสมอ กับเส้นคลื่นหัวใจ
  palpitation: {
    cells: 0, tint: '#f6c4be', routes: [], outline: heart.outline,
    live: (g, k, t) => {
      // จังหวะ: ช่องห่างระหว่างครั้งไม่เท่ากันเมื่ออาการชัด
      const at = (n: number) => n * .62 + k * .2 * Math.sin(n * 2.4), near = (x: number) => { const n = Math.round(x / .62); let d = 9; for (let i = n - 1; i <= n + 1; i++) { const e = x - at(i); if (Math.abs(e) < Math.abs(d)) d = e; } return d; };
      const now = t * .85, b = near(now + .3), z = .8 + .09 * Math.exp(-((b / .1) ** 2));
      g.save(); g.scale(z, z); g.beginPath(); heart.outline(g); const q = g.createRadialGradient(-.3, -.4, .1, 0, 0, 1.2); q.addColorStop(0, '#f2747a'); q.addColorStop(1, '#c02538'); g.fillStyle = q; g.fill(); g.restore();
      const wave = (d: number) => .08 * Math.exp(-(((d + .15) / .04) ** 2)) - .1 * Math.exp(-(((d + .035) / .014) ** 2)) + .52 * Math.exp(-((d / .018) ** 2)) - .18 * Math.exp(-(((d - .04) / .016) ** 2)) + .12 * Math.exp(-(((d - .17) / .05) ** 2));
      g.lineCap = g.lineJoin = 'round'; for (const [w, col] of [[.12, 'rgb(110 10 26 / .55)'], [.055, '#fff']] as const) { g.beginPath(); for (let x = -1.1; x <= 1.1; x += .008) g.lineTo(x, -.02 - wave(near(x + now))); line(g, w, col); }
    },
  },
  // เหนื่อยง่าย: หัวใจห้องล่างบีบตัวเบา เลือดออกไปได้น้อย
  tired: {
    cells: 0, tint: '#d9837c', routes: [], outline: heart.outline,
    live: (g, k, t) => {
      const beat = Math.max(0, Math.sin(t * (4.2 - 1.6 * k))) ** 2 * (.2 - .15 * k), pump = (P: number[][], x: number, y: number, z: number, a: string, b: string) => { const Q = P.map(([u, v]) => [x + (u - x) * z, y + (v - y) * z]); shape(g, Q, a); shape(g, Q.map(([u, v]) => [x + (u - x) * .84, y + (v - y) * .84]), b); };
      pump([[-.78, -.62], [-.42, -.7], [-.16, -.42], [-.24, -.14], [-.66, -.12], [-.86, -.34]], -.5, -.38, 1 + beat * .5, '#3f6fae', '#6c9bd4');
      pump([[.78, -.62], [.42, -.7], [.16, -.42], [.24, -.14], [.66, -.12], [.86, -.34]], .5, -.38, 1 + beat * .5, '#b01c2f', '#e0505c');
      pump([[-.72, .02], [-.2, -.02], [-.1, .3], [-.12, .66], [-.36, .5], [-.7, .22]], -.36, .24, 1 - beat, '#3f6fae', '#6c9bd4');
      pump([[.72, .02], [.2, -.02], [.1, .3], [.06, .74], [.36, .5], [.7, .22]], .34, .26, 1 - beat, '#b01c2f', '#e0505c');
      // เลือดที่บีบออกไป: เหลือน้อยและช้าลง
      g.lineCap = 'round'; g.beginPath(); g.moveTo(.22, .3); g.quadraticCurveTo(.02, -.1, .02, -1.1); line(g, .2, '#b01c2f'); line(g, .14, '#f7b9b4');
      for (let i = 0; i < 7; i++) { const u = (t * (.34 - .2 * k) + i / 7) % 1; dot(g, .02 + .2 * Math.max(0, 1 - u * 2.2) ** 2, .3 - u * 1.2, .05, `rgb(200 28 44 / ${i % 3 ? 1 - k : 1})`); }
    },
  },
  // หายใจไม่อิ่ม: น้ำคั่งในปอด อากาศเข้าถุงลมได้น้อย
  breath: {
    cells: 0, tint: '#f3b9b4', routes: [], away: true,
    live: (g, k, t) => {
      g.lineCap = 'round'; const inhale = .5 + .5 * Math.sin(t * 1.8), z = 1 + inhale * (.12 - .09 * k);
      for (const [w, col] of [[.15, '#c9707a'], [.1, '#fdeef0']] as const) AIRWAY.forEach((P, i) => { path(g, P); line(g, w * (i ? .72 : 1.2), col); });
      for (const [x, y] of SACS) for (let i = 0; i < 6; i++) { const a = i * 1.047, X = x + Math.cos(a) * .105 * z, Y = y + Math.sin(a) * .105 * z; dot(g, X, Y, .085 * z, '#c9707a'); dot(g, X, Y, .062 * z, '#fde3e4'); }
      water(g, 1.05 - .85 * k, t, 'rgb(74 140 206 / .62)', '#2f73b8');
      // อากาศเข้ามา แต่ลงไปได้ไม่ถึงข้างล่าง
      for (let i = 0; i < 6; i++) { const u = (t * .3 + i / 6) % 1, P = AIRWAY[u < .4 ? 0 : i % 2 ? 1 : 5], p = P[Math.round((u < .4 ? u / .4 : (u - .4) / .6) * N)]; dot(g, p.x, p.y, .036, `rgb(38 132 214 / ${Math.min(1, (1 - u) * 5)})`); }
    },
    outline: (g) => { const R = [[.14, -1.12], [.16, -.7], [.42, -1.02], [.86, -.62], [1.1, .2], [1.08, .95], [.62, .98], [.24, .74], [.16, .1]]; blob(g, [...R, ...R.map(([x, y]) => [-x, y]).reverse()]); },
  },
  // ไขมันในเลือดสูง: เม็ดไขมันลอยในเลือดและเกาะผนัง
  lipid: {
    cells: 7, tint: heart.tint, outline: heart.outline, routes: heart.routes,
    live: (g, _k, t, ball) => { for (let i = 0; i < 9; i++) { const u = (t * .06 + i / 9) % 1, p = MAIN[Math.round(u * N)], d = p.r * .5 * Math.sin(i * 2.3), s = Math.min(.055, p.r * .36) * Math.min(1, u * 10, (1 - u) * 10); g.drawImage(ball, p.x + p.nx * d - s, p.y + p.ny * d - s, s * 2, s * 2); } },
  },
  // ---------- ตับ ----------
  // เมาค้าง: แอลกอฮอล์ (เม็ดเขียว) ไหลเข้าตับมากกว่าที่กำจัดทัน
  hangover: {
    cells: 5, tint: liver.tint, outline: liver.outline, routes: liver.routes, tissue: hexes,
    live: (g, k, t) => {
      const green = (x: number, y: number, r: number, a: number) => { dot(g, x, y, r, `rgb(38 128 84 / ${a})`); dot(g, x, y, r * .72, `rgb(112 204 140 / ${a})`); dot(g, x - r * .3, y - r * .3, r * .2, `rgb(255 255 255 / ${a})`); };
      for (const h of HEX) glow(g, h.x, h.y, .22, .22, [214, 60, 40], .5 * k * (.7 + .3 * Math.sin(t * 3 + h.x * 4)));
      for (const [j, h] of HEX.entries()) h.d.forEach(([x, y], i) => { if ((i + j) % 4 < 3) green(h.x + x, h.y + y, .044 * k + .001, 1); });
      for (let i = 0; i < 10; i++) { const u = (t * .12 + i / 10) % 1; green(-1.2 + u * 2.4, .06 * Math.sin(i * 2.1), .045, 1); }
    },
  },
  // ตัวเหลือง: ท่อน้ำดีอุดตัน สารสีเหลืองคั่งในตับ
  jaundice: {
    cells: 0, tint: liver.tint, outline: liver.outline, routes: [], tissue: hexesAll,
    live: (g, k, t) => {
      g.fillStyle = `rgb(240 190 20 / ${.52 * k})`; g.fillRect(-1.3, -1.3, 2.6, 2.6);
      g.lineCap = 'round'; for (const [w, col] of [[.27, '#55701d'], [.2, '#a9bf3f']] as const) for (const P of BILE) { path(g, P); line(g, w, col); }
      path(g, BILE[0], 47); line(g, .2, mix([169, 191, 63], [226, 220, 190], k)); // ใต้จุดตัน น้ำดีไม่ลง
      BILE.forEach((P, j) => { for (let i = 0; i < 7; i++) { const u = ((t * .1 * (1 - .8 * k) + i / 7 + j * .07) % 1) * .62, p = P[Math.round(u * N)]; dot(g, p.x, p.y, .04, '#eef08a'); } });
      for (const [x, y, r] of [[.0, .26, .14], [.09, .15, .09], [-.05, .12, .08]]) { dot(g, x, y, r, '#5b4326'); dot(g, x - .02, y - .02, r * .74, '#8d6c42'); }
      rays(g, .02, .2, .25, k, [179, 38, 30]);
    },
  },
  // ท้องบวม: น้ำสะสมในช่องท้อง
  belly: {
    cells: 0, tint: '#f8d6c2', routes: [], away: true,
    live: (g, k, t) => {
      g.beginPath(); g.save(); g.translate(-.16, -.5); g.scale(.6, .5); liver.outline(g); g.restore(); fill(g, '#b96a50'); line(g, .035, '#8f4a35');
      g.lineCap = 'round'; for (const [w, col] of [[.17, '#d98b86'], [.115, '#f6c0b8']] as const) { path(g, trace([[-.48, .72, 0], [-.52, .16, 0], [0, .08, 0], [.52, .18, 0], [.48, .74, 0]])); line(g, w, col); path(g, trace([[-.26, .34, 0], [.24, .34, 0], [.24, .52, 0], [-.24, .54, 0], [-.22, .72, 0], [.24, .74, 0]])); line(g, w * .8, col); }
      water(g, 1 - 1.02 * k, t, 'rgb(74 140 206 / .55)', '#2f73b8');
    },
    outline: (g) => { blob(g, [[-.62, -1.08], [.62, -1.08], [.72, -.62], [1.08, -.1], [1.12, .55], [.74, 1.06], [-.74, 1.06], [-1.12, .55], [-1.08, -.1], [-.72, -.62]]); },
  },
  // ---------- ไต ----------
  // ขาบวม: ผ่าให้เห็นกระดูกกับกล้ามเนื้อตรงกลาง น้ำคั่งเป็นชั้นอยู่ใต้ผิวหนังรอบข้อเท้าและหลังเท้า
  swell: {
    cells: 0, tint: '#f7c9b4', routes: [], away: true,
    live: (g, k, t) => {
      // ชั้นน้ำใต้ผิวหนัง
      const q = g.createLinearGradient(-.7, -.6, .7, 1); q.addColorStop(0, `rgb(150 208 244 / ${.95 * k})`); q.addColorStop(1, `rgb(58 128 200 / ${.95 * k})`);
      g.beginPath(); blob(g, SWELL.map(([x, y]) => [x * .94, y * .94])); g.fillStyle = q; g.fill();
      for (const [x, y, r] of POOL) dot(g, x + .012 * Math.sin(t * 1.3 + y * 9), y + .016 * Math.sin(t * 1.1 + x * 9), r * Math.min(1, k * 1.5) + .001, 'rgb(196 230 250 / .8)');
      // กล้ามเนื้อและเอ็น
      g.save(); g.beginPath(); blob(g, FLESH); fill(g, '#d9776c'); line(g, .05, '#b8514b'); g.clip(); g.lineCap = 'round';
      for (let i = 0; i < 9; i++) { const x = -.12 + i * .07; g.beginPath(); g.moveTo(x, -1.4); g.bezierCurveTo(x + .02, -.3, x - .04, .2, x - .1, .6); line(g, .022, i % 2 ? '#ee9f93' : '#c4605a'); }
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(.1, .5 + i * .11); g.quadraticCurveTo(-.4, .56 + i * .1, -.95, .8 + i * .05); line(g, .022, i % 2 ? '#ee9f93' : '#c4605a'); }
      g.restore();
      // กระดูก: หน้าแข้ง น่อง ข้อเท้า ส้นเท้า หลังเท้า นิ้วเท้า
      const bone = (P: number[][]) => { g.beginPath(); blob(g, P); g.lineJoin = 'round'; line(g, .05, '#b98f5e'); const c = g.createLinearGradient(P[0][0], 0, P[0][0] + .3, .2); c.addColorStop(0, '#fffaf0'); c.addColorStop(1, '#ead3a8'); g.fillStyle = c; g.fill(); };
      bone([[.24, -1.4], [.33, -1.4], [.32, -.2], [.4, .2], [.34, .42], [.26, .3], [.26, -.2]]);
      bone([[-.02, -1.4], [.19, -1.4], [.18, -.3], [.27, .1], [.26, .26], [-.04, .26], [-.07, .1], [0, -.3]]);
      bone([[.28, .42], [.5, .5], [.6, .74], [.44, .86], [.2, .74], [.12, .56]]); bone([[-.08, .3], [.24, .3], [.3, .46], [.12, .58], [-.14, .5]]); bone([[-.18, .46], [.06, .58], [.04, .74], [-.18, .74], [-.32, .62]]);
      bone([[-.34, .58], [-.24, .7], [-.6, .84], [-.72, .8], [-.7, .72]]); bone([[-.76, .75], [-.72, .86], [-.88, .9], [-.92, .82]]);
    },
    outline: (g) => { blob(g, SWELL); },
  },
  // ปัสสาวะเป็นฟอง: ตัวกรองปล่อยโปรตีนรั่วลงปัสสาวะ เกิดฟอง
  foam: {
    cells: 0, tint: kidney.tint, routes: [], outline: kidney.outline,
    live: (g, k, t) => {
      water(g, .28, t, '#f3cf4e', '#d9a91f');
      filters(g, k, t, [[.28, -.42, .55, .44]]);
      for (let i = 0; i < 9; i++) { const u = (t * .22 + i / 9) % 1, x = .28 + Math.sin(i * 2.6) * .3; g.save(); g.globalAlpha = k * Math.min(1, u * 6, (1 - u) * 6); dot(g, x, -.1 + u * .95, .05, '#2d5f9e'); dot(g, x, -.1 + u * .95, .034, '#8fc0ee'); g.restore(); }
      for (let i = 0; i < 20; i++) { const x = -.42 + (i * 31 % 20) / 20 * 1.45, r = (.06 + (i * 7 % 5) * .014) * k, y = .28 - (i % 3) * .05 + .012 * Math.sin(t * 2 + i); g.beginPath(); g.arc(x, y, r + .001, 0, 7); fill(g, 'rgb(255 252 236 / .94)'); line(g, .016, '#d2a93a'); }
    },
  },
  // ปัสสาวะน้อยลง: ไตส่งปัสสาวะลงกระเพาะปัสสาวะได้น้อย
  lowurine: {
    cells: 0, tint: '#fbe6d8', routes: [], away: true,
    live: (g, k, t) => {
      water(g, .02 + .62 * k, t, '#f3cf4e', '#d9a91f');
      // ขีดระดับปกติ
      g.save(); g.setLineDash([.08, .07]); g.beginPath(); g.moveTo(-.9, .02); g.lineTo(.9, .02); line(g, .03, `rgb(122 78 20 / ${.7 * k})`); g.restore();
      g.lineCap = 'butt'; for (const s of [-1, 1]) for (const [w, col] of [[.2, '#c9707a'], [.12, '#fdf3e4']] as const) { path(g, trace([[s * .62, -1.25, 0], [s * .6, -.8, 0], [s * .34, -.46, 0]])); line(g, w, col); }
      for (const s of [-1, 1]) { const u = (t * .32 + (s > 0 ? .5 : .1)) % 1; drop(g, s * .34, -.4 + u * u * (.36 + .62 * k), .055 * Math.min(1, u * 5), '#e0ac1c'); }
    },
    outline: (g) => { blob(g, [[-.4, -.98], [.4, -.98], [.98, -.72], [1.04, -.1], [1.0, .4], [.62, .82], [.22, .92], [.18, 1.1], [-.18, 1.1], [-.22, .92], [-.62, .82], [-1.0, .4], [-1.04, -.1], [-.98, -.72]]); },
  },
  // ---------- ปลายมือ ----------
  // ปวดข้อ: กระดูกอ่อนบางลง กระดูกเสียดสี ข้อบวมแดง
  joint: {
    cells: 0, tint: '#f3b9a4', routes: [],
    live: (g, k, t) => {
      glow(g, 0, 0, .95, .62, [214, 30, 34], .9 * k * (.85 + .15 * Math.sin(t * 3)));
      const gap = .13 - .1 * k; for (const s of [-1, 1]) {
        g.save(); g.translate(0, s * gap); g.scale(1, s);
        const bone = [[-.26, 1.4], [-.24, .7], [-.32, .4], [-.52, .2], [-.4, 0], [0, .04], [.4, 0], [.52, .2], [.32, .4], [.24, .7], [.26, 1.4]];
        g.beginPath(); blob(g, bone); g.lineJoin = 'round'; line(g, .16 - .12 * k, '#7fb4dc'); fill(g, '#fbf0d8'); line(g, .035, '#c9a677');
        // ผิวกระดูกขรุขระตรงที่สึก
        for (let i = 0; i < 6; i++) dot(g, -.3 + i * .12, .07 + (i % 2) * .03, .03 * k + .001, '#c99a63');
        g.restore();
      }
      rays(g, -.72, 0, .1, k, [179, 38, 30]); rays(g, .72, 0, .1, k, [179, 38, 30]);
    },
    outline: (g) => { blob(g, [[-.56, -1.12], [.56, -1.12], [.66, -.6], [1.0, -.24], [1.0, .24], [.66, .6], [.56, 1.12], [-.56, 1.12], [-.66, .6], [-1.0, .24], [-1.0, -.24], [-.66, -.6]]); },
  },
  // มือเย็น: หลอดเลือดปลายนิ้วหดตัว ปลายนิ้วซีดเขียว
  cold: {
    cells: 0, tint: hand.tint, routes: [], outline: hand.outline,
    live: (g, k, t) => {
      for (const L of NERVE) glow(g, L[N].x, L[N].y + .1, .34, .5, [112, 160, 218], .9 * k);
      g.lineCap = 'round'; for (const [w, a, b] of [[.12, [150, 24, 36], [70, 96, 160]], [.075, [226, 62, 70], [146, 172, 220]]] as const) for (const L of NERVE) for (let i = 0; i < N; i += 2) { const f = k * Math.min(1, Math.max(0, (i / N - .38) * 2.6)); path(g, L, i, i + 2); line(g, w * (1 - .72 * f), mix([...a], [...b], f)); }
      // เลือดไหลไปไม่ถึงปลายนิ้ว
      NERVE.forEach((L, i) => { for (const o of [0, .33, .66]) { const u = (t * .16 + i * .13 + o) % 1, p = L[Math.round(u * N)]; dot(g, p.x, p.y, .03, `rgb(255 226 222 / ${Math.min(1, u * 8) * (1 - k * Math.min(1, Math.max(0, (u - .35) * 4))) * Math.min(1, (1 - u) * 8)})`); } });
      // เกล็ดน้ำแข็งปลายนิ้ว
      for (const L of NERVE) { const e = L[N]; for (let j = 0; j < 3; j++) { const a = j * 1.047; g.beginPath(); g.moveTo(e.x - Math.cos(a) * .075, e.y + .06 - Math.sin(a) * .075); g.lineTo(e.x + Math.cos(a) * .075, e.y + .06 + Math.sin(a) * .075); line(g, .022, `rgb(255 255 255 / ${k})`); } }
    },
  },
  // มือไม่มีแรง: เส้นประสาทถูกกดที่ข้อมือ สัญญาณไปไม่ถึงนิ้ว
  grip: {
    cells: 0, tint: hand.tint, routes: [], outline: hand.outline,
    live: (g, k, t) => {
      const cut = .24; g.lineCap = 'round';
      for (const [w, a, b] of [[.095, [38, 84, 140], [178, 172, 172]], [.06, [92, 150, 210], [214, 208, 206]]] as const) for (const L of NERVE) for (let i = 0; i < N; i += 2) { const f = i / N > cut ? k : 0; path(g, L, i, i + 2); line(g, w * (1 - .35 * f), mix([...a], [...b], f)); }
      NERVE.forEach((L, i) => { for (const o of [0, .5]) { const u = (t * .22 + i * .17 + o) % 1, p = L[Math.round(u * N)]; spark(g, p.x, p.y, .036, Math.min(1, u * 8, (1 - u) * 8) * (u > cut ? 1 - k : 1)); } });
      // แถบเอ็นข้อมือกดลงบนเส้นประสาท
      glow(g, .02, .72, .5, .3, [214, 30, 34], .85 * k); g.beginPath(); g.moveTo(-.42, .7); g.quadraticCurveTo(.02, .78, .42, .7); line(g, .17, '#b88a4f'); line(g, .115, '#f3dcae');
      g.lineJoin = 'round'; const d = .03 * Math.sin(t * 3); g.beginPath(); g.moveTo(.02, .3 + d); g.lineTo(.02, .56 + d); g.moveTo(-.09, .46 + d); g.lineTo(.02, .57 + d); g.lineTo(.13, .46 + d); line(g, .1, `rgb(255 255 255 / ${k})`); line(g, .055, `rgb(179 38 30 / ${k})`);
    },
  },
};

// เซลล์ตับเต็มพื้น (ภาพที่ไม่มีหลอดเลือดตรงกลาง)
function hexesAll(g: G) { for (const y of [0, .8, -.8]) { g.save(); g.translate(0, y); hexes(g); g.restore(); } }
// ประกายเพิ่มที่ตัวเซลล์ ให้เห็นว่าสมองยังทำงานอยู่
function neurons2(g: G, t: number) { for (const [i, [x, y]] of [[-.52, -.42], [.42, -.5], [.02, .2], [-.66, .3], [.68, .22]].entries()) spark(g, x, y, .06, .55 + .45 * Math.sin(t * 5 + i * 1.7)); }
