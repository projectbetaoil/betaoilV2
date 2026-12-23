/** iPhone ซูมทั้งหน้าด้วยสองนิ้วได้แม้ตั้ง touch-action ไว้: กันท่านี้เฉพาะในส่วนที่ global.css ตั้ง --pinch: off (ฉากเปิด ส่วน 3D ปุ่ม เมนู)
 *  หน้าถูกซูมอยู่แล้วไม่กัน และเปิดท่าซูมคืนทุกส่วน (<html class="zoomed">) ไม่อย่างนั้นลูกค้าย่อกลับไม่ได้ */
export function guardPinch() {
  const vv = window.visualViewport, root = document.documentElement;
  const zoomed = () => (vv?.scale ?? 1) > 1.02;
  vv?.addEventListener('resize', () => root.classList.toggle('zoomed', zoomed()));
  document.addEventListener('gesturestart', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (el && !zoomed() && getComputedStyle(el).getPropertyValue('--pinch').trim() === 'off') e.preventDefault();
  }, { passive: false });
}
