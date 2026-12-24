// ข้อความจากหน้าแชต → ข้อความในกลุ่ม Lark (ฟังก์ชันล้วน ทดสอบได้โดยไม่ต่อเน็ต)
export type ChatEvent = { id: string; q: string; a: string; page: string; handoff: boolean };

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** ตรวจของที่หน้าเว็บส่งมา · ผิดรูปแบบ = null */
export function parseEvent(v: unknown): ChatEvent | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id, 8), q = str(o.q, 300), page = str(o.page, 120);
  if (!/^[A-Z0-9]{4,8}$/.test(id) || !q) return null;
  return { id, q, a: str(o.a, 600), page: /^\/[\w\-/%.]*$/.test(page) ? page : '/', handoff: o.handoff === true };
}

/** ข้อความลูกค้าต้องสั่งอะไรในกลุ่มไม่ได้ (เช่น <at user_id="all">) และเบอร์/อีเมล/เลขยาวถูกปิดไว้
 *  เพราะกลุ่มมีคนอ่านหลายคน (หลักเดียวกับแจ้งเตือนออเดอร์ที่ไม่มีเบอร์โทร) */
export const clean = (s: string) => s
  .replace(/</g, '‹').replace(/>/g, '›')
  .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[อีเมล]')
  .replace(/[+]?[\d๐-๙](?:[ .\-()]*[\d๐-๙]){8,}/g, '[เลขที่ปิดไว้]');

export const larkText = (e: ChatEvent, site: string) => [
  `${e.handoff ? '⚠️ น้องนุชตอบไม่ได้' : '💬 แชตหน้าเว็บ'} · ลูกค้า #${e.id}`,
  `ถาม: ${clean(e.q)}`,
  e.a && `น้องนุช: ${clean(e.a)}`,
  `หน้า: ${site}${e.page}`,
].filter(Boolean).join('\n');
