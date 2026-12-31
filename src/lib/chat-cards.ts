// การ์ดสินค้าในแชต: AI บอกแค่รหัสสินค้ากับจำนวน ชื่อ รูป ราคา และวิธีทานอ่านจากข้อมูลบนเว็บเท่านั้น
// หาไม่เจอหรือยังไม่เปิดขาย = ไม่วาด (ห้ามเดาราคา)
import { findSku, skuOf } from '@/data/catalog';
import { findProduct } from '@/data/products';
import { siteFor } from '@/i18n/data';
import { bahtFmt, countEn, type Lang } from '@/i18n';
import { lp } from '@/i18n/client';
import { nameOf } from '@/lib/chat-answers';
import { room } from '@/lib/cart';
import { h, svg } from '@/lib/chat-dom';
import { thumb } from '@/lib/thumb';
import type { Card, Item } from '../../supabase/functions/chat-nuch/contract.ts';
import { daysOf, DOSES } from '../../supabase/functions/chat-nuch/catalog.ts';

const FIRST = 3; // ชุดเล็กสุดที่เห็นทันที ที่เหลืออยู่หลังปุ่ม
/** ภาพย่อ 240 ของสินค้าอื่น → ขนาด 480 สำหรับการ์ดใบเดียวที่ภาพใหญ่กว่า */
const big = (src: string) => src.replace(/(\/images\/products\/.+)-240\.webp$/, '$1-480.webp');
type Pack = { sku: string; name: string; count: string; price: string; days: string; dosage: string; image: string };
export type CardProps = { card: Card; /** ชุดที่ใส่ตะกร้าไปแล้ว = การ์ดล็อก */ picked?: string; lang: Lang; /** false = ตะกร้าเต็ม */ onPick: (sku: string) => boolean; onAsk: (q: string) => void };

const span = ([lo, hi]: [number, number]) => (lo === hi ? `${lo}` : `${lo}–${hi}`);
function dosageOf(slug: string, lang: Lang) {
  if (lang === 'th') return findProduct(slug)?.dosage ?? '';
  const own = siteFor('en').product;
  if (slug === own.slug) return own.dosage;
  const dose = DOSES[slug];
  return dose ? `Take ${span(dose.perDay)} a day` : '';
}
/** null = ไม่มีขายบนเว็บ */
function packOf({ slug, boxes }: Item, lang: Lang): Pack | null {
  const sku = skuOf(slug, boxes), hit = findSku(sku), p = findProduct(slug);
  if (!p || p.status !== 'active' || hit?.variant.price == null) return null;
  const days = daysOf(slug, boxes);
  return {
    sku, name: nameOf(p, lang), image: thumb(hit.variant.image), dosage: dosageOf(slug, lang),
    count: lang === 'en' ? countEn(boxes, p.unit) : `${boxes} ${p.unit}`,
    price: `${bahtFmt(hit.variant.price, lang)} ${lang === 'en' ? 'baht' : 'บาท'}`,
    days: days ? `${span(days)} ${lang === 'en' ? 'days' : 'วัน'}` : '',
  };
}

let group = 0; // ชื่อกลุ่มปุ่มเลือกต้องไม่ซ้ำกันระหว่างการ์ด

/** การ์ดกับช่องผลใต้การ์ด · ว่าง = ไม่มีชุดที่วาดได้
 *  เลือกแล้วแก้ในที่เดิม ห้ามวาดใหม่หรือเลื่อนจอ: นิ้วที่แตะซ้ำต้องไม่โดนลิงก์ไปตะกร้า */
export function cardEls({ card, picked, lang, onPick, onAsk }: CardProps): HTMLElement[] {
  const t = (th: string, en: string) => (lang === 'en' ? en : th);
  const items = card.layout === 'single' ? [card.item] : card.items;
  const offers = items.flatMap((i) => packOf(i, lang) ?? []);
  if (!offers.length) return [];
  const name = `cp-pack-${++group}`;
  const compare = offers.length > 1;
  const radio = (p: Pack, on: boolean) => h('input', { type: 'radio', name, value: p.sku, checked: on, disabled: !!picked });

  const go = h('button', { type: 'button', class: 'cp-go' });
  const ask = h('button', { type: 'button', class: 'cp-ask', text: t('ถามเพิ่ม', 'Ask more') });
  const acts = h('div', { class: 'cp-acts' }, go, ask);
  let packs: Pack[], body: HTMLElement[], show = (_: Pack) => {};

  if (compare) {
    packs = offers;
    body = [h('fieldset', { class: 'cp-opts' }, h('legend', { class: 'cp-sr', text: t('เลือก 1 อย่าง', 'Choose one') }), ...packs.map((p) =>
      h('label', { class: 'cp-opt' }, radio(p, p.sku === picked), h('img', { src: p.image, alt: '', width: 84, height: 64 }),
        h('span', {}, h('span', { class: 'cp-opt-top' }, h('b', { text: p.name }), h('b', { class: 'cp-nb', text: p.price })),
          h('span', { class: 'cp-sub', text: [p.count, p.dosage].filter(Boolean).join(' · ') })),
        h('span', { class: 'cp-dot', 'aria-hidden': 'true' }, svg('check', 18)))))];
  } else {
    const first = offers[0]!, slug = first.sku.slice(0, first.sku.lastIndexOf(':'));
    packs = findSku(first.sku)!.product.variants.flatMap((v) => packOf({ slug, boxes: v.units }, lang) ?? []).sort((a, b) => findSku(a.sku)!.variant.units - findSku(b.sku)!.variant.units);
    const chosen = picked ?? first.sku;
    const open = packs.findIndex((p) => p.sku === chosen) >= FIRST;
    const sets = packs.map((p, i) => h('label', { class: 'cp-set', hidden: i >= FIRST && !open }, radio(p, p.sku === chosen),
      h('b', { text: p.count }), p.days && h('span', { class: 'cp-sub', text: p.days }), h('b', { class: 'cp-nb', text: p.price })));
    const more = packs.length > FIRST && !open && !picked && h('button', { type: 'button', class: 'cp-more', text: t('ชุดใหญ่กว่านี้', 'Larger sets') });
    if (more) more.addEventListener('click', () => { sets.forEach((s) => { s.hidden = false; }); more.remove(); sets[FIRST]!.querySelector('input')!.focus({ preventScroll: true }); });
    const img = h('img', { src: big(first.image), alt: '', width: 112, height: 84 });
    show = (p) => { img.src = big(p.image); };
    body = [h('div', { class: 'cp-card-top' }, img, h('div', {}, h('h3', { text: first.name }), first.dosage && h('p', { text: first.dosage }))),
      h('fieldset', { class: 'cp-sets' }, h('legend', { class: 'cp-sr', text: t('เลือกจำนวน', 'Choose a quantity') }), ...sets)];
    if (more) body.push(more);
  }

  const el = h('section', { class: `cp-card${compare ? ' cp-list' : ''}`, 'aria-label': t('สินค้าที่แนะนำ', 'Suggested products') }, ...body, acts);
  const current = () => packs.find((p) => p.sku === el.querySelector<HTMLInputElement>('input:checked')?.value);
  let full = false;
  const sync = () => {
    const p = current();
    if (p) show(p);
    go.disabled = !p || !!picked || full;
    go.classList.toggle('done', !!picked);
    go.replaceChildren(...(picked ? [svg('check', 22), t('เลือกแล้ว', 'Added')] : [full ? t('ตะกร้าเต็มแล้ว', 'Cart is full') : p ? t('เลือกชุดนี้', 'Choose this set') : t('แตะเลือก 1 อย่าง', 'Tap to choose one')]));
  };
  const retry = () => { full = false; result.replaceChildren(); sync(); };
  el.addEventListener('change', retry);
  // ตะกร้าเปลี่ยน (chat-panel.ts): ลบของจนมีที่ว่างแล้ว กดได้อีก
  el.addEventListener('cart', () => { const p = current(); if (full && p && room(p.sku)) retry(); });
  // จองที่ไว้ตั้งแต่ก่อนเลือก (chat-panel.css) ผลจึงขึ้นโดยไม่ต้องเลื่อนจอ
  const result = h('div', { class: 'cp-result', role: 'status', tabindex: -1 });
  const tell = (text: string) => result.replaceChildren(h('p', { class: 'cp-added', text }), h('a', { class: 'cp-edit', href: lp('/cart/'), text: t('แก้จำนวนในตะกร้า', 'Change quantity in cart') }));
  const added = (p: Pack) => tell(t(`ใส่ ${p.name} ${p.count} ${p.price} ในตะกร้าแล้ว`, `${p.name}, ${p.count}, ${p.price} is in your cart.`));
  go.addEventListener('click', () => {
    const p = current();
    if (!p || picked) return;
    if (onPick(p.sku)) {
      picked = p.sku;
      el.querySelectorAll('input').forEach((i) => { i.disabled = true; });
      sync(); added(p);
    } else { full = true; sync(); tell(t('ตะกร้าเต็มแล้ว ชุดนี้ใส่เพิ่มไม่ได้', 'Your cart is full. This set could not be added.')); }
    result.focus({ preventScroll: true }); // ไม่โฟกัสลิงก์: กด Enter ซ้ำจะได้ไม่หลุดไปตะกร้า
  });
  ask.addEventListener('click', () => {
    const p = current();
    const about = (p ? [p] : packs).map((x) => `${x.name} ${x.count}`).join(', ');
    onAsk(t(`ขอถามเพิ่มเรื่อง ${about}`, `I have a question about ${about}`));
  });
  sync();

  const done = picked && packs.find((p) => p.sku === picked);
  if (done) added(done);
  return [el, result];
}
