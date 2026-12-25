// ภาพซูมของปอด กระเพาะ ตับอ่อน ข้อเข่า ผิวหนัง (ต่อจาก organSignScenes.ts กติกาเดียวกัน)
// ภาพจำลองของสาเหตุหนึ่งที่พบได้ ไม่มีสินค้าในภาพ และไม่มีภาพ "ดีขึ้นหลังทาน"
import { N, blob, mix, path, trace, type Scene } from './organVesselScenes';
import { AIRWAY, SACS, SIGNS, dot, drop, fill, glow, line, rays, shape, water } from './organSignScenes';
type G = CanvasRenderingContext2D;

const lungs = SIGNS.breath.outline, face = SIGNS.headache.outline, bladder = SIGNS.lowurine.outline;
const T = (P: number[][]) => trace(P.map(([x, y]) => [x, y, 0]));
const rgba = (c: number[], a: number) => `rgb(${c.join(' ')} / ${a})`;
const fade = (u: number, k = 6) => Math.min(1, u * k, (1 - u) * k);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

// ก้อนน้ำตาล
const cube = (g: G, x: number, y: number, s: number, a: number, turn = 0) => { if (a <= .02) return; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(turn); g.lineJoin = 'round'; g.beginPath(); g.rect(-s, -s, s * 2, s * 2); line(g, s * .7, '#8aa3bd'); fill(g, '#fff'); g.fillStyle = '#dfeaf5'; g.fillRect(-s, s * .25, s * 2, s * .75); g.restore(); };
// เชื้อโรค: ลูกกลมมีหนามรอบ
const virus = (g: G, x: number, y: number, r: number, a: number, turn: number) => { if (a <= .02) return; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(turn); g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const q = i * .698; g.beginPath(); g.moveTo(Math.cos(q) * r, Math.sin(q) * r); g.lineTo(Math.cos(q) * r * 1.45, Math.sin(q) * r * 1.45); line(g, r * .2, '#3f7f3a'); dot(g, Math.cos(q) * r * 1.5, Math.sin(q) * r * 1.5, r * .17, '#3f7f3a'); } dot(g, 0, 0, r, '#5da352'); dot(g, -r * .25, -r * .25, r * .5, '#8bc97e'); g.restore(); };
// เม็ดเลือดขาว
const white = (g: G, x: number, y: number, r: number, t: number) => { g.beginPath(); for (let i = 0; i <= 24; i++) { const q = i / 24 * Math.PI * 2, d = r * (1 + .07 * Math.sin(q * 5 + t * 2)); g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d); } g.closePath(); fill(g, '#fdfdff'); line(g, r * .13, '#8f9cc4'); for (const [u, v, s] of [[-.28, -.12, .32], [.12, -.26, .3], [.22, .16, .32]]) dot(g, x + u * r, y + v * r, s * r, '#8d86c9'); };
const disc = (g: G) => { g.arc(0, 0, 1.03, 0, 7); g.closePath(); };

// ---------- ตับอ่อน ----------
const VEIN = [[-1.35, -.34, .15], [-.6, -.26, .15], [0, -.08, .15], [.55, -.26, .14], [1.35, -.44, .13]];
const VP = trace(VEIN);
const pancreas = (g: G) => { blob(g, [[-1.08, .1], [-1.02, -.5], [-.6, -.76], [-.1, -.5], [.35, -.6], [.85, -.86], [1.16, -.62], [1.06, -.14], [.6, .06], [.2, .26], [-.02, .62], [-.42, .92], [-.92, .74]]); };
const lobes = (g: G) => { for (let r = -4; r <= 4; r++) for (let q = -4; q <= 4; q++) { const x = q * .3 + (r & 1 ? .15 : 0), y = r * .26; for (let i = 0; i < 6; i++) dot(g, x + Math.cos(i * 1.047) * .075, y + Math.sin(i * 1.047) * .075, .062, i % 2 ? '#f3cd8b' : '#edbf74'); dot(g, x, y, .035, '#c98f45'); } };
// กลุ่มเซลล์ที่สร้างอินซูลิน (ม่วง) ปล่อยอินซูลิน (ฟ้า) เข้าเลือด · make = สร้างได้มากแค่ไหน
const islet = (g: G, t: number, make: number) => {
  dot(g, -.46, .32, .36, '#e2d3f2'); for (let i = 0; i < 7; i++) { const a = i * 1.047, d = i < 6 ? .2 : 0; dot(g, -.46 + Math.cos(a) * d, .32 + Math.sin(a) * d, .105, mix([150, 140, 165], [138, 98, 187], make)); dot(g, -.46 + Math.cos(a) * d, .32 + Math.sin(a) * d, .042, '#4f327d'); }
  for (let i = 0; i < 9; i++) { const u = (t * .16 + i / 9) % 1, p = VP[Math.round((.32 + u * .5) * N)], k = Math.min(1, u * 3.4), x = -.46 + (p.x + .46) * k, y = .1 + (p.y - .1) * k; dot(g, x, y, .042, rgba([24, 104, 190], (i / 9 < make ? 1 : 0) * fade(u))); dot(g, x - .01, y - .01, .02, rgba([140, 200, 250], (i / 9 < make ? 1 : 0) * fade(u))); }
};
const sugar = (g: G, t: number, n: number, a: (i: number) => number) => { for (let i = 0; i < n; i++) { const u = (t * .05 + i * .618) % 1, p = VP[Math.round(u * N)], d = p.r * .62 * Math.sin(i * 2.4); cube(g, p.x + p.nx * d, p.y + p.ny * d, .036, a(i) * fade(u, 12), i + t * .3); } };
// คนที่ผอมลง: เส้นประ = รูปร่างเดิม · stuck = น้ำตาลเต็มตัวแต่ร่างกายใช้ไม่ได้
const person = (g: G, w: number, d = 0) => { blob(g, [[-.13 * w, -.5], [-.36 * w, -.42], [-.56 * w, -.1], [-.62 * w, .36], [-.48 * w, .38], [-.4 * w, .04], [-.38 * w, .4], [-.34 * w, 1.3], [-.05, 1.3], [0, .62], [.05, 1.3], [.34 * w, 1.3], [.38 * w, .4], [.4 * w, .04], [.48 * w, .38], [.62 * w, .36], [.56 * w, -.1], [.36 * w, -.42], [.13 * w, -.5]]); if (!d) return; g.moveTo(.24, -.72); g.arc(0, -.72, .24, 0, 7); };
const shrink = (g: G, k: number, t: number, stuck: boolean) => {
  const w = 1.25 - .5 * k; g.lineJoin = g.lineCap = 'round';
  g.save(); g.setLineDash([.08, .07]); g.beginPath(); person(g, 1.3); line(g, .035, 'rgb(122 78 20 / .65)'); g.restore();
  g.beginPath(); person(g, w, 1); line(g, .07, '#c9705a'); fill(g, '#f6bda6');
  if (stuck) for (let i = 0; i < 11; i++) cube(g, (i % 3 - 1) * .17 * w, -.32 + Math.floor(i / 3) * .2 + .02 * Math.sin(t * 2 + i), .042, 1, i);
  for (const s of [-1, 1]) for (const y of [-.12, .7]) { const d = .03 * Math.sin(t * 2.4), x = y < 0 ? .84 : .56; g.beginPath(); g.moveTo(s * (x + .24 - d), y); g.lineTo(s * (x - d), y); g.moveTo(s * (x + .09 - d), y - .08); g.lineTo(s * (x - d), y); g.lineTo(s * (x + .09 - d), y + .08); line(g, .055, rgba([179, 38, 30], k)); }
};

// ---------- กระเพาะ ----------
const stomach = (g: G) => { blob(g, [[-.2, -1.14], [.06, -1.14], [.1, -.66], [.5, -1.0], [1.0, -.72], [1.06, -.05], [.9, .56], [.4, 1.02], [-.24, .98], [-.62, .7], [-1.08, .74], [-1.1, .38], [-.62, .28], [-.2, .36], [.04, .04], [-.12, -.5]]); };
const folds = (g: G) => { g.lineCap = 'round'; for (const P of [[[.3, -.62], [.42, -.1], [.3, .4], [-.1, .66]], [[.58, -.72], [.72, -.1], [.56, .5], [.1, .82]], [[.82, -.5], [.9, 0], [.76, .5]]]) { path(g, T(P)); line(g, .07, '#e39a8c'); path(g, T(P)); line(g, .025, '#f9d3c8'); } };
const FOOD = [[.3, .42, .1, '#e8a13c'], [.56, .5, .09, '#7fae4e'], [.1, .66, .09, '#c9603f'], [.42, .7, .1, '#f0d28a'], [.7, .3, .08, '#c9603f'], [-.14, .74, .07, '#7fae4e'], [.5, .24, .08, '#f0d28a'], [.76, .06, .08, '#e8a13c'], [.3, .16, .07, '#7fae4e']] as const;
const food = (g: G, t: number, n: number) => FOOD.slice(0, n).forEach(([x, y, r, c], i) => { const X = x + .025 * Math.sin(t * 1.6 + i * 2), Y = y + .025 * Math.cos(t * 1.4 + i); dot(g, X, Y, r, 'rgb(110 60 20 / .35)'); dot(g, X, Y, r * .88, c); dot(g, X - r * .3, Y - r * .3, r * .25, 'rgb(255 255 255 / .55)'); });

// ---------- ข้อเข่า ----------
const kneeShape = (g: G) => { blob(g, [[-.6, -1.12], [.6, -1.12], [.68, -.6], [.88, -.2], [.84, .22], [.64, .6], [.58, 1.12], [-.58, 1.12], [-.64, .6], [-.84, .22], [-.88, -.2], [-.68, -.6]]); };
const FEMUR = [[-.25, -1.4], [-.24, -.72], [-.36, -.46], [-.6, -.26], [-.54, .02], [-.26, .06], [0, -.1], [.26, .06], [.54, .02], [.6, -.26], [.36, -.46], [.24, -.72], [.25, -1.4]];
const TIBIA = [[-.24, 1.4], [-.24, .8], [-.4, .52], [-.58, .36], [-.54, .16], [-.24, .18], [0, .1], [.24, .18], [.54, .16], [.58, .36], [.4, .52], [.24, .8], [.24, 1.4]];
// wear = กระดูกอ่อนสึก, juice = น้ำเลี้ยงข้อ, red = อักเสบ
const knee = (g: G, t: number, wear: number, juice: number, red: number) => {
  glow(g, 0, .04, .98, .62, [214, 30, 34], .9 * red * (.85 + .15 * Math.sin(t * 3)));
  const gap = .07 - .055 * wear; g.beginPath(); g.ellipse(0, .1, .66, .2 + .06 * juice, 0, 0, 7); fill(g, rgba([96, 172, 226], .25 + .6 * juice));
  for (const [B, s] of [[FEMUR, -1], [TIBIA, 1]] as const) { g.save(); g.translate(0, s * gap); g.beginPath(); blob(g, B); g.lineJoin = 'round'; line(g, .17 - .12 * wear, '#7fb4dc'); fill(g, '#fbf0d8'); line(g, .035, '#c9a677'); g.restore(); }
  for (let i = 0; i < 8; i++) { const x = (i < 4 ? -.46 : .2) + (i % 4) * .085; dot(g, x, .0 - gap, .026 * wear + .001, '#c99a63'); dot(g, x, .21 + gap, .026 * wear + .001, '#c99a63'); }
  // ลูกสะบ้า
  g.beginPath(); g.ellipse(0, -.42, .2, .23, 0, 0, 7); fill(g, '#fdf6e6'); line(g, .035, '#c9a677');
};

// ---------- ผิวหนัง ----------
const block = (g: G) => { blob(g, [[-1.08, -.7], [-.9, -1.06], [0, -1.02], [.9, -1.06], [1.08, -.7], [1.08, .7], [.9, 1.04], [0, 1.02], [-.9, 1.04], [-1.08, .7]]); };
const top = (x: number) => -.42 + .03 * Math.sin(x * 7);
const layer = (g: G, up: (x: number) => number, col: string) => { g.beginPath(); for (let x = -1.3; x <= 1.31; x += .05) g.lineTo(x, up(x)); g.lineTo(1.3, 1.3); g.lineTo(-1.3, 1.3); g.closePath(); fill(g, col); };
const layers = (g: G) => {
  layer(g, top, '#f1b79a'); layer(g, (x) => top(x) + .2 + .05 * Math.sin(x * 13), '#f7a9a0'); layer(g, (x) => .5 + .04 * Math.sin(x * 6), '#fbdc8f');
  for (let r = 0; r < 3; r++) for (let q = -5; q <= 5; q++) { const x = q * .24 + (r & 1 ? .12 : 0), y = .66 + r * .2; dot(g, x, y, .125, '#e9b64c'); dot(g, x, y, .105, '#fbd873'); }
  g.lineCap = 'round'; for (const [w, c] of [[.09, '#b01c2f'], [.05, '#ec6a72']] as const) { path(g, T([[-1.3, .34], [-.6, .28], [0, .36], [.6, .28], [1.3, .34]])); line(g, w, c); for (const x of [-.7, -.2, .35, .8]) { path(g, T([[x, .3], [x + .05, .1], [x + .02, -.06]])); line(g, w * .6, c); } }
};
// ผิวชั้นนอก: เรียงเป็นอิฐ · gap = ช่องว่างระหว่างเซลล์
const bricks = (g: G, gap: number, col = '#fbdcc4') => { for (let r = 0; r < 2; r++) for (let q = -5; q <= 5; q++) { const x = q * .24 + (r ? .12 : 0), w = .22 - gap; g.beginPath(); g.ellipse(x, top(x) + .04 + r * .085, w / 2, .036, 0, 0, 7); fill(g, col); line(g, .014, '#d99a78'); } };

export const MORE: Record<string, Scene> = {
  // ---------- ปอด ----------
  // หลอดลมบวม: ผนังแดงหนา ช่องอากาศแคบลง
  lung: {
    cells: 0, tint: '#f6c6c2', routes: [], outline: lungs,
    live: (g, k, t) => {
      g.lineCap = 'round'; const z = 1 + (.5 + .5 * Math.sin(t * 1.8)) * (.12 - .07 * k);
      for (const [x, y] of SACS) for (let i = 0; i < 6; i++) { const a = i * 1.047, X = x + Math.cos(a) * .105 * z, Y = y + Math.sin(a) * .105 * z; dot(g, X, Y, .085 * z, '#c9707a'); dot(g, X, Y, .062 * z, '#fde3e4'); }
      AIRWAY.forEach((P, i) => { path(g, P); line(g, (i ? .17 : .22) + .05 * k, mix([201, 112, 122], [188, 24, 34], k)); }); AIRWAY.forEach((P, i) => { path(g, P); line(g, (i ? .1 : .16) * (1 - .48 * k), '#fff4f4'); });
      for (let i = 0; i < 9; i++) { const u = (t * (.34 - .2 * k) + i / 9) % 1, P = AIRWAY[u < .4 ? 0 : [1, 5, 2, 6, 4, 8][i % 6]] ?? AIRWAY[0], p = P[Math.round((u < .4 ? u / .4 : (u - .4) / .6) * N)]; dot(g, p.x, p.y, .03, rgba([38, 132, 214], (i % 3 ? 1 - k : 1) * fade(u))); }
    },
  },
  // คัดจมูก: ละอองสิ่งที่แพ้ลอยเข้าจมูก เยื่อบุบวมแดง (หน้าหันซ้าย)
  nose: {
    cells: 0, tint: '#f8d6c2', routes: [], away: true, outline: face,
    live: (g, k, t) => {
      glow(g, -.42, .18, .56, .36, [214, 30, 40], .85 * k);
      const path1 = [[-.84, .2], [-.5, .14], [-.12, .12], [.12, .3], [.14, .7], [.14, 1.2]]; g.lineCap = 'round'; path(g, T(path1)); line(g, .3, '#d9716f'); path(g, T(path1)); line(g, .2 - .12 * k, '#fff1ee');
      for (const y of [.06, .17]) { path(g, T([[-.52, y + .02], [-.36, y - .02], [-.18, y + .02]])); line(g, .05 + .05 * k, '#e4484c'); }
      dot(g, -.5, -.16, .045, '#6b4436');
      for (let i = 0; i < 9; i++) { const u = (t * .16 + i / 9) % 1, x = -.98 + u * .62, y = .22 + .1 * Math.sin(i * 2.3) * (1 - u); g.save(); g.globalAlpha = fade(u); for (let j = 0; j < 6; j++) dot(g, x + Math.cos(j * 1.047 + i) * .036, y + Math.sin(j * 1.047 + i) * .036, .014, '#b07a10'); dot(g, x, y, .034, '#f2bd2c'); g.restore(); }
    },
  },
  // ไอแห้ง: คอระคายเคือง
  cough: {
    cells: 0, tint: '#f8d6c2', routes: [], away: true, outline: face,
    live: (g, k, t) => {
      g.lineCap = 'round'; const P = [[-.66, .46], [-.3, .42], [.04, .42], [.24, .62], [.26, 1.2]]; path(g, T(P)); line(g, .27, '#d9716f'); path(g, T(P)); line(g, .15, '#fff1ee');
      dot(g, -.5, .02, .045, '#6b4436'); glow(g, .24, .76, .4, .44, [214, 24, 34], .95 * k * (.85 + .15 * Math.sin(t * 4)));
      for (let i = 0; i < 10; i++) dot(g, .24 + .08 * Math.sin(i * 2.1 + t), .54 + i * .05, .02, rgba([92, 74, 60], k));
      rays(g, .24, .72, .27 + .02 * Math.sin(t * 5), k);
      for (let i = 0; i < 3; i++) { const u = (t * .7 + i / 3) % 1; g.beginPath(); g.arc(-.5, .46, .1 + u * .34, 2.7, 3.58); line(g, .04, rgba([179, 38, 30], k * (1 - u))); }
    },
  },
  // เป็นหวัดบ่อย: เชื้อหวัดเข้ามาตามทางเดินหายใจ
  virus: {
    cells: 0, tint: '#f6c6c2', routes: [], outline: lungs,
    live: (g, k, t) => {
      g.lineCap = 'round'; for (const [w, c] of [[.17, '#c9707a'], [.12, '#fff1f2']] as const) AIRWAY.forEach((P, i) => { path(g, P); line(g, w * (i ? .85 : 1.2), c); });
      for (const [x, y] of SACS) for (let i = 0; i < 6; i++) { dot(g, x + Math.cos(i * 1.047) * .1, y + Math.sin(i * 1.047) * .1, .08, '#c9707a'); dot(g, x + Math.cos(i * 1.047) * .1, y + Math.sin(i * 1.047) * .1, .058, '#fde3e4'); }
      for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, x = s * (.24 + (i * 37 % 10) * .062), y = -.36 + (i * 53 % 12) * .085; virus(g, x + .02 * Math.sin(t + i), y + .02 * Math.cos(t * 1.2 + i), .062, clamp(k * 13 - i), t * .4 + i); }
      const u = (t * .22) % 1; virus(g, 0, -1.05 + u * .6, .055, fade(u), t);
    },
  },
  // ภูมิคุ้มกัน: เม็ดเลือดขาวในเลือดคอยจับเชื้อโรค
  immune: {
    cells: 7, tint: '#f6c9bd', away: true, outline: disc, routes: [{ p: [[-1.35, .3, .46], [-.5, .08, .46], [.4, -.06, .46], [1.35, -.3, .46]] }],
    live: (g, _k, t) => {
      for (const [x, y, o] of [[.62, -.42, 0], [.3, .34, 2], [-.66, -.18, 4]]) virus(g, x + .03 * Math.sin(t + o), y + .03 * Math.cos(t + o), .085, 1, t * .4 + o);
      const u = .5 + .5 * Math.sin(t * .5); white(g, .34 + .1 * u, -.26 - .06 * u, .25, t); white(g, -.38 - .12 * u, .06 - .1 * u, .27, t + 2); white(g, .02, .5 - .04 * u, .2, t + 4);
    },
  },
  // ---------- กระเพาะ ----------
  stomach: {
    cells: 0, tint: '#f6bfae', routes: [], outline: stomach, tissue: folds,
    live: (g, _k, t) => { water(g, .06, t, 'rgb(236 214 130 / .75)', '#d2ab3c'); food(g, t, 9); for (let i = 0; i < 8; i++) { const u = (t * .25 + i / 8) % 1; dot(g, -.1 + (i * 37 % 10) * .1, .85 - u * .7, .024, rgba([255, 255, 255], .9 * fade(u))); } },
  },
  // ทานได้น้อย: กระเพาะแทบว่าง
  eatless: {
    cells: 0, tint: '#f6bfae', routes: [], outline: stomach, tissue: folds,
    live: (g, k, t) => { g.save(); g.setLineDash([.08, .07]); g.beginPath(); g.moveTo(-.02, .06); g.lineTo(1.1, .06); line(g, .035, rgba([110, 50, 20], .8 * k)); g.restore(); g.save(); g.translate(-.06, .12 * k); food(g, t, 9 - Math.round(k * 7)); g.restore(); const u = (t * .2) % 1; dot(g, -.06 + .3 * u * u, -1.1 + u * 1.7, .06, rgba([232, 161, 60], fade(u))); },
  },
  // ขาดสารอาหาร: ผนังลำไส้รอรับ แต่สารอาหารผ่านมาน้อย
  malnut: {
    cells: 0, tint: '#fdeee2', routes: [], away: true, outline: disc,
    live: (g, k, t) => {
      g.lineCap = 'round'; for (let i = -4; i <= 4; i++) { const x = i * .27, h = -.02 - .08 * Math.cos(i * 1.3), s = .02 * Math.sin(t * 1.5 + i); for (const [w, c] of [[.23, '#c96f63'], [.17, '#f3a99a']] as const) { g.beginPath(); g.moveTo(x, 1.2); g.quadraticCurveTo(x, .5, x + s, h); line(g, w, c); } g.beginPath(); g.moveTo(x, 1.2); g.quadraticCurveTo(x, .5, x + s, h + .08); line(g, .04, '#c22c3c'); }
      const C = [[232, 161, 60], [127, 174, 78], [74, 140, 206], [201, 96, 63]]; for (let i = 0; i < 20; i++) { const u = (t * .08 + i * .618) % 1, y = -.62 + .24 * Math.sin(i * 2.6), a = (i % 5 ? 1 - k : 1) * fade(u, 8); dot(g, -1.1 + u * 2.2, y, .062, rgba(C[i % 4], a)); dot(g, -1.12 + u * 2.2, y - .02, .02, rgba([255, 255, 255], .8 * a)); }
    },
  },
  // แสบท้อง: กรดกัดผนังและไหลย้อนขึ้น
  burn: {
    cells: 0, tint: '#f6bfae', routes: [], outline: stomach, tissue: folds,
    live: (g, k, t) => { glow(g, .16, -.4, .46, .5, [224, 40, 20], .95 * k * (.8 + .2 * Math.sin(t * 3))); glow(g, -.06, -.95, .3, .36, [224, 40, 20], .9 * k); water(g, .06 - .3 * k, t, 'rgb(214 222 70 / .72)', '#9aa51f'); for (let i = 0; i < 11; i++) { const u = (t * .3 + i / 11) % 1, x = i % 3 ? -.05 + (i * 37 % 10) * .1 : -.05; dot(g, x + .02 * Math.sin(t * 3 + i), (i % 3 ? .8 : .1) - u * (i % 3 ? .8 : 1.1 * k), .034, rgba([120, 140, 20], .85 * fade(u))); } rays(g, .16, -.42, .24, k); },
  },
  // น้ำหนักลดไม่รู้สาเหตุ
  thin: { cells: 0, tint: '#fdeee2', routes: [], away: true, outline: disc, live: (g, k, t) => shrink(g, k, t, false) },
  // เลือดออกในกระเพาะ
  bleed: {
    cells: 0, tint: '#f6bfae', routes: [], outline: stomach, tissue: folds,
    live: (g, k, t) => { water(g, .95 - .62 * k, t, 'rgb(150 10 24 / .88)', '#7a0614'); g.beginPath(); g.ellipse(.66, -.38, .19, .13, .5, 0, 7); fill(g, '#7a0614'); line(g, .04, '#f9d3c8'); for (let i = 0; i < 4; i++) { const u = (t * .45 + i / 4) % 1; drop(g, .64 - .06 * u, -.28 + u * u * .7, .055 * Math.min(1, u * 5), rgba([190, 16, 34], k)); } rays(g, .66, -.38, .27, k); },
  },
  // ---------- ตับอ่อน ----------
  pancreas: { cells: 5, tint: '#f8e0ae', routes: [{ p: VEIN }], outline: pancreas, tissue: lobes, live: (g, k, t) => { islet(g, t, 1 - .7 * k); sugar(g, t, 26, (i) => i < 6 ? 1 : clamp(k * 20 - (i - 6))); } },
  sugarcare: { cells: 6, tint: '#f8e0ae', routes: [{ p: VEIN }], outline: pancreas, tissue: lobes, live: (g, _k, t) => { islet(g, t, 1); sugar(g, t, 6, () => 1); } },
  hypo: { cells: 6, tint: '#f8e0ae', routes: [{ p: VEIN }], outline: pancreas, tissue: lobes, live: (g, k, t) => { islet(g, t, 1); sugar(g, t, 8, (i) => i ? 1 - k : 1); g.fillStyle = rgba([40, 60, 110], .3 * k); g.fillRect(-1.3, -1.3, 2.6, 2.6); } },
  // ปัสสาวะบ่อย: น้ำตาลในปัสสาวะดึงน้ำตามออกมา
  thirst: {
    cells: 0, tint: '#fbe6d8', routes: [], away: true, outline: bladder,
    live: (g, k, t) => { water(g, .5 - 1.0 * k, t, '#f7dd7a', '#d9a91f'); for (let i = 0; i < 14; i++) cube(g, -.7 + (i * 37 % 14) * .108, .72 - (i * 53 % 14) * .082 + .03 * Math.sin(t + i), .045, clamp(k * 16 - i), i + t * .2); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const u = (t * .8 + i / 2 + (s > 0 ? .25 : 0)) % 1; drop(g, s * .34, -.95 + u * .55, .06, rgba([47, 127, 203], fade(u))); } },
  },
  starve: { cells: 0, tint: '#fdeee2', routes: [], away: true, outline: disc, live: (g, k, t) => shrink(g, k, t, true) },
  // แผลหายช้า: เลือดมาเลี้ยงแผลน้อย
  wound: {
    cells: 0, tint: '#fdf1e6', routes: [], away: true, outline: block, tissue: (g) => { layers(g); bricks(g, 0); },
    live: (g, k, t) => { shape(g, [[-.42, -.56], [.42, -.56], [.3, -.2], [.12, .08], [-.12, .08], [-.3, -.2]], '#fdf1e6'); shape(g, [[-.34, -.3], [.34, -.3], [.24, -.06], [.08, .14], [-.08, .14], [-.24, -.06]], '#b5182b'); glow(g, 0, -.05, .62, .4, [200, 20, 30], .55 * k); for (let i = 0; i < 9; i++) { const u = (t * .1 + i / 9) % 1; dot(g, -1.1 + u * 2.2, .32 + .03 * Math.sin(u * 9), .04, rgba([255, 214, 210], (i % 3 ? 1 - k : 1) * fade(u))); } for (let i = 0; i < 4; i++) virus(g, -.24 + i * .16, -.34 + .04 * Math.sin(t + i * 2), .045, clamp(k * 5 - i), t * .5 + i); },
  },
  // ---------- ข้อเข่า ----------
  knee: { cells: 0, tint: '#f6c3ae', routes: [], outline: kneeShape, live: (g, k, t) => { knee(g, t, k, .5 - .3 * k, k); rays(g, -.7, .1, .08, k, [179, 38, 30]); rays(g, .7, .1, .08, k, [179, 38, 30]); } },
  stiff: { cells: 0, tint: '#f6c3ae', routes: [], outline: kneeShape, live: (g, k, t) => { knee(g, t, .35 * k, 1 - .95 * k, .3 * k); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const u = (t * .6 + i / 3) % 1; g.lineCap = 'round'; g.beginPath(); g.arc(s * .52, .1, .14 + u * .2, s > 0 ? -.6 : Math.PI - .6, s > 0 ? .6 : Math.PI + .6); line(g, .035, rgba([179, 38, 30], k * (1 - u))); } } },
  porous: { cells: 0, tint: '#f6c3ae', routes: [], outline: kneeShape, live: (g, k, t) => { knee(g, t, 0, .6, 0); for (let i = 0; i < 34; i++) { const up = i % 2, y = up ? -1.02 + (i * 29 % 34) / 34 * .9 : .3 + (i * 29 % 34) / 34 * .8, w = up ? (y > -.5 ? .42 : .17) : (y < .5 ? .4 : .17), x = -w + (i * 47 % 34) / 34 * w * 2; if (Math.hypot(x, y + .42) < .27) continue; dot(g, x, y, (.045 + (i % 3) * .014) * clamp(k * 1.6 - i / 60) + .001, '#c9985e'); dot(g, x + .008, y + .008, (.03 + (i % 3) * .01) * clamp(k * 1.6 - i / 60) + .001, '#8f5f36'); } } },
  swollen: { cells: 0, tint: '#f39a88', routes: [], outline: kneeShape, live: (g, k, t) => { knee(g, t, .2, .4 + .6 * k, k); glow(g, -.62, .06, .42, .6, [200, 10, 20], .9 * k); glow(g, .62, .06, .42, .6, [200, 10, 20], .9 * k); for (let i = 0; i < 3; i++) { const u = (t * .4 + i / 3) % 1; g.beginPath(); g.ellipse(0, .06, .6 + u * .4, .4 + u * .3, 0, 0, 7); line(g, .035, rgba([255, 236, 230], .8 * k * (1 - u))); } } },
  fracture: { cells: 0, tint: '#f6c3ae', routes: [], outline: kneeShape, live: (g, k, t) => { knee(g, t, 0, .6, 0); glow(g, 0, .72, .5, .3, [200, 16, 26], .8 * k); g.lineJoin = 'round'; for (const [w, c] of [[.075, '#6d1420'], [.03, '#f8b4a8']] as const) { g.beginPath(); for (const [x, y] of [[-.3, .62], [-.14, .74], [-.06, .66], [.06, .8], [.14, .72], [.3, .84]]) g.lineTo(x * (.4 + .6 * k), y); line(g, w, c); } rays(g, 0, .73, .36, k, [179, 38, 30]); } },
  // ---------- ผิวหนัง ----------
  skin: {
    cells: 0, tint: '#fdf1e6', routes: [], outline: block, tissue: layers,
    live: (g, k, t) => { bricks(g, .1 * k); g.lineCap = g.lineJoin = 'round'; for (const x of [-.72, -.2, .3, .78]) { g.beginPath(); g.moveTo(x, top(x)); g.lineTo(x + .04, top(x) + .12 * k); g.lineTo(x - .03, top(x) + .25 * k); line(g, .045 * k + .001, '#a2503a'); } for (let i = 0; i < 9; i++) { const u = (t * .22 + i / 9) % 1, x = [-.72, -.2, .3, .78][i % 4] + .04 * Math.sin(i); drop(g, x, -.34 - u * .6, .045, rgba([47, 127, 203], k * fade(u))); } },
  },
  scale: {
    cells: 0, tint: '#fdf1e6', routes: [], outline: block, tissue: layers,
    live: (g, k, t) => { bricks(g, 0); for (let r = 0; r < 4; r++) for (let q = -4; q <= 4; q++) { const i = r * 9 + q + 4, a = clamp(k * 5 - r), x = q * .25 + (r & 1 ? .1 : 0), lift = r === 3 ? .05 * Math.sin(t * 1.6 + q) : 0; if ((i * 7) % 5 === 0 || a < .02) continue; g.save(); g.globalAlpha = a; g.translate(x, top(x) - .04 - r * .075 - lift); g.rotate(.35 * Math.sin(i * 2.7)); g.beginPath(); g.ellipse(0, 0, .13, .035, 0, 0, 7); fill(g, '#fffaf0'); line(g, .016, '#c7a58a'); g.restore(); } const u = (t * .2) % 1; g.beginPath(); g.ellipse(.5 + u * .4, -.72 - .1 * Math.sin(u * 6), .1, .03, u * 3, 0, 7); fill(g, rgba([255, 250, 240], k * fade(u))); line(g, .014, rgba([199, 165, 138], k * fade(u))); },
  },
  psoriasis: {
    cells: 0, tint: '#fdf1e6', routes: [], outline: block, tissue: layers,
    live: (g, k, t) => { glow(g, 0, -.1, .9, .5, [206, 24, 34], .8 * k); const h = (x: number) => .3 * k * Math.exp(-((x / .62) ** 4)); g.beginPath(); for (let x = -1.3; x <= 1.31; x += .05) g.lineTo(x, top(x) - h(x)); for (let x = 1.3; x >= -1.31; x -= .05) g.lineTo(x, top(x) + .16 + h(x) * .5 * (1 + Math.sin(x * 22))); g.closePath(); fill(g, '#e5786c'); line(g, .03, '#b8443f'); for (let r = 0; r < 3; r++) for (let i = -3; i <= 3; i++) { const x = i * .18 + (r & 1 ? .08 : 0); g.beginPath(); g.ellipse(x, top(x) - h(x) - r * .06 * k, .12, .035, .25 * Math.sin(i * 3 + r), 0, 7); fill(g, rgba([255, 255, 252], k)); line(g, .015, rgba([176, 160, 150], k)); } for (let i = 0; i < 8; i++) { const u = (t * .3 + i / 8) % 1; dot(g, -.55 + i * .16, .24 - u * .42, .035, rgba([255, 238, 236], k * fade(u))); } },
  },
  barrier: {
    cells: 0, tint: '#fdf1e6', routes: [], outline: block, tissue: layers,
    live: (g, _k, t) => { bricks(g, 0, '#ffe7d3'); g.beginPath(); for (let x = -1.3; x <= 1.31; x += .05) g.lineTo(x, top(x) - .05); line(g, .05, 'rgb(84 160 220 / .75)'); for (let i = 0; i < 5; i++) { const q = Math.abs(((t * .28 + i * .2) % 1) - .5) * 2, x = -.76 + i * .38; virus(g, x, -.6 - q * .3, .055, 1, t * .4 + i); } },
  },
  mole: {
    cells: 0, tint: '#fdf1e6', routes: [], outline: block, tissue: (g) => { layers(g); bricks(g, 0); },
    live: (g, k) => { const s = .5 + .5 * k, P = [[-.52, -.4], [-.3, -.56], [-.06, -.5], [.18, -.62], [.46, -.46], [.38, -.22], [.2, .02], [.02, -.08], [-.14, .1], [-.34, -.1]].map(([x, y]) => [x * s, -.36 + (y + .36) * s]); shape(g, P, '#3a2019'); shape(g, P.map(([x, y]) => [x * .74 - .04, -.36 + (y + .36) * .7]), '#6b3b26'); shape(g, P.map(([x, y]) => [x * .3 + .16 * s, -.34 + (y + .36) * .36]), '#1d1216'); g.save(); g.setLineDash([.07, .06]); g.beginPath(); g.ellipse(0, -.3, .3, .24, 0, 0, 7); line(g, .03, rgba([255, 255, 255], .9 * k)); g.restore(); },
  },
  hives: {
    cells: 0, tint: '#fdf1e6', routes: [], outline: block, tissue: layers,
    live: (g, k, t) => { glow(g, 0, -.05, 1.1, .5, [220, 30, 36], .75 * k); const h = (x: number) => k * (.2 * Math.exp(-(((x + .55) / .22) ** 2)) + .26 * Math.exp(-(((x - .1) / .24) ** 2)) + .18 * Math.exp(-(((x - .72) / .18) ** 2))); g.beginPath(); for (let x = -1.3; x <= 1.31; x += .04) g.lineTo(x, top(x) - h(x)); for (let x = 1.3; x >= -1.31; x -= .05) g.lineTo(x, top(x) + .16); g.closePath(); fill(g, mix([251, 220, 196], [240, 110, 104], k)); line(g, .035, mix([217, 154, 120], [190, 30, 38], k)); for (let i = 0; i < 16; i++) { const u = (t * .25 + i / 16) % 1; dot(g, -.9 + (i * 37 % 16) * .12, .3 - u * .7, .03, rgba([255, 226, 120], k * fade(u))); } },
  },
};
