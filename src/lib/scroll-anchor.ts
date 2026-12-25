// จำ "ตำแหน่งที่กำลังอ่าน" เป็นหัวข้อ + สัดส่วนที่เลื่อนผ่านหัวข้อนั้น (ไม่ใช่แค่จำนวนพิกเซล)
// รูป/ฉากที่โหลดช้าทำให้ความสูงหน้าเปลี่ยน ถ้าจำแค่ scrollY จะเพี้ยน · ใช้ร่วมกันระหว่างสลับภาษา (lang-scroll) กับกลับ/รีเฟรช (scroll-memory)
export type Anchor = { n: number; i: number; f: number; o?: number; p: number; y: number }; // f = สัดส่วนในหัวข้อ, o = ระยะพิกเซลจากหัวข้อ

const marks = () => [...document.querySelectorAll<HTMLElement>('main section, main h2, main h3, main .wrap')];
// หัวข้อที่ซ่อนอยู่ (display: none เช่น แบบคอมที่ไม่แสดงบนมือถือ) วัดตำแหน่งได้ 0 เสมอ ถ้าเอามาใช้ หน้าจะเด้งไปบนสุดตอนกดกลับ
// ยังนับลำดับรวมไว้ เพื่อให้ลำดับที่จำไว้ตรงกันทุกครั้ง แต่ไม่ใช้เป็นจุดอ้างอิง
const shown = (el: HTMLElement) => el.getClientRects().length > 0;
const headH = () => document.querySelector('header.site')?.getBoundingClientRect().height ?? 0;

export function capture(): Anchor {
  const line = headH() + 1;
  const els = marks();
  // หาจากท้ายหน้าขึ้นมา และข้ามทั้งส่วนที่ยังอยู่ใต้จอ: การวัดของข้างในส่วนที่พักไว้ (content-visibility) ทำให้เบราว์เซอร์จัดวางส่วนนั้นใหม่ หน้าค้างแวบหนึ่งทุกครั้งที่หยุดเลื่อน
  const below = [...document.querySelectorAll<HTMLElement>('main > *')].filter((el) => el.getBoundingClientRect().top > line);
  let i = els.length - 1;
  for (; i >= 0; i--) {
    const el = els[i];
    if (!below.some((b) => b.contains(el)) && el.getBoundingClientRect().top <= line && shown(el)) break;
  }
  const r = els[i]?.getBoundingClientRect();
  const max = document.documentElement.scrollHeight - innerHeight;
  return { n: els.length, i, f: r && r.height ? (line - r.top) / r.height : 0, o: r ? line - r.top : 0, p: max > 0 ? scrollY / max : 0, y: scrollY };
}

/** ตำแหน่ง scrollY ที่ทำให้หัวข้อเดิมอยู่ที่เดิมใต้หัวเว็บ (หน้าเปลี่ยนโครงไปแล้ว: ใช้สัดส่วนของทั้งหน้าแทน)
 *  px: หน้าเดียวกัน (กลับ/รีเฟรช) ใช้ระยะพิกเซลจากหัวข้อ ตรงกว่า · ต่างภาษา ความยาวข้อความต่างกัน ใช้สัดส่วน */
export function anchorY(s: Anchor, px = false): number {
  const els = marks();
  const el = s.i >= 0 && els.length === s.n ? els[s.i] : null;
  if (el && shown(el)) { const r = el.getBoundingClientRect(); return Math.max(0, scrollY + r.top + (px && s.o != null ? s.o : s.f * r.height) - headH() - 1); }
  return Math.max(0, s.p * (document.documentElement.scrollHeight - innerHeight));
}

export const jump = (y: number) => scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
