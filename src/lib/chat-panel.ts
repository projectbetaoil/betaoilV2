// หน้าแชตของเว็บ: โหลดเมื่อกดปุ่มแชตครั้งแรกเท่านั้น (src/lib/chat.ts) จึงไม่ทำให้หน้าแรกช้าลง
// - มือถือ (กว้าง < 720px หรือจอแนวนอนเตี้ย): แผ่นเลื่อนจากล่าง สูงเท่าที่ใช้ ยังเห็นหน้าเว็บด้านบน แตะตรงนั้นเพื่อปิด ขยับตามแป้นพิมพ์ · ปุ่มย้อนกลับบน Android ปิดแชต ไม่ออกจากหน้า
// - แท็บเล็ต/คอม: หน้าต่างลอยมุมขวาล่าง ยังเลื่อนและกดหน้าเว็บข้างหลังได้
// - ออกแบบให้ผู้สูงอายุ: ตัวอักษร 20px ปุ่มสูง 52px ขึ้นไป เปิดมามีแค่ 4 เรื่องให้เลือก ปุ่มปิดมีคำว่า "ปิด" ทุกเรื่องกดเลือกได้ ไม่ต้องพิมพ์
// - คำตอบมาจาก src/lib/chat-answers.ts · ประวัติแชตเก็บใน sessionStorage ของแท็บนี้ ปิดแท็บแล้วหาย
import '@/styles/chat-panel.css';
import { icon, type IconName } from '@/lib/icons';
import { answer, pageProduct, productOf, type Card, type Link, type Reply } from '@/lib/chat-answers';
import { activeProducts } from '@/data/products';
import { siteFor } from '@/i18n/data';
import { packLabelEn } from '@/i18n';
import { add, baht } from '@/lib/cart';
import { findSku, skuOf } from '@/data/catalog';
import { thumb } from '@/lib/thumb';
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
function cardOf(c: Card): HTMLElement {
  switch (c.kind) {
    case 'packs': {
      const p = productOf(c.slug);
      return h('ul', { class: 'cp-packs' }, ...p.packs.filter((k) => k.price != null).map((k) => {
        const sku = skuOf(p.slug, k.boxes), label = isEn() ? packLabelEn(k.boxes) : k.label;
        const badge = isEn() ? null : k.badge;
        return h('li', {},
          h('img', { src: thumb(findSku(sku)?.variant.image), alt: '', width: 60, height: 60, loading: 'lazy' }),
          h('div', {},
            h('p', {}, h('b', { text: label }), badge ? h('em', { text: badge }) : null),
            h('p', {}, h('strong', { text: baht(k.price!) }), k.boxes > 1 ? h('span', { text: `${tx(`${p.unit}ละ`, 'each')} ${baht(Math.round(k.price! / k.boxes))}` }) : null)),
          h('button', { type: 'button', 'data-add': sku, 'aria-label': tx(`ใส่ตะกร้า ${label}`, `Add ${label} to cart`), text: tx('ใส่ตะกร้า', 'Add') }));
      }));
    }
    case 'products':
      return h('ul', { class: 'cp-prods' }, ...activeProducts.map((p) => h('li', {}, h('a', { href: p.url },
        h('img', { src: p.image, alt: '', width: 48, height: 48, loading: 'lazy' }),
        h('span', { text: isEn() ? (p.name.match(/\(([^)]+)\)/)?.[1] ?? p.shortName) : p.shortName }), svg('chevron-right', 18)))));
    case 'facts':
      return h('dl', { class: 'cp-facts' }, ...c.rows.map(([k, v]) => h('div', {}, k ? h('dt', { text: k }) : null, h('dd', { text: v }))));
    case 'line':
      return h('a', { class: 'cp-line', href: lineHref(c.q), target: '_blank', rel: 'noopener', 'data-track-line': 'chat_answer' }, svg('message-circle', 22), c.q ? tx('ส่งคำถามให้ทีมงานทาง LINE', 'Send this to our team on LINE') : tx('คุยกับทีมงานทาง LINE', 'Chat with our team on LINE'));
    case 'call':
      return h('a', { class: 'cp-call', href: `tel:${c.tel}` }, svg('phone', 22), c.label);
  }
}
const linkOf = (l: Link) => h('a', { class: 'cp-link', href: l.href, ...(l.external ? { target: '_blank', rel: 'noopener' } : {}) }, h('span', { text: l.label }), svg('arrow-right', 18));

function replyEl(r: Reply) {
  return h('div', { class: 'cp-bot' },
    h('div', { class: 'cp-say' }, ...r.text.map((x) => h('p', { text: x }))),
    r.card && cardOf(r.card),
    ...(r.links ?? []).filter((l) => l.href !== location.pathname).map(linkOf));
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

function build() {
  const title = h('h2', { id: 'cp-h', tabindex: -1, text: chat.name });
  const reset = h('button', { type: 'button', class: 'cp-reset', 'data-reset': true, hidden: true }, svg('refresh-cw', 18), tx('เริ่มใหม่', 'Restart'));
  const log = h('div', { class: 'cp-log', role: 'log', 'aria-live': 'polite', 'aria-label': tx('ข้อความแชต', 'Chat messages'), tabindex: 0 });
  const input = h('textarea', { id: 'cp-in', rows: 1, maxlength: 300, enterkeyhint: 'send', autocomplete: 'off', placeholder: tx('พิมพ์คำถาม', 'Type a question'), 'aria-label': tx('พิมพ์คำถาม', 'Type a question') });
  const send = h('button', { type: 'submit', class: 'cp-send', disabled: true }, svg('arrow-up', 22, 2.4), h('span', { text: tx('ส่ง', 'Send') }));
  const form = h('form', { class: 'cp-form' }, input, send);
  const dlg = h('dialog', { class: 'cp', 'aria-labelledby': 'cp-h' },
    h('header', { class: 'cp-head' },
      h('img', { src: '/images/d/gel@2x.webp', alt: '', width: 44, height: 44 }),
      h('div', {}, title, h('p', { text: chat.status })),
      h('button', { type: 'button', class: 'cp-x', 'data-close': true, 'aria-label': tx('ปิดแชต', 'Close chat') }, svg('x', 22, 2.4), h('span', { text: tx('ปิด', 'Close') }))),
    log,
    h('footer', { class: 'cp-foot' }, form,
      h('div', { class: 'cp-more' },
        h('a', { href: brand.line.url, target: '_blank', rel: 'noopener', 'data-track-line': 'chat_footer' }, svg('message-circle', 18), tx('คุยกับทีมงานทาง LINE', 'Talk to our team on LINE')), reset)));
  document.body.append(dlg);

  dlg.addEventListener('click', (e) => {
    const el = e.target as Element;
    if (el.closest('[data-close]')) return close();
    if (el === dlg && dlg.matches(':modal')) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom) return close(); } // แตะหน้าเว็บด้านบน
    if (el.closest('[data-reset]')) { turns = []; save(); slug = pageProduct(); clearTimeout(busy); busy = 0; draw(); title.focus({ preventScroll: true }); return; }
    const ask = el.closest<HTMLElement>('[data-ask]');
    if (ask) return say(ask.dataset.ask!);
    const b = el.closest<HTMLElement>('[data-add]');
    if (b) {
      add(b.dataset.add!, 1);
      if (dlg.matches(':modal')) close(false); // มือถือ: แชตเต็มจออยู่ ปิดก่อนแล้วเปิดตะกร้า (แชตยังอยู่ เปิดกลับมาคุยต่อได้)
      dispatchEvent(new CustomEvent('cart:open', { detail: { highlight: b.dataset.add } }));
    }
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Esc / ปุ่มย้อนกลับบน Android
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.matches(':modal')) { e.stopPropagation(); close(); } });

  const size = () => { send.disabled = !input.value.trim(); input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight + 2, 132)}px`; };
  input.addEventListener('input', size);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.value = ''; size(); say(q);
  });
  return { dlg, title, reset, log, input };
}

const chip = (q: string) => h('button', { type: 'button', 'data-ask': q, text: q });

function welcome() {
  const p = productOf(pageProduct());
  return h('div', { class: 'cp-hi' },
    h('h3', { text: tx('สวัสดีค่ะ น้องนุชเองค่ะ', 'Hello, I am Nong Nuch') }),
    h('p', { text: isEn() ? 'What would you like to know? Pick a topic, or type your question below.' : `อยากรู้เรื่องไหนของ ${p.shortName} กดเลือกหรือพิมพ์ถามได้เลย` }),
    h('div', { class: 'cp-topics' }, ...TOPICS.map((x) => h('button', { type: 'button', 'data-ask': x.q }, svg(x.icon, 24, 1.8), h('span', { text: x.label })))),
    h('p', { class: 'cp-note' }, svg('shield-check', 18), h('span', { text: NOTE })));
}

function draw() {
  const { log, reset } = ui!;
  reset.hidden = !turns.length;
  if (!turns.length) ui!.dlg.style.minHeight = '';
  log.replaceChildren(...(turns.length ? turns.flatMap((x) => [h('p', { class: 'cp-me', text: x.q }), replyEl(answer(x.q, x.slug, lang))]) : [welcome()]));
  const last = turns.at(-1);
  if (last) addChips(answer(last.q, last.slug, lang).chips);
  toLast();
}
/** คำถามแนะนำ ต่อท้ายคำตอบล่าสุดเท่านั้น */
function addChips(list: string[] = []) {
  ui!.log.querySelector('.cp-chips')?.remove();
  if (list.length) ui!.log.append(h('div', { class: 'cp-chips', role: 'group', 'aria-label': tx('คำถามแนะนำ', 'Suggested questions') }, ...list.map(chip)));
}
/** เลื่อนให้คำถามล่าสุดอยู่บนสุด: คำตอบยาวแค่ไหนก็อ่านจากต้นได้เลย */
function toLast(smooth = false) {
  const { log } = ui!;
  const me = [...log.querySelectorAll<HTMLElement>('.cp-me')].at(-1);
  log.scrollTo({ top: me ? me.offsetTop - 12 : 0, behavior: smooth && !still.matches ? 'smooth' : 'instant' as ScrollBehavior });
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
  // กดปุ่มที่กำลังจะหายไป (หัวข้อ/คำถามแนะนำ): ย้ายโฟกัสไปที่กล่องข้อความ คนใช้แป้นพิมพ์จะไม่หลุดออกจากแชต
  if (document.activeElement !== ui.input) ui.log.focus({ preventScroll: true });
  addChips();
  const wait = h('div', { class: 'cp-wait' }, h('i'), h('i'), h('i'), h('span', { class: 'cp-sr', text: tx('กำลังตอบ', 'Replying') }));
  ui.log.append(h('p', { class: 'cp-me', text: q }), wait);
  toLast(true);
  busy = window.setTimeout(() => {
    busy = 0;
    wait.replaceWith(replyEl(r));
    addChips(r.chips);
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
  ui.dlg.close();
  root.classList.remove('chat-open', 'chat-full');
  if (refocus && opener?.isConnected) opener.focus({ preventScroll: true });
}

/** เปิดหน้าแชต q = คำถามแรก (ว่างได้) */
export function openPanel(q = '') {
  if (!ui) { ui = build(); turns = load(); const l = turns.at(-1); if (l && pageProduct() === 'beta-oil') slug = answer(l.q, l.slug, lang).slug; }
  if (!ui.dlg.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    show();
    draw();
    // มือถือ: ไม่โฟกัสช่องพิมพ์ แป้นพิมพ์จะได้ไม่เด้งบังปุ่มหัวข้อ
    (full.matches || matchMedia('(pointer: coarse)').matches ? ui.title : ui.input).focus({ preventScroll: true });
  }
  if (q) say(q);
}
