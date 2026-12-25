// เลื่อนด้วยลูกกลิ้งเมาส์/แทร็กแพดให้ช้าลงและนุ่มขึ้นทั้งเว็บ (ขอ 22 ธ.ค. 2569 "เลื่อนไวเกิน")
// อยากให้ช้าหรือเร็วกว่านี้ แก้ที่ SPEED ที่เดียว (1 = ความเร็วเดิมของเบราว์เซอร์)
// มือถือ: ไม่ยุ่งกับการปัดนิ้ว ปล่อยให้ลื่นตามเครื่อง ฉากค้างจอใช้ระยะเลื่อนที่ยาวขึ้นแทน (@media (pointer: coarse) ในแต่ละฉาก)
// ไม่แตะ: ซูม (Ctrl + ลูกกลิ้ง) · เลื่อนแนวนอน · แผนที่ · หน้าต่างย่อย/ตะกร้าที่เลื่อนในตัวเอง · ผู้ใช้ที่ตั้งลดการเคลื่อนไหว
const SPEED = 0.45; // เดิม 0.65 ลูกค้าบอกว่ายังเร็ว (22 ธ.ค. 2569)
const MAX_SCREENS = 1.5; // หมุนรัวแค่ไหนก็ไม่เกินกี่จอต่อวินาที
const EASE_MS = 60; // ยิ่งมากยิ่งไหลนุ่มและหยุดช้า (กรอง 2 ชั้น ชั้นละเท่านี้)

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
  let raf = 0, last = 0, y = 0, mid = 0, goal = 0, bottom = 0, over: EventTarget | null = null;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  // กรอง 2 ชั้น (goal → mid → y): ความเร็วค่อยๆ ขึ้นและลง ไม่พุ่งแล้วแผ่วทุกครั้งที่ลูกกลิ้งขยับหนึ่งจังหวะ (เดิมกรองชั้นเดียว รู้สึกกระตุก)
  const step = (now: number) => {
    // หน้าถูกเลื่อนจากที่อื่นระหว่างทาง (เช่น รูปโหลดแล้วหน้ายาวขึ้น): ขยับเป้าหมายตาม ไม่ดึงกลับ
    const moved = scrollY - y;
    if (Math.abs(moved) > 2) { y += moved; mid += moved; goal += moved; }
    // เฟรมแรกนับเป็น 1 เฟรมปกติ: เวลาของเฟรมเริ่มก่อนเหตุการณ์ลูกกลิ้ง ลบกันแล้วติดลบ หน้าเคยกระโดดผิดจังหวะตอนเริ่ม
    const dt = last ? Math.max(1, Math.min(now - last, 64)) : 1000 / 60, cap = innerHeight * MAX_SCREENS * dt / 1000, k = Math.exp(-dt / EASE_MS);
    // สูตรตรงของตัวกรอง 2 ชั้น: จอ 60 หรือ 144 เฟรมได้ความเร็วเท่ากัน
    const next = goal + (y - goal) * k + (mid - goal) * (dt / EASE_MS) * k;
    mid = goal + (mid - goal) * k;
    y += Math.max(-cap, Math.min(cap, next - y));
    last = now;
    const end = Math.abs(goal - y) < 0.5 && Math.abs(goal - mid) < 0.5;
    if (end) y = goal;
    scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
    raf = end ? 0 : requestAnimationFrame(step);
  };
  addEventListener('wheel', (e) => {
    if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.metaKey || e.shiftKey || still.matches) return;
    if (!e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    // หมุนต่อเนื่องบนจุดเดิม: ใช้ผลที่ถามไว้แล้ว ไม่วัดหน้าใหม่ทุกจังหวะ
    if (!raf || e.target !== over) {
      bottom = max();
      if (bottom <= 0 || innerScroll(e.target, e.deltaY)) return;
      over = e.target;
    }
    if (locked()) return stop();
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 100 / 3 : e.deltaMode === 2 ? innerHeight : 1) * SPEED;
    if (!raf) { y = mid = goal = scrollY; last = 0; raf = requestAnimationFrame(step); }
    else if ((goal - y) * px < 0) goal = mid = y; // กลับทิศ: ตอบสนองทันที
    const lead = innerHeight * 0.5; // หมุนรัวๆ ไม่สะสมระยะไว้จนหน้าไหลต่อเองนาน
    goal = Math.max(0, Math.min(bottom, Math.max(y - lead, Math.min(y + lead, goal + px))));
  }, { passive: false });
  // กดปุ่ม ลิงก์ แถบเลื่อน หรือแตะจอ: หยุดทันที ไม่แย่งกัน
  for (const n of ['pointerdown', 'touchstart', 'keydown', 'click', 'pagehide']) addEventListener(n, stop, { capture: true, passive: true });
}
