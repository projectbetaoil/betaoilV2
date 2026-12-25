// วงซูม "ข้างในเส้นเลือดของอวัยวะนี้" ในหน้าอวัยวะ (wireframe 3.1a) canvas 2D ไม่ใช้ Three.js
// - วงเล็กบนเส้นเลือดของอวัยวะ 3D → ลำแสงโยง → วงซูม ให้เห็นว่าเป็นเส้นเดียวกัน (ลูกค้าขอ 25 ธ.ค. 2569 "ให้มันสื่อว่าเส้นเลือดในสมอง")
// - เส้นเลือดแต่ละที่หน้าตาต่างกัน (ลูกค้าขอ 25 ธ.ค. 2569 "มองแล้วรู้เลย"): สมองแตกแขนงซ้ายขวา · คอเส้นใหญ่แยกสอง · หัวใจโค้งโอบกล้ามเนื้อ
//   ตับเป็นเนื้อตับที่มีหยดไขมัน (ไขมันพอกตับ ไม่ใช่คราบในเส้นเลือด) · ไตแตกแขนงไปหาหน่วยไต · มือแยกไปตามนิ้ว
// - เม็ดเลือดไหลผ่าน คราบค่อยๆ หนาขึ้นราว 6 วิ แล้วค้างไว้ ทางไหลแคบลงและไหลช้าลง
// - พื้นกับผนังวาดเก็บไว้ครั้งเดียว วาดใหม่เฉพาะเม็ดเลือดกับคราบ ไม่เกิน 30 เฟรม/วิ · หยุดวาดเมื่อซ่อนหรือสลับแท็บ
// ⚠ อย.: เป็นความรู้ทั่วไปของแท็บ "อาการ" เท่านั้น ห้ามใช้คู่กับสินค้า และห้ามทำภาพ "ไขมันลดลง" จนกว่าจะได้เลข ฆอ.
import { SCENES, type Scene } from './organVesselScenes';

export type VesselStyle = 'shape' | 'tissue' | 'organ';
const GROW = 6, N = 60;
const SPOT = 13; // รัศมีวงเล็กบนอวัยวะ (px)
const WALL = '#ee9a93', LUMEN = '#fdeae6', FAT = '#ffc93c', LINE = '#a3201d';
type XY = { x: number; y: number };
type Pt = XY & { nx: number; ny: number; r: number };
type Route = { pts: Pt[]; fat: { t: number; side: number; h: number; w: number }[] };

// เส้นโค้งผ่านจุดควบคุม [x, y, รัศมี] (หน่วย = รัศมีวงซูม)
function trace(P: number[][]): Pt[] {
  const at = (u: number) => {
    const f = Math.min(P.length - 1.0001, u * (P.length - 1)), i = Math.floor(f), t = f - i, [a, b, c, d] = [P[i - 1] ?? P[i], P[i], P[i + 1], P[i + 2] ?? P[i + 1]];
    return [0, 1, 2].map((k) => k === 2 ? b[2] + (c[2] - b[2]) * t : .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
  };
  const raw = Array.from({ length: N + 1 }, (_, i) => at(i / N));
  return raw.map(([x, y, r], i) => { const a = raw[Math.max(0, i - 1)], b = raw[Math.min(N, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return { x, y, r, nx: -dy / l, ny: dx / l }; });
}

export function createOrganVessel(canvas: HTMLCanvasElement, style: VesselStyle = 'tissue') {
  const c = canvas.getContext('2d')!;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  let W = 0, H = 0, L = { x: 0, y: 0, r: 0 }, spot: XY | null = null, base: HTMLCanvasElement | null = null, grow = 0, raf = 0, last = 0, playing = false;
  let scene: Scene = SCENES.brain, routes: Route[] = [], cells: { k: number; t: number; u: number; a: number; w: number }[] = [];
  const at = (R: Route, t: number): Pt => { const f = Math.min(N, Math.max(0, t * N)), i = Math.min(N - 1, Math.floor(f)), k = f - i, a = R.pts[i], b = R.pts[i + 1]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, r: a.r + (b.r - a.r) * k, nx: a.nx, ny: a.ny }; };
  const thick = (R: Route, t: number, side: number, r: number) => R.fat.reduce((s, f) => f.side === side ? Math.max(s, f.h * Math.exp(-(((t - f.t) / f.w) ** 2))) : s, 0) * r * grow;

  function load(k: string) {
    scene = SCENES[k] ?? SCENES.brain;
    routes = scene.routes.map((r) => ({ pts: trace(r.p), fat: r.fat ?? [] }));
    cells = routes.flatMap((_, k2) => Array.from({ length: scene.cells }, (_, i) => ({ k: k2, t: (i + k2 / routes.length) / scene.cells + rnd(-.01, .01), u: rnd(-.6, .6), a: rnd(0, 6.3), w: rnd(-1, 1) })));
  }

  // กรอบวงซูม: วงกลม หรือรูปอวัยวะ (แบบ organ)
  const frame2 = (g: CanvasRenderingContext2D) => { g.beginPath(); if (style === 'organ') scene.outline(g); else g.arc(0, 0, 1, 0, 7); };
  function layout() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const d = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0);
    const R = Math.min(W * .235, H * .3, 190) * (style === 'organ' ? 1.08 : 1); L = { x: W - R * (style === 'organ' ? 1.1 : 1) - 10, y: H - R * (style === 'organ' ? 1.06 : 1) - 8, r: R }; canvas.parentElement?.style.setProperty('--lens', `${Math.round(R * 2 + 24)}px`);
    base = document.createElement('canvas'); base.width = canvas.width; base.height = canvas.height;
    const o = base.getContext('2d')!; o.setTransform(d * R, 0, 0, d * R, d * L.x, d * L.y);
    frame2(o); o.save(); o.clip();
    o.fillStyle = style === 'shape' ? '#fbf1ea' : scene.tint; o.fillRect(-1.3, -1.3, 2.6, 2.6);
    if (style === 'tissue' || scene.always) scene.tissue(o);
    // ผนังทุกเส้นก่อน แล้วช่องเลือดทุกเส้น: ทางแยกจะเชื่อมกันเนียน
    for (const [col, k] of [[WALL, 1.42], [LUMEN, 1]] as const) for (const r of routes) { ribbon(o, r, k); o.fillStyle = col; o.fill(); }
    scene.over?.(o);
    o.restore();
  }
  function ribbon(g: CanvasRenderingContext2D, R: Route, k: number) {
    g.beginPath(); R.pts.forEach((p, i) => { const x = p.x + p.nx * p.r * k, y = p.y + p.ny * p.r * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    for (let i = N; i >= 0; i--) { const p = R.pts[i]; g.lineTo(p.x - p.nx * p.r * k, p.y - p.ny * p.r * k); } g.closePath();
  }

  function draw() {
    if (!W || !base) return;
    c.clearRect(0, 0, W, H);
    if (spot) beam();
    c.drawImage(base, 0, 0, W, H);
    c.save(); c.translate(L.x, L.y); c.scale(L.r, L.r);
    frame2(c); c.save(); c.clip(); blood(); scene.live?.(c, grow); c.restore();
    frame2(c); c.lineJoin = 'round'; c.lineWidth = 7 / L.r; c.strokeStyle = LINE; c.stroke(); c.lineWidth = 3.5 / L.r; c.strokeStyle = '#fff'; c.stroke();
    c.restore();
  }
  // ลำแสงโยงจากวงเล็กบนอวัยวะไปวงซูม (เส้นสัมผัสนอกของสองวง)
  function beam() {
    const p = spot!, r = L.r * (style === 'organ' ? .72 : 1), dx = L.x - p.x, dy = L.y - p.y, D = Math.hypot(dx, dy); if (D < r + SPOT) return;
    const a = Math.atan2(dy, dx), k = Math.acos((SPOT - r) / D), on = (o: XY, q: number, t: number) => [o.x + Math.cos(t) * q, o.y + Math.sin(t) * q] as const;
    c.beginPath(); c.moveTo(...on(p, SPOT, a + k)); c.lineTo(...on(L, r, a + k)); c.lineTo(...on(L, r, a - k)); c.lineTo(...on(p, SPOT, a - k)); c.closePath(); c.fillStyle = 'rgb(255 255 255 / .5)'; c.fill();
    c.beginPath(); c.arc(p.x, p.y, SPOT, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = LINE; c.stroke();
  }

  function blood() {
    for (const q of cells) {
      const R = routes[q.k], p = at(R, q.t), up = p.r - thick(R, q.t, -1, p.r), dn = p.r - thick(R, q.t, 1, p.r), r = Math.min(.085, p.r * .5);
      const lo = -up + r, hi = dn - r, off = lo < hi ? lo + (hi - lo) * (q.u + 1) / 2 : (dn - up) / 2;
      c.save(); c.translate(p.x + p.nx * off, p.y + p.ny * off); c.rotate(q.a);
      c.beginPath(); c.ellipse(0, 0, r, r * .8, 0, 0, 7); c.fillStyle = '#dd2a35'; c.fill();
      c.beginPath(); c.ellipse(0, 0, r * .48, r * .36, 0, 0, 7); c.fillStyle = '#b3172a'; c.fill(); c.restore();
    }
    if (grow > .02) for (const R of routes) for (const f of R.fat) {
      const a = Math.max(0, f.t - f.w * 2.2), b = Math.min(1, f.t + f.w * 2.2);
      c.beginPath();
      for (let i = 0; i <= 30; i++) { const p = at(R, a + (b - a) * i / 30), h = p.r * 1.02 * f.side; if (i) c.lineTo(p.x + p.nx * h, p.y + p.ny * h); else c.moveTo(p.x + p.nx * h, p.y + p.ny * h); }
      for (let i = 30; i >= 0; i--) { const t = a + (b - a) * i / 30, p = at(R, t), h = (p.r - thick(R, t, f.side, p.r) * (1 + .1 * Math.sin(i * 1.9))) * f.side; c.lineTo(p.x + p.nx * h, p.y + p.ny * h); }
      c.closePath(); c.fillStyle = FAT; c.fill();
    }
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (now - last < 32) return;
    const dt = Math.min(.06, (now - last) / 1000); last = now;
    grow = Math.min(1, grow + dt / GROW);
    for (const q of cells) { q.t += dt * .13 * (1 - .6 * grow); q.a += q.w * dt; if (q.t > 1) { q.t -= 1; q.u = rnd(-.6, .6); } }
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
