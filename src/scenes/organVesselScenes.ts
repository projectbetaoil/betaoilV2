// รูปข้างในของแต่ละอวัยวะในวงซูม (ใช้กับ organVessel.ts) พิกัด -1..1 จากกลางวงซูม y ลง
// ภาพจำลองให้แยกออกด้วยตา อิงลักษณะเด่นจริงของแต่ละที่ ไม่ใช่สัดส่วนจริง
type G = CanvasRenderingContext2D;
export type Pt = { x: number; y: number; nx: number; ny: number; r: number };
export const N = 60; // จำนวนช่วงของเส้นโค้งหนึ่งเส้น
export interface Scene {
  // แต่ละเส้นลากจากต้นทางถึงปลายทาง (เส้นที่แตกแขนงใช้ต้นทางร่วมกัน) · fat = คราบ: ตำแหน่ง t, ฝั่ง, ความหนา, ความยาว
  routes: { p: number[][]; fat?: { t: number; side: 1 | -1; h: number; w: number }[] }[];
  cells: number;
  tint: string;
  tissue?: (g: G) => void;  // เนื้ออวัยวะรอบเส้นเลือด (ตับ: ไขมันอยู่ในเนื้อตับ)
  live?: (g: G, grow: number, time: number, ball: CanvasImageSource) => void; // วาดทับทุกเฟรม · grow 0→1 = อาการชัดขึ้น, time = วินาที
  keep?: (t: number, i: number) => number; // เม็ดเลือดที่เหลือเมื่ออาการชัดเต็มที่ (0-1) ตามตำแหน่งบนเส้น t และลำดับ i
  away?: boolean;           // ภาพอยู่นอกอวัยวะ 3D นี้ (เช่น เท้าบวมจากไต) ไม่ลากลำแสงโยง
  outline: (g: G) => void;  // รูปอวัยวะ ใช้เป็นกรอบ
  ghost?: (g: G) => void;   // เส้นประรอบนอก = ขนาดปกติของอวัยวะ (ไตฝ่อ)
  rim?: [string, string, string]; // สีขอบเนื้อ เข้ม กลาง สว่าง (ไม่ใส่ = สีเนื้อชมพู)
}
export const blob = (g: G, P: number[][]) => { // เส้นปิดโค้งมนผ่านจุด
  const m = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = P.length, s = m(P[n - 1], P[0]);
  g.moveTo(s[0], s[1]); P.forEach((p, i) => { const e = m(p, P[(i + 1) % n]); g.quadraticCurveTo(p[0], p[1], e[0], e[1]); }); g.closePath();
};

// เนื้อตับ: ช่องหกเหลี่ยมสองฝั่งเส้นเลือด
export const HEX: { x: number; y: number; d: number[][] }[] = [];
for (let r = -4; r <= 4; r++) for (let q = -3; q <= 3; q++) {
  const x = q * .46 + (r & 1 ? .23 : 0), y = r * .4; if (Math.abs(y) < .3 || Math.hypot(x, y) > 1.35) continue;
  const s = Math.abs(q * 7 + r * 13); HEX.push({ x, y, d: [[-.07, -.05, .075], [.08, .04, .06], [-.04, .1, .045], [.05, -.1, .04]].map(([a, b, c], i) => [a, b, (s + i) % 5 ? c : c * .4]) });
}

// เซลล์ตับ
export const hexes = (g: G) => { for (const h of HEX) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(h.x + Math.cos(a) * .25, h.y + Math.sin(a) * .25); } g.closePath(); g.fillStyle = '#eec0a8'; g.fill(); g.lineWidth = .03; g.lineJoin = 'round'; g.strokeStyle = '#c98468'; g.stroke(); g.beginPath(); g.arc(h.x + .14, h.y - .08, .036, 0, 7); g.fillStyle = '#a65a47'; g.fill(); } };

// เส้นโค้งผ่านจุดควบคุม [x, y, รัศมี] (หน่วย = รัศมีวงซูม)
export function trace(P: number[][]): Pt[] {
  const at = (u: number) => {
    const f = Math.min(P.length - 1.0001, u * (P.length - 1)), i = Math.floor(f), t = f - i, [a, b, c, d] = [P[i - 1] ?? P[i], P[i], P[i + 1], P[i + 2] ?? P[i + 1]];
    return [0, 1, 2].map((k) => k === 2 ? b[2] + (c[2] - b[2]) * t : .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
  };
  const raw = Array.from({ length: N + 1 }, (_, i) => at(i / N));
  return raw.map(([x, y, r], i) => { const a = raw[Math.max(0, i - 1)], b = raw[Math.min(N, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return { x, y, r, nx: -dy / l, ny: dx / l }; });
}

export const path = (g: G, L: Pt[], a = 0, b = N) => { g.beginPath(); for (let i = Math.round(a); i <= b; i++) g.lineTo(L[i].x, L[i].y); };
export const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(' ')})`;
// สัญญาณ: จุดสว่างมีแสงรอบ
export const spark = (g: G, x: number, y: number, r: number, a: number) => { if (a <= .02) return; const q = g.createRadialGradient(x, y, 0, x, y, r * 2.6); q.addColorStop(0, `rgb(255 214 64 / ${.85 * a})`); q.addColorStop(1, 'rgb(255 214 64 / 0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 2.6, 0, 7); g.fill(); g.fillStyle = `rgb(255 253 235 / ${a})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

// เซลล์สมอง: ตัวเซลล์ แขนรอบตัว และเส้นที่ส่งสัญญาณหากัน · weak = เส้นที่สัญญาณอ่อนลง
const NEURON: [number, number, number][] = [[-.52, -.42, .17], [.42, -.5, .16], [.02, .2, .19], [-.66, .3, .13], [.68, .22, .14]];
const LINKS: { from: number; to: number; weak: boolean; p: Pt[] }[] = [[0, 1, 1, -.24], [0, 2, 0, .1], [1, 2, 1, -.12], [3, 2, 0, .12], [2, 4, 1, .12], [1, 4, 0, .1], [3, 0, 1, .08]].map(([a, b, w, bend]) => {
  const [x, y] = NEURON[a], [u, v] = NEURON[b], l = Math.hypot(u - x, v - y), m = [(x + u) / 2 - (v - y) / l * bend, (y + v) / 2 + (u - x) / l * bend];
  return { from: a, to: b, weak: !!w, p: trace([[x, y, 0], [m[0], m[1], 0], [u, v, 0]]) };
});

// rate = ความเร็วสัญญาณ · link = สีเส้นเชื่อม
export const neurons = (g: G, k: number, t: number, _ball?: CanvasImageSource, rate = .42, link = [122, 88, 168]) => {
  g.lineCap = 'round';
  for (const l of LINKS) { const f = l.weak ? k : 0; path(g, l.p); g.lineWidth = .06 - .025 * f; g.strokeStyle = mix(link, [196, 182, 190], f); g.stroke(); }
  for (const [x, y, r] of NEURON) {
    // แขนสั้นรอบเซลล์ แตกปลายเป็นสองแฉก
    g.strokeStyle = '#8f6bbd'; for (let i = 0; i < 7; i++) { const a = i * .9 + x * 3, q = r * 1.95, X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q; g.lineWidth = .038; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); g.lineWidth = .02; for (const e of [-.5, .5]) { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a + e) * r * .6, Y + Math.sin(a + e) * r * .6); g.stroke(); } }
    const q = g.createRadialGradient(x - r * .3, y - r * .35, r * .1, x, y, r); q.addColorStop(0, '#d9c2f0'); q.addColorStop(1, '#8a62bb'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = '#5b3a8c'; g.beginPath(); g.arc(x, y, r * .4, 0, 7); g.fill();
  }
  // สัญญาณวิ่งระหว่างเซลล์: เส้นที่อ่อนลงวิ่งช้า แล้วจางหายกลางทาง
  LINKS.forEach((l, i) => { const f = l.weak ? k : 0, u = (t * rate * (1 - .55 * f) + i * .29 + .32) % 1, p = l.p[Math.round(u * N)]; spark(g, p.x, p.y, .042, Math.min(1, u * 8, (1 - u) * 8) * (1 - f * Math.min(1, Math.max(0, (u - .25) * 3)))); });
};

// กล้ามเนื้อคอ: เส้นใยจากท้ายทอยแผ่ลงบ่าสองข้าง · ก้อนตึงอยู่ข้างเดียว (สองก้อนแล้วดูเหมือนดวงตา)
const KNOT = [[.2, -.1]];
const FIBER = Array.from({ length: 15 }, (_, i) => { const k = (i - 7) / 7; return trace([[k * .7, -1.2, 0], [k * .56, -.6, 0], [k * .5, 0, 0], [k * .62, .42, 0], [k * 1.25, .85, 0], [k * 1.6, 1.3, 0]]); });

// ไต: หน่วยกรอง 3 หน่วย ตัวแรกยังดี อีกสองตัวค่อยๆ ฝ่อ
const FILTER: [number, number, number][] = [[.36, -.6, 0], [.68, .06, 1], [.28, .64, .85]];
const LEAK = Array.from({ length: 16 }, (_, i) => ({ f: 1 + i % 2, a: i * 2.4, s: i / 16 }));

// F = [x, y, เสื่อมแค่ไหน 0-1, ขนาด]
export const filters = (g: G, k: number, t: number, F: number[][] = FILTER) => {
  for (const [x, y, bad, size = .29] of F) {
    const f = bad * k, r = size, u = size / .29;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#fff3ea'; g.fill(); g.lineWidth = .05; g.strokeStyle = mix([201, 111, 98], [165, 140, 128], f); g.stroke();
    // กระจุกเส้นเลือดฝอย: ตัวที่เสื่อมจะเล็กลง สีซีด และเหลือที่ว่างรอบๆ
    const z = (1 - .42 * f) * u;
    for (const [w, a, b] of [[.085, [169, 20, 38], [128, 104, 94]], [.06, [222, 44, 56], [176, 150, 138]], [.017, [247, 154, 152], [214, 196, 186]]] as const) { g.lineWidth = w * z; g.strokeStyle = mix([...a], [...b], f); for (let i = 0; i < 5; i++) { const q = i * 1.257 - 1.57; g.beginPath(); g.arc(x + Math.cos(q) * .115 * z, y + Math.sin(q) * .115 * z, .075 * z, 0, 7); g.stroke(); } }
  }
  // กรองได้ไม่ดี: สารที่ควรเก็บไว้รั่วออกมารอบตัวกรอง
  for (const o of LEAK) { const [x, y, bad] = F[o.f % F.length], u = (t * .16 + o.s) % 1, d = .16 + u * .3, a = k * bad * Math.min(1, u * 5, (1 - u) * 4); g.beginPath(); g.arc(x + Math.cos(o.a) * d, y + Math.sin(o.a) * d, .028, 0, 7); g.fillStyle = `rgb(58 110 168 / ${a})`; g.fill(); }
};

// เส้นประสาทในมือ แยกไปห้านิ้ว
export const NERVE = [
  [[.02, 1.35, 0], [.02, .7, 0], [-.04, .3, 0], [-.12, -.1, 0], [-.15, -.55, 0], [-.16, -.95, 0]],
  [[.06, 1.35, 0], [.06, .7, 0], [.12, .3, 0], [.21, -.05, 0], [.25, -.45, 0], [.27, -.84, 0]],
  [[.1, 1.35, 0], [.1, .7, 0], [.26, .36, 0], [.5, .1, 0], [.61, -.24, 0], [.67, -.55, 0]],
  [[-.02, 1.35, 0], [-.02, .7, 0], [-.22, .32, 0], [-.43, .04, 0], [-.53, -.36, 0], [-.58, -.76, 0]],
  [[-.06, 1.35, 0], [-.06, .74, 0], [-.32, .52, 0], [-.62, .42, 0], [-.84, .28, 0], [-.98, .1, 0]],
].map(trace);

// รูปสมองมองจากด้านหน้า ใช้เป็นกรอบ
const brainShape = (g: G) => blob(g, [[-.18, .98], [-.16, .62], [-.5, .8], [-.95, .55], [-.92, .2], [-1.08, -.2], [-.85, -.72], [-.35, -1.0], [0, -.86], [.35, -1.0], [.85, -.72], [1.08, -.2], [.92, .2], [.95, .55], [.5, .8], [.16, .62], [.18, .98]]);
// รอยหยักของเนื้อสมอง สองข้างสมมาตรกัน
const FOLD = [[[-.16, -.98], [-.12, -.6], [-.2, -.3], [-.1, -.08]], [[-.3, -.96], [-.34, -.7], [-.22, -.5], [-.36, -.3]], [[-1.1, -.62], [-.86, -.66], [-.78, -.5], [-.84, -.2]], [[-1.1, .02], [-.86, -.04], [-.72, .12], [-.5, .1]], [[-.98, .42], [-.76, .3], [-.56, .44], [-.32, .34]], [[-.68, .78], [-.6, .58], [-.4, .62], [-.26, .52]]].flatMap((P) => [P, P.map(([x, y]) => [-x, y])]).map((P) => trace(P.map(([x, y]) => [x, y, 0])));
const folds = (g: G) => { g.lineCap = 'round'; for (const [w, col, o] of [[.06, 'rgb(186 84 84 / .3)', 0], [.022, 'rgb(150 52 58 / .32)', 0], [.022, 'rgb(255 255 255 / .4)', .034]] as const) for (const L of FOLD) { g.save(); g.translate(o, o); path(g, L); g.lineWidth = w; g.strokeStyle = col; g.stroke(); g.restore(); } };

export const SCENES: Record<string, Scene> = {
  // สมอง: ไขมันเกาะหลอดเลือดจนช่องแคบ เลือดผ่านไปเลี้ยงสมองข้างนั้นน้อยลง อีกข้างยังไหลปกติไว้เทียบ
  // (ลูกค้าขอ 28 ธ.ค. 2569 "ทำไมไม่ใช่รูปที่สื่อถึงเลือดไปเลี้ยงสมองได้น้อย")
  brain: {
    cells: 12, tint: '#f7bdb6', outline: brainShape,
    routes: [
      { p: [[0, 1.2, .16], [0, .56, .16], [-.16, .16, .15], [-.52, -.14, .13], [-.62, -.98, .08]] },
      { p: [[0, 1.2, .16], [0, .56, .16], [.18, .2, .2], [.52, -.12, .19], [.6, -.98, .08]], fat: [{ t: .67, side: 1, h: .86, w: .1 }, { t: .67, side: -1, h: .82, w: .085 }] },
      { p: [[-.6, -.34, .07], [-.8, -.4, .06], [-1.15, -.3, .04]] },
      { p: [[.61, -.4, .07], [.8, -.44, .06], [1.15, -.3, .04]] },
    ],
    // ลำดับเม็ดเลือด: เส้นละ 12 เม็ด · เส้นที่ 2 หลังจุดตีบ และแขนงของมัน เหลือน้อย (แขนงซ้ายสั้น ใช้ครึ่งเดียว)
    keep: (t, i) => { const line = Math.floor(i / 12); return line === 3 ? (i % 12 ? 0 : 1) : line === 2 ? i % 2 : line === 1 && t > .6 ? (i % 4 ? 0 : 1) : 1; },
    tissue: folds,
    // เนื้อสมองส่วนที่ได้เลือดน้อยค่อยๆ ซีดลง
    live: (g, k) => { g.save(); g.translate(.68, -.52); g.scale(.6, .56); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgb(150 140 168 / ${.78 * k})`); q.addColorStop(.62, `rgb(150 140 168 / ${.64 * k})`); q.addColorStop(1, 'rgb(150 140 168 / 0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); },
  },
  // ขี้ลืม: เซลล์สมองส่งสัญญาณหากัน บางเส้นช้าลงและจางหาย
  memory: {
    cells: 0, tint: '#f7cfca', routes: [],
    live: neurons,
    outline: brainShape,
  },
  // ท้ายทอย: กล้ามเนื้อคอตึงเป็นก้อน
  neck: {
    cells: 0, tint: '#d9756b', routes: [],
    live: (g, k, t) => {
      const beat = 1 + .05 * Math.sin(t * 3) * k;
      // เส้นใยถูกดึงเข้าหาก้อนตึง
      const pull = (p: Pt) => { const y = p.y; let x = p.x; for (const [a, b] of KNOT) { const d = ((x - a) / .4) ** 2 + ((y - b) / .5) ** 2, w = Math.exp(-d) * k * .5; x += (a - x) * w; } return [x, y] as const; };
      g.lineCap = 'butt';
      for (const [w, col] of [[.125, '#b84a45'], [.09, '#e58d80'], [.03, '#f6b9ab']] as const) { g.lineWidth = w; g.strokeStyle = col; for (const f of FIBER) { g.beginPath(); for (const p of f) g.lineTo(...pull(p)); g.stroke(); } }
      for (const [x, y] of KNOT) {
        const r = .56 * beat, q = g.createRadialGradient(x, y, .02, x, y, r); q.addColorStop(0, `rgb(150 8 20 / ${.92 * k})`); q.addColorStop(.45, `rgb(196 22 30 / ${.72 * k})`); q.addColorStop(1, 'rgb(214 40 40 / 0)');
        g.fillStyle = q; g.beginPath(); g.ellipse(x, y, r * .74, r, 0, 0, 7); g.fill();
        // ขีดสั้นรอบก้อน บอกว่าตึงและปวด
        g.lineCap = 'round'; g.lineWidth = .035; g.strokeStyle = `rgb(255 240 230 / ${.95 * k})`; for (let i = 0; i < 8; i++) { const a = i * .785 + .39, u = .3 * beat, v = u + .1; g.beginPath(); g.moveTo(x + Math.cos(a) * u * .8, y + Math.sin(a) * u); g.lineTo(x + Math.cos(a) * v * .8, y + Math.sin(a) * v); g.stroke(); }
      }
    },
    outline: (g) => { blob(g, [[-1.0, 1.02], [-1.08, .74], [-.62, .56], [-.5, .38], [-.5, .16], [-.72, -.1], [-.78, -.62], [-.45, -1.05], [.45, -1.05], [.78, -.62], [.72, -.1], [.5, .16], [.5, .38], [.62, .56], [1.08, .74], [1.0, 1.02]]); },
  },
  // หัวใจ: เส้นเดียวโค้งโอบกล้ามเนื้อหัวใจ มีแขนงย่อยแยกลงด้านเดียว
  heart: {
    cells: 9, tint: '#eda29a',
    routes: [
      { p: [[-.75, -1.2, .2], [-.5, -.62, .2], [.05, -.4, .19], [.5, -.05, .17], [.58, .5, .14], [.3, 1.25, .11]], fat: [{ t: .58, side: -1, h: .74, w: .075 }, { t: .64, side: 1, h: .66, w: .06 }] },
      { p: [[-.3, -.5, .12], [-.42, -.1, .1], [-.38, .4, .08], [-.5, 1.1, .06]] },
      { p: [[.2, -.32, .11], [.1, .1, .09], [.12, .5, .07], [-.05, 1.2, .05]] },
    ],
    outline: (g) => { g.moveTo(0, 1); g.bezierCurveTo(-.55, .62, -1.08, .2, -1.04, -.34); g.bezierCurveTo(-1, -.86, -.32, -1.02, 0, -.52); g.bezierCurveTo(.32, -1.02, 1, -.86, 1.04, -.34); g.bezierCurveTo(1.08, .2, .55, .62, 0, 1); g.closePath(); },
  },
  // ตับ: เลือดไหลผ่านกลาง สองข้างเป็นเซลล์ตับที่มีหยดไขมันสะสม (ไขมันพอกตับ)
  liver: {
    cells: 9, tint: '#dfa58c',
    routes: [{ p: [[-1.35, .06, .13], [-.5, -.04, .13], [.4, .05, .13], [1.35, -.05, .13]] }],
    tissue: (g) => hexes(g),
    live: (g, k, _t, ball) => { for (const h of HEX) for (const [x, y, r] of h.d) { const s = r * k * 1.2; g.drawImage(ball, h.x + x - s, h.y + y - s, s * 2, s * 2); } },
    outline: (g) => { blob(g, [[-1.08, .15], [-1.02, -.55], [-.45, -.78], [.2, -.62], [.8, -.6], [1.12, -.42], [1.05, -.05], [.55, .2], [.1, .5], [-.4, .82], [-.9, .75]]); },
  },
  // ไต: เลือดไหลไปหาตัวกรอง ตัวกรองบางส่วนฝ่อและรั่ว
  kidney: {
    cells: 6, tint: '#f1bcae',
    routes: [
      { p: [[-1.35, .1, .15], [-.7, .05, .15], [-.2, 0, .14], [.06, -.34, .1], [.3, -.56, .07]] },
      { p: [[-1.35, .1, .15], [-.7, .05, .15], [-.2, 0, .14], [.2, .02, .1], [.6, .06, .07]] },
      { p: [[-1.35, .1, .15], [-.7, .05, .15], [-.2, 0, .14], [.02, .34, .1], [.24, .6, .07]] },
    ],
    live: (g, k, t) => filters(g, k, t),
    outline: (g) => { blob(g, [[-.3, -.95], [.35, -1.05], [.95, -.65], [1.05, 0], [.95, .65], [.35, 1.05], [-.3, .95], [-.72, .62], [-.5, .28], [-.42, 0], [-.5, -.28], [-.72, -.62]]); },
  },
  // มือ: เส้นประสาทไปห้านิ้ว ปลายนิ้วรับความรู้สึกได้น้อยลง
  hand: {
    cells: 0, tint: '#f8d9c4', routes: [],
    live: (g, k, t) => {
      g.lineCap = 'round';
      // เส้นประสาท: ช่วงปลายนิ้วค่อยๆ ซีดและบางลง
      for (const [w, a, b] of [[.095, [38, 84, 140], [178, 172, 172]], [.062, [92, 150, 210], [214, 208, 206]], [.018, [214, 234, 250], [236, 232, 230]]] as const) for (const L of NERVE) for (let i = 0; i < N; i += 2) { const f = k * Math.min(1, Math.max(0, (i / N - .5) * 3.2)); path(g, L, i, i + 2); g.lineWidth = w * (1 - .4 * f); g.strokeStyle = mix([...a], [...b], f); g.stroke(); }
      // ความรู้สึกวิ่งจากปลายนิ้วกลับเข้ามือ เหลือน้อยลงเมื่อปลายประสาทเสื่อม
      NERVE.forEach((L, i) => { for (const o of [0, .5]) { const u = (t * .3 + i * .23 + o + .1) % 1, p = L[Math.round((1 - u) * N)]; spark(g, p.x, p.y, .036, Math.min(1, u * 8, (1 - u) * 8) * (1 - k * (o ? 1 : .55))); } });
      // ปลายนิ้วชา: จุดซ่าๆ
      for (const L of NERVE) { const e = L[N]; for (let i = 0; i < 7; i++) { const a = i * .9 + e.x * 5, d = .06 + .07 * ((i * 37 % 10) / 10); g.beginPath(); g.arc(e.x + Math.cos(a) * d, e.y + .04 + Math.sin(a) * d, .017, 0, 7); g.fillStyle = `rgb(200 40 46 / ${k * (.55 + .45 * Math.sin(t * 5 + i * 1.9))})`; g.fill(); } }
    },
    outline: (g) => { // ฝ่ามือกับห้านิ้ว: นิ้วเป็นแท่งมนต่อกับฝ่ามือเป็นเส้นรอบรูปเดียว
      const P: number[][] = [[-.3, 1.05], [-.34, .82], [-.74, .62], [-1.1, .22], [-1.05, .0], [-.88, .04], [-.62, .26], [-.6, .1], [-.72, -.78], [-.6, -.92], [-.46, -.8], [-.35, -.12], [-.3, -.95], [-.16, -1.1], [-.02, -.95], [.02, -.12], [.13, -.86], [.28, -1.0], [.4, -.84], [.36, -.06], [.54, -.58], [.68, -.7], [.79, -.55], [.7, .1], [.62, .5], [.36, .82], [.34, 1.05]];
      g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) { const n = P[i + 1]; g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + n[0]) / 2, (P[i][1] + n[1]) / 2); } g.lineTo(.34, 1.05); g.closePath();
    },
  },
};
