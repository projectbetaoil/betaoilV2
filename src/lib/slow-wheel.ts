// เลื่อนด้วยลูกกลิ้งเมาส์/แทร็กแพดให้ช้าลงและนุ่มขึ้นทั้งเว็บ (ขอ 22 ธ.ค. 2569 "เลื่อนไวเกิน")
// อยากให้ช้าหรือเร็วกว่านี้ แก้ที่ SPEED ที่เดียว (1 = ความเร็วเดิมของเบราว์เซอร์)
// มือถือ: ไม่ยุ่งกับการปัดนิ้ว ปล่อยให้ลื่นตามเครื่อง ฉากค้างจอใช้ระยะเลื่อนที่ยาวขึ้นแทน (@media (pointer: coarse) ในแต่ละฉาก)
// ไม่แตะ: ซูม (Ctrl + ลูกกลิ้ง) · เลื่อนแนวนอน · แผนที่ · หน้าต่างย่อย/ตะกร้าที่เลื่อนในตัวเอง · ผู้ใช้ที่ตั้งลดการเคลื่อนไหว
const SPEED = 0.45; // เดิม 0.65 ลูกค้าบอกว่ายังเร็ว (22 ธ.ค. 2569)
const MAX_SCREENS = 1.5; // หมุนรัวแค่ไหนก็ไม่เกินกี่จอต่อวินาที
const EASE_MS = 120; // ยิ่งมากยิ่งไหลนุ่มและหยุดช้า

/** จุดที่ชี้อยู่เลื่อนในตัวเองได้ (เช่น ตะกร้า ช่องพิมพ์ยาว) ให้เบราว์เซอร์จัดการเอง */
function innerScroll(from: EventTarget | null, dy: number): boolean {
  for (let el = from instanceof Element ? from : null; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    const s = getComputedStyle(el);
    if (s.overflowY !== 'auto' && s.overflowY !== 'scroll') continue;
    if (s.overscrollBehaviorY !== 'auto') return true;
    if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
  }
  return false;
}

/** หน้าถูกล็อกไว้ (เปิดเมนู/ตะกร้า/หน้าต่างย่อย) */
const locked = () => [document.documentElement, document.body].some((el) => getComputedStyle(el).overflowY === 'hidden') || !!document.querySelector('dialog:modal');

export function initSlowWheel() {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const max = () => document.documentElement.scrollHeight - innerHeight;
  let raf = 0, last = 0, y = 0, goal = 0;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const step = (now: number) => {
    // หน้าถูกเลื่อนจากที่อื่นระหว่างทาง (เช่น รูปโหลดแล้วหน้ายาวขึ้น): ขยับเป้าหมายตาม ไม่ดึงกลับ
    const moved = scrollY - y;
    if (Math.abs(moved) > 2) { y += moved; goal += moved; }
    goal = Math.max(0, Math.min(max(), goal));
    const dt = Math.min(now - last, 64), cap = innerHeight * MAX_SCREENS * dt / 1000;
    y += Math.max(-cap, Math.min(cap, (goal - y) * (1 - Math.exp(-dt / EASE_MS))));
    last = now;
    const end = Math.abs(goal - y) < 0.5;
    if (end) y = goal;
    scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
    raf = end ? 0 : requestAnimationFrame(step);
  };
  addEventListener('wheel', (e) => {
    if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.metaKey || e.shiftKey || still.matches) return;
    if (!e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (max() <= 0 || locked() || innerScroll(e.target, e.deltaY)) return;
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 100 / 3 : e.deltaMode === 2 ? innerHeight : 1) * SPEED;
    if (!raf) { y = goal = scrollY; last = performance.now(); raf = requestAnimationFrame(step); }
    else if ((goal - y) * px < 0) goal = y; // กลับทิศ: ตอบสนองทันที
    const lead = innerHeight * 0.5; // หมุนรัวๆ ไม่สะสมระยะไว้จนหน้าไหลต่อเองนาน
    goal = Math.max(y - lead, Math.min(y + lead, goal + px));
  }, { passive: false });
  // กดปุ่ม ลิงก์ แถบเลื่อน หรือแตะจอ: หยุดทันที ไม่แย่งกัน
  for (const n of ['pointerdown', 'touchstart', 'keydown', 'click', 'pagehide']) addEventListener(n, stop, { capture: true, passive: true });
}
