// วงซูม "ข้างในเส้นเลือดของอวัยวะนี้" ในหน้าอวัยวะ (wireframe 3.1a) canvas 2D ไม่ใช้ Three.js
// - วงเล็กบนเส้นเลือดของอวัยวะ 3D → เส้นโยง → วงซูมใหญ่ ให้เห็นว่าเป็นเส้นเดียวกัน (ลูกค้าขอ 25 ธ.ค. 2569 "ให้มันสื่อว่าเส้นเลือดในสมอง")
//   พื้นในวงซูม = ภาพขยายของผิวอวัยวะตรงนั้นจากฉาก 3D จริง
// - ในวง: เส้นเลือดผ่าครึ่ง เม็ดเลือดไหลผ่าน คราบค่อยๆ หนาขึ้นราว 6 วิ แล้วค้างไว้ ทางไหลแคบลงและไหลช้าลง
// - วาดเป็นภาพแบนสีเรียบ ชุดเดียวกับอวัยวะแบบเข้าใจง่าย (organLook.ts) มีเลข 1 2 3 กำกับ
// - ท่อวาดเก็บไว้ครั้งเดียว วาดใหม่เฉพาะเม็ดเลือดกับคราบ ไม่เกิน 30 เฟรม/วิ · หยุดวาดเมื่อซ่อนหรือสลับแท็บ
// ⚠ อย.: เป็นความรู้ทั่วไปของแท็บ "อาการ" เท่านั้น ห้ามใช้คู่กับสินค้า และห้ามทำภาพ "ไขมันลดลง" จนกว่าจะได้เลข ฆอ.
const GROW = 6, CELLS = 11;
const SPOT = 13; // รัศมีวงเล็กบนอวัยวะ (px)
type Pt = { x: number; y: number; nx: number; ny: number };

export function createOrganVessel(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const cells = Array.from({ length: CELLS }, (_, i) => ({ t: i / CELLS + rnd(-.01, .01), u: rnd(-.8, .8), a: rnd(0, 6.3), w: rnd(-1, 1) }));

  let W = 0, H = 0, lum = 0, L = { x: 0, y: 0, r: 0 }, spot: { x: number; y: number } | null = null, organ: { x: number; y: number } | null = null, pts: Pt[] = [], tube: HTMLCanvasElement | null = null, grow = 0, raf = 0, last = 0, playing = false;
  // ภาพขยายผิวอวัยวะ เก็บเล็กๆ แล้วยืด ภาพจะนุ่มเหมือนฉากหลังหลุดโฟกัส
  const skin = document.createElement('canvas'); skin.width = skin.height = 40; const sk = skin.getContext('2d')!; let hasSkin = false;
  const N = 90;
  const at = (t: number): Pt => { const f = Math.min(N, Math.max(0, t * N)), i = Math.min(N - 1, Math.floor(f)), k = f - i, a = pts[i], b = pts[i + 1]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, nx: a.nx, ny: a.ny }; };
  const profile = (t: number, side: number) => { const m = side < 0 ? .47 : .54; return Math.exp(-(((t - m) / .1) ** 2)); };
  const thick = (t: number, side: number) => lum * .68 * profile(t, side) * grow;

  function layout() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const d = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0);
    const R = Math.min(W * .235, H * .3, 190); L = { x: W - R - 12, y: H - R - 8, r: R }; canvas.parentElement?.style.setProperty('--lens', `${Math.round(R * 2 + 24)}px`);
    const r = R * .5; lum = r * .72;
    const P = [[L.x - R * 1.25, L.y + R * .5], [L.x - R * .35, L.y + R * .42], [L.x + R * .35, L.y - R * .42], [L.x + R * 1.25, L.y - R * .5]];
    pts = Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N, q = 1 - t, b = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t], g = [-3 * q * q, 3 * q * q - 6 * q * t, 6 * q * t - 3 * t * t, 3 * t * t];
      const x = b.reduce((s, k, j) => s + k * P[j][0], 0), y = b.reduce((s, k, j) => s + k * P[j][1], 0);
      const dx = g.reduce((s, k, j) => s + k * P[j][0], 0), dy = g.reduce((s, k, j) => s + k * P[j][1], 0), l = Math.hypot(dx, dy) || 1;
      return { x, y, nx: -dy / l, ny: dx / l };
    });
    tube = document.createElement('canvas'); tube.width = canvas.width; tube.height = canvas.height;
    const o = tube.getContext('2d')!; o.setTransform(d, 0, 0, d, 0, 0);
    const line = (off: number, w: number, col: string) => { o.beginPath(); pts.forEach((p, i) => { const x = p.x + p.nx * off, y = p.y + p.ny * off; if (i) o.lineTo(x, y); else o.moveTo(x, y); }); o.lineWidth = w; o.strokeStyle = col; o.stroke(); };
    line(0, r * 2, '#ef9a94'); line(0, lum * 2, '#fbe3df');
  }

  function plaque(side: number) {
    if (grow < .02) return;
    c.beginPath();
    for (let i = 0; i <= 44; i++) { const t = .2 + .6 * i / 44, p = at(t); const x = p.x + p.nx * side * (lum + 1), y = p.y + p.ny * side * (lum + 1); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    for (let i = 44; i >= 0; i--) { const t = .2 + .6 * i / 44, p = at(t), h = lum - thick(t, side) * (1 + .1 * Math.sin(i * 1.9)); c.lineTo(p.x + p.nx * side * h, p.y + p.ny * side * h); }
    c.closePath(); c.fillStyle = '#ffc93c'; c.fill();
  }

  function draw() {
    if (!W || !tube) return;
    c.clearRect(0, 0, W, H);
    if (spot) beam();
    c.save(); c.beginPath(); c.arc(L.x, L.y, L.r, 0, 7); c.clip();
    c.fillStyle = '#d99a86'; c.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    if (hasSkin) c.drawImage(skin, L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    c.drawImage(tube, 0, 0, W, H);
    blood();
    c.restore();
    c.beginPath(); c.arc(L.x, L.y, L.r - 1.5, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke();
    c.beginPath(); c.arc(L.x, L.y, L.r + 1.5, 0, 7); c.lineWidth = 2; c.strokeStyle = '#a3201d'; c.stroke();
    // เลขกำกับ 1 = อวัยวะ 2 = เส้นเลือดบนอวัยวะ 3 = ไขมันข้างใน (คำอ่านอยู่มุมซ้ายล่างของภาพ)
    if (organ) badge('1', organ.x, organ.y);
    if (spot) badge('2', spot.x - SPOT - 8, spot.y - SPOT - 4);
    badge('3', L.x - L.r * .72, L.y - L.r * .72);
  }
  function badge(n: string, x: number, y: number) {
    c.beginPath(); c.arc(x, y, 14, 0, 7); c.fillStyle = '#3a1d0c'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.stroke();
    c.fillStyle = '#fff'; c.font = '700 17px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, x, y + 1);
  }

  // ลำแสงโยงจากวงเล็กบนอวัยวะไปวงซูม (เส้นสัมผัสนอกของสองวง)
  function beam() {
    const p = spot!, dx = L.x - p.x, dy = L.y - p.y, D = Math.hypot(dx, dy); if (D < L.r + SPOT) return;
    const a = Math.atan2(dy, dx), k = Math.acos((SPOT - L.r) / D), on = (o: { x: number; y: number }, r: number, t: number) => [o.x + Math.cos(t) * r, o.y + Math.sin(t) * r] as const;
    const A = on(p, SPOT, a + k), B = on(L, L.r, a + k), C = on(L, L.r, a - k), E = on(p, SPOT, a - k);
    c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C); c.lineTo(...E); c.closePath(); c.fillStyle = 'rgb(255 255 255 / .34)'; c.fill();
    c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.moveTo(...E); c.lineTo(...C); c.lineWidth = 1.5; c.strokeStyle = 'rgb(163 32 29 / .75)'; c.stroke();
    c.beginPath(); c.arc(p.x, p.y, SPOT, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = '#a3201d'; c.stroke();
  }

  function blood() {
    for (const q of cells) {
      const p = at(q.t), up = lum - thick(q.t, -1), dn = lum - thick(q.t, 1), r = lum * .3;
      const lo = -up + r, hi = dn - r, off = lo < hi ? lo + (hi - lo) * (q.u + 1) / 2 : (dn - up) / 2;
      // เม็ดเลือดแดงแบบวาด: วงรีบุ๋มกลาง
      c.save(); c.translate(p.x + p.nx * off, p.y + p.ny * off); c.rotate(q.a);
      c.beginPath(); c.ellipse(0, 0, r, r * .8, 0, 0, 7); c.fillStyle = '#dd2a35'; c.fill();
      c.beginPath(); c.ellipse(0, 0, r * .48, r * .36, 0, 0, 7); c.fillStyle = '#b3172a'; c.fill(); c.restore();
    }
    plaque(-1); plaque(1);
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (now - last < 32) return;
    const dt = Math.min(.06, (now - last) / 1000); last = now;
    grow = Math.min(1, grow + dt / GROW);
    for (const q of cells) { q.t += dt * .13 * (1 - .6 * grow); q.a += q.w * dt; if (q.t > 1) { q.t -= 1; q.u = rnd(-.8, .8); } }
    draw();
  }
  const run = () => { const on = playing && !document.hidden; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } };
  document.addEventListener('visibilitychange', run);
  new ResizeObserver(() => { layout(); draw(); }).observe(canvas);
  return {
    play() { playing = true; run(); },
    pause() { playing = false; run(); },
    // เริ่มใหม่จากเส้นเลือดโล่ง (เปิดจุดใหม่) · still = ภาพนิ่งที่คราบเต็มแล้ว (ลดการเคลื่อนไหว)
    reset(still = false) { grow = still ? 1 : 0; layout(); draw(); },
    // จุดบนเส้นเลือดของอวัยวะ (px ใน canvas นี้) + ภาพฉาก 3D กับตำแหน่งจุดในภาพนั้น (px ของภาพ) เรียกทันทีหลังวาดฉาก
    aim(p: { x: number; y: number } | null, from?: HTMLCanvasElement, sx = 0, sy = 0, half = 0, name: { x: number; y: number } | null = null) {
      spot = p; organ = name; hasSkin = false;
      if (p && from) { sk.fillStyle = '#d99a86'; sk.fillRect(0, 0, 40, 40); sk.drawImage(from, sx - half, sy - half, half * 2, half * 2, 0, 0, 40, 40); hasSkin = true; }
      if (!raf) draw();
    },
  };
}
