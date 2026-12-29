// หลังบ้าน > รีวิว: รีวิวใหม่ขึ้นหน้าสินค้าทันที ร้านดูตามหลังแล้วซ่อนได้ (ลูกค้าเห็นเหตุผล และแก้ส่งใหม่ได้)
import { h, $, num } from '@/lib/admin/ui';
import { HEALTH_RE, reviewPhoto, starsEl, TAGS } from '@/lib/reviews';

type Review = { id: number; order_no: string; customer_name: string; product: string; province: string; rating: number; tags: string[]; body: string | null; name: string | null; photos: string[]; status: 'public' | 'hidden'; shop_note: string | null; seen: boolean; at: string; updated_at: string };
type Counts = { new: number; public: number; hidden: number };
type Deps = {
  call: <T>(fn: string, args?: Record<string, unknown>) => Promise<T>; token: () => Promise<string | null>;
  toast: (m: string, bad?: boolean) => void; errText: (e: unknown) => string; when: (s: string) => string; openOrder: (no: string) => void;
};
const VIEWS: [string, string][] = [['new', 'ยังไม่ได้ดู'], ['public', 'แสดงอยู่'], ['hidden', 'ซ่อนไว้'], ['', 'ทั้งหมด']];
const WHY = ['มีข้อความว่ารักษาหรือบรรเทาโรค ซึ่งกฎโฆษณาอาหารไม่ให้แสดง', 'มีข้อมูลส่วนตัว', 'มีคำไม่สุภาพ', 'ไม่เกี่ยวกับสินค้าหรือร้าน'];

export const initReviews = ({ call, token, toast, errText, when, openOrder }: Deps) => {
  let view = 'new';
  const badge = (c: Counts) => { const b = $('[data-badge-review]'); b.textContent = c.new ? num(c.new) : ''; b.hidden = !c.new; };
  const set = async (r: Review, status: Review['status'], note: string | null, ok: string) => {
    try { await call('admin_set_review', { p_id: r.id, p_status: status, p_seen: r.updated_at, p_note: note }); toast(ok); }
    catch (e) { toast(errText(e), true); }
    await load();
  };
  const card = (r: Review, t: string | null) => {
    const btn = (cls: string, text: string, fn: () => void) => { const b = h('button', { type: 'button', class: `b sm ${cls}` }, text); b.addEventListener('click', fn); return b; };
    const pics = h('div', { class: 'rpics' });
    r.photos.forEach(async (p) => { const u = await reviewPhoto(p, t); if (u) pics.append(h('a', { href: u, target: '_blank', rel: 'noopener' }, h('img', { src: u, alt: 'รูปจากลูกค้า' }))); });
    const no = h('button', { type: 'button', class: 'link' }, r.order_no); no.addEventListener('click', () => openOrder(r.order_no));
    const f = h('form', { class: 'rhide', hidden: true },
      h('label', {}, 'เหตุผลที่ซ่อน (ลูกค้าเห็นข้อความนี้)', h('select', { name: 'why' }, ...WHY.map((w) => h('option', { value: w }, w)), h('option', { value: '' }, 'อื่นๆ พิมพ์เอง'))),
      h('input', { name: 'own', maxlength: '300', placeholder: 'พิมพ์เหตุผล', 'aria-label': 'เหตุผลอื่น', hidden: true }),
      h('button', { class: 'b sm danger', type: 'submit' }, 'ยืนยันซ่อนรีวิว')) as HTMLFormElement;
    const why = $<HTMLSelectElement>('select', f), own = $<HTMLInputElement>('input', f);
    why.addEventListener('change', () => { own.hidden = !!why.value; if (!why.value) own.focus(); });
    f.addEventListener('submit', (e) => { e.preventDefault(); const n = why.value || own.value.trim(); if (!n) { toast('พิมพ์เหตุผลก่อน', true); own.focus(); return; } set(r, 'hidden', n, 'ซ่อนรีวิวแล้ว'); });
    const acts = h('div', { class: 'racts' },
      r.status === 'hidden' ? btn('primary', 'แสดงบนเว็บ', () => set(r, 'public', null, 'แสดงบนเว็บแล้ว'))
        : r.seen ? null : btn('', 'ดูแล้ว ไม่มีปัญหา', () => set(r, 'public', null, 'บันทึกว่าดูแล้ว')),
      r.status === 'public' ? btn('ghost', 'ซ่อนรีวิวนี้', () => { f.hidden = !f.hidden; if (!f.hidden) why.focus(); }) : null);
    return h('li', { class: 'rcard' },
      h('div', { class: 'r1' }, starsEl(r.rating, 18), h('span', { class: `st ${r.status === 'public' ? 's-delivered' : 's-cancelled'}` }, r.status === 'public' ? 'แสดงอยู่' : 'ซ่อนไว้'),
        r.seen ? null : h('span', { class: 'tag new' }, r.status === 'hidden' ? 'ลูกค้าแก้แล้ว' : 'ใหม่'),
        HEALTH_RE.test(`${r.body ?? ''} ${r.name ?? ''}`) ? h('span', { class: 'tag warn' }, 'มีคำเรื่องสุขภาพ อ่านก่อน') : null, h('small', {}, when(r.at))),
      h('b', {}, r.product),
      r.body ? h('p', { class: 'rbody' }, r.body) : null,
      r.tags.length ? h('p', { class: 'rtags' }, r.tags.map((k) => TAGS[k]?.[0]).filter(Boolean).join(' · ')) : null,
      r.photos.length ? pics : null,
      h('p', { class: 'rby' }, `ชื่อที่แสดง: ${r.name || 'ลูกค้า BetaOil'} · จ.${r.province} · ผู้สั่ง ${r.customer_name} `, no),
      r.status === 'hidden' && r.shop_note ? h('p', { class: 'warn' }, `เหตุผลที่ซ่อน: ${r.shop_note}`) : null, acts, f);
  };
  let run = 0;
  const load = async () => {
    const my = ++run;
    try {
      const [res, t] = [await call<{ counts: Counts; reviews: Review[] }>('admin_reviews', { p_view: view || null, p_limit: 100 }), await token()];
      if (my !== run) return;
      badge(res.counts);
      $('[data-rv-filters]').replaceChildren(...VIEWS.map(([k, label]) => {
        const n = k ? res.counts[k as keyof Counts] : res.counts.public + res.counts.hidden;
        const b = h('button', { type: 'button', 'aria-pressed': String(k === view), class: k === 'new' && n ? 'hot' : undefined }, label, h('b', {}, num(n)));
        b.addEventListener('click', () => { view = k; load(); }); return b;
      }));
      $('[data-rv-list]').replaceChildren(...res.reviews.map((r) => card(r, t)));
      const none = $('[data-rv-empty]'); none.hidden = res.reviews.length > 0; none.textContent = view === 'new' ? 'ดูครบแล้ว ไม่มีรีวิวใหม่' : 'ไม่มีรีวิวในหมวดนี้';
    } catch (e) { toast(errText(e), true); }
  };
  /** เลขรีวิวใหม่บนเมนู (ฐานข้อมูลยังไม่มีระบบรีวิว = ไม่แสดง ไม่แจ้ง) */
  const count = async () => { try { badge((await call<{ counts: Counts }>('admin_reviews', { p_view: 'new', p_limit: 1 })).counts); } catch { /* ไม่สำคัญพอจะแจ้ง */ } };
  return { load, count };
};
