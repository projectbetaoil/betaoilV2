// วงซูม "ข้างในเส้นเลือดของอวัยวะนี้" ในหน้าอวัยวะ (wireframe 3.1a) canvas 2D ไม่ใช้ Three.js
// - วงเล็กบนเส้นเลือดของอวัยวะ 3D → เส้นโยง → วงซูมใหญ่ ให้เห็นว่าเป็นเส้นเดียวกัน (ลูกค้าขอ 25 ธ.ค. 2569 "ให้มันสื่อว่าเส้นเลือดในสมอง")
//   พื้นในวงซูม = ภาพขยายของผิวอวัยวะตรงนั้นจากฉาก 3D จริง
// - ในวง: เส้นเลือดผ่าครึ่ง เม็ดเลือดไหลผ่าน คราบค่อยๆ หนาขึ้นราว 6 วิ แล้วค้างไว้ ทางไหลแคบลงและไหลช้าลง
// - เม็ดเลือด/ไขมันใช้รูปชุดเดียวกับฉากเส้นเลือดหน้าแรก (particles.webp ดู bloodFlat.ts)
// - ท่อวาดเก็บไว้ครั้งเดียว วาดใหม่เฉพาะเม็ดเลือดกับคราบ ไม่เกิน 30 เฟรม/วิ · หยุดวาดเมื่อซ่อนหรือสลับแท็บ
// ⚠ อย.: เป็นความรู้ทั่วไปของแท็บ "อาการ" เท่านั้น ห้ามใช้คู่กับสินค้า และห้ามทำภาพ "ไขมันลดลง" จนกว่าจะได้เลข ฆอ.
import type { Look } from './organLook';

const ATLAS = '/images/design/flow/particles.webp';
const CELL = 128, FILL = 0.69, GROW = 6;
const SPOT = 13; // รัศมีวงเล็กบนอวัยวะ (px)
type Pt = { x: number; y: number; nx: number; ny: number };

export function createOrganVessel(canvas: HTMLCanvasElement, look: Look = 'real') {
  const c = canvas.getContext('2d')!;
  const img = new Image(); img.src = ATLAS; img.onload = () => { if (!raf) draw(); };
  const flat = look !== 'real', toon = look === 'toon', INK = '#33101a'; // การ์ตูน/เข้าใจง่าย = วาดเป็นภาพแบนชุดเดียวกับอวัยวะ
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const cells = Array.from({ length: flat ? 11 : 30 }, (_, i, n = flat ? 11 : 30) => ({ t: i / n + rnd(-.01, .01), u: rnd(-.8, .8), v: flat ? 1 : rnd(.8, 1.2), a: rnd(0, 6.3), w: rnd(-1, 1), tilt: rnd(0, 6.3), fat: !flat && i % 6 === 5 }));
  // เม็ดไขมันในคราบ: ตำแหน่งตามแนวท่อ (t) ฝั่งบน/ล่าง และความลึกจากผนัง
  const beads = Array.from({ length: 150 }, () => ({ t: rnd(.31, .69), side: Math.random() < .5 ? -1 : 1, d: Math.random(), s: rnd(.75, 1.25) })).sort((a, b) => b.d - a.d);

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
    if (flat) {
      if (toon) line(0, r * 2 + 7, INK);
      line(0, r * 2, toon ? '#ff8f94' : '#ef9a94'); if (toon) line(0, lum * 2 + 5, INK); line(0, lum * 2, toon ? '#b3142c' : '#fbe3df');
      return;
    }
    o.save(); o.shadowColor = 'rgb(90 40 10 / .35)'; o.shadowBlur = 16; o.shadowOffsetY = 8; line(0, r * 2, '#8f2320'); o.restore();
    // ผนังท่อ: ไล่จากขอบเข้มเข้าหาเนื้อสีสว่าง แล้วเป็นช่องเลือดสีเข้ม
    for (let i = 0; i <= 10; i++) { const k = i / 10; line(-r * .04 * k, r * 2 - k * (r - lum) * 1.9, `rgb(${148 + 84 * k} ${38 + 78 * k} ${36 + 66 * k})`); }
    for (let i = 0; i <= 14; i++) { const k = i / 14; line(0, lum * 2 * (1 - k * .85), `rgb(${74 + 92 * k} ${10 + 18 * k} ${14 + 18 * k})`); }
    line(-(r * .9), r * .07, 'rgb(255 225 210 / .6)');
  }

  function plaque(side: number) {
    if (grow < .02) return;
    c.beginPath();
    for (let i = 0; i <= 44; i++) { const t = .2 + .6 * i / 44, p = at(t); const x = p.x + p.nx * side * (lum + 1), y = p.y + p.ny * side * (lum + 1); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    for (let i = 44; i >= 0; i--) { const t = .2 + .6 * i / 44, p = at(t), h = lum - thick(t, side) * (flat ? 1 + .1 * Math.sin(i * 1.9) : 1); c.lineTo(p.x + p.nx * side * h, p.y + p.ny * side * h); }
    c.closePath(); c.fillStyle = flat ? '#ffc93c' : '#e8a93a'; c.fill(); if (toon) { c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(); }
  }

  function draw() {
    if (!W || !tube) return;
    c.clearRect(0, 0, W, H);
    if (spot) beam();
    c.save(); c.beginPath(); c.arc(L.x, L.y, L.r, 0, 7); c.clip();
    c.fillStyle = '#d99a86'; c.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    if (hasSkin) c.drawImage(skin, L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    c.drawImage(tube, 0, 0, W, H);
    if (flat || (img.complete && img.naturalWidth)) blood();
    c.restore();
    c.beginPath(); c.arc(L.x, L.y, L.r - 1.5, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke();
    c.beginPath(); c.arc(L.x, L.y, L.r + 1.5, 0, 7); c.lineWidth = 2; c.strokeStyle = toon ? INK : '#a3201d'; c.stroke();
    // เข้าใจง่าย: เลขกำกับ 2 = เส้นเลือดบนอวัยวะ 3 = ไขมันข้างใน (คำอ่านอยู่มุมซ้ายล่างของภาพ)
    if (look === 'easy') { if (organ) badge('1', organ.x, organ.y); if (spot) badge('2', spot.x - SPOT - 8, spot.y - SPOT - 4); badge('3', L.x - L.r * .72, L.y - L.r * .72); }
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
    c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C); c.lineTo(...E); c.closePath(); c.fillStyle = `rgb(255 255 255 / ${toon ? .18 : .34})`; c.fill();
    c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.moveTo(...E); c.lineTo(...C); c.lineWidth = 1.5; c.strokeStyle = 'rgb(163 32 29 / .75)'; c.stroke();
    c.beginPath(); c.arc(p.x, p.y, SPOT, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = '#a3201d'; c.stroke();
  }

  function blood() {
    for (const q of cells) {
      const p = at(q.t), up = lum - thick(q.t, -1), dn = lum - thick(q.t, 1), r = lum * (flat ? .3 : q.fat ? .2 : .27);
      const lo = -up + r, hi = dn - r, off = lo < hi ? lo + (hi - lo) * (q.u + 1) / 2 : (dn - up) / 2;
      if (flat) {
        // เม็ดเลือดแดงแบบวาด: วงรีบุ๋มกลาง
        c.save(); c.translate(p.x + p.nx * off, p.y + p.ny * off); c.rotate(q.a);
        c.beginPath(); c.ellipse(0, 0, r, r * .8, 0, 0, 7); c.fillStyle = toon ? '#ff5b62' : '#dd2a35'; c.fill(); if (toon) { c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke(); }
        c.beginPath(); c.ellipse(0, 0, r * .48, r * .36, 0, 0, 7); c.fillStyle = toon ? '#d62f42' : '#b3172a'; c.fill(); c.restore(); continue;
      }
      const face = q.fat ? 6 : Math.min(5, Math.floor(Math.acos(Math.abs(Math.cos(q.tilt))) / (Math.PI / 2) * 6)), s = 2 * r / FILL;
      c.save(); c.translate(p.x + p.nx * off, p.y + p.ny * off); c.rotate(q.a); c.drawImage(img, face * CELL, 0, CELL, CELL, -s / 2, -s / 2, s, s); c.restore();
    }
    plaque(-1); plaque(1); if (flat) return;
    for (const b of beads) {
      const h = thick(b.t, b.side), r = lum * .13 * b.s; if (h < r * 1.1) continue;
      const p = at(b.t), off = b.side * (lum - r * .6 - b.d * (h - r)), s = 2 * r / FILL;
      c.drawImage(img, 6 * CELL, 0, CELL, CELL, p.x + p.nx * off - s / 2, p.y + p.ny * off - s / 2, s, s);
    }
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (now - last < 32) return;
    const dt = Math.min(.06, (now - last) / 1000); last = now;
    grow = Math.min(1, grow + dt / GROW);
    for (const q of cells) { q.t += dt * .13 * q.v * (1 - .6 * grow); q.a += q.w * dt; q.tilt += dt * .7 * q.v; if (q.t > 1) { q.t -= 1; q.u = rnd(-.8, .8); } }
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
