// ตัวช่วยสร้าง element ของหน้าแชต (chat-panel.ts, chat-cards.ts)
import { icon, type IconName } from '@/lib/icons';

/** สร้าง element: ข้อความใส่ผ่าน textContent เสมอ (คำที่ลูกค้าหรือ AI พิมพ์จะไม่กลายเป็น HTML) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string | null | undefined | false)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = String(v); else if (k === 'text') e.textContent = String(v); else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kids.filter((x): x is Node | string => !!x));
  return e;
}
export const svg = (name: IconName, size = 20, stroke = 2) => { const s = h('span', { class: 'cp-i', 'aria-hidden': 'true' }); s.innerHTML = icon(name, size, stroke); return s; };
