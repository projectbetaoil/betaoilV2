// หน้าแรกยาวมาก: ถ้าจัดวางทั้งหน้าพร้อมกัน หน้าเว็บจะค้างช่วงเปิด (มือถือช้าเห็นชัด)
// ตอนเปิดหน้า CSS ใน global.css ข้ามส่วนที่ยังไม่เห็น (html.lay) แล้วไฟล์นี้จัดวางทีละส่วนตอนเครื่องว่าง จบแล้วทุกอย่างเหมือนปกติ
const root = document.documentElement;
let finish = () => {};
/** หน้าจัดวางครบทุกส่วนแล้ว: ฉากที่ต้องวัดตำแหน่งบนหน้าให้รออันนี้ */
export const laid = new Promise<void>((r) => { finish = r; });

function end() {
  root.classList.remove('lay');
  document.querySelectorAll<HTMLElement>('main > [data-laid]').forEach((el) => { el.style.contentVisibility = ''; delete el.dataset.laid; });
  finish();
}
export function layLater() {
  if (!root.classList.contains('lay')) return finish();
  const todo = [...document.querySelectorAll<HTMLElement>('main > *')].filter((el) => getComputedStyle(el).contentVisibility === 'auto');
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(f, 30));
  const step = () => {
    if (!root.classList.contains('lay')) return;
    const el = todo.shift();
    if (!el) return end();
    el.dataset.laid = ''; el.style.contentVisibility = 'visible'; void el.offsetHeight;
    idle(step);
  };
  // กดลิงก์ไปหัวข้อในหน้า: ต้องรู้ความสูงจริงก่อนเลื่อน จึงจัดให้ครบทันที
  addEventListener('click', (e) => { if (root.classList.contains('lay') && (e.target as Element).closest?.('a[href*="#"]')) end(); }, { capture: true });
  document.readyState === 'complete' ? idle(step) : addEventListener('load', () => idle(step), { once: true });
}
