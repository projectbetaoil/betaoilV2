// กราฟ SVG น้ำหนักเบาสำหรับแดชบอร์ดแอดมิน (ไม่ใช้ไลบรารี) · วาดใหม่ตามความกว้างจริงเมื่อขนาดเปลี่ยน
// ทุกกราฟ: ชี้/แตะ = tooltip · คลิก = เจาะดูรายการ · คีย์บอร์ด ← → เลื่อนจุด, Enter = เลือก
import { h, s } from './ui';

const ro = new WeakMap<Element, ResizeObserver>();
/** วาดตามความกว้าง host และวาดใหม่เมื่อขนาดเปลี่ยน */
const sized = (host: HTMLElement, draw: (w: number) => void) => {
  ro.get(host)?.disconnect();
  let last = 0;
  const run = () => { const w = Math.floor(host.clientWidth); if (w && w !== last) { last = w; draw(w); } };
  const o = new ResizeObserver(run); o.observe(host); ro.set(host, o);
  run();
};

const tip = (host: HTMLElement) => {
  let t = host.querySelector<HTMLElement>(':scope > .tip');
  if (!t) { t = h('div', { class: 'tip', role: 'status', 'aria-live': 'polite' }); host.append(t); }
  return {
    show(x: number, y: number, ...kids: (Node | string)[]) {
      t!.replaceChildren(...kids); t!.classList.add('on');
      const w = t!.offsetWidth, W = host.clientWidth;
      t!.style.left = `${Math.max(4, Math.min(W - w - 4, x - w / 2))}px`;
      t!.style.top = `${Math.max(0, y - t!.offsetHeight - 12)}px`;
    },
    hide() { t!.classList.remove('on'); },
  };
};

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v)); const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};

// ------------------------------------------------------------
// Sparkline (การ์ดตัวเลข)
// ------------------------------------------------------------
export const sparkline = (vals: number[], w = 96, hgt = 28) => {
  const max = Math.max(...vals, 1), min = Math.min(...vals, 0);
  const x = (i: number) => (i / Math.max(1, vals.length - 1)) * (w - 4) + 2;
  const y = (v: number) => hgt - 3 - ((v - min) / (max - min || 1)) * (hgt - 6);
  const d = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return s('svg', { class: 'spark', viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, 'aria-hidden': 'true' },
    s('path', { d: `${d}L${x(vals.length - 1)},${hgt}L${x(0)},${hgt}Z`, class: 'spark-fill' }),
    s('path', { d, class: 'spark-line' }),
    s('circle', { cx: x(vals.length - 1), cy: y(vals.at(-1) ?? 0), r: 2.5, class: 'spark-dot' }));
};

// ------------------------------------------------------------
// กราฟพื้นที่: ช่วงนี้ (เส้นทึบ) เทียบช่วงก่อน (เส้นประ)
// ------------------------------------------------------------
export type AreaPt = { tick: string; label: string; cur: number; prev: number };
export const areaChart = (host: HTMLElement, o: { pts: AreaPt[]; fmt: (n: number) => string; axis: (n: number) => string; curName: string; prevName: string; onPick?: (i: number) => void; picked?: number | null; height?: number }) => {
  const T = tip(host);
  sized(host, (W) => {
    const H = o.height ?? 260, L = 52, R = 12, TOP = 14, B = 28;
    const n = o.pts.length;
    const max = niceMax(Math.max(...o.pts.map((p) => Math.max(p.cur, p.prev)), 4));
    const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : (i / (n - 1)) * (W - L - R));
    const y = (v: number) => TOP + (1 - v / max) * (H - TOP - B);
    const line = (k: 'cur' | 'prev') => o.pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart', tabindex: 0, role: 'img', 'aria-label': `กราฟ ${o.curName} เทียบ ${o.prevName} ใช้ลูกศรซ้ายขวาเพื่อดูแต่ละจุด` });
    const grid = s('g', { class: 'grid' });
    for (let k = 0; k <= 4; k++) {
      const v = (max / 4) * k;
      grid.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v) }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, o.axis(v)));
    }
    const every = Math.ceil(n / Math.max(2, Math.floor((W - L - R) / 64)));
    o.pts.forEach((p, i) => {
      // ป้ายสุดท้ายแสดงเสมอ ป้ายที่ชิดเกินไปข้ามไป
      if (!(i % every === 0 || i === n - 1) || (i !== n - 1 && n > 1 && x(n - 1) - x(i) < 56)) return;
      grid.append(s('text', { x: x(i), y: H - 8, 'text-anchor': i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle' }, p.tick));
    });
    const id = `g${Math.random().toString(36).slice(2, 8)}`;
    svg.append(
      s('defs', {}, s('linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1 }, s('stop', { offset: 0, class: 'area-stop0' }), s('stop', { offset: 1, class: 'area-stop1' }))),
      grid,
      s('path', { d: line('prev'), class: 'line-prev' }),
      s('path', { d: `${line('cur')}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`, fill: `url(#${id})`, class: 'area' }),
      s('path', { d: line('cur'), class: 'line-cur' }),
    );
    if (o.picked != null && o.pts[o.picked]) svg.append(s('line', { x1: x(o.picked), x2: x(o.picked), y1: TOP, y2: H - B, class: 'picked' }));
    const cross = s('g', { class: 'cross', visibility: 'hidden' },
      s('line', { y1: TOP, y2: H - B }), s('circle', { r: 4.5, class: 'dot-prev' }), s('circle', { r: 5, class: 'dot-cur' }));
    svg.append(cross);
    let at = -1;
    const show = (i: number) => {
      at = i; const p = o.pts[i];
      cross.setAttribute('visibility', 'visible');
      cross.querySelector('line')!.setAttribute('x1', String(x(i))); cross.querySelector('line')!.setAttribute('x2', String(x(i)));
      const [cp, cc] = cross.querySelectorAll('circle');
      cp.setAttribute('cx', String(x(i))); cp.setAttribute('cy', String(y(p.prev)));
      cc.setAttribute('cx', String(x(i))); cc.setAttribute('cy', String(y(p.cur)));
      const d = p.prev ? ((p.cur - p.prev) / p.prev) * 100 : null;
      T.show(x(i), y(Math.max(p.cur, p.prev)),
        h('b', {}, p.label),
        h('span', { class: 'tr' }, h('i', { class: 'sw cur' }), `${o.curName} `, h('strong', {}, o.fmt(p.cur))),
        h('span', { class: 'tr' }, h('i', { class: 'sw prev' }), `${o.prevName} `, h('strong', {}, o.fmt(p.prev))),
        d != null ? h('span', { class: `delta ${d >= 0 ? 'up' : 'down'}` }, `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%`) : '',
        o.onPick ? h('small', {}, 'คลิกเพื่อดูออเดอร์') : '');
    };
    const hide = () => { at = -1; cross.setAttribute('visibility', 'hidden'); T.hide(); };
    const near = (ev: PointerEvent) => { const r = svg.getBoundingClientRect(); const px = ((ev.clientX - r.left) / r.width) * W; return Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1)))); };
    svg.addEventListener('pointermove', (ev) => show(near(ev)));
    svg.addEventListener('pointerleave', hide);
    svg.addEventListener('click', (ev) => o.onPick?.(near(ev as PointerEvent)));
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); show(Math.max(0, Math.min(n - 1, (at < 0 ? n - 1 : at + (ev.key === 'ArrowRight' ? 1 : -1))))); }
      else if ((ev.key === 'Enter' || ev.key === ' ') && at >= 0) { ev.preventDefault(); o.onPick?.(at); }
      else if (ev.key === 'Escape') hide();
    });
    host.replaceChildren(svg, host.querySelector('.tip') ?? '');
  });
};

// ------------------------------------------------------------
// แท่งแนวตั้ง (ฮิสโตแกรมช่วงราคา)
// ------------------------------------------------------------
export type Col = { label: string; value: number; tip: string; sub?: string };
export const columns = (host: HTMLElement, o: { cols: Col[]; axis: (n: number) => string; onPick?: (i: number) => void; picked?: number | null; height?: number }) => {
  const T = tip(host);
  sized(host, (W) => {
    const H = o.height ?? 220, L = 40, R = 8, TOP = 12, B = 40;
    const n = o.cols.length, top = Math.max(...o.cols.map((c) => c.value), 1);
    // นับจำนวน (จำนวนเต็ม) ให้เส้นแกนลงตัว
    const max = o.cols.every((c) => Number.isInteger(c.value)) && top < 100 ? Math.max(4, Math.ceil(top / 4) * 4) : niceMax(top);
    const slot = (W - L - R) / n, bw = Math.min(56, slot * 0.66);
    const y = (v: number) => TOP + (1 - v / max) * (H - TOP - B);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart' });
    const grid = s('g', { class: 'grid' });
    for (let k = 0; k <= 4; k++) { const v = (max / 4) * k; grid.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v) }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, o.axis(v))); }
    svg.append(grid);
    o.cols.forEach((c, i) => {
      const cx = L + slot * i + slot / 2, top = y(c.value), hh = Math.max(0, y(0) - top);
      const r = Math.min(4, hh / 2, bw / 2);
      const g = s('g', { class: `col${o.picked === i ? ' on' : ''}`, tabindex: 0, role: 'button', 'aria-label': `${c.label}: ${c.tip}`, 'aria-pressed': String(o.picked === i) },
        s('rect', { x: cx - slot / 2, y: TOP, width: slot, height: H - TOP - B + 4, class: 'hit' }),
        hh > 0 ? s('path', { d: `M${cx - bw / 2},${y(0)}V${top + r}Q${cx - bw / 2},${top} ${cx - bw / 2 + r},${top}H${cx + bw / 2 - r}Q${cx + bw / 2},${top} ${cx + bw / 2},${top + r}V${y(0)}Z`, class: 'bar' }) : '',
        s('text', { x: cx, y: H - 22, 'text-anchor': 'middle', class: 'xl' }, c.label),
        c.sub ? s('text', { x: cx, y: H - 7, 'text-anchor': 'middle', class: 'xs' }, c.sub) : '');
      const show = () => T.show(cx, top, h('b', {}, c.label), h('span', {}, c.tip), o.onPick ? h('small', {}, 'คลิกเพื่อดูออเดอร์') : '');
      g.addEventListener('pointerenter', show); g.addEventListener('focus', show);
      g.addEventListener('pointerleave', T.hide); g.addEventListener('blur', T.hide);
      g.addEventListener('click', () => o.onPick?.(i));
      g.addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter' || (ev as KeyboardEvent).key === ' ') { ev.preventDefault(); o.onPick?.(i); } });
      svg.append(g);
    });
    host.replaceChildren(svg, host.querySelector('.tip') ?? '');
  });
};

// ------------------------------------------------------------
// แถบแนวนอน (อันดับ) เป็น HTML: อ่านง่ายบนมือถือ ชื่อยาวได้
// ------------------------------------------------------------
export type HRow = { label: string; value: number; text: string; note?: string };
export const hbars = (host: HTMLElement, rows: HRow[], onPick?: (i: number) => void, picked?: number | null) => {
  const max = Math.max(...rows.map((r) => r.value), 1);
  host.replaceChildren(h('ol', { class: 'hbars' }, ...rows.map((r, i) => {
    const b = h(onPick ? 'button' : 'div', { class: `hb${picked === i ? ' on' : ''}`, ...(onPick ? { type: 'button', 'aria-pressed': String(picked === i) } : {}) },
      h('span', { class: 'hb-l' }, r.label),
      h('span', { class: 'hb-v' }, r.text, r.note ? h('small', {}, r.note) : ''),
      h('span', { class: 'hb-t', 'aria-hidden': 'true' }, h('span', { class: 'hb-f', style: `width:${Math.max(r.value > 0 ? 1.5 : 0, (r.value / max) * 100)}%` })));
    if (onPick) b.addEventListener('click', () => onPick(i));
    return h('li', {}, b);
  })));
};

// ------------------------------------------------------------
// ราคาต่อกล่อง: จุดราคาเต็ม (ขีดฆ่า) / ราคาตั้ง / ราคาจริงหลังส่วนลด ต่อแพ็กเกจ
// ------------------------------------------------------------
export type PriceRow = { label: string; compare: number | null; list: number; real: number; sold: string };
export const priceLadder = (host: HTMLElement, rows: PriceRow[], fmt: (n: number) => string) => {
  const T = tip(host);
  sized(host, (W) => {
    const rowH = 44, L = Math.min(150, W * 0.34), R = 16, TOP = 26, H = TOP + rows.length * rowH + 8;
    const max = niceMax(Math.max(...rows.map((r) => Math.max(r.compare ?? 0, r.list, r.real)), 1));
    const x = (v: number) => L + (v / max) * (W - L - R);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart ladder' });
    const grid = s('g', { class: 'grid' });
    for (let k = 0; k <= 4; k++) { const v = (max / 4) * k; grid.append(s('line', { x1: x(v), x2: x(v), y1: TOP - 6, y2: H - 6 }), s('text', { x: x(v), y: 12, 'text-anchor': k === 0 ? 'start' : k === 4 ? 'end' : 'middle' }, fmt(v))); }
    svg.append(grid);
    rows.forEach((r, i) => {
      const cy = TOP + i * rowH + rowH / 2;
      const g = s('g', { class: 'lrow', tabindex: 0, 'aria-label': `${r.label}: ราคาตั้ง ${fmt(r.list)} ต่อกล่อง ขายจริง ${fmt(r.real)} ต่อกล่อง` },
        s('rect', { x: 0, y: cy - rowH / 2, width: W, height: rowH, class: 'hit' }),
        s('text', { x: 0, y: cy - 2, class: 'll' }, r.label),
        s('text', { x: 0, y: cy + 14, class: 'xs' }, r.sold),
        r.compare ? s('line', { x1: x(r.list), x2: x(r.compare), y1: cy, y2: cy, class: 'save' }) : '',
        r.compare ? s('circle', { cx: x(r.compare), cy, r: 5, class: 'pt-compare' }) : '',
        s('circle', { cx: x(r.list), cy, r: 6, class: 'pt-list' }),
        s('circle', { cx: x(r.real), cy, r: 5, class: 'pt-real' }));
      const show = () => T.show(x(r.real), cy - 8, h('b', {}, r.label),
        r.compare ? h('span', { class: 'tr' }, h('i', { class: 'sw cmp' }), 'ราคาเต็ม ', h('strong', {}, fmt(r.compare))) : '',
        h('span', { class: 'tr' }, h('i', { class: 'sw lst' }), 'ราคาตั้ง ', h('strong', {}, fmt(r.list))),
        h('span', { class: 'tr' }, h('i', { class: 'sw cur' }), 'ขายจริง (หักส่วนลด) ', h('strong', {}, fmt(r.real))),
        r.compare ? h('small', {}, `ถูกกว่าราคาเต็ม ${Math.round((1 - r.list / r.compare) * 100)}%`) : '');
      g.addEventListener('pointerenter', show); g.addEventListener('focus', show);
      g.addEventListener('pointerleave', T.hide); g.addEventListener('blur', T.hide);
      svg.append(g);
    });
    host.replaceChildren(svg, host.querySelector('.tip') ?? '');
  });
};

// ------------------------------------------------------------
// Heatmap วัน × เวลา (สีเดียว อ่อน→เข้ม)
// ------------------------------------------------------------
export const heatmap = (host: HTMLElement, grid: { n: number; revenue: number }[][], rows: string[], fmtTip: (d: number, slot: number, c: { n: number; revenue: number }) => string, onPick?: (d: number, slot: number) => void) => {
  const max = Math.max(...grid.flat().map((c) => c.n), 1);
  const order = [1, 2, 3, 4, 5, 6, 0]; // เริ่มวันจันทร์
  const T = tip(host);
  const table = h('div', { class: 'heat', role: 'grid', 'aria-label': 'จำนวนออเดอร์ตามวันและเวลา' },
    h('span', {}), ...Array.from({ length: 12 }, (_, k) => h('span', { class: 'hh' }, k % 3 === 0 ? `${String(k * 2).padStart(2, '0')}` : '')),
    ...order.flatMap((d) => [h('span', { class: 'hd' }, rows[d]), ...grid[d].map((c, k) => {
      const lv = c.n ? Math.ceil((c.n / max) * 5) : 0;
      const b = h('button', { type: 'button', class: `hc l${lv}`, 'aria-label': fmtTip(d, k, c) });
      const show = () => { const r = b.getBoundingClientRect(), hr = host.getBoundingClientRect(); T.show(r.left - hr.left + r.width / 2, r.top - hr.top, fmtTip(d, k, c)); };
      b.addEventListener('pointerenter', show); b.addEventListener('focus', show);
      b.addEventListener('pointerleave', T.hide); b.addEventListener('blur', T.hide);
      b.addEventListener('click', () => onPick?.(d, k));
      return b;
    })]));
  const legend = h('div', { class: 'heat-legend' }, 'น้อย', ...[0, 1, 2, 3, 4, 5].map((l) => h('i', { class: `hc l${l}` })), 'มาก');
  host.replaceChildren(table, legend, host.querySelector('.tip') ?? '');
};
