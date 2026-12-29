// เปิดแชต: จุดเดียวที่ทุกปุ่มแชตบนเว็บเรียกใช้ (ปุ่มลอย, การ์ดทักทาย, ปุ่มแถบซื้อ, ช่องพิมพ์ถามใต้ FAQ)
// ค่าตั้งอยู่ที่ src/data/site.ts → chat (Base.astro ฝังเป็น JSON ไว้ใน #chat-cfg)
// - mode 'web': โหลดหน้าแชตของเว็บ (chat-panel.ts) ครั้งแรกที่กด แล้วเปิดในหน้าเดิม · โหลดไม่ได้ = โหลดหน้าใหม่แล้วเปิดแชตต่อให้ (ห้ามพาไป LINE เอง ขอ 28 ธ.ค. 2569)
// - mode 'widget': โหลดสคริปต์วิดเจ็ตครั้งแรกที่กด แล้วเรียก chat.openFn(คำถาม) + ยิงอีเวนต์ 'betaoil:chat-open'
// - mode 'line': เปิด LINE ของร้าน ถ้ามีคำถามจะใส่ไว้ในช่องข้อความให้ (ลูกค้ากดส่งเอง)
// ⚠ ห้ามส่งข้อความที่ลูกค้าพิมพ์เข้าระบบวัดผล (อาจเป็นข้อมูลสุขภาพ) ส่งแค่ตำแหน่งปุ่ม
import { track } from '@/lib/track';
import { tx } from '@/i18n/client';
import type { Brain } from '@/lib/chat-nuch';

interface Cfg { mode: 'web' | 'widget' | 'line'; brain: Brain; media: boolean; src: string | null; attrs: Record<string, string>; load: 'click' | 'interaction'; openFn: string | null; lineId: string; lineUrl: string }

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

// ---------- หน้าแชตของเว็บ (mode 'web') ----------
// ทุกครั้งที่เว็บขึ้นเวอร์ชันใหม่ ชื่อไฟล์แชตเปลี่ยนและไฟล์เก่าหายไป คนที่เปิดหน้าค้างไว้จึงโหลดแชตไม่ได้
let panel: Promise<typeof import('@/lib/chat-panel')> | null = null;
const loadPanel = () => (panel ??= import('@/lib/chat-panel').catch((e) => { panel = null; throw e; }));

const RESUME = 'betaoil-chat-resume';
/** โหลดหน้านี้ใหม่ (ได้ไฟล์เวอร์ชันล่าสุด) แล้วเปิดแชตพร้อมคำถามเดิม */
function reloadToChat(q: string) {
  try { sessionStorage.setItem(RESUME, JSON.stringify({ q, at: Date.now() })); } catch { /* โหมดส่วนตัว: โหลดใหม่แล้วกดอีกครั้ง */ }
  location.reload();
}
/** คำถามที่ค้างจากก่อนโหลดหน้าใหม่ (null = ไม่มี) ใช้ได้ครั้งเดียว */
function takeResume(): string | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(RESUME) || 'null');
    sessionStorage.removeItem(RESUME);
    return v && Date.now() - v.at < 60_000 ? String(v.q ?? '') : null;
  } catch { return null; }
}

/** เปิดแชตไม่ได้จริงๆ: บอกในหน้าเดิม ให้ลูกค้าเลือกเองว่าจะลองใหม่ */
function notice(q: string) {
  document.querySelector('.chat-fail')?.remove();
  const box = document.createElement('div');
  box.className = 'chat-fail';
  box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;z-index:40;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));max-width:420px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 12px 12px 18px;border-radius:16px;background:#1d1d1d;color:#fff;font-size:18px;line-height:1.4;box-shadow:0 8px 28px rgb(0 0 0 / .3)';
  const msg = document.createElement('span');
  msg.textContent = tx('เปิดแชตไม่ได้ในตอนนี้', 'The chat could not open.');
  const again = document.createElement('button');
  again.type = 'button';
  again.textContent = tx('ลองใหม่', 'Try again');
  again.style.cssText = 'flex:none;min-height:48px;padding:0 18px;border:0;border-radius:12px;background:#fff;color:#1d1d1d;font:inherit;font-weight:700;cursor:pointer';
  again.addEventListener('click', () => { box.remove(); void openWeb(q, false, true); });
  box.append(msg, again);
  document.body.append(box);
  setTimeout(() => box.remove(), 12_000);
}

// กรอกฟอร์มค้างอยู่ (เช่นที่อยู่จัดส่ง): โหลดหน้าใหม่เองไม่ได้ ข้อมูลที่กรอกจะหาย
const formInUse = () => [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('main input:not([type=radio]):not([type=checkbox]):not([type=hidden]), main textarea')].some((i) => i.value !== i.defaultValue);
const online = () => fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok, () => false);

/** resumed = เพิ่งโหลดหน้าใหม่มาแล้ว ไม่โหลดซ้ำวนไป · asked = ลูกค้ากดลองใหม่เอง โหลดหน้าใหม่ได้แม้กรอกฟอร์มค้าง */
async function openWeb(q: string, resumed = false, asked = false) {
  let m;
  try { m = await loadPanel(); } catch {
    if (!resumed && (asked || !formInUse()) && await online()) reloadToChat(q); else notice(q);
    return;
  }
  try { await m.openPanel(q, cfg!); } catch (e) { console.error(e); notice(q); }
}

/** โหลดสคริปต์วิดเจ็ตล่วงหน้า (ไม่เปิดหน้าต่าง) */
export function preloadChat() {
  const c = readCfg();
  if (c?.mode === 'web') { loadPanel().catch(() => {}); return; }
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
    void openWeb(q);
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
  if (c.mode === 'web') {
    const q = takeResume();
    if (q != null) void openWeb(q, true);
    // หน้านิ่งแล้วค่อยโหลดแชตเก็บไว้ (ราว 20 KB): เปิดหน้าค้างไว้จนเว็บขึ้นเวอร์ชันใหม่ก็ยังกดแชตได้ และไม่แย่งเน็ตตอนเปิดหน้า
    const idle = () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(preloadChat, { timeout: 5000 }) : preloadChat()), 4000);
    if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
  }
  if (c.mode === 'web') document.addEventListener('pointerover', (e) => { if ((e.target as Element).closest?.('[data-chat-open], [data-chat-ask]')) preloadChat(); }, { passive: true });
  if (c.mode === 'widget' && c.load === 'interaction') {
    const later = () => ('requestIdleCallback' in window ? requestIdleCallback(preloadChat, { timeout: 4000 }) : setTimeout(preloadChat, 2000));
    ['scroll', 'pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, later, { once: true, passive: true }));
  }
}
