// หน้าแชตของเว็บ: โหลดหลังหน้าเปิดเสร็จและนิ่งแล้ว หรือตอนกดปุ่มแชต (src/lib/chat.ts) จึงไม่ทำให้หน้าแรกช้าลง
// - หน้าตาแบบแอปแชตที่คนใช้อยู่ทุกวัน (LINE, Messenger): หัวมีรูปและชื่อ ฟองข้อความซ้ายขวา แถวพิมพ์แถวเดียว ของที่ใช้นานๆ ครั้งอยู่ในเมนู
// - มือถือ (กว้าง < 720px หรือจอแนวนอนเตี้ย): เต็มจอ ขยับตามแป้นพิมพ์ · ลูกศรซ้ายบนหรือปุ่มย้อนกลับบน Android กลับไปหน้าเดิม
// - แท็บเล็ต/คอม: หน้าต่างลอยมุมขวาล่าง ยังเลื่อนและกดหน้าเว็บข้างหลังได้
// - ผู้สูงอายุ: ตัวอักษร 18px ขึ้นไปในข้อความ ปุ่มแตะ 48px เมนูมีคำกำกับทุกข้อ คำตอบสั้นกับปุ่มไม่เกิน 1 ปุ่ม
// - คำตอบมาจาก src/lib/chat-answers.ts · ประวัติแชตเก็บใน sessionStorage ของแท็บนี้ ปิดแท็บแล้วหาย
import '@/styles/chat-panel.css';
import { icon, type IconName } from '@/lib/icons';
import { answer, pageProduct, productOf, type Action, type Reply } from '@/lib/chat-answers';
import { createMedia, deliver, preview, type Media } from '@/lib/chat-media';
import { notifyTeam } from '@/lib/chat-notify';
import { siteFor } from '@/i18n/data';
import { lineUrl } from '@/lib/line';
import { isEn, tx } from '@/i18n/client';

type Turn = { q: string; slug: string };
const KEY = 'betaoil-chat-v1';
const lang = isEn() ? 'en' : 'th';
const { chat, brand } = siteFor(lang);
// ลูกค้าต้องรู้ก่อนพิมพ์ว่าใครอ่านได้ (ตรงกับ /privacy/ หัวข้อแชต)
const NOTE = chat.notify
  ? tx('ทีมงานเห็นข้อความในแชตนี้ ไม่ต้องพิมพ์เบอร์โทรหรือข้อมูลส่วนตัว', 'Our team can see messages in this chat. Please leave out phone numbers and personal details.')
  : tx('ข้อความอยู่ในเครื่องของคุณ ไม่ถูกส่งไปที่ร้าน', 'Your messages stay on this device and are not sent to the store.');

// คำถามลัดใต้คำทักทาย: q คือคำถามที่ส่งจริง
const TOPICS: { label: string; q: string }[] = [
  { label: tx('ราคาและชุด', 'Prices and sets'), q: tx('ราคาแต่ละชุดเท่าไร', 'How much is each set?') },
  { label: tx('วิธีทาน', 'How to take it'), q: tx('ทานวันละเท่าไร', 'How many a day?') },
  { label: tx('เช็กของแท้', 'Is it genuine?'), q: tx('เช็กของแท้ยังไง', 'How do I spot a fake?') },
  { label: tx('ติดตามของ', 'Track order'), q: tx('ติดตามคำสั่งซื้อ', 'Track my order') },
];

/** สร้าง element: ข้อความใส่ผ่าน textContent เสมอ (คำที่ลูกค้าพิมพ์จะไม่กลายเป็น HTML) */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string | null | undefined | false)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = String(v); else if (k === 'text') e.textContent = String(v); else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kids.filter((x): x is Node | string => !!x));
  return e;
}
const svg = (name: IconName, size = 20, stroke = 2) => { const s = h('span', { class: 'cp-i', 'aria-hidden': 'true' }); s.innerHTML = icon(name, size, stroke); return s; };


// ---------- ชิ้นส่วนในคำตอบ ----------
function actionEl(a: Action): HTMLElement | null {
  if (a.kind === 'line') return h('a', { class: 'cp-line', href: lineUrl(a.q), target: '_blank', rel: 'noopener', 'data-track-line': 'chat_answer' }, svg('message-circle', 20), tx('ถามทีมงานทาง LINE', 'Ask our team on LINE'));
  if (a.kind === 'call') return h('a', { class: 'cp-call', href: `tel:${a.tel}` }, svg('phone', 20), a.label);
  if (a.href === location.pathname) return null; // อยู่หน้านั้นแล้ว
  return h('a', { class: 'cp-link', href: a.href, ...(a.external ? { target: '_blank', rel: 'noopener' } : {}) }, a.label);
}

// รูปผู้ช่วย: ตราหยดน้ำมันจากโลโก้ BetaOil (public/brand/logo.svg) · ห้ามใช้รูปคน: ผู้ตอบเป็นระบบอัตโนมัติ
const face = (cls = '') => {
  const s = h('span', { class: `cp-face ${cls}`, 'aria-hidden': 'true' });
  s.innerHTML = '<svg viewBox="6 8 32 32"><circle cx="22" cy="24" r="16" fill="#f2b705"/><path d="M22 12c-6 8-9 12-9 16a9 9 0 0 0 18 0c0-4-3-8-9-16z" fill="#3b1d4a"/></svg>';
  return s;
};
const fromBot = (...kids: Parameters<HTMLElement['append']>) => { const d = h('div', { class: 'cp-bot' }, face()); d.append(...kids); return d; };
const replyEl = (r: Reply) => fromBot(h('div', { class: 'cp-say' }, ...r.text.map((x) => h('p', { text: x })), r.action && actionEl(r.action)));

// ---------- หน้าต่าง ----------
const full = matchMedia('(max-width: 719px), (max-height: 559px)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
let ui: ReturnType<typeof build> | null = null;
let turns: Turn[] = [];
let slug = pageProduct();
let opener: HTMLElement | null = null;
let busy = 0;

const load = (): Turn[] => {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x?.q === 'string' && typeof x?.slug === 'string').slice(-30) : [];
  } catch { return []; }
};
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(turns.slice(-30))); } catch { /* โหมดส่วนตัว: คุยได้ แต่ไม่จำข้ามหน้า */ } };

/** ปุ่มกับเมนูที่กางออก: กดซ้ำ กดที่อื่น หรือ Esc แล้วหุบ */
function menu(btn: HTMLButtonElement, list: HTMLElement) {
  const set = (on: boolean) => { list.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
  set(false);
  btn.addEventListener('click', () => set(list.hidden === true));
  return { btn, list, set };
}

function build(withMedia: boolean) {
  const title = h('h2', { id: 'cp-h', tabindex: -1, text: chat.name });
  const reset = h('button', { type: 'button', 'data-reset': true }, svg('refresh-cw', 22), tx('เริ่มแชตใหม่', 'Start over'));
  const log = h('div', { class: 'cp-log', role: 'log', 'aria-live': 'polite', 'aria-label': tx('ข้อความแชต', 'Chat messages'), tabindex: 0 });
  const input = h('textarea', { id: 'cp-in', rows: 1, maxlength: 300, enterkeyhint: 'send', autocomplete: 'off', placeholder: tx('พิมพ์ข้อความ', 'Type a message'), 'aria-label': tx('พิมพ์ข้อความ', 'Type a message') });
  const send = h('button', { type: 'submit', class: 'cp-send', disabled: true, 'aria-label': tx('ส่ง', 'Send') }, svg('send-horizontal', 24));
  const media = withMedia ? createMedia({ change: () => size(), send: (m) => void sendMedia([m], '') }) : null;
  const form = h('form', { class: 'cp-form' }, media?.plus, input, media?.mic, send);
  const moreBtn = h('button', { type: 'button', class: 'cp-ib', 'aria-label': tx('เมนู', 'Menu') }, svg('ellipsis-vertical', 24));
  const more = menu(moreBtn, h('div', { class: 'cp-menu cp-menu-top' },
    h('a', { href: brand.line.url, target: '_blank', rel: 'noopener', 'data-track-line': 'chat_menu' }, svg('message-circle', 22), tx('คุยกับทีมงานทาง LINE', 'Talk to our team on LINE')), reset));
  const add = media && menu(media.plus, media.menu);
  const dlg = h('dialog', { class: 'chat-panel', 'aria-labelledby': 'cp-h' },
    h('header', { class: 'cp-head' },
      h('button', { type: 'button', class: 'cp-ib cp-back', 'data-close': true, 'aria-label': tx('ปิดแชต', 'Close chat') }, svg('chevron-left', 28)),
      face('cp-face-l'),
      h('div', { class: 'cp-who' }, title, h('p', {}, h('span', { class: 'cp-on' }, tx('ออนไลน์', 'Online')), ' ', h('span', { text: chat.status }))),
      moreBtn,
      h('button', { type: 'button', class: 'cp-ib cp-x', 'data-close': true, 'aria-label': tx('ปิดแชต', 'Close chat') }, svg('x', 24))),
    more.list,
    log,
    h('footer', { class: 'cp-foot' }, media?.note, media?.tray, media?.rec, form, add?.list));
  // iPhone ที่ต่ำกว่า iOS 15.4 ไม่รู้จัก <dialog>: เปิดปิดด้วยแอตทริบิวต์ open แทน (หน้าตาเหมือนกัน)
  if (typeof dlg.showModal !== 'function') {
    dlg.setAttribute('role', 'dialog');
    Object.defineProperty(dlg, 'open', { get: () => dlg.hasAttribute('open') });
    dlg.show = dlg.showModal = () => dlg.setAttribute('open', '');
    dlg.close = () => dlg.removeAttribute('open');
  }
  document.body.append(dlg);
  const fold = (keep?: Element | null) => { let was = false; for (const m of [more, add]) if (m && !m.list.hidden && !(keep && m.btn.contains(keep))) { m.set(false); was = true; } return was; };

  dlg.addEventListener('click', (e) => {
    const el = e.target as Element;
    fold(el);
    if (el.closest('[data-close]')) return close();
    if (el.closest('[data-reset]')) { turns = []; save(); slug = pageProduct(); clearTimeout(busy); busy = 0; draw(); title.focus({ preventScroll: true }); return; }
    const ask = el.closest<HTMLElement>('[data-ask]');
    if (ask) say(ask.dataset.ask!);
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (!fold()) close(); }); // Esc / ปุ่มย้อนกลับบน Android
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.matches(':modal')) { e.stopPropagation(); if (!fold()) close(); } });

  // ช่องว่าง: ปุ่มไมค์ · มีข้อความหรือของแนบ: ปุ่มส่ง (ที่เดียวกัน แบบแอปแชต)
  function size() {
    const has = !!input.value.trim() || !!media?.count();
    send.disabled = !has;
    if (media) { form.hidden = media.recording(); media.mic.hidden = has || !media.canRecord; send.hidden = !has && media.canRecord; }
    input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight + 2, 132)}px`;
  }
  input.addEventListener('input', size);
  size();
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q && !media?.count()) return;
    const items = media?.take() ?? [];
    input.value = ''; size();
    if (items.length) void sendMedia(items, q); else say(q);
  });
  return { dlg, title, reset, log, input, media, fold };
}

function welcome() {
  const p = productOf(pageProduct());
  return [
    h('p', { class: 'cp-note', text: NOTE }),
    fromBot(h('div', { class: 'cp-say' }, h('p', { text: isEn() ? 'Hello, I am Nong Nuch. What would you like to know?' : `สวัสดีค่ะ น้องนุชค่ะ อยากรู้เรื่องไหนของ ${p.shortName} ถามได้เลยค่ะ` }))),
    h('div', { class: 'cp-topics' }, ...TOPICS.map((x) => h('button', { type: 'button', 'data-ask': x.q, text: x.label }))),
  ];
}

function draw() {
  const { log, reset } = ui!;
  reset.hidden = !turns.length;
  log.replaceChildren(...(turns.length ? turns.flatMap((x) => [h('p', { class: 'cp-me', text: x.q }), replyEl(answer(x.q, x.slug, lang))]) : welcome()));
  toLast();
}
/** เลื่อนให้คำถามล่าสุดอยู่บนสุด: คำตอบยาวแค่ไหนก็อ่านจากต้นได้เลย */
function toLast(smooth = false) {
  const { log } = ui!;
  const me = [...log.querySelectorAll<HTMLElement>('.cp-me')].pop();
  log.scrollTo({ top: me ? me.offsetTop - 12 : 0, behavior: smooth && !still.matches ? 'smooth' : 'instant' as ScrollBehavior });
}

/** ส่งรูป/เสียง/ไฟล์: บอกว่าส่งแล้วเฉพาะเมื่อส่งถึงจริง · ของไม่ถูกจำข้ามหน้า */
async function sendMedia(items: Media[], text: string) {
  const { log } = ui!;
  if (busy) { clearTimeout(busy); busy = 0; draw(); }
  log.querySelector('.cp-topics')?.remove();
  const state = h('p', { class: 'cp-state', text: tx('กำลังส่ง', 'Sending') });
  log.append(h('div', { class: 'cp-me cp-sent' }, ...items.map((m) => preview(m)), text ? h('p', { text }) : null), state);
  toLast(true);
  const ok = await deliver(items, text).then(() => true, () => false);
  state.replaceWith(replyEl(ok ? { text: [tx('ส่งให้ทีมงานแล้วค่ะ', 'Sent to our team.')], slug } : { text: [tx('ส่งไม่สำเร็จค่ะ ส่งทาง LINE แทนได้นะคะ', 'This could not be sent. You can send it on LINE instead.')], action: { kind: 'line' }, slug }));
  toLast(true);
}

function say(raw: string) {
  const q = raw.trim().slice(0, 300);
  if (!q || !ui) return;
  if (busy) { clearTimeout(busy); busy = 0; draw(); } // ถามซ้อนระหว่างกำลังตอบ: แสดงคำตอบเดิมทันที
  const r = answer(q, slug, lang);
  ui.log.querySelector('.cp-topics')?.remove();
  turns.push({ q, slug }); save();
  if (chat.notify) notifyTeam(q, r);
  slug = r.slug;
  ui.reset.hidden = false;
  // กดปุ่มหัวข้อที่กำลังจะหายไป: ย้ายโฟกัสไปที่กล่องข้อความ คนใช้แป้นพิมพ์จะไม่หลุดออกจากแชต
  if (document.activeElement !== ui.input) ui.log.focus({ preventScroll: true });
  const wait = fromBot(h('div', { class: 'cp-wait' }, h('i'), h('i'), h('i'), h('span', { class: 'cp-sr', text: tx('กำลังตอบ', 'Replying') })));
  ui.log.append(h('p', { class: 'cp-me', text: q }), wait);
  toLast(true);
  busy = window.setTimeout(() => {
    busy = 0;
    wait.replaceWith(replyEl(r));
    toLast(true);
  }, still.matches ? 0 : 450);
}

// ---------- ขนาดและตำแหน่ง ----------
/** มือถือ: เต็มพื้นที่เหนือแป้นพิมพ์ · จอใหญ่: ลอยเหนือแถบซื้อถ้ามี */
let hadKbd = false;
function place() {
  if (!ui?.dlg.open) return;
  const s = ui.dlg.style, vv = visualViewport;
  if (full.matches) {
    const kbd = !!vv && innerHeight - vv.height > 140;
    s.setProperty('--cp-t', kbd ? `${vv!.offsetTop}px` : '0px');
    if (kbd) s.setProperty('--cp-h', `${vv!.height}px`); else s.removeProperty('--cp-h'); // ไม่มีแป้นพิมพ์: เต็มจอตาม CSS (100dvh)
    if (ui.dlg.classList.toggle('kbd', kbd) !== hadKbd) { hadKbd = kbd; toLast(); } // แป้นพิมพ์เปิด/ปิด: คำตอบล่าสุดยังอยู่ในจอ
  } else {
    const bar = [...document.querySelectorAll<HTMLElement>('.buybar, .ph-bar')].map((b) => ({ r: b.getBoundingClientRect(), v: getComputedStyle(b) })).find((b) => b.v.display !== 'none' && b.v.visibility !== 'hidden' && b.r.height > 0 && b.r.top < innerHeight - 20);
    s.removeProperty('--cp-h');
    s.setProperty('--cp-b', `${bar ? Math.round(innerHeight - bar.r.top) + 12 : 24}px`);
    ui.dlg.classList.remove('kbd');
  }
}
const show = () => {
  const { dlg } = ui!;
  if (full.matches) dlg.showModal(); else dlg.show();
  root.classList.add('chat-open');
  root.classList.toggle('chat-full', full.matches);
  place();
};
full.addEventListener('change', () => { if (ui?.dlg.open) { ui.dlg.close(); show(); } }); // หมุนจอ/ย่อหน้าต่าง
visualViewport?.addEventListener('resize', place);
visualViewport?.addEventListener('scroll', place);
let tick = 0;
addEventListener('scroll', () => { if (!tick && ui?.dlg.open && !full.matches) tick = window.setTimeout(() => { tick = 0; place(); }, 300); }, { passive: true }); // แถบซื้อโผล่/หลบตอนเลื่อน

function close(refocus = true) {
  if (!ui?.dlg.open) return;
  ui.media?.stop();
  ui.fold();
  ui.dlg.close();
  root.classList.remove('chat-open', 'chat-full');
  if (refocus && opener?.isConnected) opener.focus({ preventScroll: true });
}

/** เปิดหน้าแชต q = คำถามแรก (ว่างได้) */
export function openPanel(q = '', withMedia = false) {
  if (!ui) { ui = build(withMedia); turns = load(); const l = turns[turns.length - 1]; if (l && pageProduct() === 'beta-oil') slug = answer(l.q, l.slug, lang).slug; }
  if (!ui.dlg.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    show();
    draw();
    // มือถือ: ไม่โฟกัสช่องพิมพ์ แป้นพิมพ์จะได้ไม่เด้งบังคำถามลัด
    (full.matches || matchMedia('(pointer: coarse)').matches ? ui.title : ui.input).focus({ preventScroll: true });
  }
  if (q) say(q);
}
