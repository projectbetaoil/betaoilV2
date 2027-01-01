// หน้าแรกยาวมาก: ถ้าจัดวางทั้งหน้าพร้อมกัน หน้าเว็บจะค้างช่วงเปิด (มือถือช้าเห็นชัด)
// ตอนเปิดหน้า CSS ใน global.css ข้ามส่วนที่ยังไม่เห็น (html.lay) แล้วไฟล์นี้จัดวางทีละส่วนตอนเครื่องว่าง จบแล้วทุกอย่างเหมือนปกติ
let settle = () => {};
const finish = () => { document.documentElement.classList.remove('hold'); settle(); };
/** หน้าจัดวางครบทุกส่วนแล้ว: ฉากที่ต้องวัดตำแหน่งบนหน้าให้รออันนี้ */
export const laid = new Promise<void>((r) => { settle = r; });

/** ส่วนที่กำลังทยอยเปิดอยู่ ความสูงยังไม่จริง */
export let laying: HTMLElement | null = null;
/** ส่วนที่อยู่ใกล้จอ (src/lib/far-rest.ts คอยเติม) และตัวรับข่าวเมื่อจัดวางเสร็จทีละส่วน */
export const near = new Set<Element>();
export const onDone: ((el: HTMLElement) => void)[] = [];

const BIG = 60;            // ส่วนที่มีชิ้นข้างในมากกว่านี้ แบ่งจัดวางเป็นก้อนย่อย ไม่ให้ก้อนเดียวทำหน้าค้าง
const size = (el: Element) => el.querySelectorAll('*').length;
/** แบ่งส่วนใหญ่เป็นก้อนย่อย (ภาพ svg แบ่งไม่ได้ นับเป็นก้อนเดียว) */
const chunks = (el: Element): HTMLElement[] =>
  [...el.children].flatMap((c) => (!(c instanceof HTMLElement) ? [] : size(c) > BIG && c.children.length ? chunks(c) : size(c) > 3 ? [c] : []));

export function layLater() {
  if (!document.documentElement.classList.contains('lay')) return finish();
  const skipped = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => getComputedStyle(el).contentVisibility !== 'visible');
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(f, 30));
  // ปล่อยค่า visible ค้างไว้ที่แต่ละส่วน ไม่ถอด html.lay ออก: ถอดแล้วเบราว์เซอร์ต้องคำนวณทั้งหน้าใหม่อีกรอบ
  // visibility: html.hold ซ่อนไว้ด้วย ไม่อย่างนั้นเบราว์เซอร์นับการเปิดแต่ละส่วนเป็นหน้าขยับ (CLS) จัดครบแล้วค่อยถอดออก
  const shown: HTMLElement[] = [];
  const show = (el: HTMLElement) => { el.style.contentVisibility = 'visible'; };
  const reveal = (el: HTMLElement) => { show(el); el.style.visibility = 'visible'; shown.push(el); };
  const end = () => { removeEventListener('scroll', onMove); finish(); shown.splice(0).forEach((el) => el.style.removeProperty('visibility')); };
  const open = (el: HTMLElement) => { el.style.removeProperty('content-visibility'); el.style.removeProperty('visibility'); };
  let scene: HTMLElement[] = [], todo: HTMLElement[] = [], found = false;
  // หาส่วนที่ยังข้ามอยู่ ตอนจะใช้จริง: การถามสไตล์ทำให้เบราว์เซอร์คำนวณทั้งหน้า จึงไม่ทำระหว่างเปิดหน้า
  const find = () => { if (!found) { found = true; scene = skipped('.opening #stage > *'); todo = skipped('main > *, .opening-info, footer.site'); } };      // scene = ข้อความช่วงหลังของฉากเปิดตัว
  let parts: HTMLElement[] = [];
  const done = () => { if (laying) onDone.forEach((f) => f(laying!)); laying = null; };
  const all = () => { find(); scene.splice(0).forEach(show); todo.splice(0).forEach(reveal); parts.splice(0).forEach(open); end(); };
  // กำลังเลื่อนอยู่: ไม่จัดวางส่วนที่ยังไกลแทรกกลางการเลื่อน (ส่วนที่เลื่อนไปถึงเบราว์เซอร์จัดให้เอง) หยุดเลื่อนเมื่อไรค่อยทำต่อ
  let moved = -1e9;
  const onMove = () => { moved = performance.now(); };
  addEventListener('scroll', onMove, { passive: true });
  const step = () => {
    if (performance.now() - moved < 250 && !(laying && near.has(laying))) { setTimeout(step, 120); return; }
    // ผู้ใช้เลื่อนมาใกล้ส่วนที่กำลังทยอยเปิดอยู่: เปิดให้ครบเลย ไม่ให้เห็นช่องว่าง
    if (laying && near.has(laying) && scrollY > 40) parts.splice(0).forEach(open);
    if (!parts.length) done();
    let el = parts.shift();
    if (el) { let n = size(el); open(el); while (parts.length && (n += size(parts[0])) < 20) open((el = parts.shift()!)); }      // ชิ้นเล็กเปิดพร้อมกันหลายชิ้น
    else if ((el = todo.shift())) {
      // ส่วนที่เลื่อนผ่านไปแล้วไม่แบ่งก้อน: ความสูงที่หดแล้วโตเหนือจอทำให้ฉากค้างจอที่กำลังดูอยู่กระโดดไปบทอื่น
      const passed = scrollY > 40 && el.getBoundingClientRect().bottom <= 0;
      laying = el; parts = size(el) > BIG && !passed && !(near.has(el) && scrollY > 40) ? chunks(el) : [];
      parts.forEach((p) => { p.style.contentVisibility = 'hidden'; p.style.visibility = 'hidden'; });
      reveal(el);
    } else return end();
    void el.offsetHeight;
    idle(step);
  };
  // เริ่มเลื่อนหรือแตะก่อนจัดครบ: ข้อความของฉากต้องพร้อมทันที
  for (const n of ['scroll', 'touchstart', 'pointerdown']) addEventListener(n, () => { find(); scene.splice(0).forEach(show); }, { once: true, passive: true });
  // กดลิงก์ไปหัวข้อในหน้า: ต้องรู้ความสูงจริงก่อนเลื่อน จึงจัดให้ครบทันที
  addEventListener('click', (e) => { if ((!found || todo.length || parts.length) && (e.target as Element).closest?.('a[href*="#"]')) all(); }, { capture: true });
  // เริ่มเมื่อฟอนต์มาครบ (วัดครั้งเดียวจบ) ไม่รอภาพ: เน็ตช้าช่วงนั้นเครื่องว่างอยู่ จัดเสร็จก่อนฉาก 3D เริ่มเตรียมการ์ดจอ
  // หน้าที่มีฉากเปิดตัวเล่นอยู่: รอเล่นจบ (หรือผู้ใช้เลื่อนลง) ฉากจึงไม่สะดุดเพราะงานของส่วนที่ยังไม่เห็น · 14 วิ = เผื่อฉากโหลดไม่สำเร็จ
  const played = new Promise<void>((ok) => {
    // เลิกฟังการเลื่อนทันทีที่ได้คำตอบ: อ่าน scrollY ทุกเฟรมไปตลอดหน้าเป็นงานเปล่า
    const r = () => { removeEventListener('scroll', down); ok(); }, down = () => { if (scrollY > 40) r(); };
    if (!document.querySelector('[data-opening]')) return r();
    addEventListener('opening:rest', () => r(), { once: true });
    addEventListener('scroll', down, { passive: true });
    setTimeout(r, 14e3);
  });
  // ข้อความของฉากต้องพร้อมก่อนเรื่องเดินไปถึง จึงเปิดก่อนทีละชิ้น ส่วนใต้จอรอฉากเล่นจบ
  const texts = () => { find(); const el = scene.shift(); if (el) { show(el); void el.offsetHeight; idle(texts); } else void played.then(() => idle(step)); };
  const go = () => idle(texts);
  if (document.readyState === 'complete') go();
  else {
    let once = false; const first = () => { if (!once) { once = true; go(); } };
    addEventListener('load', first, { once: true });
    addEventListener('DOMContentLoaded', () => void document.fonts?.ready.then(first), { once: true });
  }
}
