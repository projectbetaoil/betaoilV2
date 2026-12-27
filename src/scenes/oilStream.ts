// สายน้ำมัน BetaOil สีทองที่ไหลผ่านช่องเลือด (ฉากเส้นเลือดหน้าแรก ขั้น 4–5) วาดบน canvas 2D ทับฉากเลือด
// เป็นริบบิ้นของเหลว: แนวกลางพลิ้วขึ้นลง และความหนาโป่ง-คอดเป็นคลื่นที่วิ่งไปตามทางไหล (เปลี่ยนรูปทรงตลอด ไม่ทื่อ ไม่ตรงเป็นเส้น)
// แรเงาแบบน้ำมัน: ตัวสีอำพัน ครึ่งล่างมีแสงทะลุสีเหลืองอ่อน แถบเงาสะท้อนด้านบน จุดแสงวาบไหลไปตามผิว และฟองอากาศเล็กๆ ข้างใน
// วาดแค่รูปหลายเหลี่ยมไม่กี่ชิ้นต่อเฟรม (ไม่คำนวณทีละพิกเซล) เบาพอสำหรับมือถือ · วาดเฉพาะตอนเปิดอยู่และฉากอยู่บนจอ
export function createOilStream(canvas: HTMLCanvasElement, opt: { still: boolean }) {
  const c = canvas.getContext('2d')!;
  let W = 0, H = 0, lumen = 40;
  const size = () => {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const d = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0);
    // ครึ่งความสูงช่องเลือดบนจอ (ตรงกับ bloodScene.ts: รูปเส้นเลือด 1672×941 ครอปแบบ cover ช่องกว้าง ~±15.5% ของความสูงรูป)
    lumen = 0.155 * Math.max(1, (W * 941 / 1672) / H) * H;
  };
  size();
  const ro = new ResizeObserver(() => { size(); if (!running) frame(performance.now()); });
  ro.observe(canvas);

  const t0 = performance.now();
  let on = false, running = false, raf = 0, head = 0, headFrom = 0, headAt = 0;
  const FILL_MS = 2600; // เวลาที่น้ำมันไหลเข้ามาจนเต็มจอ
  // ฟองอากาศ / จุดแสง: ตำแหน่งตั้งต้นสุ่มครั้งเดียว แล้วไหลไปตามเวลา
  const bubbles = Array.from({ length: 14 }, (_, i) => ({ u: Math.random(), v: Math.random() * 0.5 - 0.25, r: 0.05 + Math.random() * 0.07, s: 0.7 + Math.random() * 0.6, k: i }));
  const glints = Array.from({ length: 7 }, (_, i) => ({ u: i / 7 + Math.random() * 0.05, s: 0.85 + Math.random() * 0.3 }));

  const N = 72; // จุดตามแนวยาว
  const xs = new Float32Array(N + 1), cy = new Float32Array(N + 1), hw = new Float32Array(N + 1);
  const at = (x: number, t: number) => {
    const base = lumen * 0.4, amp = lumen * 0.17;
    // คลื่นวิ่งไปทางขวา (ทิศเลือดไหล) หลายความยาวคลื่น ซ้อนกันให้ไม่ซ้ำแบบ
    const w = base * (1 + 0.42 * Math.sin(x * 0.011 - t * 2.1) + 0.22 * Math.sin(x * 0.027 - t * 3.3 + 1.7) + 0.12 * Math.sin(x * 0.0047 + t * 0.6));
    const y = H / 2 + amp * Math.sin(x * 0.0062 - t * 1.25) + amp * 0.45 * Math.sin(x * 0.016 - t * 2.2 + 0.6) + amp * 0.2 * Math.sin(x * 0.041 - t * 4 + 2.1);
    return [y, w] as const;
  };
  const band = (top: (i: number) => number, bot: (i: number) => number, fill: string | CanvasGradient) => {
    c.beginPath();
    c.moveTo(xs[0], top(0));
    for (let i = 1; i <= N; i++) { const xm = (xs[i - 1] + xs[i]) / 2; c.quadraticCurveTo(xs[i - 1], top(i - 1), xm, (top(i - 1) + top(i)) / 2); }
    c.lineTo(xs[N], top(N)); c.lineTo(xs[N], bot(N));
    for (let i = N - 1; i >= 0; i--) { const xm = (xs[i + 1] + xs[i]) / 2; c.quadraticCurveTo(xs[i + 1], bot(i + 1), xm, (bot(i + 1) + bot(i)) / 2); }
    c.lineTo(xs[0], bot(0)); c.closePath();
    c.fillStyle = fill; c.fill();
  };
  const ease = (k: number) => 1 - Math.pow(1 - k, 3);
  const blurOk = 'filter' in c;

  function frame(ms: number) {
    c.clearRect(0, 0, W, H);
    if (!W || !H) return;
    const t = opt.still ? 2 : (ms - t0) / 1000;
    const k = opt.still ? 1 : Math.min(1, (ms - headAt) / FILL_MS);
    head = on ? headFrom + (W + 120 - headFrom) * ease(k) : head;
    if (head <= 0) return;
    const end = Math.min(W + 40, head);
    for (let i = 0; i <= N; i++) {
      const x = -30 + (end + 30) * (i / N);
      const [y, w] = at(x, t);
      // หัวน้ำมัน: ค่อยๆ เรียวมน ตรงปลายที่กำลังไหลเข้ามา
      const tip = head < W + 100 ? Math.sqrt(Math.max(0, Math.min(1, (head - x) / (lumen * 1.6)))) : 1;
      xs[i] = x; cy[i] = y; hw[i] = (w * tip) / 2;
    }
    // แสงเรืองรอบสายน้ำมัน → ตัวน้ำมัน → แสงทะลุครึ่งล่าง → แถบเงาสะท้อนด้านบน
    band((i) => cy[i] - hw[i] * 1.45, (i) => cy[i] + hw[i] * 1.45, 'rgba(255,190,50,.16)');
    const g = c.createLinearGradient(0, H / 2 - lumen * 0.45, 0, H / 2 + lumen * 0.45);
    g.addColorStop(0, 'rgba(176,96,0,.92)'); g.addColorStop(0.45, 'rgba(232,160,18,.9)'); g.addColorStop(1, 'rgba(150,80,0,.92)');
    band((i) => cy[i] - hw[i], (i) => cy[i] + hw[i], g);
    // ชั้นแสงข้างในเบลอขอบให้กลืนกัน (ไม่เป็นริ้วแข็งๆ) · เบราว์เซอร์ที่ไม่รองรับ filter ก็แค่ขอบคมขึ้น
    const soft = (px: number) => { if (blurOk) c.filter = px ? `blur(${px}px)` : 'none'; };
    const s1 = Math.max(1.5, lumen * 0.06);
    soft(s1);
    band((i) => cy[i] + hw[i] * 0.05, (i) => cy[i] + hw[i] * 0.8, 'rgba(255,214,90,.55)');
    band((i) => cy[i] - hw[i] * 0.85, (i) => cy[i] - hw[i] * 0.45, 'rgba(255,245,210,.45)');
    soft(s1 * 0.35);
    band((i) => cy[i] - hw[i] * 0.74, (i) => cy[i] - hw[i] * 0.6, 'rgba(255,255,255,.6)');
    soft(0);
    // จุดแสงวาบไหลไปตามผิวด้านบน (เร็วกว่าคลื่นเล็กน้อย ให้รู้สึกว่าของเหลวไหล)
    c.fillStyle = 'rgba(255,255,255,.9)';
    for (const q of glints) {
      const x = ((q.u * (W + 200) + t * 150 * q.s) % (W + 200)) - 100;
      if (x > end - lumen) continue;
      const [y, w] = at(x, t);
      soft(1); c.beginPath(); c.ellipse(x, y - w * 0.33, w * 0.5, Math.max(1.2, w * 0.05), 0, 0, 6.283); c.fill(); soft(0);
    }
    // ฟองอากาศเล็กๆ ข้างในน้ำมัน
    for (const b of bubbles) {
      const x = ((b.u * (W + 200) + t * 110 * b.s) % (W + 200)) - 100;
      if (x > end - lumen) continue;
      const [y, w] = at(x, t), r = Math.max(1.5, w * b.r), yy = y + w * b.v;
      c.beginPath(); c.arc(x, yy, r, 0, 6.283); c.fillStyle = 'rgba(255,240,180,.35)'; c.fill();
      c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,235,.55)'; c.stroke();
      c.beginPath(); c.arc(x - r * 0.35, yy - r * 0.35, r * 0.28, 0, 6.283); c.fillStyle = 'rgba(255,255,255,.85)'; c.fill();
    }
  }
  const loop = (ms: number) => { if (!running) return; frame(ms); raf = requestAnimationFrame(loop); };
  return {
    /** เปิด = น้ำมันไหลเข้ามาจากซ้าย (ถ้ายังไม่เต็ม) · ปิด = ล้างภาพ (ฝั่งหน้าเว็บจางออกด้วย CSS ก่อน) */
    set(v: boolean) {
      if (v === on) return;
      on = v;
      if (v) { headFrom = Math.max(0, Math.min(head, W)); headAt = performance.now(); }
      else setTimeout(() => { if (!on) { head = 0; if (!running) frame(performance.now()); } }, 600); // รอ CSS จางออกก่อน แล้วค่อยล้าง (เปิดใหม่ = ไหลเข้ามาใหม่)
      if (!running) frame(performance.now());
    },
    start() { if (opt.still || running) return; running = true; raf = requestAnimationFrame(loop); },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
}
