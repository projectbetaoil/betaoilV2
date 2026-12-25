// วงซูม "ข้างในเส้นเลือดของอวัยวะนี้" ในหน้าอวัยวะ (wireframe 3.1a) canvas 2D ไม่ใช้ Three.js
// - วงเล็กบนเส้นเลือดของอวัยวะ 3D → ลำแสงโยง → วงซูม ให้เห็นว่าเป็นเส้นเดียวกัน (ลูกค้าขอ 25 ธ.ค. 2569 "ให้มันสื่อว่าเส้นเลือดในสมอง")
// - เส้นเลือดแต่ละที่หน้าตาต่างกัน (ลูกค้าขอ 25 ธ.ค. 2569 "มองแล้วรู้เลย"): สมองแตกแขนงซ้ายขวา · คอเส้นใหญ่แยกสอง · หัวใจโค้งโอบกล้ามเนื้อ
//   ตับเป็นเนื้อตับที่มีหยดไขมัน (ไขมันพอกตับ ไม่ใช่คราบในเส้นเลือด) · ไตแตกแขนงไปหาหน่วยไต · มือแยกไปตามนิ้ว
// - เม็ดเลือดไหลผ่าน คราบค่อยๆ หนาขึ้นราว 6 วิ แล้วค้างไว้ ทางไหลแคบลงและไหลช้าลง
// - พื้นกับผนังวาดเก็บไว้ครั้งเดียว วาดใหม่เฉพาะเม็ดเลือดกับคราบ ไม่เกิน 30 เฟรม/วิ · หยุดวาดเมื่อซ่อนหรือสลับแท็บ
// ⚠ อย.: เป็นความรู้ทั่วไปของแท็บ "อาการ" เท่านั้น ห้ามใช้คู่กับสินค้า และห้ามทำภาพ "ไขมันลดลง" จนกว่าจะได้เลข ฆอ.
import { SCENES, type Scene } from './organVesselScenes';

const GROW = 6, N = 60;
const SPOT = 13; // รัศมีวงเล็กบนอวัยวะ (px)
const LINE = '#a3201d';
// ผนังหลอดเลือดจากนอกเข้าใน: ขอบ ชั้นนอก ชั้นใน ช่องเลือด กลางช่องสว่าง (สี, สัดส่วนรัศมี)
const LAYERS = [['#d4766f', 1.5], ['#ee9a93', 1.43], ['#f8c3ba', 1.14], ['#fbdcd6', 1], ['#fff1ee', .66]] as const;
type XY = { x: number; y: number };
type Pt = XY & { nx: number; ny: number; r: number };
type Fat = { t: number; side: 1 | -1; h: number; w: number };
type Route = { pts: Pt[]; fat: Fat[] };

// ก้อนกลมมีแสงเงา วาดเก็บไว้ครั้งเดียวแล้วแปะซ้ำ (ไขมันและเม็ดเลือด)
const sprite = (paint: (g: CanvasRenderingContext2D) => void) => { let s: HTMLCanvasElement | null = null; return () => { if (!s) { s = document.createElement('canvas'); s.width = s.height = 96; const g = s.getContext('2d')!; g.translate(48, 48); g.scale(46, 46); paint(g); } return s; }; };
const shade = (g: CanvasRenderingContext2D, stops: [number, string][]) => { const q = g.createRadialGradient(-.32, -.36, .05, 0, 0, 1); for (const [k, col] of stops) q.addColorStop(k, col); return q; };
const fatBall = sprite((g) => {
  g.beginPath(); g.arc(0, 0, .96, 0, 7); g.fillStyle = shade(g, [[0, '#fff3bd'], [.38, '#ffd95e'], [.78, '#f9b92f'], [1, '#dd8f14']]); g.fill();
  g.beginPath(); g.ellipse(-.36, -.42, .24, .15, -.7, 0, 7); g.fillStyle = 'rgb(255 255 255 / .85)'; g.fill();
});
const redCell = sprite((g) => {
  g.beginPath(); g.ellipse(0, 0, .96, .8, 0, 0, 7); g.fillStyle = shade(g, [[0, '#f4666a'], [.5, '#de2c38'], [1, '#a91426']]); g.fill();
  g.beginPath(); g.ellipse(.02, .03, .46, .35, 0, 0, 7); g.fillStyle = '#b5182b'; g.fill();
  g.beginPath(); g.ellipse(.06, .1, .36, .24, 0, 0, 7); g.fillStyle = '#cb2434'; g.fill();
});

// เส้นโค้งผ่านจุดควบคุม [x, y, รัศมี] (หน่วย = รัศมีวงซูม)
function trace(P: number[][]): Pt[] {
  const at = (u: number) => {
    const f = Math.min(P.length - 1.0001, u * (P.length - 1)), i = Math.floor(f), t = f - i, [a, b, c, d] = [P[i - 1] ?? P[i], P[i], P[i + 1], P[i + 2] ?? P[i + 1]];
    return [0, 1, 2].map((k) => k === 2 ? b[2] + (c[2] - b[2]) * t : .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
  };
  const raw = Array.from({ length: N + 1 }, (_, i) => at(i / N));
  return raw.map(([x, y, r], i) => { const a = raw[Math.max(0, i - 1)], b = raw[Math.min(N, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return { x, y, r, nx: -dy / l, ny: dx / l }; });
}

export function createOrganVessel(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  let W = 0, H = 0, L = { x: 0, y: 0, r: 0 }, spot: XY | null = null, base: HTMLCanvasElement | null = null, grow = 0, raf = 0, last = 0, playing = false;
  let scene: Scene = SCENES.brain, routes: Route[] = [], cells: { k: number; t: number; u: number; a: number; w: number }[] = [];
  const at = (R: Route, t: number): Pt => { const f = Math.min(N, Math.max(0, t * N)), i = Math.min(N - 1, Math.floor(f)), k = f - i, a = R.pts[i], b = R.pts[i + 1]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, r: a.r + (b.r - a.r) * k, nx: a.nx, ny: a.ny }; };
  const thick = (R: Route, t: number, side: number, r: number) => R.fat.reduce((s, f) => f.side === side ? Math.max(s, f.h * Math.exp(-(((t - f.t) / f.w) ** 2))) : s, 0) * r * grow;

  function load(k: string) {
    scene = SCENES[k] ?? SCENES.brain;
    routes = scene.routes.map((r) => ({ pts: trace(r.p), fat: r.fat ?? [] }));
    // เรียงสลับสองเลน เม็ดเลือดของหลายเส้นที่ใช้ต้นทางร่วมกันจึงไม่ซ้อนกัน
    const n = routes.length;
    cells = routes.flatMap((_, k2) => Array.from({ length: scene.cells }, (_, i) => ({ k: k2, t: (i + k2 / n) / scene.cells + rnd(-.004, .004), u: ((i * n + k2) % 2 ? 1 : -1) * rnd(.6, .9), a: rnd(0, 6.3), w: rnd(-1, 1) })));
  }

  // กรอบภาพซูมเป็นรูปอวัยวะนั้น (ลูกค้าเลือกจาก 3 แบบ 25 ธ.ค. 2569)
  const outline = (g: CanvasRenderingContext2D) => { g.beginPath(); scene.outline(g); };
  function layout() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const d = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0);
    const R = Math.min(W * .235, H * .3, 190) * 1.08; L = { x: W - R * 1.1 - 10, y: H - R * 1.06 - 8, r: R }; canvas.parentElement?.style.setProperty('--lens', `${Math.round(R * 2 + 24)}px`);
    base = document.createElement('canvas'); base.width = canvas.width; base.height = canvas.height;
    const o = base.getContext('2d')!; o.setTransform(d * R, 0, 0, d * R, d * L.x, d * L.y);
    outline(o); o.save(); o.clip();
    o.fillStyle = scene.tint; o.fillRect(-1.3, -1.3, 2.6, 2.6);
    scene.tissue?.(o);
    // ผนังทุกเส้นก่อน แล้วช่องเลือดทุกเส้น: ทางแยกจะเชื่อมกันเนียน
    for (const [col, k] of LAYERS) for (const r of routes) { ribbon(o, r, k); o.fillStyle = col; o.fill(); }
    o.restore();
  }
  function ribbon(g: CanvasRenderingContext2D, R: Route, k: number, add = false) {
    if (!add) g.beginPath(); R.pts.forEach((p, i) => { const x = p.x + p.nx * p.r * k, y = p.y + p.ny * p.r * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    for (let i = N; i >= 0; i--) { const p = R.pts[i]; g.lineTo(p.x - p.nx * p.r * k, p.y - p.ny * p.r * k); } g.closePath();
  }

  function draw() {
    if (!W || !base) return;
    c.clearRect(0, 0, W, H);
    if (spot) beam();
    c.drawImage(base, 0, 0, W, H);
    c.save(); c.translate(L.x, L.y); c.scale(L.r, L.r);
    outline(c); c.save(); c.clip(); blood(); scene.live?.(c, grow, fatBall()); c.restore();
    outline(c); c.lineJoin = 'round'; c.lineWidth = 7 / L.r; c.strokeStyle = LINE; c.stroke(); c.lineWidth = 3.5 / L.r; c.strokeStyle = '#fff'; c.stroke();
    c.restore();
  }
  // ลำแสงโยงจากวงเล็กบนอวัยวะไปวงซูม (เส้นสัมผัสนอกของสองวง)
  function beam() {
    const p = spot!, r = L.r * .72, dx = L.x - p.x, dy = L.y - p.y, D = Math.hypot(dx, dy); if (D < r + SPOT) return;
    const a = Math.atan2(dy, dx), k = Math.acos((SPOT - r) / D), on = (o: XY, q: number, t: number) => [o.x + Math.cos(t) * q, o.y + Math.sin(t) * q] as const;
    c.beginPath(); c.moveTo(...on(p, SPOT, a + k)); c.lineTo(...on(L, r, a + k)); c.lineTo(...on(L, r, a - k)); c.lineTo(...on(p, SPOT, a - k)); c.closePath(); c.fillStyle = 'rgb(255 255 255 / .5)'; c.fill();
    c.beginPath(); c.arc(p.x, p.y, SPOT, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = LINE; c.stroke();
  }

  function blood() {
    for (const q of cells) {
      const R = routes[q.k], p = at(R, q.t), up = p.r - thick(R, q.t, -1, p.r), dn = p.r - thick(R, q.t, 1, p.r), r = Math.min(.08, p.r * .46, (up + dn) * .44);
      const lo = -up + r, hi = dn - r, off = lo + (hi - lo) * (q.u + 1) / 2;
      c.save(); c.translate(p.x + p.nx * off, p.y + p.ny * off); c.rotate(q.a); c.drawImage(redCell(), -r, -r, r * 2, r * 2); c.restore();
    }
    // เส้นที่ใช้ต้นทางร่วมกันใช้คราบชุดเดียวกัน วาดครั้งเดียว
    if (grow > .02) {
      c.save(); c.beginPath(); for (const R of routes) ribbon(c, R, 1.04, true); c.clip(); // คราบแนบผนังพอดี ไม่ล้นออกนอกเส้น
      const done = new Set<Fat[]>(); for (const R of routes) if (!done.has(R.fat)) { done.add(R.fat); for (const f of R.fat) plaque(R, f); }
      c.restore();
    }
  }
  // คราบไขมัน: เนื้อคราบติดผนัง แล้วเม็ดไขมันกลมๆ เรียงซ้อนอยู่บนผิว ก้อนใหญ่ตรงกลางและเล็กลงไปทางปลาย
  function plaque(R: Route, f: Fat) {
    const a = Math.max(0, f.t - f.w * 1.9), b = Math.min(1, f.t + f.w * 1.9), M = 32;
    const on = (t: number, d: number) => { const p = at(R, t), h = (p.r * 1.06 - d) * f.side; return [p.x + p.nx * h, p.y + p.ny * h] as const; };
    const end = (t: number) => Math.sqrt(Math.max(0, Math.sin(Math.PI * (t - a) / (b - a)))); // ปลายสองข้างเรียวหายไปกับผนัง
    const H = (t: number) => (thick(R, t, f.side, at(R, t).r) + at(R, t).r * .06) * end(t), deep = (t: number) => at(R, t).r * .3 * end(t);
    const body = (k: number) => { c.beginPath(); for (let i = 0; i <= M; i++) { const t = a + (b - a) * i / M; c.lineTo(...on(t, -deep(t))); } for (let i = M; i >= 0; i--) { const t = a + (b - a) * i / M; c.lineTo(...on(t, H(t) * k)); } c.closePath(); };
    body(1.14); c.fillStyle = 'rgb(150 60 30 / .16)'; c.fill();
    body(.9); c.fillStyle = '#eda524'; c.fill();
    let len = 0; for (let i = 1; i <= M; i++) { const p = on(a + (b - a) * (i - 1) / M, 0), q = on(a + (b - a) * i / M, 0); len += Math.hypot(q[0] - p[0], q[1] - p[1]); }
    const n = Math.max(6, Math.round(len / .062)), ball = fatBall();
    for (let row = 5; row >= 0; row--) for (let i = 0; i <= n; i++) {
      const t = a + (b - a) * (i + (row % 2 ? .5 : 0)) / n; if (t > b) continue;
      const h = H(t), s = Math.min(.05, h * .5) * (.84 + .16 * Math.sin(i * 2.4 + row * 1.7)), d = h - s - row * .07; if (s < .01 || d < -deep(t)) continue;
      const [x, y] = on(t, d); c.drawImage(ball, x - s, y - s, s * 2, s * 2);
    }
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (now - last < 32) return;
    const dt = Math.min(.06, (now - last) / 1000); last = now;
    grow = Math.min(1, grow + dt / GROW);
    for (const q of cells) { q.t += dt * .13 * (1 - .6 * grow); q.a += q.w * dt; if (q.t > 1) { q.t -= 1; } }
    draw();
  }
  const run = () => { const on = playing && !document.hidden; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } };
  document.addEventListener('visibilitychange', run);
  new ResizeObserver(() => { layout(); draw(); }).observe(canvas);
  return {
    play() { playing = true; run(); },
    pause() { playing = false; run(); },
    // เปิดจุดใหม่ (k = คีย์ในฉาก 3D) เริ่มจากยังไม่มีคราบ · still = ภาพนิ่งที่คราบเต็มแล้ว (ลดการเคลื่อนไหว)
    reset(k: string, still = false) { load(k); grow = still ? 1 : 0; layout(); draw(); },
    // จุดบนเส้นเลือดของอวัยวะ (px ใน canvas นี้) ที่วงซูมโยงมา
    aim(p: XY | null) { spot = p; if (!raf) draw(); },
  };
}
