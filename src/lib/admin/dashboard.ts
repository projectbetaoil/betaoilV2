// แดชบอร์ดแอดมิน: ภาพรวม / วิเคราะห์ราคาและยอดขาย / ลูกค้า
// ข้อมูลจากฐานข้อมูล (admin_analytics, admin_customers, admin_get_customer) หรือข้อมูลตัวอย่างเมื่อเปิดโหมดสาธิต
import { $, h, baht, bahtShort, num, pct, change, dLong, dTime, dShort, ago, telFmt, STATUS, PAY, PAYST, payKey, CHANNEL, TH_DOW, TH_DOW_LONG, DAY, downloadCsv } from './ui';
import { RANGES, buckets, fetchFrom, series, totals, insights, packageStats, priceBands, groupBy, heat, fulfilment, hoursText, boxesOf, live, demoData, type Range, type Analytics, type AOrder, type Customer, type CustomerDetail, type Point, type Insight } from './data';
import { sparkline, areaChart, columns, hbars, priceLadder, heatmap } from './charts';
import { ICONS, type IconName } from '@/lib/icons';

export type Ctx = {
  call: <T>(fn: string, args?: Record<string, unknown>) => Promise<T>;
  toast: (m: string, bad?: boolean) => void;
  errText: (e: unknown) => string;
  openOrder: (no: string) => void;
  go: (view: string, arg?: string) => void;
};

const ico = (n: IconName, size = 16) => {
  const sp = h('span', { class: 'ico', 'aria-hidden': 'true' });
  sp.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`; // ไอคอนคงที่ของเราเอง ไม่ใช่ข้อมูลผู้ใช้
  return sp;
};
const card = (cls: string, title: string | Node, ...kids: (Node | string | null | false)[]) => h('section', { class: `card ${cls}` }, h('header', { class: 'card-h' }, typeof title === 'string' ? h('h2', {}, title) : title), ...kids);
const seg = <T extends string>(opts: { id: T; label: string | Node }[], cur: T, on: (v: T) => void, label: string) => {
  const g = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  for (const o of opts) { const b = h('button', { type: 'button', 'aria-pressed': String(o.id === cur) }, o.label); b.addEventListener('click', () => on(o.id)); g.append(b); }
  return g;
};
const deltaPill = (cur: number, prev: number, lowerIsBetter = false) => {
  const d = change(cur, prev);
  if (d == null) return h('span', { class: 'delta flat' }, cur ? 'ใหม่' : '—');
  const good = lowerIsBetter ? d <= 0 : d >= 0;
  return h('span', { class: `delta ${Math.abs(d) < 0.05 ? 'flat' : good ? 'up' : 'down'}`, title: 'เทียบช่วงก่อนหน้า' }, `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%`);
};
const stBadge = (st: string) => h('span', { class: `st s-${st}` }, STATUS[st] ?? st);
const empty = (t: string) => h('p', { class: 'empty' }, t);

// ------------------------------------------------------------
// ตารางออเดอร์ (เรียงได้ทุกคอลัมน์ · คลิกแถว = เปิดรายละเอียด)
// ------------------------------------------------------------
type OCol = { k: string; label: string; v: (o: AOrder) => string | number; cell: (o: AOrder) => Node | string; num?: boolean; hideSm?: boolean };
const OCOLS: OCol[] = [
  { k: 'no', label: 'ออเดอร์', v: (o) => o.no, cell: (o) => h('strong', { class: 'nw' }, o.no) },
  { k: 'at', label: 'วันที่', v: (o) => o.at, cell: (o) => dTime(o.at), hideSm: true },
  { k: 'name', label: 'ลูกค้า', v: (o) => o.name, cell: (o) => h('span', { class: 'who' }, o.name, h('small', {}, `จ.${o.pv}`)) },
  { k: 'items', label: 'สินค้า', v: (o) => boxesOf(o), cell: (o) => `${num(boxesOf(o))} กล่อง`, num: true, hideSm: true },
  { k: 'st', label: 'สถานะ', v: (o) => o.st, cell: (o) => stBadge(o.st) },
  { k: 'ps', label: 'ชำระ', v: (o) => o.ps, cell: (o) => h('span', { class: `pay-${o.ps}` }, PAYST[o.ps] ?? o.ps, h('small', {}, PAY[o.pm] ?? o.pm)), hideSm: true },
  { k: 'tot', label: 'ยอด', v: (o) => o.tot, cell: (o) => h('b', {}, baht(o.tot)), num: true },
];
const ordersTable = (list: AOrder[], ctx: Ctx, o: { limit?: number; title?: string; sortKey?: string } = {}) => {
  let key = o.sortKey ?? 'at', dir = -1, shown = o.limit ?? 12;
  const wrap = h('div', { class: 'tbl-wrap' });
  const draw = () => {
    const col = OCOLS.find((c) => c.k === key)!;
    const rows = [...list].sort((a, b) => { const x = col.v(a), y = col.v(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
    const head = h('tr', {}, ...OCOLS.map((c) => {
      const b = h('button', { type: 'button', class: 'sort' }, c.label, h('i', { 'aria-hidden': 'true' }, c.k === key ? (dir < 0 ? '↓' : '↑') : '↕'));
      b.addEventListener('click', () => { if (key === c.k) dir = -dir; else { key = c.k; dir = c.num || c.k === 'at' ? -1 : 1; } draw(); });
      return h('th', { class: `${c.num ? 'n' : ''}${c.hideSm ? ' sm-hide' : ''}`, 'aria-sort': c.k === key ? (dir < 0 ? 'descending' : 'ascending') : 'none' }, b);
    }));
    const body = rows.slice(0, shown).map((r) => {
      const tr = h('tr', { tabindex: 0, class: 'click' }, ...OCOLS.map((c) => h('td', { class: `${c.num ? 'n' : ''}${c.hideSm ? ' sm-hide' : ''}` }, c.cell(r))));
      tr.addEventListener('click', () => ctx.openOrder(r.no));
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ctx.openOrder(r.no); });
      return tr;
    });
    const more = rows.length > shown ? h('button', { type: 'button', class: 'b ghost sm more' }, `ดูเพิ่ม (${num(rows.length - shown)} รายการ)`) : null;
    more?.addEventListener('click', () => { shown += 50; draw(); });
    wrap.replaceChildren(rows.length ? h('table', { class: 'tbl' }, h('thead', {}, head), h('tbody', {}, ...body)) : empty('ไม่มีออเดอร์'), more ?? '');
  };
  draw();
  return wrap;
};
const ordersCsv = (name: string, list: AOrder[]) => downloadCsv(name, [
  ['เลขออเดอร์', 'วันที่', 'ลูกค้า', 'จังหวัด', 'สถานะ', 'วิธีชำระ', 'สถานะชำระ', 'ช่องทาง', 'สินค้า', 'กล่อง', 'ยอดสินค้า', 'ค่าส่ง', 'ส่วนลด', 'โค้ด', 'ยอดชำระ'],
  ...list.map((o) => [o.no, dTime(o.at), o.name, o.pv, STATUS[o.st] ?? o.st, PAY[o.pm] ?? o.pm, PAYST[o.ps] ?? o.ps, CHANNEL[o.ch] ?? o.ch, o.items.map((i) => `${i[1]} x${i[3]}`).join(' + '), boxesOf(o), o.sub, o.ship + o.cod, o.disc, o.promo ?? '', o.tot]),
]);

// ------------------------------------------------------------
export const initDashboard = (ctx: Ctx) => {
  let demo = false;
  let range: Range = (localStorage.getItem('adm-range') as Range) || '30d';
  if (!RANGES.some((r) => r.id === range)) range = '30d';
  let metric: 'revenue' | 'orders' | 'boxes' | 'aov' = 'revenue';
  let mode: 'chart' | 'table' = 'chart';
  let picked: number | null = null;
  const cache = new Map<string, Analytics>();
  let demoSet: ReturnType<typeof demoData> | null = null;
  let customers: Customer[] | null = null;
  let current = '';
  let gen = 0; // กันผลลัพธ์เก่ามาทับ (สลับหน้า/ช่วงเวลา/โหมดตัวอย่างระหว่างรอข้อมูล)

  const getDemo = () => (demoSet ??= demoData());
  const load = async (r: Range): Promise<Analytics> => {
    if (demo) return getDemo().analytics;
    const k = r;
    if (!cache.has(k)) {
      const [a, bad] = await Promise.all([ctx.call<Analytics>('admin_analytics', { p_from: new Date(fetchFrom(r)).toISOString() }), ctx.call<Record<string, string>>('admin_pay_reviews')]);
      cache.set(k, { ...a, orders: a.orders.map((o) => ({ ...o, ps: payKey(o.ps, bad[o.no]) })) });
    }
    return cache.get(k)!;
  };
  const loadCustomers = async () => (demo ? getDemo().customers : (customers ??= await ctx.call<Customer[]>('admin_customers')));
  const openOrder = (no: string) => (demo ? ctx.toast('นี่คือข้อมูลตัวอย่าง เปิดรายละเอียดออเดอร์จริงได้เมื่อปิดโหมดตัวอย่าง') : ctx.openOrder(no));
  const octx: Ctx = { ...ctx, openOrder };

  const banner = $('[data-demo-banner]');
  const setDemo = (on: boolean) => {
    demo = on; banner.hidden = !on;
    document.body.classList.toggle('is-demo', on);
    $<HTMLInputElement>('[data-demo]').checked = on;
    refresh();
  };
  $<HTMLInputElement>('[data-demo]').addEventListener('change', (e) => setDemo((e.target as HTMLInputElement).checked));
  $('[data-demo-off]').addEventListener('click', () => setDemo(false));

  // ---------- ตัวเลือกช่วงเวลา (ใช้ร่วมกันหน้าภาพรวม/วิเคราะห์) ----------
  const rangeBox = $('[data-range]');
  const drawRange = () => rangeBox.replaceChildren(seg(RANGES.map((r) => ({ id: r.id, label: r.label })), range, (v) => { range = v; picked = null; localStorage.setItem('adm-range', v); drawRange(); refresh(); }, 'ช่วงเวลา'));
  drawRange();

  const split = (a: Analytics) => {
    const bs = buckets(range);
    const from = bs[0].from, pFrom = bs[0].pFrom;
    const cur = a.orders.filter((o) => Date.parse(o.at) >= from);
    const prev = a.orders.filter((o) => { const t = Date.parse(o.at); return t >= pFrom && t < from; });
    return { bs, from, pFrom, cur, prev, pts: series(a.orders, bs), tc: totals(cur, a.first_seen, from), tp: totals(prev, a.first_seen, pFrom) };
  };

  // ------------------------------------------------------------
  // ภาพรวม
  // ------------------------------------------------------------
  const overview = async () => {
    const box = $('[data-v="overview"]');
    box.setAttribute('aria-busy', 'true');
    let a: Analytics; const my = ++gen;
    try { a = await load(range); } catch (e) { if (my === gen) { ctx.toast(ctx.errText(e), true); box.removeAttribute('aria-busy'); } return; }
    if (my !== gen) return;
    box.removeAttribute('aria-busy');
    const { bs, cur, pts, tc, tp } = split(a);
    const rl = RANGES.find((r) => r.id === range)!;

    // ไม่มีออเดอร์จริงเลย: ชวนเปิดข้อมูลตัวอย่าง
    const none = !demo && a.orders.length === 0;
    const intro = none ? h('div', { class: 'card hello' },
      h('div', {}, h('h2', {}, 'ยังไม่มีออเดอร์ในช่วงนี้'), h('p', {}, 'เมื่อมีลูกค้าสั่งซื้อ กราฟและตัวเลขทั้งหมดจะขึ้นที่นี่อัตโนมัติ ระหว่างนี้ลองดูหน้าตาแดชบอร์ดด้วยข้อมูลตัวอย่างได้ (ข้อมูลจำลอง ไม่แตะฐานข้อมูล)')),
      (() => { const b = h('button', { type: 'button', class: 'b primary' }, ico('sparkles'), 'ดูด้วยข้อมูลตัวอย่าง'); b.addEventListener('click', () => setDemo(true)); return b; })()) : null;

    // การ์ดตัวเลข: คลิกเพื่อเปลี่ยนกราฟหลัก
    const spark = (k: keyof Point) => pts.map((p) => Number(p[k]));
    const KPI: { id: string; label: string; v: string; cur: number; prev: number; sub: string; sp: number[]; low?: boolean; act: () => void; metric?: typeof metric }[] = [
      { id: 'revenue', label: 'ยอดขายสุทธิ', v: baht(tc.revenue), cur: tc.revenue, prev: tp.revenue, sub: `ได้รับเงินแล้ว ${baht(tc.paid)}`, sp: spark('revenue'), metric: 'revenue', act: () => setMetric('revenue') },
      { id: 'orders', label: 'ออเดอร์', v: num(tc.orders), cur: tc.orders, prev: tp.orders, sub: `${num(tc.boxes)} กล่อง`, sp: spark('orders'), metric: 'orders', act: () => setMetric('orders') },
      { id: 'aov', label: 'ยอดเฉลี่ยต่อออเดอร์', v: baht(tc.aov), cur: tc.aov, prev: tp.aov, sub: tc.boxes ? `เฉลี่ย ${baht(tc.revenue / tc.boxes)}/กล่อง` : '—', sp: spark('aov'), metric: 'aov', act: () => setMetric('aov') },
      { id: 'cust', label: 'ลูกค้าที่ซื้อ', v: num(tc.customers), cur: tc.customers, prev: tp.customers, sub: `ใหม่ ${num(tc.newCustomers)} · ซื้อซ้ำ ${pct(tc.repeatShare, 0)}`, sp: pts.map((p) => new Set(p.list.filter(live).map((o) => o.cust)).size), act: () => ctx.go('customers') },
      { id: 'cancel', label: 'อัตรายกเลิก', v: pct(tc.cancelRate), cur: tc.cancelRate, prev: tp.cancelRate, sub: `${num(tc.cancelled)} ออเดอร์`, sp: pts.map((p) => p.list.filter((o) => !live(o)).length), low: true, act: () => ctx.go('orders', 'cancelled') },
    ];
    const kpis = h('div', { class: 'kpis' }, ...KPI.map((k) => {
      const b = h('button', { type: 'button', class: `kpi${k.metric && k.metric === metric ? ' on' : ''}`, 'aria-pressed': k.metric ? String(k.metric === metric) : false },
        h('span', { class: 'kpi-l' }, k.label, deltaPill(k.cur, k.prev, k.low)),
        h('strong', { class: 'kpi-v' }, k.v),
        h('span', { class: 'kpi-f' }, h('small', {}, k.sub), sparkline(k.sp)));
      b.addEventListener('click', k.act);
      return b;
    }));

    // กราฟหลัก
    const MET = { revenue: { name: 'ยอดขาย', fmt: baht, axis: bahtShort, c: 'revenue', p: 'pRevenue' }, orders: { name: 'ออเดอร์', fmt: num, axis: num, c: 'orders', p: 'pOrders' }, boxes: { name: 'กล่อง', fmt: num, axis: num, c: 'boxes', p: 'pBoxes' }, aov: { name: 'ยอดเฉลี่ยต่อออเดอร์', fmt: baht, axis: bahtShort, c: 'aov', p: 'pAov' } } as const;
    const M = MET[metric];
    const chartHost = h('div', { class: 'chart-host' });
    const drill = h('div', { class: 'drill' });
    const drawDrill = () => {
      if (picked == null || !pts[picked]) { drill.replaceChildren(); return; }
      const p = pts[picked];
      const close = h('button', { type: 'button', class: 'b ghost sm' }, 'ปิด'); close.addEventListener('click', () => { picked = null; drawMain(); });
      const csv = h('button', { type: 'button', class: 'b ghost sm' }, ico('download'), 'CSV'); csv.addEventListener('click', () => ordersCsv(`orders-${p.b.tick}.csv`, p.list));
      drill.replaceChildren(h('div', { class: 'drill-h' }, h('h3', {}, `ออเดอร์ ${p.b.label}`), h('span', { class: 'muted' }, `${num(p.orders)} ออเดอร์ · ${baht(p.revenue)}`), csv, close), ordersTable(p.list, octx, { limit: 8 }));
    };
    const drawMain = () => {
      const p2 = pts.map((p) => ({ tick: p.b.tick, label: p.b.label, cur: Number(p[M.c]), prev: Number(p[M.p]) }));
      if (mode === 'chart') areaChart(chartHost, { height: 320, pts: p2, fmt: M.fmt, axis: M.axis, curName: rl.long.replace(/ \(.*\)/, ''), prevName: rl.prev, picked, onPick: (i) => { picked = picked === i ? null : i; drawMain(); drill.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
      else {
        chartHost.replaceChildren(h('div', { class: 'tbl-wrap tall' }, h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, h('th', {}, 'ช่วง'), h('th', { class: 'n' }, M.name), h('th', { class: 'n' }, rl.prev), h('th', { class: 'n' }, 'เปลี่ยนแปลง'))),
          h('tbody', {}, ...p2.map((p, i) => {
            const tr = h('tr', { class: `click${picked === i ? ' on' : ''}`, tabindex: 0 }, h('td', {}, p.label), h('td', { class: 'n' }, M.fmt(p.cur)), h('td', { class: 'n muted' }, M.fmt(p.prev)), h('td', { class: 'n' }, deltaPill(p.cur, p.prev)));
            tr.addEventListener('click', () => { picked = i; drawMain(); }); return tr;
          })))));
      }
      drawDrill();
    };
    const setMetric = (m: typeof metric) => { metric = m; overview(); };
    const head = h('div', { class: 'card-h' },
      h('div', {}, h('h2', {}, M.name), h('p', { class: 'legend' }, h('i', { class: 'sw cur' }), rl.long.replace(/ \(.*\)/, ''), h('i', { class: 'sw prev' }), rl.prev)),
      h('div', { class: 'tools' },
        seg([{ id: 'revenue', label: 'ยอดขาย' }, { id: 'orders', label: 'ออเดอร์' }, { id: 'boxes', label: 'กล่อง' }, { id: 'aov', label: 'ต่อออเดอร์' }], metric, setMetric, 'ตัวชี้วัด'),
        seg([{ id: 'chart', label: ico('chart-area') }, { id: 'table', label: ico('table-2') }], mode, (v) => { mode = v; overview(); }, 'มุมมองกราฟหรือตาราง')));
    head.querySelectorAll('.seg')[1].querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-label', i ? 'ดูเป็นตาราง' : 'ดูเป็นกราฟ'));
    const main = h('section', { class: 'card main-chart' }, head, chartHost, h('p', { class: 'hint' }, 'ชี้ที่กราฟเพื่อดูตัวเลข · คลิกจุดเพื่อดูออเดอร์ของช่วงนั้น · คลิกการ์ดตัวเลขด้านบนเพื่อเปลี่ยนกราฟ'), drill);

    // Insight
    const ins = insights(a, range, a.orders, tc, tp, pts);
    const insCard = card('insights', h('h2', {}, ico('lightbulb'), 'สิ่งที่ข้อมูลบอก'), ins.length ? h('ul', { class: 'ins' }, ...ins.map((x: Insight) => {
      const inner = [h('span', { class: `ins-i t-${x.tone}`, 'aria-hidden': 'true' }, ico(x.tone === 'good' ? 'trending-up' : x.tone === 'bad' ? 'trending-down' : x.tone === 'todo' ? 'circle-alert' : 'info', 15)), h('span', {}, h('b', {}, x.title), h('small', {}, x.body))];
      if (!x.go) return h('li', {}, h('div', { class: 'ins-row' }, ...inner));
      const b = h('button', { type: 'button', class: 'ins-row' }, ...inner, h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
      b.addEventListener('click', () => ctx.go(x.go!.view, x.go!.arg));
      return h('li', {}, b);
    })) : empty('ยังไม่มีข้อมูลพอให้สรุป'));

    // แพ็กเกจขายดี + วิธีชำระเงิน
    const pk = packageStats(cur, a.packages).filter((p) => p.sets).sort((x, y) => y.revenue - x.revenue);
    const pkHost = h('div'); hbars(pkHost, pk.map((p) => ({ label: p.label, value: p.revenue, text: baht(p.revenue), note: `${num(p.sets)} ชุด · ${pct(p.share, 0)}` })));
    const pay = groupBy(cur, (o) => PAY[o.pm] ?? o.pm);
    const payHost = h('div'); hbars(payHost, pay.map((g) => ({ label: g.key, value: g.revenue, text: baht(g.revenue), note: `${num(g.orders)} ออเดอร์` })));

    // ออเดอร์ล่าสุด
    const csv = h('button', { type: 'button', class: 'b ghost sm' }, ico('download'), 'ส่งออก CSV'); csv.addEventListener('click', () => ordersCsv(`orders-${range}.csv`, cur));
    const recent = h('section', { class: 'card recent' }, h('header', { class: 'card-h' }, h('div', {}, h('h2', {}, 'ออเดอร์ในช่วงนี้'), h('p', { class: 'legend' }, `${num(cur.length)} รายการ · คลิกหัวตารางเพื่อเรียง`)), csv), ordersTable(cur, octx, { limit: 10 }));

    box.replaceChildren(...[
      intro, kpis,
      h('div', { class: 'grid-2' }, main, insCard),
      h('div', { class: 'grid-2 even' },
        card('', h('div', {}, h('h2', {}, 'แพ็กเกจที่ทำเงิน'), h('p', { class: 'legend' }, 'ยอดหลังหักส่วนลด')), pk.length ? pkHost : empty('ยังไม่มียอดขาย'), (() => { const b = h('button', { type: 'button', class: 'link' }, 'วิเคราะห์ราคาเพิ่มเติม ›'); b.addEventListener('click', () => ctx.go('analytics')); return b; })()),
        card('', 'วิธีชำระเงิน', pay.length ? payHost : empty('ยังไม่มียอดขาย'))),
      recent,
    ].filter(Boolean) as HTMLElement[]);
    drawMain();
    void bs;
  };

  // ------------------------------------------------------------
  // วิเคราะห์ราคาและยอดขาย
  // ------------------------------------------------------------
  const analytics = async () => {
    const box = $('[data-v="analytics"]');
    box.setAttribute('aria-busy', 'true');
    let a: Analytics; const my = ++gen;
    try { a = await load(range); } catch (e) { if (my === gen) { ctx.toast(ctx.errText(e), true); box.removeAttribute('aria-busy'); } return; }
    if (my !== gen) return;
    box.removeAttribute('aria-busy');
    const { cur, pts, tc, tp } = split(a);
    const rl = RANGES.find((r) => r.id === range)!;

    const drill = h('section', { class: 'card drill-card', hidden: true });
    const showDrill = (title: string, list: AOrder[]) => {
      const close = h('button', { type: 'button', class: 'b ghost sm' }, 'ปิด'); close.addEventListener('click', () => { drill.hidden = true; });
      const csv = h('button', { type: 'button', class: 'b ghost sm' }, ico('download'), 'CSV'); csv.addEventListener('click', () => ordersCsv('orders-selected.csv', list));
      drill.replaceChildren(h('header', { class: 'card-h' }, h('div', {}, h('h2', {}, title), h('p', { class: 'legend' }, `${num(list.filter(live).length)} ออเดอร์ · ${baht(list.filter(live).reduce((s, o) => s + o.tot, 0))}`)), h('div', { class: 'tools' }, csv, close)), ordersTable(list, octx, { limit: 10 }));
      drill.hidden = false; drill.scrollIntoView({ block: 'start', behavior: 'smooth' });
    };

    // 1) ราคาต่อกล่อง
    const pk = packageStats(cur, a.packages);
    const ladderHost = h('div', { class: 'chart-host' });
    const ladder = card('', h('div', {}, h('h2', {}, 'ราคาต่อกล่อง แต่ละแพ็กเกจ'), h('p', { class: 'legend' }, h('i', { class: 'sw cmp' }), 'ราคาเต็ม', h('i', { class: 'sw lst' }), 'ราคาตั้ง', h('i', { class: 'sw cur' }), 'ขายได้จริง (หักส่วนลด)')),
      ladderHost, h('p', { class: 'hint' }, 'ยิ่งแพ็กใหญ่ ราคาต่อกล่องยิ่งถูก ช่องว่างระหว่างจุดคือความคุ้มที่ลูกค้าได้ · ชี้ที่แถวเพื่อดูตัวเลข'));

    // 2) ตารางแพ็กเกจ
    const one = pk.find((p) => p.boxesPer === 1)?.listPerBox ?? pk[0]?.listPerBox ?? 0;
    const pkTable = card('', h('div', {}, h('h2', {}, 'ผลงานแต่ละแพ็กเกจ'), h('p', { class: 'legend' }, `${rl.long} · คลิกแถวเพื่อดูออเดอร์`)), h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, 'แพ็กเกจ'), h('th', { class: 'n' }, 'ราคาตั้ง/กล่อง'), h('th', { class: 'n sm-hide' }, 'ถูกกว่า 1 กล่อง'), h('th', { class: 'n' }, 'ขายได้'), h('th', { class: 'n' }, 'ยอดขาย'), h('th', { class: 'n sm-hide' }, 'สัดส่วน'), h('th', { class: 'n sm-hide' }, 'จริง/กล่อง'))),
      h('tbody', {}, ...pk.map((p) => {
        const tr = h('tr', { class: 'click', tabindex: 0 }, h('td', { class: 'nw' }, h('strong', {}, p.label)), h('td', { class: 'n' }, baht(p.listPerBox)), h('td', { class: 'n sm-hide' }, one && p.boxesPer > 1 ? `−${pct((1 - p.listPerBox / one) * 100, 0)}` : '—'),
          h('td', { class: 'n' }, `${num(p.sets)} ชุด`), h('td', { class: 'n' }, h('b', {}, baht(p.revenue))), h('td', { class: 'n sm-hide' }, h('span', { class: 'share' }, h('i', { style: `width:${p.share}%` }), pct(p.share, 0))), h('td', { class: 'n sm-hide' }, baht(p.realPerBox)));
        const go = () => showDrill(`ออเดอร์ที่มี ${p.label}`, cur.filter((o) => o.items.some((i) => i[0] === p.sku)));
        tr.addEventListener('click', go); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        return tr;
      })))));

    // 3) ยอดต่อออเดอร์: แนวโน้ม + การกระจาย
    const aovHost = h('div', { class: 'chart-host' });
    const aovCard = card('', h('div', {}, h('h2', {}, 'ยอดเฉลี่ยต่อออเดอร์'), h('p', { class: 'legend' }, h('strong', {}, baht(tc.aov)), ' ', deltaPill(tc.aov, tp.aov), h('i', { class: 'sw cur' }), 'ช่วงนี้', h('i', { class: 'sw prev' }), rl.prev)), aovHost);
    const bands = priceBands(cur, a.packages);
    const bandHost = h('div', { class: 'chart-host' });
    const bandCard = card('', h('div', {}, h('h2', {}, 'ลูกค้าจ่ายต่อออเดอร์เท่าไร'), h('p', { class: 'legend' }, 'จำนวนออเดอร์ในแต่ละช่วงราคา · คลิกแท่งเพื่อดูออเดอร์')), bandHost);

    // 4) วันและเวลา
    const heatHost = h('div', { class: 'heat-host' });
    const heatCard = card('', h('div', {}, h('h2', {}, 'วันและเวลาที่ลูกค้าสั่ง'), h('p', { class: 'legend' }, 'เวลาไทย ช่องละ 2 ชั่วโมง · คลิกช่องเพื่อดูออเดอร์')), heatHost);

    // 5) จังหวัด / ช่องทาง / โปรโค้ด
    const prov = groupBy(cur, (o) => o.pv);
    const provHost = h('div');
    const top = prov.slice(0, 10);
    hbars(provHost, top.map((g) => ({ label: g.key, value: g.revenue, text: baht(g.revenue), note: `${num(g.orders)} ออเดอร์` })), (i) => showDrill(`ออเดอร์จาก จ.${top[i].key}`, top[i].list));
    const ch = groupBy(cur, (o) => CHANNEL[o.ch] ?? o.ch);
    const chHost = h('div'); hbars(chHost, ch.map((g) => ({ label: g.key, value: g.revenue, text: baht(g.revenue), note: `${num(g.orders)} ออเดอร์` })), (i) => showDrill(`ออเดอร์ทาง ${ch[i].key}`, ch[i].list));
    const pay = groupBy(cur, (o) => PAY[o.pm] ?? o.pm);
    const payHost = h('div'); hbars(payHost, pay.map((g) => ({ label: g.key, value: g.revenue, text: baht(g.revenue), note: `${num(g.orders)} ออเดอร์` })), (i) => showDrill(`ชำระด้วย ${pay[i].key}`, pay[i].list));
    const promo = groupBy(cur.filter((o) => o.disc > 0), (o) => o.promo || 'ส่วนลดจากแอดมิน');
    const promoCard = card('', h('div', {}, h('h2', {}, 'ส่วนลดและโค้ดโปรโมชัน'), h('p', { class: 'legend' }, `ใช้ส่วนลด ${num(cur.filter((o) => o.disc > 0 && live(o)).length)} จาก ${num(tc.orders)} ออเดอร์ · รวม ${baht(tc.discount)}`)),
      promo.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, 'โค้ด'), h('th', { class: 'n' }, 'ใช้'), h('th', { class: 'n' }, 'ส่วนลดรวม'), h('th', { class: 'n' }, 'ยอดขายที่ได้'))),
        h('tbody', {}, ...promo.map((g) => { const tr = h('tr', { class: 'click', tabindex: 0 }, h('td', {}, h('strong', {}, g.key)), h('td', { class: 'n' }, `${num(g.orders)} ครั้ง`), h('td', { class: 'n' }, baht(g.list.reduce((s, o) => s + o.disc, 0))), h('td', { class: 'n' }, baht(g.revenue))); tr.addEventListener('click', () => showDrill(`ออเดอร์ที่ใช้ ${g.key}`, g.list)); return tr; })))) : empty('ไม่มีการใช้ส่วนลดในช่วงนี้'));

    // 6) ความเร็วการจัดส่ง + สถานะ
    const f = fulfilment(cur);
    const tile = (label: string, v: { h: number; n: number } | null, hint: string) => h('div', { class: 'tile' }, h('small', {}, label), h('strong', {}, v ? hoursText(v.h) : '—'), h('span', { class: 'muted' }, v ? `${hint} · ${num(v.n)} ออเดอร์` : hint));
    const stCount = ['new', 'confirmed', 'packing', 'shipped', 'delivered', 'cancelled'].map((st) => ({ st, list: cur.filter((o) => o.st === st) }));
    const stHost = h('div'); hbars(stHost, stCount.map((x) => ({ label: STATUS[x.st], value: x.list.length, text: num(x.list.length), note: '' })), (i) => showDrill(`สถานะ "${STATUS[stCount[i].st]}"`, stCount[i].list));
    const opsCard = card('', h('div', {}, h('h2', {}, ico('clock'), 'ความเร็วในการจัดการออเดอร์'), h('p', { class: 'legend' }, 'เวลาเฉลี่ยแต่ละขั้น')),
      h('div', { class: 'tiles' }, tile('สั่ง → ยืนยัน', f.confirm, 'ยืนยันออเดอร์'), tile('ยืนยัน → ส่งของ', f.ship, 'ใส่เลขพัสดุ'), tile('ส่ง → ถึงมือลูกค้า', f.deliver, 'ขนส่ง')), h('h3', { class: 'sub-h' }, 'ออเดอร์ตามสถานะ'), stHost);

    box.replaceChildren(
      h('div', { class: 'grid-2 even' }, ladder, bandCard),
      pkTable,
      drill,
      h('div', { class: 'grid-2 even' }, aovCard, heatCard),
      h('div', { class: 'grid-2 even' }, card('', h('div', {}, h('h2', {}, 'จังหวัดที่ขายดี'), h('p', { class: 'legend' }, 'Top 10 · คลิกเพื่อดูออเดอร์')), prov.length ? provHost : empty('ยังไม่มียอดขาย')), promoCard),
      h('div', { class: 'grid-2 even' }, card('', 'ช่องทางที่สั่ง', ch.length ? chHost : empty('—')), card('', 'วิธีชำระเงิน', pay.length ? payHost : empty('—'))),
      opsCard,
    );
    priceLadder(ladderHost, pk.map((p) => ({ label: p.label, compare: p.comparePerBox, list: p.listPerBox, real: p.realPerBox, sold: p.sets ? `ขาย ${num(p.sets)} ชุด` : 'ยังไม่มีขาย' })), bahtShort);
    areaChart(aovHost, { pts: pts.map((p) => ({ tick: p.b.tick, label: p.b.label, cur: p.aov, prev: p.pAov })), fmt: baht, axis: bahtShort, curName: 'ช่วงนี้', prevName: rl.prev, height: 220, onPick: (i) => showDrill(`ออเดอร์ ${pts[i].b.label}`, pts[i].list) });
    columns(bandHost, { cols: bands.map((b) => ({ label: b.label, value: b.list.length, tip: `${num(b.list.length)} ออเดอร์ · ${baht(b.list.reduce((s, o) => s + o.tot, 0))}`, sub: tc.orders ? pct((b.list.length / tc.orders) * 100, 0) : '' })), axis: num, onPick: (i) => showDrill(`ออเดอร์ยอด ${bands[i].label}`, bands[i].list) });
    heatmap(heatHost, heat(cur), TH_DOW, (d, k, c) => `${TH_DOW_LONG[d]} ${String(k * 2).padStart(2, '0')}:00–${String(k * 2 + 2).padStart(2, '0')}:00 · ${num(c.n)} ออเดอร์ · ${baht(c.revenue)}`,
      (d, k) => showDrill(`${TH_DOW_LONG[d]} ${String(k * 2).padStart(2, '0')}:00–${String(k * 2 + 2).padStart(2, '0')}:00`, cur.filter((o) => { const t = new Date(Date.parse(o.at) + 7 * 3600_000); return t.getUTCDay() === d && Math.floor(t.getUTCHours() / 2) === k; })));
  };

  // ------------------------------------------------------------
  // ลูกค้า
  // ------------------------------------------------------------
  type Seg = 'all' | 'new' | 'repeat' | 'one' | 'vip' | 'lapsed' | 'member' | 'noorder';
  let cseg: Seg = 'all', cq = '', csort: 'last' | 'spent' | 'orders' | 'name' = 'last', cshown = 50;
  const segOf = (list: Customer[]) => {
    const buyers = list.filter((c) => c.orders > 0);
    const vipMin = buyers.length ? [...buyers].sort((a, b) => b.spent - a.spent)[Math.max(0, Math.ceil(buyers.length * 0.1) - 1)].spent : Infinity;
    const now = Date.now();
    const test: Record<Seg, (c: Customer) => boolean> = {
      all: () => true,
      new: (c) => !!c.first_at && now - Date.parse(c.first_at) < 30 * DAY,
      repeat: (c) => c.orders >= 2,
      one: (c) => c.orders === 1,
      vip: (c) => c.orders > 0 && c.spent >= vipMin,
      lapsed: (c) => c.orders > 0 && !!c.last_at && now - Date.parse(c.last_at) > 60 * DAY,
      member: (c) => c.account,
      noorder: (c) => c.orders === 0,
    };
    return { test, vipMin };
  };
  const SEGS: { id: Seg; label: string; hint: string }[] = [
    { id: 'all', label: 'ทั้งหมด', hint: '' },
    { id: 'new', label: 'ลูกค้าใหม่', hint: 'ซื้อครั้งแรกใน 30 วัน' },
    { id: 'repeat', label: 'ซื้อซ้ำ', hint: 'ซื้อ 2 ครั้งขึ้นไป' },
    { id: 'one', label: 'ซื้อครั้งเดียว', hint: 'ควรชวนกลับมาซื้อ' },
    { id: 'vip', label: 'VIP', hint: 'ยอดซื้อสูงสุด 10%' },
    { id: 'lapsed', label: 'ควรติดตาม', hint: 'ไม่ได้ซื้อเกิน 60 วัน' },
    { id: 'member', label: 'สมาชิก', hint: 'มีบัญชีบนเว็บ' },
    { id: 'noorder', label: 'สมัครแต่ยังไม่ซื้อ', hint: '' },
  ];
  const customersView = async (arg?: string) => {
    if (arg && SEGS.some((x) => x.id === arg)) { cseg = arg as Seg; cshown = 50; }
    const box = $('[data-v="customers"]');
    box.setAttribute('aria-busy', 'true');
    let list: Customer[]; const my = ++gen;
    try { list = await loadCustomers(); } catch (e) { if (my === gen) { ctx.toast(ctx.errText(e), true); box.removeAttribute('aria-busy'); } return; }
    if (my !== gen) return;
    box.removeAttribute('aria-busy');
    const { test } = segOf(list);
    const buyers = list.filter((c) => c.orders > 0);
    const repeat = buyers.filter((c) => c.orders >= 2).length;
    const ltv = buyers.length ? buyers.reduce((s, c) => s + c.spent, 0) / buyers.length : 0;
    const tiles = h('div', { class: 'kpis small' },
      ...[
        ['ลูกค้าทั้งหมด', num(list.length), `ซื้อแล้ว ${num(buyers.length)} คน`, 'all'],
        ['ซื้อซ้ำ', pct(buyers.length ? (repeat / buyers.length) * 100 : 0, 0), `${num(repeat)} คน`, 'repeat'],
        ['ยอดซื้อเฉลี่ยต่อคน', baht(ltv), 'ตลอดการเป็นลูกค้า', 'vip'],
        ['สมาชิก', num(list.filter((c) => c.account).length), 'สมัครบัญชีบนเว็บ', 'member'],
        ['ควรติดตาม', num(list.filter(test.lapsed).length), 'ไม่ได้ซื้อเกิน 60 วัน', 'lapsed'],
      ].map(([l, v, sub, sg]) => { const b = h('button', { type: 'button', class: `kpi${cseg === sg ? ' on' : ''}` }, h('span', { class: 'kpi-l' }, l), h('strong', { class: 'kpi-v' }, v), h('span', { class: 'kpi-f' }, h('small', {}, sub))); b.addEventListener('click', () => { cseg = sg as Seg; cshown = 50; customersView(); }); return b; }));

    const q = cq.toLowerCase().replace(/[-\s]/g, '');
    const rows = list.filter(test[cseg]).filter((c) => !q || [c.name, c.phone, c.email, c.province].some((x) => x && x.toLowerCase().replace(/[-\s]/g, '').includes(q)))
      .sort((a, b) => csort === 'spent' ? b.spent - a.spent : csort === 'orders' ? b.orders - a.orders : csort === 'name' ? (a.name ?? '').localeCompare(b.name ?? '', 'th') : Date.parse(b.last_at ?? '1970') - Date.parse(a.last_at ?? '1970'));

    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'กลุ่มลูกค้า' }, ...SEGS.map((x) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(cseg === x.id), title: x.hint }, x.label, h('b', {}, num(list.filter(test[x.id]).length)));
      b.addEventListener('click', () => { cseg = x.id; cshown = 50; customersView(); }); return b;
    }));
    const search = h('input', { type: 'search', placeholder: 'ค้นหาชื่อ / เบอร์ / อีเมล / จังหวัด', 'aria-label': 'ค้นหาลูกค้า', value: cq });
    let st = 0; search.addEventListener('input', () => { clearTimeout(st); st = window.setTimeout(() => { cq = search.value; cshown = 50; customersView().then(() => { const s2 = $<HTMLInputElement>('[data-v="customers"] input[type=search]'); s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); }); }, 250); });
    const sort = h('select', { 'aria-label': 'เรียงตาม' }, ...[['last', 'ซื้อล่าสุด'], ['spent', 'ยอดซื้อสูงสุด'], ['orders', 'ซื้อบ่อยสุด'], ['name', 'ชื่อ ก-ฮ']].map(([v, l]) => h('option', { value: v, selected: v === csort }, l)));
    sort.addEventListener('change', () => { csort = sort.value as typeof csort; customersView(); });
    const csv = h('button', { type: 'button', class: 'b ghost sm' }, ico('download'), 'CSV');
    csv.addEventListener('click', () => downloadCsv(`customers-${cseg}.csv`, [['ชื่อ', 'เบอร์', 'อีเมล', 'จังหวัด', 'สมาชิก', 'ออเดอร์', 'ยกเลิก', 'ยอดซื้อ', 'กล่อง', 'ซื้อครั้งแรก', 'ซื้อล่าสุด', 'รับข่าวสาร'],
      ...rows.map((c) => [c.name, c.phone, c.email, c.province, c.account ? 'ใช่' : '', c.orders, c.cancelled, c.spent, c.boxes, c.first_at ? dLong(c.first_at) : '', c.last_at ? dLong(c.last_at) : '', c.marketing ? 'ยินยอม' : ''])]));

    const maxSpent = Math.max(...rows.map((c) => c.spent), 1);
    const table = rows.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl cust' },
      h('thead', {}, h('tr', {}, h('th', {}, 'ลูกค้า'), h('th', { class: 'sm-hide' }, 'จังหวัด'), h('th', { class: 'n' }, 'ออเดอร์'), h('th', { class: 'n' }, 'ยอดซื้อรวม'), h('th', { class: 'sm-hide' }, 'ซื้อล่าสุด'))),
      h('tbody', {}, ...rows.slice(0, cshown).map((c) => {
        const { test: t } = { test };
        const tags = [t.vip(c) ? h('span', { class: 'tag vip' }, ico('crown', 11), 'VIP') : null, c.account ? h('span', { class: 'tag' }, 'สมาชิก') : null, t.lapsed(c) ? h('span', { class: 'tag warn' }, 'ควรติดตาม') : null, t.new(c) ? h('span', { class: 'tag new' }, 'ใหม่') : null].filter(Boolean) as HTMLElement[];
        const tr = h('tr', { class: 'click', tabindex: 0 },
          h('td', {}, h('span', { class: 'who' }, h('span', { class: 'av', 'aria-hidden': 'true' }, (c.name ?? c.email ?? '?').trim().slice(0, 1)), h('span', {}, h('b', {}, c.name ?? c.email ?? '—'), h('small', {}, c.phone ? telFmt(c.phone) : c.email ?? ''), tags.length ? h('span', { class: 'tags' }, ...tags) : ''))),
          h('td', { class: 'sm-hide' }, c.province ?? '—'),
          h('td', { class: 'n' }, num(c.orders), c.cancelled ? h('small', { class: 'muted' }, ` (+${c.cancelled} ยกเลิก)`) : ''),
          h('td', { class: 'n' }, h('span', { class: 'share r' }, h('i', { style: `width:${(c.spent / maxSpent) * 100}%` }), h('b', {}, baht(c.spent)))),
          h('td', { class: 'sm-hide' }, ago(c.last_at)));
        tr.addEventListener('click', () => openCustomer(c.key)); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') openCustomer(c.key); });
        return tr;
      })))) : empty(list.length ? 'ไม่พบลูกค้าตามเงื่อนไข' : 'ยังไม่มีลูกค้า');
    const more = rows.length > cshown ? h('button', { type: 'button', class: 'b ghost more' }, `แสดงเพิ่ม (${num(rows.length - cshown)} คน)`) : null;
    more?.addEventListener('click', () => { cshown += 100; customersView(); });

    box.replaceChildren(tiles, h('section', { class: 'card' },
      h('header', { class: 'card-h' }, h('div', {}, h('h2', {}, 'รายชื่อลูกค้า'), h('p', { class: 'legend' }, `${num(rows.length)} คน${SEGS.find((x) => x.id === cseg)!.hint ? ` · ${SEGS.find((x) => x.id === cseg)!.hint}` : ''} · คลิกชื่อเพื่อดูทุกอย่างของลูกค้า`)), h('div', { class: 'tools' }, sort, csv)),
      chips, h('div', { class: 'search' }, ico('search'), search), table, more ?? ''));
  };

  // ---------- รายละเอียดลูกค้า ----------
  const cdlg = $<HTMLDialogElement>('[data-cust]');
  cdlg.addEventListener('click', (e) => { if (e.target === cdlg) cdlg.close(); });
  const openCustomer = async (key: string) => {
    let d: CustomerDetail | null;
    try { d = demo ? getDemo().detail(key) : await ctx.call<CustomerDetail>('admin_get_customer', { p_key: key }); } catch (e) { ctx.toast(ctx.errText(e), true); return; }
    if (!d) return;
    const list = (customers ?? (demo ? getDemo().customers : [])).find((c) => c.key === key);
    const ok = d.orders.filter((o) => o.st !== 'cancelled');
    const spent = ok.reduce((s, o) => s + o.tot, 0);
    const asc = [...ok].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const gaps = asc.slice(1).map((o, i) => (Date.parse(o.at) - Date.parse(asc[i].at)) / DAY);
    const every = gaps.length ? gaps.reduce((s, x) => s + x, 0) / gaps.length : null;
    const next = every && asc.length ? Date.parse(asc.at(-1)!.at) + every * DAY : null;
    const fav = groupBy(ok.map((o) => ({ ...o, cust: '', pv: '', sub: 0, ship: 0, cod: 0, acc: false, conf: null, shp: null, dlv: null })) as AOrder[], (o) => o.items[0]?.[1] ?? '—')[0];
    const latest = d.orders[0];
    const name = latest?.name ?? (d.account?.profile?.name as string) ?? d.account?.email ?? 'ลูกค้า';
    const phone = d.phone;
    const email = latest?.email ?? d.account?.email ?? null;

    const close = h('button', { type: 'button', class: 'x', 'aria-label': 'ปิด' }, '✕'); close.addEventListener('click', () => cdlg.close());
    const copy = (t: string) => { navigator.clipboard?.writeText(t).then(() => ctx.toast('คัดลอกแล้ว'), () => ctx.toast(t)); };
    const cp = phone ? h('button', { type: 'button', class: 'b sm ghost' }, ico('copy'), 'คัดลอกเบอร์') : null; cp?.addEventListener('click', () => copy(phone!));

    // กราฟยอดซื้อแต่ละครั้ง
    const histHost = h('div', { class: 'chart-host' });
    const stat = (l: string, v: string, sub = '') => h('div', { class: 'tile' }, h('small', {}, l), h('strong', {}, v), sub ? h('span', { class: 'muted' }, sub) : '');
    const due = next ? Math.round((next - Date.now()) / DAY) : null;

    const addrs = [...new Set(d.orders.map((o) => o.addr))];
    const box = $('[data-cust-in]');
    box.replaceChildren(
      h('div', { class: 'd-head' }, h('span', { class: 'av lg', 'aria-hidden': 'true' }, name.trim().slice(0, 1)), h('div', {}, h('h2', { id: 'c-name' }, name), h('p', { class: 'd-meta' }, [d.account ? 'สมาชิก' : 'ลูกค้าทั่วไป (ไม่มีบัญชี)', list?.province ?? '', ok.length ? `ลูกค้าตั้งแต่ ${dLong(asc[0].at)}` : ''].filter(Boolean).join(' · '))), close),
      h('div', { class: 'cta' }, phone ? h('a', { class: 'b sm', href: `tel:${phone}` }, ico('phone'), telFmt(phone)) : '', cp ?? '', email ? h('a', { class: 'b sm ghost', href: `mailto:${email}` }, ico('mail'), email) : ''),
      h('div', { class: 'tiles' },
        stat('ยอดซื้อรวม', baht(spent), `${num(ok.length)} ออเดอร์`),
        stat('ต่อออเดอร์', ok.length ? baht(spent / ok.length) : '—', `${num(ok.reduce((s, o) => s + boxesOf(o), 0))} กล่องรวม`),
        stat('ซื้อทุกๆ', every ? `${Math.round(every)} วัน` : '—', every ? 'เฉลี่ย' : 'ซื้อครั้งเดียว'),
        stat('ครั้งถัดไป (คาด)', next ? dShort(next) : '—', due == null ? '' : due < 0 ? `เลยมา ${-due} วัน ควรทักหา` : `อีก ${due} วัน`)),
      fav ? h('p', { class: 'fav' }, ico('package'), 'ซื้อบ่อยสุด: ', h('b', {}, fav.key), ` (${num(fav.orders)} ครั้ง)`) : '',
      ok.length > 1 ? h('section', {}, h('h3', {}, 'ยอดซื้อแต่ละครั้ง'), histHost) : '',
      h('section', {}, h('h3', {}, `ออเดอร์ทั้งหมด (${num(d.orders.length)})`),
        d.orders.length ? h('ul', { class: 'c-orders' }, ...d.orders.map((o) => {
          const b = h('button', { type: 'button', class: 'row' },
            h('span', { class: 'r1' }, h('strong', {}, o.no), stBadge(o.st), h('small', {}, dTime(o.at))),
            h('span', { class: 'r3' }, h('b', {}, baht(o.tot)), ` · ${o.items.map((i) => `${i[1]} ×${i[3]}`).join(', ')} · ${PAY[o.pm] ?? o.pm}`, o.promo ? h('span', { class: 'slip' }, o.promo) : '', o.tracking ? h('span', { class: 'trk' }, o.tracking) : ''),
            o.note ? h('span', { class: 'warn' }, `ลูกค้าเขียน: ${o.note}`) : '', o.admin_note ? h('span', { class: 'r3' }, `โน้ตร้าน: ${o.admin_note}`) : '');
          b.addEventListener('click', () => { cdlg.close(); openOrder(o.no); });
          return h('li', {}, b);
        })) : empty('ยังไม่เคยสั่งซื้อ')),
      h('section', {}, h('h3', {}, 'ข้อมูลติดต่อ'),
        h('dl', { class: 'kv' },
          h('div', {}, h('dt', {}, 'ชื่อที่ใช้สั่ง'), h('dd', {}, [...new Set(d.orders.map((o) => o.name))].join(', ') || '—')),
          h('div', {}, h('dt', {}, 'อีเมล'), h('dd', {}, [...new Set([...d.orders.map((o) => o.email), d.account?.email].filter(Boolean))].join(', ') || '—')),
          h('div', {}, h('dt', {}, 'รับข่าวสาร'), h('dd', {}, (d.orders.some((o) => o.marketing) || d.account?.profile?.marketing_consent) ? 'ยินยอม (ส่งโปรได้)' : 'ไม่ยินยอม')),
          d.account ? h('div', {}, h('dt', {}, 'บัญชีเว็บ'), h('dd', {}, `${d.account.email}${d.account.created_at ? ` · สมัคร ${dLong(d.account.created_at)}` : ''}`)) : '',
          h('div', {}, h('dt', {}, 'ที่อยู่ที่เคยใช้'), h('dd', {}, addrs.length ? h('ul', { class: 'addr-list' }, ...addrs.map((x) => h('li', {}, x))) : '—')))),
      h('section', {}, h('h3', {}, 'ไทม์ไลน์'),
        d.events.length ? h('ol', { class: 'events' }, ...d.events.slice(0, 60).map((ev) => h('li', {}, h('span', {}, h('b', {}, ev.no), ' ', evText(ev.type, ev.payload)), h('small', {}, `${dTime(ev.at)} · ${ev.actor.startsWith('admin') ? 'แอดมิน' : ev.actor === 'customer' ? 'ลูกค้า' : 'ระบบ'}`)))) : empty('ยังไม่มีความเคลื่อนไหว')),
    );
    if (!cdlg.open) cdlg.showModal();
    if (ok.length > 1) columns(histHost, { cols: asc.map((o) => ({ label: dShort(o.at), value: o.tot, tip: `${o.no} · ${baht(o.tot)} · ${o.items.map((i) => i[1]).join(', ')}` })), axis: bahtShort, height: 170, onPick: (i) => { cdlg.close(); openOrder(asc[i].no); } });
  };
  const evText = (t: string, p: Record<string, unknown>) => ({
    'order.placed': 'สั่งซื้อ', 'order.status_changed': `เปลี่ยนสถานะเป็น "${STATUS[String(p.to)] ?? p.to}"`, 'order.shipped': `ส่งของ ${p.carrier ?? ''} ${p.tracking_no ?? ''}`,
    'order.tracking_updated': `แก้เลขพัสดุ ${p.tracking_no}`, 'order.cancelled': `ยกเลิก${p.reason ? `: ${p.reason}` : ''}`, 'order.amounts_changed': 'ปรับยอด',
    'payment.updated': `การชำระเงิน: ${PAYST[String(p.payment_status)] ?? p.payment_status}`, 'payment.slip_uploaded': 'แนบสลิป',
    'payment.paid': 'ได้รับเงิน Payso แล้ว', 'payment.review': 'เงิน Payso ไม่ตรง ต้องให้คนดู', 'payment.slow': 'ยังไม่พบเงิน Payso',
  } as Record<string, string>)[t] ?? t;

  // ------------------------------------------------------------
  const refresh = () => { if (current === 'overview') overview(); else if (current === 'analytics') analytics(); else if (current === 'customers') customersView(); };
  return {
    show(view: string, arg?: string) {
      current = view;
      document.body.dataset.view = view;
      if (view === 'overview') overview(); else if (view === 'analytics') analytics(); else if (view === 'customers') customersView(arg);
    },
    reload() { cache.clear(); customers = null; refresh(); },
    setDemo,
    get demo() { return demo; },
    openCustomer,
  };
};
