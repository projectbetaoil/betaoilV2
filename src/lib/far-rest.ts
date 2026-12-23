// หน้าแรกยาวหลายสิบจอ: ส่วนที่อยู่ไกลจอให้เบราว์เซอร์พักไว้ทั้งส่วน (ไม่คำนวณ ไม่วาด ไม่กินหน่วยความจำการ์ดจอ แอนิเมชันหยุดเอง)
// ใกล้เข้ามา 1.5 จอ (มือถือ 4 จอ เพราะปัดแรงๆ หน้าวิ่งได้หลายจอในเสี้ยววินาที) ค่อยคืนให้เหมือนเดิมทุกอย่าง ก่อนที่ผู้ใช้จะเลื่อนมาถึง · ความสูงตรึงไว้เท่าของจริง หน้าจึงไม่ขยับ
// ค้นหาคำในหน้า กดลิงก์ไปหัวข้อ และโปรแกรมอ่านหน้าจอยังใช้ได้ปกติ (content-visibility: auto) · เบราว์เซอร์รุ่นเก่าที่ไม่รู้จัก: ใช้ [data-offscreen] แบบเดิม
import { laying, near, onDone } from './lay-later';

export const canRest = () => CSS.supports('content-visibility', 'auto') && CSS.supports('contain-intrinsic-size', 'auto 1px');

export function farRest(els: HTMLElement[]) {
  const resting = new Set<HTMLElement>();
  const wake = (el: HTMLElement) => { if (resting.delete(el)) { el.style.contentVisibility = 'visible'; el.style.containIntrinsicSize = ''; } };
  const rest = (el: HTMLElement, height: number) => {
    const s = getComputedStyle(el);
    if (s.contentVisibility !== 'visible') return;      // ยังไม่ถึงคิวจัดวาง (lay-later.ts) เบราว์เซอร์ข้ามให้อยู่แล้ว
    const px = [s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth].reduce((n, v) => n + parseFloat(v), 0);
    el.style.containIntrinsicSize = `auto ${height - px}px`; el.style.contentVisibility = 'auto'; resting.add(el);
  };
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const el = e.target as HTMLElement;
      if (e.isIntersecting) { near.add(el); wake(el); } else { near.delete(el); if (el !== laying) rest(el, e.boundingClientRect.height); }
    }
  }, { rootMargin: matchMedia('(pointer: coarse)').matches ? '400% 0px' : '150% 0px' });
  onDone.push((el) => { if (!near.has(el) && els.includes(el)) rest(el, el.getBoundingClientRect().height); });
  void document.fonts.ready.then(() => els.forEach((el) => io.observe(el)));      // ฟอนต์มาครบก่อน ความสูงจึงเป็นค่าสุดท้าย

  // พ้นจอแล้วแต่ยังไม่ไกล: พักแอนิเมชันที่วนไม่รู้จบ (นอกจอการ์ดจอไม่รับไปทำ ตกเป็นงานของหน้าเว็บทุกเฟรม)
  const asleep = new Map<Element, Animation[]>();
  const loops = new IntersectionObserver((es) => {
    for (const { target: el, isIntersecting: on } of es) {
      if (on) { asleep.get(el)?.forEach((a) => a.playState === 'paused' && a.play()); asleep.delete(el); }
      else if (!asleep.has(el)) {
        const run = el.getAnimations?.({ subtree: true }).filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity) ?? [];
        run.forEach((a) => a.pause()); asleep.set(el, run);
      }
    }
  }, { rootMargin: '10% 0px' });
  els.forEach((el) => loops.observe(el));

  // หมุนจอหรือเปลี่ยนความกว้าง: ความสูงเปลี่ยน จึงแสดงทุกส่วนก่อน แล้วให้ตัวเฝ้าวัดใหม่
  let width = innerWidth, t = 0;
  addEventListener('resize', () => {
    if (innerWidth === width) return;
    width = innerWidth; io.disconnect(); [...resting].forEach(wake);
    clearTimeout(t); t = window.setTimeout(() => els.forEach((el) => io.observe(el)), 300);
  }, { passive: true });
}
