// GSAP + ScrollTrigger ใช้ร่วมกันทุกฉาก (ดู skill gsap-scrolltrigger / gsap-performance)
// - โหลดแบบ dynamic import: ไม่ถ่วงการแสดงผลครั้งแรก (LCP) ไฟล์แยกออกมาเอง ~45 KB gzip
// - โหลดครั้งเดียว ฉากไหนเรียกก่อนก็ได้ ฉากอื่นใช้ตัวเดิม
// - ไม่ใช้ pin ของ ScrollTrigger: ฉากค้างจอด้วย CSS position: sticky (ไม่มี layout shift, ทำงานแม้ JS ยังโหลดไม่เสร็จ)
import { laid } from './lay-later';
type Gsap = typeof import('gsap').gsap;
type ST = typeof import('gsap/ScrollTrigger').ScrollTrigger;
let loading: Promise<{ gsap: Gsap; ScrollTrigger: ST }> | null = null;
let turn: Promise<unknown> = Promise.resolve();

export function loadGsap() {
  loading ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([g, s]) => {
    g.gsap.registerPlugin(s.ScrollTrigger);
    void laid.then(() => s.ScrollTrigger.refresh());      // จุดเริ่ม/จบของฉากวัดใหม่หลังหน้าจัดวางครบ
    return { gsap: g.gsap, ScrollTrigger: s.ScrollTrigger };
  });
  // หลายฉากเรียกพร้อมกันตอนเครื่องว่าง: ให้เริ่มทีละฉาก หน้าเว็บจึงไม่ค้างยาวครั้งเดียว
  const mine = Promise.all([loading, turn]).then(([g]) => new Promise<typeof g>((r) => setTimeout(() => r(g))));
  turn = mine.catch(() => {});
  return mine;
}

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** ใช้แบบภาพนิ่ง: ผู้ใช้ตั้งลดการเคลื่อนไหว หรือเครื่องอยู่ระดับ low (ดู src/lib/quality.ts) · ฉากเลื่อนยาวใช้ตัวนี้แทน reduceMotion */
export const calm = () => reduceMotion() || document.documentElement.dataset.q === 'low';
// จำความสูงหัวเว็บไว้ 1 วินาที: หลายฉากถามทุกเฟรมตอนเลื่อน การวัดแต่ละครั้งบังคับให้เบราว์เซอร์จัดวางหน้า
let hdrH = 0, hdrAt = -1e9;
addEventListener('resize', () => { hdrAt = -1e9; }, { passive: true });
export const headerH = () => {
  const now = performance.now();
  if (now - hdrAt > 1000) { hdrAt = now; hdrH = document.querySelector<HTMLElement>('header.site')?.offsetHeight ?? 0; }
  return hdrH;
};

/** ตั้ง --hdr (ความสูงหัวเว็บ) ให้ฉากที่ค้างจออยู่ใต้หัวเว็บพอดี */
export function syncHeaderVar() {
  // เขียนเฉพาะตอนค่าเปลี่ยน: ตั้งตัวแปรที่ <html> แต่ละครั้งเบราว์เซอร์คำนวณสไตล์ใหม่ทั้งหน้า
  const root = document.documentElement;
  const set = () => { const v = `${headerH()}px`; if (getComputedStyle(root).getPropertyValue('--hdr').trim() !== v) root.style.setProperty('--hdr', v); };
  set();
  addEventListener('resize', set, { passive: true });
}

/** โหลด GSAP เมื่อฉากใกล้เข้าจอ หรือเมื่อเครื่องว่าง แล้วแต่อย่างไหนมาก่อน */
export function whenNear(el: Element, run: () => void) {
  let done = false;
  const go = () => { if (!done) { done = true; io.disconnect(); run(); } };
  const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && go(), { rootMargin: '100% 0px' });
  io.observe(el);
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 2000 }) : setTimeout(go, 1200));
  void laid.then(() => (document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true })));
}
