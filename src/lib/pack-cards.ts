// การ์ดเลือกชุดแบบปัด (src/components/product/PackCards.astro) ใช้ร่วมกันที่หน้าแรกและหน้าสินค้าทุกตัว
// คืน { index, qty, reset, select, flush } ให้หน้าที่เรียกใช้สั่งและอ่านชุดที่ลูกค้าเห็นอยู่ได้
import { addToCart, cartFull } from '@/lib/cart-add';
import { track, itemOf } from '@/lib/track';

type Options = { location: string; defer?: boolean; onChange?: (i: number, card: HTMLElement) => void };

export function initPackCards(f: HTMLElement, { location: where, defer, onChange }: Options) {
  const max = Number(f.dataset.max) || 20;
  const unit = f.dataset.unit || 'กล่อง';
  const isEn = document.documentElement.lang.startsWith('en');
  // ใส่จุลภาคเอง: Intl ต้องโหลดข้อมูลภาษาครั้งแรก ทำให้หน้าค้างช่วงเปิดบนมือถือช้า
  const fmt = (n: number) => `฿${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',')}`;
  const row = f.querySelector<HTMLElement>('[data-row]')!;
  const cards = [...f.querySelectorAll<HTMLElement>('[data-card]')];
  const dots = [...f.querySelectorAll<HTMLButtonElement>('[data-dot]')];
  const [prev, next] = f.querySelectorAll<HTMLButtonElement>('[data-go]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // หน้าแรกบนคอม: เห็นครบทุกใบ ไม่ต้องเลื่อน (data-wide) · หน้าสินค้าอยู่ในคอลัมน์แคบ จึงปัดเหมือนมือถือทุกขนาดจอ
  const wide = 'wide' in f.dataset ? matchMedia('(min-width: 1100px)') : { matches: false };
  let cur = Number(f.dataset.start) || 0, touched = false, timer = 0, told = cur, wait = 0;
  // แจ้งหน้าที่เรียกใช้เมื่อหยุดปัดแล้ว ปัดผ่านหลายใบจึงแจ้งครั้งเดียว · flush = แจ้งทันที (ก่อนใส่ตะกร้า)
  const flush = () => { clearTimeout(wait); if (told !== cur) { told = cur; onChange?.(cur, cards[cur]); } };

  const mark = (i: number) => {
    cur = i;
    cards.forEach((c, k) => c.classList.toggle('on', k === i));
    dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    prev.disabled = i === 0; next.disabled = i === cards.length - 1;
    clearTimeout(wait); wait = window.setTimeout(flush, 120);
  };
  // เลื่อนเฉพาะแถวการ์ด ไม่ใช้ scrollIntoView เพราะทำให้ทั้งหน้าขยับ
  const go = (i: number, smooth = true) => {
    const c = cards[Math.max(0, Math.min(cards.length - 1, i))];
    row.scrollTo({ left: c.offsetLeft - (row.clientWidth - c.offsetWidth) / 2, behavior: smooth && !calm.matches ? 'smooth' : 'instant' });
  };
  const picked = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => { const c = cards[cur]; track('select_item', { pack_boxes: Number(c.dataset.boxes), items: [itemOf(c.dataset.sku!, Number(c.dataset.price))] }); }, 600);
  };
  let raf = 0;
  row.addEventListener('scroll', () => {
    raf ||= requestAnimationFrame(() => {
      raf = 0;
      if (wide.matches) return;
      const mid = row.scrollLeft + row.clientWidth / 2;
      let best = 0, d = Infinity;
      cards.forEach((c, k) => { const x = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (x < d) { d = x; best = k; } });
      if (best !== cur) mark(best);
      if (!touched) return;
      picked();
    });
  }, { passive: true });
  row.addEventListener('pointerdown', () => { touched = true; }, { passive: true });
  [prev, next].forEach((b) => b.addEventListener('click', () => { touched = true; go(cur + Number(b.dataset.go)); }));
  dots.forEach((d, i) => d.addEventListener('click', () => { touched = true; go(i); }));
  // แตะการ์ดใบข้างที่โผล่มาครึ่งใบ = เลื่อนมาตรงกลางก่อน ไม่ใส่ตะกร้าโดยไม่ตั้งใจ (คีย์บอร์ดและโปรแกรมอ่านจอ detail = 0 กดปุ่มได้ทันที)
  row.addEventListener('click', (e) => {
    const i = cards.findIndex((c) => c.contains(e.target as Node));
    // คอม: กดตรงไหนของการ์ดก็เลือกใบนั้น (กรอบทองย้ายตาม) ปุ่มในการ์ดยังทำงานตามปกติ
    if (wide.matches) { if (i >= 0 && i !== cur) { mark(i); picked(); } return; }
    if (!e.detail) return;
    if (i < 0 || i === cur) return;
    // แท็บเล็ต: การ์ดข้างๆ เห็นเต็มใบอยู่แล้ว กดปุ่มในใบนั้นได้เลย ไม่ต้องกดสองครั้ง
    const c = cards[i].getBoundingClientRect(), r = row.getBoundingClientRect();
    if (c.left >= r.left && c.right <= r.right && (e.target as Element).closest('button')) { go(i); return; }
    e.preventDefault(); e.stopPropagation(); go(i);
  }, true);

  const FAV = 'betaoil-fav-sets';
  let favs: string[] = [];
  try { const v = JSON.parse(localStorage.getItem(FAV) || '[]'); if (Array.isArray(v)) favs = v; } catch { /* อ่านไม่ได้ = ยังไม่มีชุดที่ถูกใจ */ }
  const resets: (() => void)[] = [];
  cards.forEach((c) => {
    const sku = c.dataset.sku!, price = Number(c.dataset.price), b = Number(c.dataset.boxes), full = Number(c.dataset.full);
    const q = <T extends HTMLElement>(x: string) => c.querySelector<T>(x)!;
    const out = q<HTMLOutputElement>('output'), [minus, plus] = c.querySelectorAll<HTMLButtonElement>('[data-q]');
    const btn = q('[data-add]'), label = q('[data-add-label]'), idle = label.textContent, fav = q('[data-fav]');
    const paint = (n: number) => {
      out.value = String(n);
      minus.disabled = n <= 1; plus.disabled = n >= max;
      q('[data-total]').textContent = fmt(price * n);
      if (full) q('[data-ft]').textContent = fmt(full * n);
      if (isEn) q('[data-unit]').textContent = n === 1 ? 'set' : 'sets';
      q('[data-sum]').textContent = isEn ? `${b * n} ${b * n === 1 ? 'box' : 'boxes'} total` : `รวม ${b * n} ${unit}`;
    };
    resets.push(() => paint(1));
    [minus, plus].forEach((x) => x.addEventListener('click', () => paint(Math.max(1, Math.min(max, Number(out.value) + Number(x.dataset.q))))));
    btn.addEventListener('click', () => {
      const qty = Number(out.value);
      const { got, short } = addToCart(sku, qty);
      if (got) track('add_to_cart', { currency: 'THB', value: price * got, location: where, items: [itemOf(sku, price, got)] });
      label.textContent = short ? cartFull() : isEn ? 'Added ✓' : 'ใส่แล้ว ✓';
      setTimeout(() => { label.textContent = idle; }, 1400);
      paint(1);
      dispatchEvent(new CustomEvent('cart:open', { detail: { highlight: got ? sku : undefined, short } }));
    });
    fav.setAttribute('aria-pressed', String(favs.includes(sku)));
    fav.addEventListener('click', () => {
      const on = !favs.includes(sku);
      favs = on ? [...favs, sku] : favs.filter((x) => x !== sku);
      fav.setAttribute('aria-pressed', String(on));
      try { localStorage.setItem(FAV, JSON.stringify(favs)); } catch { /* โหมดส่วนตัวบางเครื่องเขียนไม่ได้ */ }
    });
  });

  mark(cur);
  // หมุนจอหรือเปลี่ยนขนาด: ใบเดิมยังอยู่ตรงกลาง (ครั้งแรกที่รู้ขนาดจริงก็ใช้ตัวเดียวกัน)
  let w = 0;
  new ResizeObserver(() => { if (row.clientWidth && row.clientWidth !== w) { w = row.clientWidth; go(cur, false); } }).observe(row);
  // โหลดภาพล่วงหน้าราว 1.5 จอ รวมการ์ดที่ยังอยู่นอกจอด้านข้าง
  const pre = new IntersectionObserver((es) => {
    if (!es.some((x) => x.isIntersecting)) return;
    f.querySelectorAll<HTMLImageElement>('img').forEach((im) => (im.loading = 'eager'));
    pre.disconnect();
  }, { rootMargin: '150% 0px' });
  // defer = รอหน้าโหลดเสร็จก่อน ไม่ให้แย่งเน็ตกับภาพหลักของหน้า (หน้าสินค้า)
  !defer || document.readyState === 'complete' ? pre.observe(f) : addEventListener('load', () => pre.observe(f), { once: true });
  // เห็นส่วนเลือกชุดครั้งแรก (ครั้งเดียวต่อการเปิดหน้า)
  const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { track('view_package_options', { location: where }); io.disconnect(); } }, { threshold: 0.3 });
  io.observe(f);

  return {
    index: () => cur,
    qty: () => Number(cards[cur].querySelector('output')!.value) || 1,
    reset: (i: number) => resets[i]?.(),
    select: (i: number, smooth = true) => { if (!cards[i]) return; if (smooth && !wide.matches) { go(i); return; } mark(i); go(i, false); flush(); },
    flush,
  };
}
