// หน้าแชตของเว็บ: โหลดหลังหน้าเปิดเสร็จและนิ่งแล้ว หรือตอนกดปุ่มแชต (src/lib/chat.ts) จึงไม่ทำให้หน้าแรกช้าลง
// - หน้าตาแบบแอปแชตที่คนใช้อยู่ทุกวัน (LINE, Messenger): หัวมีรูปและชื่อ ฟองข้อความซ้ายขวา แถวพิมพ์แถวเดียว ของที่ใช้นานๆ ครั้งอยู่ในเมนู
// - มือถือ (กว้าง < 720px หรือจอแนวนอนเตี้ย): เต็มจอ ขยับตามแป้นพิมพ์ · ลูกศรซ้ายบนหรือปุ่มย้อนกลับบน Android กลับไปหน้าเดิม
// - แท็บเล็ต/คอม: หน้าต่างลอยมุมขวาล่าง ยังเลื่อนและกดหน้าเว็บข้างหลังได้
// - ผู้สูงอายุ: ตัวอักษร 18px ขึ้นไปในข้อความ ปุ่มแตะ 48px เมนูมีคำกำกับทุกข้อ คำตอบสั้นกับปุ่มไม่เกิน 1 ปุ่ม
// - คำตอบมาจาก src/lib/chat-answers.ts หรือ AI (src/lib/chat-nuch.ts เปิดที่ chat.brain) · ประวัติแชตเก็บใน sessionStorage ของแท็บนี้ ปิดแท็บแล้วหาย
// - AI ตอบ: ลูกค้าพิมพ์ติดกันได้หลายข้อความ เงียบ 3 วินาทีแล้วส่งรวมเป็น 1 รอบ ส่งทีละรอบ (pump) · โหมดเว็บตอบ: ตอบทีละข้อความทันที
// - AI ตอบ: 1 รอบจบที่ผลเดียว จดผล (said) ก่อนวาดเสมอ จดแล้วห้ามถามซ้ำและห้ามเปลี่ยน แม้คำตอบจริงมาทีหลังหรือลูกค้ารีเฟรช
import '@/styles/chat-panel.css';
import { answer, intentOf, pageProduct, pageSlug, urgentReply, type Action, type Reply } from '@/lib/chat-answers';
import { cardEls } from '@/lib/chat-cards';
import { h, svg } from '@/lib/chat-dom';
import { createMedia, deliver, preview, type Media } from '@/lib/chat-media';
import { askNuch, chatId, claimChat, forgetChat, isLive, tellShown, uuid, type Ask, type Brain, type Final } from '@/lib/chat-nuch';
import { add, count, onChange } from '@/lib/cart';
import { siteFor } from '@/i18n/data';
import { lineUrl } from '@/lib/line';
import { isEn, lp, tx } from '@/i18n/client';

/** สิ่งที่ลูกค้าเห็นจริงใต้คำถาม · web = คำตอบของเว็บ (null = ไม่ขึ้นข้อความ), badLink = ลิงก์ทดลองยังใช้ไม่ได้ (รหัสผิดหรือระบบปิด แยกไม่ได้) · nuch = AI ตอบ, picked = ชุดที่กดใส่ตะกร้าแล้ว */
type Said = { by: 'web'; reply: Reply | null; badLink?: true } | ({ by: 'nuch'; picked?: string } & Pick<Extract<Final, { kind: 'reply' }>, 'text' | 'card' | 'go'>);
/** รอบที่ยังรวมข้อความอยู่ ยังไม่ส่ง · first, last = เวลาของข้อความแรกและล่าสุด (first 0 = ส่งได้ทันที) */
type Open = Omit<Ask, 'at'> & { first: number; last: number };
/** 1 รอบ = 1 คำถาม 1 คำตอบ · q = ข้อความที่ส่งจริง, msgs = ข้อความแยกตามที่ลูกค้าส่ง (มีเมื่อเกิน 1)
 *  open → ask (ส่งไปถาม AI แล้ว ยังรอ) → said · tell = ยังไม่ได้บอกว่าลูกค้าเห็นอะไร · ไม่มีทั้งสามอย่าง = แชตจากเว็บรุ่นเก่า */
type Turn = { q: string; msgs?: string[]; slug: string; open?: Open; ask?: Ask; said?: Said; tell?: 'reply' | 'fallback' };
const QUIET_MS = 3000;    // เงียบนานเท่านี้ = พิมพ์จบแล้ว
const GATHER_MS = 10_000; // ยังพิมพ์อยู่ก็รอไม่เกินนี้ นับจากข้อความแรกของรอบ
const MAX_TEXT = 300;     // เพดานต่อรอบของ contract.ts นับแบบเดียวกัน (อิโมจิ = 1)
const KEY = 'betaoil-chat-v1';
const lang = isEn() ? 'en' : 'th';
const { chat, brand } = siteFor(lang);
let brain: Brain = 'canned';
/** แชตนี้ให้ AI ตอบไหม · เปลี่ยนใน draw() ที่เดียว พร้อมข้อความที่บอกลูกค้า สิ่งที่เห็นกับทางที่ส่งจึงตรงกันเสมอ */
let live = false;
// ลูกค้าต้องรู้ก่อนพิมพ์ว่าใครอ่านได้ (ตรงกับ /privacy/ หัวข้อแชต) · AI ตอบ: อยู่ใต้หัวแชตตลอด (.cp-ai) · เว็บตอบ: อยู่บนคำทักทาย
const AI_NOTE = tx('ผู้ช่วยนี้ใช้ AI และทีมงานเปิดอ่านแชตนี้ได้\nอย่าพิมพ์ชื่อ เบอร์โทร ที่อยู่ หรือเลขบัตร', 'AI replies. Our team can read this chat.\nPlease don’t share personal details.');
const note = () => h('p', { class: 'cp-note', text: tx('ข้อความอยู่ในเครื่องของคุณ ไม่ถูกส่งไปที่ร้าน', 'Your messages stay on this device and are not sent to the store.') });

// คำถามลัดใต้คำทักทาย: q คือคำถามที่ส่งจริง
const TOPICS: { label: string; q: string }[] = [
  { label: tx('ราคาและชุด', 'Prices and sets'), q: tx('ราคาแต่ละชุดเท่าไร', 'How much is each set?') },
  { label: tx('วิธีทาน', 'How to take it'), q: tx('ทานวันละเท่าไร', 'How many a day?') },
  { label: tx('เช็กของแท้', 'Is it genuine?'), q: tx('เช็กของแท้ยังไง', 'How do I spot a fake?') },
  { label: tx('ติดตามของ', 'Track order'), q: tx('ติดตามคำสั่งซื้อ', 'Track my order') },
];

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

const msgsOf = (t: Turn) => t.msgs ?? [t.q];
const pending = (t: Turn) => !t.said && !!(t.ask || t.open);
/** คำตอบของเว็บ · หลายข้อความ: ตอบทุกข้อที่เข้าใจ คำตอบซ้ำขึ้นครั้งเดียว ปุ่มมีปุ่มเดียว (โทรมาก่อน) */
function webReply(t: Turn): Reply {
  if (!t.msgs) return answer(t.q, t.slug, lang);
  const known = t.msgs.filter((m) => intentOf(m));
  if (!known.length) return answer(t.q, t.slug, lang);
  let at = t.slug;
  const all = known.map((m) => { const r = answer(m, at, lang); at = r.slug; return r; });
  return { text: [...new Set(all.flatMap((r) => r.text))], action: (all.find((r) => r.action?.kind === 'call') ?? all.find((r) => r.action))?.action, slug: at };
}
/** ปุ่มไปต่อที่ AI ขอ · ตะกร้าว่างพาไปเลือกสินค้าก่อน */
const goAction = (go: 'cart' | 'line' | null, q: string): Action | undefined =>
  go === 'line' ? { kind: 'line', q }
    : go !== 'cart' ? undefined
      : count() ? { kind: 'link', label: tx('ดูตะกร้า', 'View cart'), href: lp('/cart/') } : { kind: 'link', label: tx('เลือกสินค้า', 'Browse products'), href: lp('/products/') };
/** ผลจาก AI → สิ่งที่จะแสดง */
function saidOf(a: Final, t: Turn): Said {
  if (a.kind === 'reply') return { by: 'nuch', text: a.text, card: a.card, go: a.go };
  if (a.reason === 'quiet') return { by: 'web', reply: null };
  if (a.reason === 'urgent') return { by: 'web', reply: urgentReply(t.slug, lang) };
  if (a.reason === 'off' && brain === 'trial') return { by: 'web', reply: webReply(t), badLink: true };
  return { by: 'web', reply: a.reason === 'held' ? { ...webReply(t), action: { kind: 'line', q: t.q } } : webReply(t) };
}
/** สินค้าที่คุยถึงหลังคำถามนี้ */
function slugAfter(t: Turn): string {
  if (t.said?.by === 'nuch') { const c = t.said.card; return (c?.layout === 'single' ? c.item : c?.items[0])?.slug ?? t.slug; }
  return t.said ? t.said.reply?.slug ?? t.slug : pending(t) ? t.slug : webReply(t).slug;
}
/** คำตอบใต้คำถาม 1 รอบ · ยังรออยู่ = ไม่มี (จุดรออยู่ท้ายแชต ดู seatWait) */
function under(t: Turn): HTMLElement[] {
  if (!t.said) return pending(t) ? [] : [replyEl(webReply(t))];
  if (t.said.by === 'web') return [t.said.reply && replyEl(t.said.reply), t.said.badLink && h('p', { class: 'cp-state cp-bad', text: tx('ตอนนี้ลิงก์ทดลองยังใช้ไม่ได้ ติดต่อทีมงาน', 'This trial link is not working right now. Please contact our team.') })].filter((x) => !!x);
  const said = t.said;
  const card = said.card ? cardEls({ card: said.card, picked: said.picked, lang, onAsk: (q) => say(q, true), onPick: (sku) => {
    said.picked = sku; save(); // จดก่อนใส่ตะกร้า: รีเฟรชแล้วกดซ้ำไม่ได้
    const ok = add(sku) > 0;
    if (!ok) { delete said.picked; save(); }
    return ok;
  } }) : [];
  return [replyEl({ text: said.text, action: goAction(said.go, t.q), slug: t.slug }), ...card];
}
/** ข้อความของลูกค้า 1 ฟอง · data-turn = รอบไหน ใช้หาที่วางคำตอบ */
const bubble = (t: Turn, q: string) => h('p', { class: 'cp-me', 'data-turn': turns.indexOf(t), text: q });
const lastBubble = (t: Turn) => [...ui!.log.querySelectorAll<HTMLElement>(`.cp-me[data-turn="${turns.indexOf(t)}"]`)].pop();

const dots = () => h('div', { class: 'cp-wait' }, h('i'), h('i'), h('i'), h('span', { class: 'cp-sr', text: tx('กำลังตอบ', 'Replying') }));
// จุด 3 จุดระหว่างรอ AI: มีอันเดียว อยู่ท้ายแชตเสมอ ข้อความใหม่แทรกก่อนจุด โปรแกรมอ่านจอจึงไม่ประกาศซ้ำ
let waitEl: HTMLElement | null = null;
let waitId: string | undefined; // รอบที่จุดรอกำลังนับเวลาให้
let slow = 0;
/** วางหรือเอาจุดรอออกตามรอบที่ค้าง · ส่งไปแล้ว 6 วินาทีบอกว่ายังหาคำตอบอยู่ */
function seatWait() {
  const t = turns.find(pending);
  if (waitEl && t && t.ask?.id === waitId) return;
  clearTimeout(slow);
  waitId = t?.ask?.id;
  if (!t) { waitEl?.remove(); waitEl = null; return; }
  if (!waitEl) { waitEl = fromBot(dots()); ui!.log.append(waitEl); }
  const box = waitEl.querySelector('.cp-wait')!;
  box.querySelector('.cp-slow')?.remove();
  if (t.ask) slow = window.setTimeout(() => box.append(h('span', { class: 'cp-slow', text: tx('กำลังหาคำตอบให้ค่ะ', 'Finding an answer for you') })), Math.max(0, t.ask.at + 6000 - Date.now()));
}
/** ต่อท้ายแชต แต่อยู่เหนือจุดรอ */
const put = (...els: HTMLElement[]) => { if (waitEl) waitEl.before(...els); else ui!.log.append(...els); };

// ---------- หน้าต่าง ----------
const full = matchMedia('(max-width: 719px), (max-height: 559px)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
let ui: ReturnType<typeof build> | null = null;
let turns: Turn[] = [];
let slug = pageProduct();
let opener: HTMLElement | null = null;
let busy = 0;
let asking: AbortController | null = null; // กำลังรอ AI: รอบถัดไปยังส่งไม่ได้
let gather = 0;  // ตัวจับเวลาส่งรอบที่ยังรวมข้อความอยู่
let typedAt = 0; // แก้ช่องพิมพ์ล่าสุดเมื่อไร
let toldFor: Turn | null = null; // รอบที่รอ tellAll ไปแล้ว ไม่รอซ้ำ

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
  const copy = h('button', { type: 'button', 'data-copy-id': true }, svg('copy', 22), tx('คัดลอกรหัสแชต', 'Copy chat ID'));
  const ai = h('p', { class: 'cp-ai', hidden: true, text: AI_NOTE });
  const log = h('div', { class: 'cp-log', role: 'log', 'aria-live': 'polite', 'aria-label': tx('ข้อความแชต', 'Chat messages'), tabindex: 0 });
  const input = h('textarea', { id: 'cp-in', rows: 1, maxlength: 300, enterkeyhint: 'send', autocomplete: 'off', placeholder: tx('พิมพ์ข้อความ', 'Type a message'), 'aria-label': tx('พิมพ์ข้อความ', 'Type a message') });
  const send = h('button', { type: 'submit', class: 'cp-send', disabled: true, 'aria-label': tx('ส่ง', 'Send') }, svg('send-horizontal', 24));
  const media = withMedia ? createMedia({ change: () => size(), send: (m) => void sendMedia([m], '') }) : null;
  const form = h('form', { class: 'cp-form' }, media?.plus, input, media?.mic, send);
  const moreBtn = h('button', { type: 'button', class: 'cp-ib', 'aria-label': tx('เมนู', 'Menu') }, svg('ellipsis-vertical', 24));
  const more = menu(moreBtn, h('div', { class: 'cp-menu cp-menu-top' },
    h('a', { href: brand.line.url, target: '_blank', rel: 'noopener', 'data-track-line': 'chat_menu' }, svg('message-circle', 22), tx('คุยกับทีมงานทาง LINE', 'Talk to our team on LINE')), copy, reset));
  const add = media && menu(media.plus, media.menu);
  const dlg = h('dialog', { class: 'chat-panel', 'aria-labelledby': 'cp-h' },
    h('header', { class: 'cp-head' },
      h('button', { type: 'button', class: 'cp-ib cp-back', 'data-close': true, 'aria-label': tx('ปิดแชต', 'Close chat') }, svg('chevron-left', 28)),
      face('cp-face-l'),
      h('div', { class: 'cp-who' }, title, h('p', { class: 'cp-on', text: chat.status })),
      moreBtn,
      h('button', { type: 'button', class: 'cp-ib cp-x', 'data-close': true, 'aria-label': tx('ปิดแชต', 'Close chat') }, svg('x', 24))),
    more.list,
    ai,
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
    if (el.closest('[data-reset]')) { stopWaiting(); forgetChat(); turns = []; save(); slug = pageProduct(); draw(); size(); title.focus({ preventScroll: true }); return; }
    if (el.closest('[data-copy-id]')) return void copyId();
    const ask = el.closest<HTMLElement>('[data-ask]');
    if (ask) say(ask.dataset.ask!, true);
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
  input.addEventListener('input', () => { size(); typedAt = Date.now(); pump(); });
  size();
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  // แตะปุ่มส่งตอนกำลังพิมพ์: โฟกัสอยู่ในช่องพิมพ์ต่อ แป้นพิมพ์มือถือไม่ปิด · กดด้วยคีย์บอร์ดไม่ผ่านตรงนี้
  send.addEventListener('mousedown', (e) => { if (document.activeElement === input) e.preventDefault(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q && !media?.count()) return;
    const items = media?.take() ?? [];
    input.value = ''; size();
    if (items.length) void sendMedia(items, q); else say(q);
  });
  return { dlg, title, reset, copy, ai, log, input, media, fold, size };
}

// คำทักทายบอกว่าเป็นแชตบอต: แสดงบนสุดเสมอ รวมถึงแชตที่เปิดกลับมาดูต่อ · \u2060 = ห้ามตัดบรรทัดกลางคำว่าเบต้าออยล์
const hello = () => fromBot(h('div', { class: 'cp-say' }, h('p', { text: chat.greet.replace('ออยล์', 'ออ\u2060ยล์') })));

function welcome() {
  return [
    ...(live ? [] : [note()]),
    hello(),
    h('div', { class: 'cp-topics' }, ...TOPICS.map((x) => h('button', { type: 'button', 'data-ask': x.q, text: x.label }))),
  ];
}

const isMine = () => turns.some((t) => t.ask);
function draw() {
  const { log, reset, copy, ai } = ui!;
  live = isLive(brain);
  ai.hidden = !live;
  reset.hidden = !turns.length;
  copy.hidden = !isMine();
  log.replaceChildren(...(turns.length ? [hello(), ...turns.flatMap((x) => [...msgsOf(x).map((q) => bubble(x, q)), ...under(x)])] : welcome()));
  waitEl = null; seatWait();
  seatNotice();
  toLast();
}
/** รหัสแชต: ลูกค้าส่งให้ทีมงานเพื่อขอลบแชต ใช้อ่านแชตไม่ได้ · คัดลอกไม่ได้ก็ยังเห็นรหัสให้จด */
async function copyId() {
  const id = chatId();
  const ok = await Promise.resolve().then(() => navigator.clipboard.writeText(id)).then(() => true, () => false);
  const { log } = ui!;
  log.querySelector('.cp-id')?.remove();
  put(h('p', { class: 'cp-state cp-id', role: 'status' }, ok ? tx('คัดลอกรหัสแชตแล้ว ', 'Chat ID copied ') : tx('รหัสแชต ', 'Chat ID '), h('span', { text: id })));
  log.scrollTo({ top: log.scrollHeight, behavior: 'instant' as ScrollBehavior });
}
/** เลื่อนให้คำถามล่าสุด (หรือ me) อยู่บนสุด: คำตอบยาวแค่ไหนก็อ่านจากต้นได้เลย */
function toLast(smooth = false, me = [...ui!.log.querySelectorAll<HTMLElement>('.cp-me')].pop()) {
  const { log } = ui!;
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

function stopWaiting() {
  asking?.abort(); asking = null;
  clearTimeout(gather);
  clearTimeout(slow);
  clearTimeout(busy); busy = 0;
}

// บอกว่าลูกค้าเห็นอะไร: ทีละรอบ ส่งไม่ถึงเก็บไว้ส่งใหม่ตอนส่งข้อความถัดไปหรือเปิดแชต
let telling: Promise<unknown> = Promise.resolve();
const tellAll = () => (telling = telling.then(() => Promise.all(turns.filter((t) => live && t.ask && t.tell).map(async (t) => {
  if (await tellShown(t.ask!.id, t.tell!)) { delete t.tell; save(); }
}))));

/** อีกกี่มิลลิวินาทีจึงส่งรอบนี้ได้ · มีรอบใหม่ต่อท้ายแล้ว = เพิ่มข้อความไม่ได้อีก ส่งได้เลย */
function dueIn(t: Turn, { first, last }: Open) {
  if (t !== turns[turns.length - 1]) return 0;
  const now = Date.now();
  const typing = !!ui!.input.value.trim();
  return Math.min(GATHER_MS, first + GATHER_MS - now, typing ? Infinity : Math.min(QUIET_MS, Math.max(last, typedAt) + QUIET_MS - now)); // min กับค่าเต็ม: นาฬิกาเครื่องถูกปรับย้อน
}
/** เดินคิว: ส่งรอบแรกที่ค้างเมื่อถึงเวลา ทีละรอบเท่านั้น · เรียกซ้ำได้เสมอ */
function pump() {
  clearTimeout(gather);
  if (!ui || asking) return;
  const t = turns.find(pending);
  if (!t) return;
  if (!live) return settle(t, { by: 'web', reply: webReply(t) }); // ปิดโหมด AI ไปแล้ว
  const ms = t.open ? dueIn(t, t.open) : 0;
  if (ms > 0) gather = window.setTimeout(pump, ms); else void wait(t);
}
/** ส่งให้ AI รอผล แล้วแสดงครั้งเดียว · มี ask อยู่แล้ว = ส่งไปก่อนเปลี่ยนหน้าหรือรีเฟรช ถามผลอย่างเดียว */
async function wait(t: Turn) {
  const ctl = asking = new AbortController();
  const again = !!t.ask;
  if (t.open) {
    // คำตอบก่อนหน้าต้องถูกนับว่าลูกค้าเห็นแล้วก่อน AI จึงรู้ว่าคุยอะไรไป · รอไม่เกิน 3 วินาที · ข้อความที่มาระหว่างนี้ยังเข้ารอบนี้ได้
    if (toldFor !== t) {
      toldFor = t;
      await Promise.race([tellAll(), new Promise((r) => setTimeout(r, 3000))]);
      if (asking !== ctl) return;
    }
    if (!t.open || dueIn(t, t.open) > 0) { asking = null; return pump(); } // ระหว่างรอ ลูกค้าพิมพ์ต่อ หรือรอบนี้กลายเป็นเรื่องฉุกเฉินไปแล้ว
    const { id, page, lang } = t.open;
    t.ask = { id, page, lang, at: Date.now() }; delete t.open; save(); // จดก่อนส่ง: เปิดหน้าใหม่แล้วไม่ส่งซ้ำ
    ui!.copy.hidden = false;
    seatWait();
  }
  const a = await askNuch(t.ask!, t.q, again, ctl.signal);
  if (!a || asking !== ctl) return;
  asking = null;
  settle(t, saidOf(a, t));
}
function settle(t: Turn, said: Said) {
  t.said = said; t.tell = said.by === 'nuch' ? 'reply' : 'fallback'; delete t.open;
  slug = slugAfter(t);
  for (const x of turns) if (x.open) x.slug = slug; // ข้อความที่ค้างคุยต่อจากคำตอบนี้
  save();
  lastBubble(t)?.after(...under(t));
  seatWait();
  if (ui!.dlg.open) { // ปิดแชตอยู่ = ยังไม่เห็น บอกตอนเปิดกลับมา
    const seen = turns.filter((x) => x.said).pop()!; // มีคำตอบฉุกเฉินอยู่ล่างกว่า: ปุ่มโทรต้องไม่หลุดจอ
    toLast(true, lastBubble(seen));
    void tellAll();
  }
  pump();
}

/** ลูกค้าส่ง 1 ข้อความ · now = คำถามสำเร็จรูป ส่งได้เลยไม่ต้องรอพิมพ์ต่อ */
function say(raw: string, now = false) {
  const q = raw.trim().slice(0, MAX_TEXT);
  if (!q || !ui) return;
  if (busy) { clearTimeout(busy); busy = 0; draw(); } // ถามซ้อนระหว่างกำลังตอบ: แสดงคำตอบเดิมทันที
  ui.log.querySelector('.cp-topics')?.remove();
  // กดปุ่มหัวข้อที่กำลังจะหายไป: ย้ายโฟกัสไปที่กล่องข้อความ คนใช้แป้นพิมพ์จะไม่หลุดออกจากแชต
  if (document.activeElement !== ui.input) ui.log.focus({ preventScroll: true });
  ui.reset.hidden = false;
  // อาการฉุกเฉินที่เว็บรู้จักอยู่แล้ว: บอกให้โทรทันที ไม่รอ AI
  const split = live ? urgentSplit(q) : 0;
  if (split < 0) return queue(q, now);
  const msgs = [...unqueue(split), q];
  const t: Turn = { q: msgs.join('\n'), slug };
  if (msgs.length > 1) t.msgs = msgs;
  t.said = { by: 'web', reply: split ? urgentReply(slug, lang) : webReply(t) };
  turns.push(t);
  const shown = [...ui.log.querySelectorAll<HTMLElement>('.cp-me')];
  for (const b of shown.slice(shown.length - msgs.length + 1)) b.dataset.turn = String(turns.length - 1); // ฟองที่ย้ายมารอบนี้
  save();
  slug = slugAfter(t);
  ui.copy.hidden = !isMine();
  put(bubble(t, q));
  if (live) { put(...under(t)); seatWait(); toLast(true); return pump(); } // pump: รอบที่ค้างอยู่เพิ่มข้อความไม่ได้แล้ว ส่งได้เลย
  const hold = fromBot(dots());
  ui.log.append(hold);
  toLast(true);
  busy = window.setTimeout(() => {
    busy = 0;
    hold.replaceWith(...under(t));
    toLast(true);
  }, still.matches ? 0 : 450);
}
/** อาการฉุกเฉินที่พิมพ์แยกฟอง: ต้องต่อ q กับกี่ข้อความก่อนหน้าที่ยังไม่ได้คำตอบ จึงเข้าเงื่อนไข · 0 = q ข้อความเดียว, -1 = ไม่เข้า */
function urgentSplit(q: string): number {
  const held = turns.slice(turns.map(pending).lastIndexOf(false) + 1).flatMap(msgsOf);
  for (let n = 0; n <= held.length; n++) {
    const parts = [...held.slice(held.length - n), q];
    if (['', ' '].some((gap) => intentOf(parts.join(gap)) === 'urgent')) return n;
  }
  return -1;
}
/** ดึงไม่เกิน n ข้อความท้ายออกจากรอบที่ยังไม่ส่ง: ได้ปุ่มโทรแล้ว ไม่ต้องถาม AI และไม่ขึ้นปุ่มซ้ำ */
function unqueue(n: number): string[] {
  const last = turns[turns.length - 1];
  if (!n || !last?.open) return [];
  const all = msgsOf(last), rest = all.slice(0, -n);
  if (rest.length) { last.q = rest.join('\n'); last.msgs = rest; }
  else { turns.pop(); delete last.open; }
  return all.slice(-n);
}
/** เข้ารอบที่ยังรวมข้อความอยู่ · ยาวเกินเพดานเมื่อรวมกัน = ขึ้นรอบใหม่ */
function queue(q: string, now: boolean) {
  const at = Date.now(), page = pageSlug();
  let t = turns[turns.length - 1];
  const joined = t?.open && `${t.q}\n${q}`;
  if (t?.open && joined && [...joined].length <= MAX_TEXT) {
    t.msgs = [...msgsOf(t), q]; t.q = joined;
    t.open.last = at; t.open.page = page;
    if (now) t.open.first = 0;
  } else {
    t = { q, slug, open: { id: uuid(), page, lang, first: now ? 0 : at, last: at } };
    turns.push(t);
    chatId(); // จองแชตให้แท็บนี้ก่อนส่ง: ทำสำเนาแท็บตอนนี้แล้วข้อความไม่ถูกส่งซ้ำ
  }
  save();
  put(bubble(t, q));
  seatWait();
  toLast(true);
  pump();
}

// ---------- ขนาดและตำแหน่ง ----------
/** มือถือ: เต็มพื้นที่เหนือแป้นพิมพ์ · จอใหญ่: ลอยเหนือแถบซื้อถ้ามี */
let hadKbd = false;
/** แถบ AI อยู่ใต้หัวเสมอ · จอเตี้ยมาก (มือถือแนวนอนตอนแป้นพิมพ์เปิด) อยู่บนสุดของแชตแทน เลื่อนไปด้วยกัน เหลือที่อ่าน */
function seatNotice() {
  const { ai, log } = ui!;
  if (full.matches && (visualViewport?.height ?? innerHeight) < 300) { if (log.firstChild !== ai) log.prepend(ai); }
  else if (ai.nextSibling !== log) log.before(ai);
}
function place() {
  if (!ui?.dlg.open) return;
  const s = ui.dlg.style, vv = visualViewport;
  if (full.matches) {
    const kbd = !!vv && innerHeight - vv.height > 140;
    s.setProperty('--cp-t', kbd ? `${vv!.offsetTop}px` : '0px');
    if (kbd) s.setProperty('--cp-h', `${vv!.height}px`); else s.removeProperty('--cp-h'); // ไม่มีแป้นพิมพ์: เต็มจอตาม CSS (100dvh)
    seatNotice();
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

/** อ่านแชตที่จดไว้ในแท็บนี้ */
function recall() {
  turns = load();
  const last = turns[turns.length - 1];
  slug = last && pageProduct() === 'beta-oil' ? slugAfter(last) : pageProduct();
}
// ปุ่มย้อนกลับคืนหน้าเดิมจากหน่วยความจำ: หน้าอื่นอาจได้ผลของคำถามที่ค้างไปแล้ว ต้องใช้ของที่จดไว้ ไม่ถามซ้ำ
addEventListener('pagehide', stopWaiting); // หน้าที่ถูกเก็บไว้ต้องไม่ส่งหรือจดทับหน้าใหม่ · ที่ค้างอยู่จดไว้แล้ว
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  owned = own();
  if (!ui) return;
  stopWaiting(); recall(); draw(); ui.size();
  void owned.then(() => { if (ui!.dlg.open) { pump(); void tellAll(); } });
});
/** แท็บนี้เป็นสำเนา: ทิ้งประวัติที่ติดมา เริ่มแชตของตัวเอง (แท็บเดิมยังคุยต่อได้) */
async function own() {
  if (await claimChat()) return;
  stopWaiting(); forgetChat();
  turns = []; save(); slug = pageProduct();
  if (ui) { draw(); ui.size(); }
}
let owned = own();
onChange(() => ui?.log.querySelectorAll('.cp-card').forEach((c) => c.dispatchEvent(new Event('cart'))));

/** เปิดหน้าแชต q = คำถามแรก (ว่างได้) */
export async function openPanel(q: string, cfg: { media: boolean; brain: Brain }) {
  await owned; // รู้ก่อนว่าประวัติเป็นของแท็บนี้
  brain = cfg.brain;
  if (!ui) { ui = build(cfg.media && !isLive(brain)); recall(); }
  if (!ui.dlg.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    show();
    draw();
    // มือถือ: ไม่โฟกัสช่องพิมพ์ แป้นพิมพ์จะได้ไม่เด้งบังคำถามลัด
    (full.matches || matchMedia('(pointer: coarse)').matches ? ui.title : ui.input).focus({ preventScroll: true });
    pump();
    void tellAll();
  }
  if (q) say(q, true);
}
