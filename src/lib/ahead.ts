// หน้าแรก: โหลดภาพของส่วนถัดๆ ไปไว้ก่อนเลื่อนถึง ทีละไม่กี่ภาพ เรียงตามลำดับบนหน้า
// - loading="lazy" ของเบราว์เซอร์เริ่มโหลดเมื่อเหลือราว 1-3 จอ บนเน็ตมือถือไม่ทันคนปัดเร็ว จึงเห็นภาพเบลอหรือพื้นว่าง
// - เริ่มเมื่อวิดีโอฉากเปิดมาครบ (opening:buffered) เล่นจบ (opening:rest) หรือผู้ใช้เลื่อนลงแล้ว ไม่แย่งเน็ตกับฉากเปิด
// - ล่วงหน้าแค่ AHEAD ส่วนจากที่ดูอยู่ คนที่เปิดมาดูแป๊บเดียวไม่เสียเน็ตทั้งหน้า · เปิดประหยัดเน็ต: ไม่ทำเลย
// - ภาพของส่วนไหนสั่งครบแล้ว ส่งข่าว 'bo:ahead' ให้ส่วนนั้น ไปโหลดไฟล์อื่นของตัวเองต่อ (แผนที่รีวิว ฉากวิธีทาน วงล้อ)
const AHEAD = 4, LANES = 3;

/** ฟังข่าวว่าถึงคิวโหลดไฟล์ของส่วนนี้แล้ว (มาไม่เกินหนึ่งครั้ง และอาจไม่มาเลย จึงต้องมีตัวเฝ้าระยะเดิมไว้ด้วย) */
export const onAhead = (el: Element, fn: () => void) => el.addEventListener('bo:ahead', fn, { once: true });

export function loadAhead() {
  const c = navigator.connection;
  if (c?.saveData || !('IntersectionObserver' in window)) return;
  const parts = [...document.querySelectorAll<HTMLElement>('main > :not(.hero, .seam, script, style)')];
  const todo = parts.map((el) => [...el.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')].filter((i) => !i.closest('dialog, [hidden], details:not([open])')));
  const told = new Set<number>();
  let at = 0, busy = 0, on = false;

  // ภาพที่ CSS ซ่อนไว้ (เช่น แบบสำหรับคอม) ไม่ต้องโหลด
  const hidden = (img: Element, root: Element) => {
    for (let e: Element | null = img; e && e !== root; e = e.parentElement) if (getComputedStyle(e).display === 'none') return true;
    return false;
  };
  const next = (): HTMLImageElement | null => {
    for (let k = at; k < Math.min(parts.length, at + AHEAD + 1); k++) {
      for (let img; (img = todo[k]!.shift());) if (!img.complete && !hidden(img, parts[k]!)) return img;
      if (!told.has(k)) { told.add(k); parts[k]!.dispatchEvent(new Event('bo:ahead')); }
    }
    return null;
  };
  const pump = () => {
    while (on && busy < LANES) {
      const img = next(); if (!img) return;
      busy++;
      let over = false;
      const done = () => { if (over) return; over = true; clearTimeout(t); busy--; pump(); };
      const t = setTimeout(done, 8000);      // ภาพเดียวช้าผิดปกติ ไม่ให้ทั้งคิวรอ
      img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true });
      img.fetchPriority = 'low';             // ภาพที่อยู่บนจอเบราว์เซอร์ให้มาก่อนเสมอ
      img.loading = 'eager';
    }
  };
  // ส่วนล่างสุดที่เห็นอยู่ = จุดเริ่มนับของคิว
  const seen = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) at = parts.indexOf(e.target as HTMLElement);
    pump();
  });
  const start = () => {
    if (on) return; on = true;
    removeEventListener('scroll', moved);
    parts.forEach((el) => seen.observe(el));
    pump();
  };
  const moved = () => { if (scrollY > 40) start(); };
  addEventListener('scroll', moved, { passive: true });
  if (!document.querySelector('[data-opening]')) start();
  for (const n of ['opening:buffered', 'opening:rest']) addEventListener(n, start, { once: true });
}
