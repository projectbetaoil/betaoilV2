/** รอจนผู้ใช้หยุดเลื่อน `ms` แล้วรอเครื่องว่าง (ไม่เกิน `max`) ค่อยทำงานหนัก เช่น สร้างฉาก 3D หรือแผนที่ */
export const scrollIdle = (ms = 250, max = 1500) => new Promise<void>((done) => {
  let t = 0, last = performance.now();
  const ric = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: max }) : setTimeout(f, 50));
  // เครื่องที่กำลังหน่วง ตัวจับเวลาอาจดังก่อนได้รับข่าวว่ายังเลื่อนอยู่: รออีก 2 เฟรมแล้วเช็กซ้ำก่อนเริ่ม
  const check = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (performance.now() - last < ms) { arm(); return; }
    removeEventListener('scroll', move); ric(done);
  }));
  const arm = () => { clearTimeout(t); t = window.setTimeout(check, ms); };
  const move = () => { last = performance.now(); arm(); };
  addEventListener('scroll', move, { passive: true });
  arm();
});
