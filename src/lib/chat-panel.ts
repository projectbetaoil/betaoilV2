// หน้าแชตของเว็บ: โหลดเมื่อกดปุ่มแชตครั้งแรกเท่านั้น (src/lib/chat.ts) จึงไม่ทำให้หน้าแรกช้าลง
// - มือถือ (กว้าง < 720px หรือจอแนวนอนเตี้ย): แผ่นเลื่อนจากล่าง สูงเท่าที่ใช้ ยังเห็นหน้าเว็บด้านบน แตะตรงนั้นเพื่อปิด ขยับตามแป้นพิมพ์ · ปุ่มย้อนกลับบน Android ปิดแชต ไม่ออกจากหน้า
// - แท็บเล็ต/คอม: หน้าต่างลอยมุมขวาล่าง ยังเลื่อนและกดหน้าเว็บข้างหลังได้
// - ออกแบบให้ผู้สูงอายุ: ตัวอักษร 20px ปุ่มสูง 52px ขึ้นไป เปิดมามีแค่ 4 เรื่องให้เลือก ปุ่มปิดมีคำว่า "ปิด" คำตอบเป็นข้อความสั้นกับปุ่มไม่เกิน 1 ปุ่ม
// - คำตอบมาจาก src/lib/chat-answers.ts · ประวัติแชตเก็บใน sessionStorage ของแท็บนี้ ปิดแท็บแล้วหาย
import '@/styles/chat-panel.css';
import { icon, type IconName } from '@/lib/icons';
import { answer, pageProduct, productOf, type Action, type Reply } from '@/lib/chat-answers';
import { createMedia, deliver, preview, type Media } from '@/lib/chat-media';
import { siteFor } from '@/i18n/data';
import { isEn, tx } from '@/i18n/client';

type Turn = { q: string; slug: string };
const KEY = 'betaoil-chat-v1';
const lang = isEn() ? 'en' : 'th';
const { chat, brand } = siteFor(lang);
// ⚠ จริงเฉพาะตอนที่คำตอบทำงานในเครื่องลูกค้า ต่อ AI/ส่งข้อความออกเมื่อไร ต้องแก้
const NOTE = tx('ข้อความอยู่ในเครื่องของคุณ ไม่ถูกส่งไปที่ร้าน', 'Your messages stay on this device and are not sent to the store.');

// เรื่องที่ถามบ่อยบนหน้าแรกของแชต: q คือคำถามที่ส่งจริง
const TOPICS: { icon: IconName; label: string; q: string }[] = [
  { icon: 'shopping-bag', label: tx('ราคาและชุด', 'Prices and sets'), q: tx('ราคาแต่ละชุดเท่าไร', 'How much is each set?') },
  { icon: 'glass-water', label: tx('วิธีทาน', 'How to take it'), q: tx('ทานวันละเท่าไร', 'How many a day?') },
  { icon: 'badge-check', label: tx('เช็กของแท้', 'Is it genuine?'), q: tx('เช็กของแท้ยังไง', 'How do I spot a fake?') },
  { icon: 'package', label: tx('ติดตามของ', 'Track order'), q: tx('ติดตามคำสั่งซื้อ', 'Track my order') },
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

const lineHref = (q?: string) => (q && brand.line.id.startsWith('@') ? `https://line.me/R/oaMessage/${encodeURIComponent(brand.line.id)}/?${encodeURIComponent(q)}` : brand.line.url);

// ---------- ชิ้นส่วนในคำตอบ ----------
function actionEl(a: Action): HTMLElement | null {
  if (a.kind === 'line') return h('a', { class: 'cp-line', href: lineHref(a.q), target: '_blank', rel: 'noopener', 'data-track-line': 'chat_answer' }, svg('message-circle', 22), tx('ถามทีมงานทาง LINE', 'Ask our team on LINE'));
  if (a.kind === 'call') return h('a', { class: 'cp-call', href: `tel:${a.tel}` }, svg('phone', 22), a.label);
  if (a.href === location.pathname) return null; // อยู่หน้านั้นแล้ว
  return h('a', { class: 'cp-link', href: a.href, ...(a.external ? { target: '_blank', rel: 'noopener' } : {}) }, h('span', { text: a.label }), svg('arrow-right', 18));
}

function replyEl(r: Reply) {
  return h('div', { class: 'cp-bot' }, h('div', { class: 'cp-say' }, ...r.text.map((x) => h('p', { text: x }))), r.action && actionEl(r.action));
}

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

function build(withMedia: boolean) {
  const title = h('h2', { id: 'cp-h', tabindex: -1, text: chat.name });
  const reset = h('button', { type: 'button', class: 'cp-reset', 'data-reset': true, hidden: true }, svg('refresh-cw', 18), tx('เริ่มใหม่', 'Restart'));
  const log = h('div', { class: 'cp-log', role: 'log', 'aria-live': 'polite', 'aria-label': tx('ข้อความแชต', 'Chat messages'), tabindex: 0 });
  const input = h('textarea', { id: 'cp-in', rows: 1, maxlength: 300, enterkeyhint: 'send', autocomplete: 'off', placeholder: tx('พิมพ์คำถาม', 'Type a question'), 'aria-label': tx('พิมพ์คำถาม', 'Type a question') });
  const send = h('button', { type: 'submit', class: 'cp-send', disabled: true }, svg('arrow-up', 22, 2.4), h('span', { text: tx('ส่ง', 'Send') }));
  const form = h('form', { class: 'cp-form' }, input, send);
  const media = withMedia ? createMedia(() => { form.hidden = media!.recording(); media!.tools.hidden = media!.recording(); size(); }) : null;
  const dlg = h('dialog', { class: 'cp', 'aria-labelledby': 'cp-h' },
    h('header', { class: 'cp-head' },
      h('img', { src: '/images/d/gel@2x.webp', alt: '', width: 44, height: 44 }),
      h('div', {}, title, h('p', { text: chat.status })),
      h('button', { type: 'button', class: 'cp-x', 'data-close': true, 'aria-label': tx('ปิดแชต', 'Close chat') }, svg('x', 22, 2.4), h('span', { text: tx('ปิด', 'Close') }))),
    log,
    h('footer', { class: 'cp-foot' }, media?.note, media?.tray, media?.rec, form, media ? media.tools :
      h('div', { class: 'cp-more' },
        h('a', { href: brand.line.url, target: '_blank', rel: 'noopener', 'data-track-line': 'chat_footer' }, svg('message-circle', 18), tx('คุยกับทีมงานทาง LINE', 'Talk to our team on LINE')), reset)));
  document.body.append(dlg);

  dlg.addEventListener('click', (e) => {
    const el = e.target as Element;
    if (el.closest('[data-close]')) return close();
    if (el === dlg && dlg.matches(':modal')) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom) return close(); } // แตะหน้าเว็บด้านบน
    if (el.closest('[data-reset]')) { turns = []; save(); slug = pageProduct(); clearTimeout(busy); busy = 0; draw(); title.focus({ preventScroll: true }); return; }
    const ask = el.closest<HTMLElement>('[data-ask]');
    if (ask) say(ask.dataset.ask!);
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Esc / ปุ่มย้อนกลับบน Android
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.matches(':modal')) { e.stopPropagation(); close(); } });

  function size() { send.disabled = !input.value.trim() && !media?.count(); input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight + 2, 132)}px`; }
  input.addEventListener('input', size);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q && !media?.count()) return;
    const items = media?.take() ?? [];
    input.value = ''; size();
    if (items.length) void sendMedia(items, q); else say(q);
  });
  return { dlg, title, reset, log, input, media };
}

function welcome() {
  const p = productOf(pageProduct());
  return h('div', { class: 'cp-hi' },
    h('h3', { text: tx('สวัสดีค่ะ น้องนุชเองค่ะ', 'Hello, I am Nong Nuch') }),
    h('p', { text: isEn() ? 'What would you like to know? Pick a topic, or type your question below.' : `อยากรู้เรื่องไหนของ ${p.shortName} กดเลือกหรือพิมพ์ถามได้เลย` }),
    h('div', { class: 'cp-topics' }, ...TOPICS.map((x) => h('button', { type: 'button', 'data-ask': x.q }, svg(x.icon, 24, 1.8), h('span', { text: x.label })))),
    ui?.media ? h('p', { class: 'cp-note' }, h('a', { href: brand.line.url, target: '_blank', rel: 'noopener', 'data-track-line': 'chat_welcome', text: tx('หรือคุยกับทีมงานทาง LINE', 'Or talk to our team on LINE') }))
      : h('p', { class: 'cp-note' }, svg('shield-check', 18), h('span', { text: NOTE })));
}

function draw() {
  const { log, reset } = ui!;
  reset.hidden = !turns.length;
  if (!turns.length) ui!.dlg.style.minHeight = '';
  log.replaceChildren(...(turns.length ? turns.flatMap((x) => [h('p', { class: 'cp-me', text: x.q }), replyEl(answer(x.q, x.slug, lang))]) : [welcome()]));
  toLast();
}
/** เลื่อนให้คำถามล่าสุดอยู่บนสุด: คำตอบยาวแค่ไหนก็อ่านจากต้นได้เลย */
function toLast(smooth = false) {
  const { log } = ui!;
  const me = [...log.querySelectorAll<HTMLElement>('.cp-me')].at(-1);
  log.scrollTo({ top: me ? me.offsetTop - 12 : 0, behavior: smooth && !still.matches ? 'smooth' : 'instant' as ScrollBehavior });
}

/** ส่งรูป/เสียง/ไฟล์: บอกว่าส่งแล้วเฉพาะเมื่อส่งถึงจริง · ของไม่ถูกจำข้ามหน้า */
async function sendMedia(items: Media[], text: string) {
  const { log, dlg } = ui!;
  if (busy) { clearTimeout(busy); busy = 0; draw(); }
  if (log.querySelector('.cp-hi')) { dlg.style.minHeight = `min(${dlg.offsetHeight}px, var(--cp-max))`; log.replaceChildren(); }
  const state = h('div', { class: 'cp-bot' }, h('div', { class: 'cp-say' }, h('p', { text: tx('กำลังส่ง', 'Sending') })));
  log.append(h('div', { class: 'cp-me cp-sent' }, ...items.map(preview), text ? h('p', { text }) : null), state);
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
  if (!turns.length) { ui.dlg.style.minHeight = `min(${ui.dlg.offsetHeight}px, var(--cp-max))`; ui.log.replaceChildren(); } // หน้าต่างไม่หดวูบตอนส่งคำถามแรก
  turns.push({ q, slug }); save();
  slug = r.slug;
  ui.reset.hidden = false;
  // กดปุ่มหัวข้อที่กำลังจะหายไป: ย้ายโฟกัสไปที่กล่องข้อความ คนใช้แป้นพิมพ์จะไม่หลุดออกจากแชต
  if (document.activeElement !== ui.input) ui.log.focus({ preventScroll: true });
  const wait = h('div', { class: 'cp-wait' }, h('i'), h('i'), h('i'), h('span', { class: 'cp-sr', text: tx('กำลังตอบ', 'Replying') }));
  ui.log.append(h('p', { class: 'cp-me', text: q }), wait);
  toLast(true);
  busy = window.setTimeout(() => {
    busy = 0;
    wait.replaceWith(replyEl(r));
    toLast(true);
  }, still.matches ? 0 : 450);
}

// ---------- ขนาดและตำแหน่ง ----------
/** มือถือ: สูงเท่าพื้นที่เหนือแป้นพิมพ์ · จอใหญ่: ลอยเหนือแถบซื้อถ้ามี */
let hadKbd = false;
function place() {
  if (!ui?.dlg.open) return;
  const s = ui.dlg.style, vv = visualViewport;
  if (full.matches) {
    const kbd = !!vv && innerHeight - vv.height > 140, low = innerHeight < 560;
    // แป้นพิมพ์เปิดหรือจอเตี้ย: ใช้พื้นที่ทั้งหมด · ปกติเว้นด้านบนไว้ให้เห็นหน้าเว็บ
    s.setProperty('--cp-b', kbd ? `${Math.max(0, root.clientHeight - vv!.offsetTop - vv!.height)}px` : '0px');
    s.setProperty('--cp-max', kbd ? `${vv!.height}px` : low ? '100dvh' : 'calc(100dvh - 88px)');
    if (ui.dlg.classList.toggle('kbd', kbd) !== hadKbd) { hadKbd = kbd; toLast(); } // แป้นพิมพ์เปิด/ปิด: คำตอบล่าสุดยังอยู่ในจอ
  } else {
    const bar = [...document.querySelectorAll<HTMLElement>('.buybar, .ph-bar')].map((b) => ({ r: b.getBoundingClientRect(), v: getComputedStyle(b) })).find((b) => b.v.display !== 'none' && b.v.visibility !== 'hidden' && b.r.height > 0 && b.r.top < innerHeight - 20);
    s.removeProperty('--cp-max');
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
  ui.dlg.close();
  root.classList.remove('chat-open', 'chat-full');
  if (refocus && opener?.isConnected) opener.focus({ preventScroll: true });
}

/** เปิดหน้าแชต q = คำถามแรก (ว่างได้) */
export function openPanel(q = '', withMedia = false) {
  if (!ui) { ui = build(withMedia); turns = load(); const l = turns.at(-1); if (l && pageProduct() === 'beta-oil') slug = answer(l.q, l.slug, lang).slug; }
  if (!ui.dlg.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    show();
    draw();
    // มือถือ: ไม่โฟกัสช่องพิมพ์ แป้นพิมพ์จะได้ไม่เด้งบังปุ่มหัวข้อ
    (full.matches || matchMedia('(pointer: coarse)').matches ? ui.title : ui.input).focus({ preventScroll: true });
  }
  if (q) say(q);
}
