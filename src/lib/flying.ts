// ปัดแรงจนหน้าวิ่งเกินราว 2.5 จอต่อวินาที: ของที่ปกติค่อยๆ เข้าฉากต้องขึ้นทันที ไม่อย่างนั้นเห็นเป็นช่องว่าง
let y = 0, t = 0, v = 0;
addEventListener('scroll', () => {
  const now = performance.now(), dt = now - t;
  if (dt < 48) return;      // อ่านตำแหน่งทุกเฟรมบังคับให้มือถือช้าจัดวางหน้าใหม่ วัดราว 20 ครั้งต่อวินาทีพอ
  v = dt > 200 ? 0 : Math.abs(scrollY - y) / dt; y = scrollY; t = now;
}, { passive: true });
export const flying = () => performance.now() - t < 200 && v > innerHeight * 0.0025;

/** แสดงชิ้นที่กำลังจะเข้าจอทันที (ใส่ `cls` และ .rv-now ที่ตัดเวลาเข้าฉาก) เฉพาะตอนปัดแรง */
export function showAhead(els: Iterable<Element>, cls: string) {
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting && flying()) { e.target.classList.add('rv-now', cls); io.unobserve(e.target); }
  }, { rootMargin: '200% 0px', threshold: [0, 0.15, 0.5, 1] });
  for (const el of els) io.observe(el);
}
