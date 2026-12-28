// วงซูม "ข้างในอวัยวะนี้" ในหน้าอวัยวะ (wireframe 3.1a) canvas 2D ไม่ใช้ Three.js
// - วงเล็กบนเส้นเลือดของอวัยวะ 3D → ลำแสงโยง → วงซูม ให้เห็นว่าเป็นเส้นเดียวกัน (ลูกค้าขอ 25 ธ.ค. 2569 "ให้มันสื่อว่าเส้นเลือดในสมอง")
// - แต่ละจุดเป็นปัญหาของอวัยวะนั้นเอง (ลูกค้าท้วง 25 ธ.ค. 2569 "ทุกอวัยวะเป็นแค่ไขมันอุดตันอย่างเดียวเลยหรอ")
//   สมอง: ไขมันเกาะหลอดเลือด เลือดไปเลี้ยงสมองน้อยลง · ท้ายทอย: กล้ามเนื้อคอตึงเป็นก้อน · หัวใจ: ไขมันเกาะหลอดเลือด · ตับ: ไขมันสะสมในเนื้อตับ
//   ไต: ตัวกรองเสื่อม · ปลายมือ: เส้นประสาทส่งความรู้สึกได้น้อยลง
// - กดอาการแล้วภาพเปลี่ยนเป็นเรื่องของอาการนั้น (organSignScenes.ts · ลูกค้าขอ 25 ธ.ค. 2569 "แต่ละอาการกับภาพต้องสัมพันธ์กัน")
// - ภาพซูมเป็นชิ้นผ่าที่มีมิติ: ขอบเนื้อหนาโค้งมน เงาในโพรง แสงบนซ้ายทิศเดียวกับอวัยวะ 3D (ลูกค้าขอ 27 ธ.ค. 2569 "ให้ดูสวยกว่านี้")
// - อาการของแต่ละภาพค่อยๆ ชัดขึ้นราว 4 วิ แล้วค้างไว้
// - พื้นกับผนังวาดเก็บไว้ครั้งเดียว วาดใหม่เฉพาะเม็ดเลือดกับคราบ ไม่เกิน 30 เฟรม/วิ · หยุดวาดเมื่อซ่อนหรือสลับแท็บ
// ⚠ อย.: ภาพบอกเฉพาะที่มาของอาการ ไม่มีสินค้าในภาพ และห้ามทำภาพ "ดีขึ้นหลังทาน" หรือ "ไขมันลดลง" จนกว่าจะได้เลข ฆอ.
import { SCENES as ORGANS, N, trace, type Pt, type Scene } from './organVesselScenes';
import { SIGNS } from './organSignScenes';
import { MORE } from './organMoreScenes';
import { HEAD } from './organHeadScenes';
import { CLEAR } from './organClearScenes';
import { TAGS } from './organTags';

const SCENES: Record<string, Scene> = { ...ORGANS, ...SIGNS, ...MORE, ...HEAD, ...CLEAR };
SCENES.pancreas = SCENES.sugarhigh; TAGS.pancreas = TAGS.sugarhigh; // ภาพหลักของตับอ่อน

const GROW = 4;
const SPOT = 13; // รัศมีวงเล็กบนอวัยวะ (px)
const LINE = '#a3201d';
// ผนังหลอดเลือดจากนอกเข้าใน: ขอบ ชั้นนอก ชั้นใน ช่องเลือด กลางช่องสว่าง (สี, สัดส่วนรัศมี)
const LAYERS = [['#d4766f', 1.5], ['#ee9a93', 1.43], ['#f8c3ba', 1.14], ['#fbdcd6', 1], ['#fff1ee', .66]] as const;
type XY = { x: number; y: number };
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

// avoid = ปุ่มและข้อความที่ลอยอยู่บนภาพ ป้ายชื่อจะเลื่อนไปที่ว่างใกล้ที่สุด ไม่ให้โดนบัง
export function createOrganVessel(canvas: HTMLCanvasElement, avoid: Element[] = []) {
  const c = canvas.getContext('2d')!;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  let W = 0, H = 0, L = { x: 0, y: 0, r: 0 }, spot: XY | null = null, base: HTMLCanvasElement | null = null, over: HTMLCanvasElement | null = null, rim = .05, grow = 0, clock = 0, raf = 0, last = 0, playing = false;
  let key = 'brain', scene: Scene = SCENES.brain, routes: Route[] = [], cells: { k: number; t: number; u: number; a: number; w: number }[] = [];
  const at = (R: Route, t: number): Pt => { const f = Math.min(N, Math.max(0, t * N)), i = Math.min(N - 1, Math.floor(f)), k = f - i, a = R.pts[i], b = R.pts[i + 1]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, r: a.r + (b.r - a.r) * k, nx: a.nx, ny: a.ny }; };
  const thick = (R: Route, t: number, side: number, r: number) => R.fat.reduce((s, f) => f.side === side ? Math.max(s, f.h * Math.exp(-(((t - f.t) / f.w) ** 2))) : s, 0) * r * grow;

  function load(k: string) {
    key = k; scene = SCENES[k] ?? SCENES.brain;
    routes = scene.routes.map((r) => ({ pts: trace(r.p), fat: r.fat ?? [] }));
    // เรียงสลับสองเลน เม็ดเลือดของหลายเส้นที่ใช้ต้นทางร่วมกันจึงไม่ซ้อนกัน
    const n = routes.length;
    cells = routes.flatMap((_, k2) => Array.from({ length: scene.cells }, (_, i) => ({ k: k2, t: (i + k2 / n) / scene.cells + rnd(-.004, .004), u: ((i * n + k2) % 2 ? 1 : -1) * rnd(.6, .9), a: rnd(0, 6.3), w: rnd(-1, 1) })));
  }

  // กรอบภาพซูมเป็นรูปอวัยวะนั้น (ลูกค้าเลือกจาก 3 แบบ 25 ธ.ค. 2569)
  const outline = (g: CanvasRenderingContext2D) => { g.beginPath(); scene.outline(g); };
  // ขอบเขตจริงของกรอบ (รูปอวัยวะแต่ละอันกว้างสูงไม่เท่ากัน) ใช้จัดให้อยู่กลางพื้นที่ ไม่ทับคำบรรยาย
  const box = () => {
    let a = 2, b = -2, u = 2, v = -2; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.beginPath(); (scene.ghost ?? scene.outline)(c);
    for (let y = -1.3; y <= 1.3; y += .05) for (let x = -1.3; x <= 1.3; x += .05) if (c.isPointInPath(x, y)) { a = Math.min(a, x); b = Math.max(b, x); u = Math.min(u, y); v = Math.max(v, y); }
    c.restore(); return { a, b, u, v };
  };
  function layout() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const d = Math.min(devicePixelRatio, 2), B = box(), wide = W > 520 && H > 420;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0);
    if (wide) { // จอคอม: ครึ่งขวาเป็นภาพซูม คำบรรยายอยู่กลางใต้ภาพ
      const w = W * .47, h = H - 270, R = Math.min(w / (B.b - B.a), h / (B.v - B.u), 270), y = 160 + h / 2;
      L = { x: W * .745 - R * (B.a + B.b) / 2, y: y - R * (B.u + B.v) / 2, r: R };
      canvas.parentElement?.style.setProperty('--cx', `${Math.round(W * .745)}px`); canvas.parentElement?.style.setProperty('--cy', `${Math.round(L.y + R * B.v + 34)}px`);
    } else { const R = Math.min(W * .235, H * .3, 190) * 1.08; L = { x: W - 14 - R * B.b, y: H - 14 - R * B.v, r: R }; }
    const R = L.r, sheet = () => { const s = document.createElement('canvas'); s.width = canvas.width; s.height = canvas.height; const g = s.getContext('2d')!; g.setTransform(d * R, 0, 0, d * R, d * L.x, d * L.y); return [s, g] as const; };
    rim = Math.max(5, R * .05) / R;
    const [under, o] = sheet(); base = under;
    // เงาใต้ชิ้นงาน แล้วขอบเนื้อหนา
    if (scene.ghost) { o.save(); o.beginPath(); scene.ghost(o); o.fillStyle = 'rgb(255 255 255 / .35)'; o.fill(); o.setLineDash([.07, .06]); o.lineWidth = .022; o.strokeStyle = '#a5573f'; o.stroke(); o.restore(); }
    o.save(); outline(o); o.shadowColor = 'rgb(110 50 20 / .42)'; o.shadowBlur = R * .2 * d; o.shadowOffsetY = R * .09 * d; o.lineJoin = 'round'; o.lineWidth = rim * 2; o.strokeStyle = o.fillStyle = scene.rim?.[0] ?? '#c9675c'; o.stroke(); o.fill(); o.restore();
    outline(o); o.save(); o.clip();
    o.fillStyle = scene.tint; o.fillRect(-1.3, -1.3, 2.6, 2.6);
    // เนื้อมีลายฝ้าอ่อนๆ ไม่เรียบเป็นแผ่นเดียว
    for (let i = 0; i < 46; i++) { const x = (i * .618 % 1) * 2.6 - 1.3, y = (i * .381 % 1 + i / 46) % 1 * 2.6 - 1.3, r = .12 + (i % 5) * .05, q = o.createRadialGradient(x, y, 0, x, y, r), w = i % 2 ? '255 255 255' : '170 60 40'; q.addColorStop(0, `rgb(${w} / .13)`); q.addColorStop(1, `rgb(${w} / 0)`); o.fillStyle = q; o.fillRect(x - r, y - r, r * 2, r * 2); }
    scene.tissue?.(o);
    // ผนังทุกเส้นก่อน แล้วช่องเลือดทุกเส้น: ทางแยกจะเชื่อมกันเนียน
    for (const [col, k] of LAYERS) for (const r of routes) { ribbon(o, r, k); o.fillStyle = col; o.fill(); }
    o.restore();
    // ชั้นบน: เงาในขอบให้ดูเป็นโพรงลึก แสงจากบนซ้าย และขอบเนื้อโค้งมน
    const [top, g] = sheet(); over = top;
    outline(g); g.save(); g.clip(); g.lineJoin = 'round';
    for (let i = 5; i > 0; i--) { g.lineWidth = rim * (1 + i * .9); g.strokeStyle = 'rgb(96 20 24 / .06)'; g.stroke(); }
    const q = g.createRadialGradient(-.5, -.7, .1, -.1, -.1, 1.7); q.addColorStop(0, 'rgb(255 255 255 / .26)'); q.addColorStop(.42, 'rgb(255 255 255 / 0)'); q.addColorStop(1, 'rgb(100 24 30 / .3)'); g.fillStyle = q; g.fillRect(-1.3, -1.3, 2.6, 2.6);
    g.restore();
    const tone = (a: string, b: string, e: string) => { const l = g.createLinearGradient(-.8, -1, .8, 1); l.addColorStop(0, a); l.addColorStop(.5, b); l.addColorStop(1, e); return l; };
    outline(g); g.lineJoin = 'round';
    if (scene.rim) scene.rim.forEach((col, i) => { g.lineWidth = rim * 1.5 * [1, .74, .24][i]; g.strokeStyle = col; g.stroke(); });
    else for (const [w, col] of [[1, tone('#c65f56', '#a83f3c', '#7c2529')], [.78, tone('#f2a296', '#d5746b', '#a8464a')], [.46, tone('#ffd0c4', '#eb9a8d', '#c4645f')], [.16, tone('#fff3ec', '#f9c3b6', '#dd8a80')]] as const) { g.lineWidth = rim * 1.5 * w; g.strokeStyle = col; g.stroke(); }
    tags(g, d, wide);
  }
  // ที่ว่างใกล้จุดเดิมที่สุดสำหรับป้ายกว้าง w สูง h (ห่างของอื่นอย่างน้อย 4px) หาไม่ได้ = ที่เดิม
  function free(x: number, y: number, w: number, h: number, busy: number[][]): [number, number] {
    let best: [number, number] = [x, y], far = Infinity;
    for (let dy = -160; dy <= 160; dy += 4) for (let dx = -200; dx <= 200; dx += 4) {
      const p = x + dx, q = y + dy, k = dx * dx + dy * dy;
      if (k >= far || (k && (p - w / 2 < 6 || p + w / 2 > W - 6 || q - h / 2 < 4 || q + h / 2 > H - 4))) continue;
      if (busy.every(([l, t, r, m]) => p + w / 2 + 4 <= l || p - w / 2 - 4 >= r || q + h / 2 + 4 <= t || q - h / 2 - 4 >= m)) { best = [p, q]; far = k; }
    }
    return best;
  }
  // ป้ายชื่อ: จุดชี้ เส้นโยง และคำบนพื้นขาว ขนาดตัวหนังสือคงที่ไม่ย่อตามภาพ
  function tags(g: CanvasRenderingContext2D, d: number, wide: boolean) {
    const size = wide ? 18 : 15, X = (x: number) => L.x + x * L.r, Y = (y: number) => L.y + y * L.r;
    g.setTransform(d, 0, 0, d, 0, 0); g.font = `600 ${size}px ${getComputedStyle(canvas).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round';
    const o = canvas.getBoundingClientRect(), busy = avoid.map((el) => el.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]);
    for (const [text, ax, ay, tx, ty] of TAGS[key] ?? []) {
      const w = g.measureText(text).width + size * 1.1, h = size * 1.75, a = X(ax), b = Y(ay);
      const [x, y] = free(Math.min(W - w / 2 - 6, Math.max(w / 2 + 6, X(tx))), Math.min(H - h / 2 - 4, Math.max(h / 2 + 4, Y(ty))), w, h, busy);
      busy.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
      const dotted = ax !== tx || ay !== ty; if (dotted) for (const [q, col] of [[4.5, '#fff'], [2, '#3a1d0c']] as const) { g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.lineWidth = q; g.strokeStyle = col; g.stroke(); }
      if (dotted) { g.beginPath(); g.arc(a, b, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(a, b, 3, 0, 7); g.fillStyle = '#3a1d0c'; g.fill(); }
      g.save(); g.shadowColor = 'rgb(80 40 20 / .3)'; g.shadowBlur = 8 * d; g.shadowOffsetY = 2 * d; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = '#fffdf8'; g.fill(); g.restore();
      g.fillStyle = '#3a1d0c'; g.fillText(text, x, y + size * .06);
    }
  }
  function ribbon(g: CanvasRenderingContext2D, R: Route, k: number, add = false) {
    if (!add) g.beginPath(); R.pts.forEach((p, i) => { const x = p.x + p.nx * p.r * k, y = p.y + p.ny * p.r * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    for (let i = N; i >= 0; i--) { const p = R.pts[i]; g.lineTo(p.x - p.nx * p.r * k, p.y - p.ny * p.r * k); } g.closePath();
  }

  function draw() {
    if (!W || !base || !over) return;
    c.clearRect(0, 0, W, H);
    if (spot && !scene.away) beam();
    c.drawImage(base, 0, 0, W, H);
    c.save(); c.translate(L.x, L.y); c.scale(L.r, L.r);
    outline(c); c.save(); c.clip(); blood(); scene.live?.(c, grow, clock, fatBall()); c.restore();
    c.restore();
    c.drawImage(over, 0, 0, W, H);
  }
  // ลำแสงโยงจากวงเล็กบนอวัยวะไปวงซูม (เส้นสัมผัสนอกของสองวง)
  function beam() {
    const p = spot!, r = L.r * .72, dx = L.x - p.x, dy = L.y - p.y, D = Math.hypot(dx, dy); if (D < r + SPOT) return;
    const a = Math.atan2(dy, dx), k = Math.acos((SPOT - r) / D), on = (o: XY, q: number, t: number) => [o.x + Math.cos(t) * q, o.y + Math.sin(t) * q] as const;
    c.beginPath(); c.moveTo(...on(p, SPOT, a + k)); c.lineTo(...on(L, r, a + k)); c.lineTo(...on(L, r, a - k)); c.lineTo(...on(p, SPOT, a - k)); c.closePath(); const q = c.createLinearGradient(p.x, p.y, L.x, L.y); q.addColorStop(0, 'rgb(255 255 255 / .75)'); q.addColorStop(1, 'rgb(255 255 255 / .12)'); c.fillStyle = q; c.fill();
    c.beginPath(); c.arc(p.x, p.y, SPOT, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = LINE; c.stroke();
  }

  function blood() {
    cells.forEach((q, i) => {
      const on = 1 - grow * (1 - (scene.keep?.(q.t, i) ?? 1)); if (on < .02) return;
      const R = routes[q.k], p = at(R, q.t), up = p.r - thick(R, q.t, -1, p.r), dn = p.r - thick(R, q.t, 1, p.r), r = Math.min(.08, p.r * .46, (up + dn) * .44);
      const lo = -up + r, hi = dn - r, off = lo + (hi - lo) * (q.u + 1) / 2;
      c.save(); c.translate(p.x + p.nx * off, p.y + p.ny * off); c.rotate(q.a); c.globalAlpha = on; c.drawImage(redCell(), -r, -r, r * 2, r * 2); c.restore();
    });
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
    grow = Math.min(1, grow + dt / GROW); clock += dt;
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
    reset(k: string, still = false) { load(k); grow = still ? 1 : 0; clock = 0; layout(); draw(); },
    // จุดบนเส้นเลือดของอวัยวะ (px ใน canvas นี้) ที่วงซูมโยงมา
    aim(p: XY | null) { spot = p; if (!raf) draw(); },
  };
}
