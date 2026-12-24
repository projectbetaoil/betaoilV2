// เปิดแชต: จุดเดียวที่ทุกปุ่มแชตบนเว็บเรียกใช้ (ปุ่มลอย, การ์ดทักทาย, ปุ่มแถบซื้อ, ช่องพิมพ์ถามใต้ FAQ)
// ค่าตั้งอยู่ที่ src/data/site.ts → chat (Base.astro ฝังเป็น JSON ไว้ใน #chat-cfg)
// - mode 'web': โหลดหน้าแชตของเว็บ (chat-panel.ts) ครั้งแรกที่กด แล้วเปิดในหน้าเดิม · โหลดไม่ได้ = ไป LINE แทน
// - mode 'widget': โหลดสคริปต์วิดเจ็ตครั้งแรกที่กด แล้วเรียก chat.openFn(คำถาม) + ยิงอีเวนต์ 'betaoil:chat-open'
// - mode 'line': เปิด LINE ของร้าน ถ้ามีคำถามจะใส่ไว้ในช่องข้อความให้ (ลูกค้ากดส่งเอง)
// ⚠ ห้ามส่งข้อความที่ลูกค้าพิมพ์เข้าระบบวัดผล (อาจเป็นข้อมูลสุขภาพ) ส่งแค่ตำแหน่งปุ่ม
import { track } from '@/lib/track';

interface Cfg { mode: 'web' | 'widget' | 'line'; media: boolean; src: string | null; attrs: Record<string, string>; load: 'click' | 'interaction'; openFn: string | null; lineId: string; lineUrl: string }

let cfg: Cfg | null = null;
let state: 'idle' | 'loading' | 'ready' = 'idle';
let pending: string | null = null;

function readCfg(): Cfg | null {
  if (cfg) return cfg;
  const el = document.getElementById('chat-cfg');
  if (!el) return null;
  try { cfg = JSON.parse(el.textContent || 'null'); } catch { cfg = null; }
  return cfg;
}

// 'BetaChat.open' → window.BetaChat.open (เรียกโดยให้ this เป็น BetaChat)
function callOpen(path: string, q: string) {
  const parts = path.split('.');
  let owner = window as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- โค้ดฝังของเจ้าอื่น ไม่มีชนิดให้
  for (const p of parts.slice(0, -1)) owner = owner?.[p];
  const fn = owner?.[parts[parts.length - 1]];
  if (typeof fn === 'function') { fn.call(owner, q); return true; }
  return false;
}

function hand(q: string) {
  window.dispatchEvent(new CustomEvent('betaoil:chat-open', { detail: { question: q } }));
  const c = cfg!;
  if (c.openFn && callOpen(c.openFn, q)) return;
  // วิดเจ็ตไม่มีฟังก์ชันเปิด: ใช้ปุ่มของวิดเจ็ตเอง ปุ่มของเราหลบไป
  if (!c.openFn) document.documentElement.classList.add('chat-widget-own');
}

/** โหลดสคริปต์วิดเจ็ตล่วงหน้า (ไม่เปิดหน้าต่าง) */
export function preloadChat() {
  const c = readCfg();
  if (c?.mode === 'web') { void import('@/lib/chat-panel').catch(() => {}); return; }
  if (c?.mode !== 'widget' || state !== 'idle' || !c.src) return;
  state = 'loading';
  const s = document.createElement('script');
  s.src = c.src; s.async = true;
  Object.entries(c.attrs || {}).forEach(([k, v]) => s.setAttribute(k, v));
  s.onload = () => {
    state = 'ready';
    if (pending != null) { const q = pending; pending = null; hand(q); }
  };
  s.onerror = () => { state = 'idle'; if (pending != null) { pending = null; location.href = c.lineUrl; } }; // โหลดไม่ได้: ไป LINE แทน
  document.body.append(s);
}

/** เปิดแชต (q = คำถามแรก ถ้ามี) location = ชื่อจุดที่กด ใช้ในระบบวัดผล */
export function openChat(q = '', where = 'chat_button') {
  const c = readCfg();
  if (!c) return;
  q = q.trim().slice(0, 300);
  document.dispatchEvent(new CustomEvent('chat:opened'));
  if (c.mode === 'line') {
    track('click_line', { location: where });
    // LINE: oaMessage เปิดห้องแชตของร้านพร้อมข้อความ (ต้องมี @ ในไอดี) ไม่มีคำถาม = เปิดหน้าเพิ่มเพื่อนตามปกติ
    const href = q && c.lineId.startsWith('@')
      ? `https://line.me/R/oaMessage/${encodeURIComponent(c.lineId)}/?${encodeURIComponent(q)}`
      : c.lineUrl;
    const w = window.open(href, '_blank');
    if (w) w.opener = null; else location.href = href;
    return;
  }
  track('chat_open', { location: where });
  if (c.mode === 'web') {
    import('@/lib/chat-panel').then((m) => m.openPanel(q, c.media)).catch(() => { location.href = c.lineUrl; });
    return;
  }
  if (state === 'ready') { hand(q); return; }
  pending = q;
  preloadChat();
}

let wired = false;
/** ต่อปุ่มทุกปุ่มที่มี [data-chat-open] (data-q = คำถามสำเร็จรูป, data-where = ชื่อจุด) และฟอร์ม [data-chat-ask] */
export function initChat() {
  if (wired) return; wired = true;
  const c = readCfg();
  if (!c) return;
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-chat-open]');
    if (!b) return;
    e.preventDefault();
    openChat(b.dataset.q || '', b.dataset.where || 'chat_button');
  });
  document.addEventListener('submit', (e) => {
    const f = (e.target as Element).closest<HTMLFormElement>('[data-chat-ask]');
    if (!f) return;
    e.preventDefault();
    const inp = f.querySelector<HTMLInputElement>('input');
    if (!inp?.value.trim()) { inp?.focus(); return; }
    openChat(inp.value, f.dataset.where || 'ask_box');
    inp.value = '';
  });
  // ชี้/แตะปุ่มแชต: เริ่มโหลดหน้าแชตทันที กดแล้วเปิดไม่ต้องรอ
  if (c.mode === 'web') document.addEventListener('pointerover', (e) => { if ((e.target as Element).closest?.('[data-chat-open], [data-chat-ask]')) preloadChat(); }, { passive: true });
  if (c.mode === 'widget' && c.load === 'interaction') {
    const later = () => ('requestIdleCallback' in window ? requestIdleCallback(preloadChat, { timeout: 4000 }) : setTimeout(preloadChat, 2000));
    ['scroll', 'pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, later, { once: true, passive: true }));
  }
}
