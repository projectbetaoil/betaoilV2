// ข้อมูลแดชบอร์ดแอดมิน: รูปแบบข้อมูลจากฐานข้อมูล, การคำนวณสรุป, insight อัตโนมัติ, และข้อมูลตัวอย่าง (โหมดสาธิต)
import { DAY, TZ, bkk, bkkMidnight, monthStart, thMonth, dShort, dLong, change, baht, pct, num, TH_DOW_LONG } from './ui';

/** [sku, ชื่อ, กล่องต่อชุด, จำนวนชุด, ราคาต่อชุด, ยอดรวมบรรทัด] */
export type Item = [string, string, number, number, number, number];
export type AOrder = {
  no: string; at: string; st: string; pm: string; ps: string; ch: string; pv: string;
  sub: number; ship: number; cod: number; disc: number; tot: number; promo: string | null;
  cust: string; name: string; acc: boolean; conf: string | null; shp: string | null; dlv: string | null; items: Item[];
};
export type Pkg = { sku: string; name: string; boxes: number; price: number; compare: number | null; active: boolean };
export type Analytics = { generated_at: string; orders: AOrder[]; first_seen: Record<string, string>; packages: Pkg[]; accounts: number; accounts_new: number };

export type Customer = {
  key: string; name: string | null; phone: string | null; email: string | null; province: string | null; account: boolean;
  orders: number; cancelled: number; spent: number; boxes: number; first_at: string | null; last_at: string | null; marketing: boolean;
};
export type CustomerDetail = {
  key: string; phone: string | null;
  account: { email: string; created_at: string | null; profile: Record<string, string | boolean> | null } | null;
  orders: (Pick<AOrder, 'no' | 'at' | 'st' | 'pm' | 'ps' | 'tot' | 'disc' | 'promo' | 'ch' | 'name' | 'items'> & { email: string | null; addr: string; note: string | null; admin_note: string | null; tracking: string | null; carrier: string | null; marketing: boolean })[];
  events: { no: string; type: string; payload: Record<string, unknown>; actor: string; at: string }[];
};

// ------------------------------------------------------------
// ช่วงเวลา
// ------------------------------------------------------------
export type Range = '7d' | '30d' | '90d' | '12m';
export const RANGES: { id: Range; label: string; long: string; prev: string }[] = [
  { id: '7d', label: '7 วัน', long: '7 วันล่าสุด', prev: '7 วันก่อนหน้า' },
  { id: '30d', label: '30 วัน', long: '30 วันล่าสุด', prev: '30 วันก่อนหน้า' },
  { id: '90d', label: '90 วัน', long: '90 วันล่าสุด (รายสัปดาห์)', prev: '90 วันก่อนหน้า' },
  { id: '12m', label: '12 เดือน', long: '12 เดือนล่าสุด (รายเดือน)', prev: '12 เดือนก่อนหน้า' },
];

export type Bucket = { from: number; to: number; pFrom: number; pTo: number; tick: string; label: string };

/** แบ่งช่วงเวลาเป็นแท่ง/จุดบนกราฟ + ช่วงเปรียบเทียบก่อนหน้าแบบเดียวกัน */
export const buckets = (r: Range, now = Date.now()): Bucket[] => {
  const today = bkkMidnight(now);
  if (r === '12m') {
    const b = bkk(now); const out: Bucket[] = [];
    for (let i = 11; i >= 0; i--) {
      const y = b.y, m = b.m - i;
      const from = monthStart(y, m), to = monthStart(y, m + 1);
      const d = new Date(from + TZ);
      out.push({ from, to, pFrom: monthStart(y - 1, m), pTo: monthStart(y - 1, m + 1), tick: thMonth(d.getUTCMonth()), label: `${thMonth(d.getUTCMonth())} ${d.getUTCFullYear() + 543}` });
    }
    return out;
  }
  const [n, step] = r === '7d' ? [7, 1] : r === '30d' ? [30, 1] : [13, 7];
  const span = n * step * DAY;
  return Array.from({ length: n }, (_, k) => {
    const i = n - 1 - k;
    const to = today + DAY - i * step * DAY, from = to - step * DAY;
    return { from, to, pFrom: from - span, pTo: to - span, tick: dShort(from), label: step === 1 ? dLong(from) : `สัปดาห์ ${dShort(from)} – ${dShort(to - DAY)}` };
  });
};
/** วันเริ่มที่ต้องดึงข้อมูล (รวมช่วงก่อนหน้าไว้เปรียบเทียบ) */
export const fetchFrom = (r: Range, now = Date.now()) => buckets(r, now)[0].pFrom;

// ------------------------------------------------------------
// การคำนวณ
// ------------------------------------------------------------
/** นับเป็นยอดขาย: ไม่ยกเลิก และไม่ได้คืนเงิน */
export const live = (o: AOrder) => o.st !== 'cancelled' && o.ps !== 'refunded';
export const boxesOf = (o: { items: Item[] }) => o.items.reduce((s, i) => s + i[2] * i[3], 0);

export type Totals = { revenue: number; orders: number; boxes: number; aov: number; paid: number; cancelled: number; cancelRate: number; customers: number; newCustomers: number; repeatShare: number; discount: number };

export const totals = (list: AOrder[], firstSeen: Record<string, string>, from: number): Totals => {
  const ok = list.filter(live);
  const revenue = ok.reduce((s, o) => s + o.tot, 0);
  const custs = new Set(ok.map((o) => o.cust));
  let fresh = 0;
  for (const c of custs) if (Date.parse(firstSeen[c] ?? '1970-01-01') >= from) fresh++;
  const cancelled = list.length - ok.length;
  return {
    revenue, orders: ok.length, boxes: ok.reduce((s, o) => s + boxesOf(o), 0), aov: ok.length ? revenue / ok.length : 0,
    paid: ok.filter((o) => o.ps === 'paid').reduce((s, o) => s + o.tot, 0),
    cancelled, cancelRate: list.length ? (cancelled / list.length) * 100 : 0,
    customers: custs.size, newCustomers: fresh, repeatShare: custs.size ? ((custs.size - fresh) / custs.size) * 100 : 0,
    discount: ok.reduce((s, o) => s + o.disc, 0),
  };
};

export type Point = { b: Bucket; revenue: number; orders: number; boxes: number; aov: number; pRevenue: number; pOrders: number; pBoxes: number; pAov: number; list: AOrder[] };

export const series = (orders: AOrder[], bs: Bucket[]): Point[] => bs.map((b) => {
  const cur = orders.filter((o) => { const t = Date.parse(o.at); return t >= b.from && t < b.to; });
  const prv = orders.filter((o) => { const t = Date.parse(o.at); return t >= b.pFrom && t < b.pTo; });
  const sum = (l: AOrder[]) => { const ok = l.filter(live); const r = ok.reduce((s, o) => s + o.tot, 0); return { r, n: ok.length, x: ok.reduce((s, o) => s + boxesOf(o), 0) }; };
  const c = sum(cur), p = sum(prv);
  return { b, list: cur, revenue: c.r, orders: c.n, boxes: c.x, aov: c.n ? c.r / c.n : 0, pRevenue: p.r, pOrders: p.n, pBoxes: p.x, pAov: p.n ? p.r / p.n : 0 };
});

/** สรุปต่อแพ็กเกจ: ขายกี่ชุด ยอดเท่าไร ราคาจริงต่อกล่องหลังหักส่วนลด (เฉลี่ยส่วนลดตามสัดส่วนยอด) */
export type PkgStat = { sku: string; label: string; boxesPer: number; sets: number; orders: number; revenue: number; listPerBox: number; realPerBox: number; comparePerBox: number | null; share: number };
export const packageStats = (orders: AOrder[], pkgs: Pkg[]): PkgStat[] => {
  const m = new Map<string, PkgStat>();
  const ok = orders.filter(live);
  for (const o of ok) {
    const lines = o.items.reduce((s, i) => s + i[5], 0) || 1;
    for (const [sku, label, bx, qty, unit, line] of o.items) {
      const pk = pkgs.find((p) => p.sku === sku);
      const st = m.get(sku) ?? { sku, label, boxesPer: bx, sets: 0, orders: 0, revenue: 0, listPerBox: (pk?.price ?? unit) / bx, realPerBox: 0, comparePerBox: pk?.compare ? pk.compare / bx : null, share: 0 };
      const net = line - o.disc * (line / lines);
      st.sets += qty; st.orders += 1; st.revenue += net; st.realPerBox += net; // หารทีหลัง
      m.set(sku, st);
    }
  }
  for (const p of pkgs) if (p.active && !m.has(p.sku)) m.set(p.sku, { sku: p.sku, label: `${p.name} ${p.boxes} กล่อง`, boxesPer: p.boxes, sets: 0, orders: 0, revenue: 0, listPerBox: p.price / p.boxes, realPerBox: 0, comparePerBox: p.compare ? p.compare / p.boxes : null, share: 0 });
  const total = [...m.values()].reduce((s, x) => s + x.revenue, 0) || 1;
  return [...m.values()].map((x) => ({ ...x, realPerBox: x.sets ? x.realPerBox / (x.sets * x.boxesPer) : x.listPerBox, share: (x.revenue / total) * 100 })).sort((a, b) => a.boxesPer - b.boxesPer);
};

/** ช่วงราคาออเดอร์ (ฮิสโตแกรม) ตามราคาแพ็กเกจจริงของร้าน */
export const priceBands = (orders: AOrder[], pkgs: Pkg[]) => {
  const prices = [...new Set(pkgs.filter((p) => p.active).map((p) => p.price))].sort((a, b) => a - b);
  const edges = prices.length >= 2 ? prices.slice(1).map((p, i) => Math.round((p + prices[i]) / 200) * 100) : [1000, 2000, 4000, 8000];
  const bands = [0, ...edges].map((lo, i) => ({ lo, hi: edges[i] ?? Infinity, list: [] as AOrder[] }));
  for (const o of orders.filter(live)) bands.find((b) => o.tot >= b.lo && o.tot < b.hi)!.list.push(o);
  return bands.map((b) => ({ ...b, label: b.hi === Infinity ? `${baht(b.lo)}+` : b.lo === 0 ? `< ${baht(b.hi)}` : `${baht(b.lo)}–${baht(b.hi - 1)}` }));
};

/** นับตามหัวข้อ (จังหวัด, วิธีจ่าย, ช่องทาง) เรียงมากไปน้อย */
export const groupBy = (orders: AOrder[], key: (o: AOrder) => string) => {
  const m = new Map<string, { key: string; orders: number; revenue: number; list: AOrder[] }>();
  for (const o of orders.filter(live)) {
    const k = key(o); const g = m.get(k) ?? { key: k, orders: 0, revenue: 0, list: [] };
    g.orders++; g.revenue += o.tot; g.list.push(o); m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.revenue - a.revenue);
};

/** ตาราง วัน × ช่วงเวลา (2 ชั่วโมง) */
export const heat = (orders: AOrder[]) => {
  const g = Array.from({ length: 7 }, () => Array.from({ length: 12 }, () => ({ n: 0, revenue: 0 })));
  for (const o of orders.filter(live)) { const b = bkk(o.at); const c = g[b.dow][Math.floor(b.hr / 2)]; c.n++; c.revenue += o.tot; }
  return g;
};

/** เวลาเฉลี่ยแต่ละขั้น (ชั่วโมง) */
export const fulfilment = (orders: AOrder[]) => {
  const avg = (pairs: [string | null, string | null][]) => {
    const d = pairs.filter(([a, b]) => a && b).map(([a, b]) => (Date.parse(b!) - Date.parse(a!)) / 3600_000);
    return d.length ? { h: d.reduce((s, x) => s + x, 0) / d.length, n: d.length } : null;
  };
  return {
    confirm: avg(orders.map((o) => [o.at, o.conf])),
    ship: avg(orders.map((o) => [o.conf ?? o.at, o.shp])),
    deliver: avg(orders.map((o) => [o.shp, o.dlv])),
  };
};
export const hoursText = (hrs: number) => (hrs < 1 ? `${Math.max(1, Math.round(hrs * 60))} นาที` : hrs < 48 ? `${hrs.toFixed(hrs < 10 ? 1 : 0)} ชม.` : `${(hrs / 24).toFixed(1)} วัน`);

// ------------------------------------------------------------
// Insight อัตโนมัติ: ประโยคสั้นๆ ที่บอกว่าข้อมูลกำลังพูดอะไร (เรียงจากเรื่องที่ต้องทำก่อน)
// ------------------------------------------------------------
export type Insight = { tone: 'good' | 'bad' | 'info' | 'todo'; title: string; body: string; go?: { view: string; arg?: string } };

export const insights = (a: Analytics, r: Range, all: AOrder[], cur: Totals, prev: Totals, pts: Point[]): Insight[] => {
  const out: Insight[] = [];
  const range = RANGES.find((x) => x.id === r)!;
  const bs = pts.map((p) => p.b);
  const inRange = all.filter((o) => Date.parse(o.at) >= bs[0].from);

  // งานที่ต้องทำ (ดูทุกออเดอร์ ไม่ขึ้นกับช่วงเวลา)
  const waiting = all.filter((o) => o.st === 'new');
  if (waiting.length) {
    const oldest = Math.max(...waiting.map((o) => (Date.now() - Date.parse(o.at)) / 3600_000));
    out.push({ tone: 'todo', title: `ออเดอร์รอยืนยัน ${num(waiting.length)} รายการ`, body: `เก่าสุดรอมาแล้ว ${hoursText(oldest)} · มูลค่ารวม ${baht(waiting.reduce((s, o) => s + o.tot, 0))}`, go: { view: 'orders', arg: 'new' } });
  }
  const slips = all.filter((o) => o.ps === 'slip_uploaded' && live(o));
  if (slips.length) out.push({ tone: 'todo', title: `สลิปรอตรวจ ${num(slips.length)} รายการ`, body: `ยอดรอยืนยันรับเงิน ${baht(slips.reduce((s, o) => s + o.tot, 0))}`, go: { view: 'orders', arg: 'confirmed' } });

  if (!cur.orders) { out.push({ tone: 'info', title: `ยังไม่มีออเดอร์ใน ${range.long}`, body: 'ลองเลือกช่วงเวลาที่ยาวขึ้น' }); return out; }

  const dr = change(cur.revenue, prev.revenue);
  if (dr != null) out.push({ tone: dr >= 0 ? 'good' : 'bad', title: `ยอดขาย${dr >= 0 ? 'เพิ่มขึ้น' : 'ลดลง'} ${pct(Math.abs(dr))}`, body: `${baht(cur.revenue)} เทียบกับ ${baht(prev.revenue)} ใน ${range.prev}` + (change(cur.orders, prev.orders) != null ? ` · ออเดอร์ ${cur.orders >= prev.orders ? '+' : ''}${num(cur.orders - prev.orders)}` : '') });

  const daov = change(cur.aov, prev.aov);
  if (daov != null && Math.abs(daov) >= 5) out.push({ tone: daov > 0 ? 'good' : 'bad', title: `ยอดต่อออเดอร์${daov > 0 ? 'สูงขึ้น' : 'ต่ำลง'} ${pct(Math.abs(daov))}`, body: `เฉลี่ย ${baht(cur.aov)} ต่อออเดอร์ (ก่อนหน้า ${baht(prev.aov)}) ${daov > 0 ? 'ลูกค้าเลือกแพ็กใหญ่ขึ้น' : 'ลูกค้าเลือกแพ็กเล็กลง ลองดันโปรแพ็กคุ้ม'}`, go: { view: 'analytics' } });

  const best = pts.reduce((m, p) => (p.revenue > m.revenue ? p : m), pts[0]);
  if (best.revenue > 0 && pts.length > 1) out.push({ tone: 'info', title: `ขายดีที่สุด: ${best.b.label}`, body: `${baht(best.revenue)} จาก ${num(best.orders)} ออเดอร์` });

  const ps = packageStats(inRange, a.packages).filter((p) => p.sets);
  if (ps.length) {
    const top = [...ps].sort((x, y) => y.revenue - x.revenue)[0];
    out.push({ tone: 'info', title: `แพ็กที่ทำเงินมากสุด: ${top.label}`, body: `${pct(top.share, 0)} ของยอดขาย · ${num(top.sets)} ชุด · ราคาจริงเฉลี่ย ${baht(top.realPerBox)}/กล่อง`, go: { view: 'analytics' } });
  }

  if (cur.customers) out.push({ tone: cur.repeatShare >= 30 ? 'good' : 'info', title: `ลูกค้าซื้อซ้ำ ${pct(cur.repeatShare, 0)}`, body: `ลูกค้า ${num(cur.customers)} คน เป็นลูกค้าใหม่ ${num(cur.newCustomers)} คน` + (cur.repeatShare < 30 ? ' · ลองส่งข้อความหาลูกค้าที่ซื้อครั้งเดียว' : ''), go: { view: 'customers', arg: 'one' } });

  const hm = heat(inRange); let hb = { d: 0, s: 0, n: 0 };
  hm.forEach((row, d) => row.forEach((c, si) => { if (c.n > hb.n) hb = { d, s: si, n: c.n }; }));
  if (hb.n >= 3) out.push({ tone: 'info', title: `ช่วงที่ลูกค้าสั่งบ่อยสุด`, body: `${TH_DOW_LONG[hb.d]} ${String(hb.s * 2).padStart(2, '0')}:00–${String(hb.s * 2 + 2).padStart(2, '0')}:00 น. (${num(hb.n)} ออเดอร์) · เหมาะกับยิงโฆษณา/โพสต์`, go: { view: 'analytics' } });

  const pv = groupBy(inRange, (o) => o.pv);
  if (pv.length >= 2) out.push({ tone: 'info', title: `จังหวัดอันดับ 1: ${pv[0].key}`, body: `${pct((pv[0].revenue / cur.revenue) * 100, 0)} ของยอดขาย · ตามด้วย ${pv.slice(1, 3).map((x) => x.key).join(', ')}`, go: { view: 'analytics' } });

  if (cur.discount > 0) out.push({ tone: 'info', title: `ส่วนลดรวม ${baht(cur.discount)}`, body: `${pct((cur.discount / (cur.revenue + cur.discount)) * 100)} ของยอดก่อนลด`, go: { view: 'analytics' } });

  if (cur.cancelRate >= 5) out.push({ tone: 'bad', title: `ยกเลิก ${pct(cur.cancelRate)} ของออเดอร์`, body: `${num(cur.cancelled)} รายการ · ดูเหตุผลในรายละเอียดออเดอร์`, go: { view: 'orders', arg: 'cancelled' } });

  const f = fulfilment(inRange);
  if (f.ship) out.push({ tone: f.ship.h > 48 ? 'bad' : 'good', title: `ส่งของเฉลี่ยใน ${hoursText(f.ship.h)}`, body: `นับจากยืนยันออเดอร์ถึงใส่เลขพัสดุ (${num(f.ship.n)} ออเดอร์)` });

  return out;
};

// ------------------------------------------------------------
// ข้อมูลตัวอย่าง (โหมดสาธิต) · สุ่มแบบกำหนด seed ได้ผลเดิมทุกครั้ง · ไม่ส่งไปที่ฐานข้อมูล
// ------------------------------------------------------------
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const FIRST = ['สมชาย', 'สมหญิง', 'วิภา', 'อรุณ', 'นภา', 'ประเสริฐ', 'กมลา', 'ธนพล', 'ศิริพร', 'อำนาจ', 'จันทร์เพ็ญ', 'วีระ', 'พรทิพย์', 'สุนทร', 'มาลี', 'ชัยวัฒน์', 'รัตนา', 'บุญมี', 'ปิยะ', 'สายใจ', 'ณัฐ', 'กาญจนา', 'เกรียงไกร', 'ลำดวน'];
const LAST = ['ก.', 'ข.', 'จ.', 'ช.', 'ด.', 'ท.', 'น.', 'บ.', 'ป.', 'พ.', 'ม.', 'ร.', 'ว.', 'ส.', 'อ.'];
const PROV: [string, number][] = [['กรุงเทพมหานคร', 30], ['นนทบุรี', 8], ['สมุทรปราการ', 7], ['ปทุมธานี', 6], ['ชลบุรี', 6], ['เชียงใหม่', 6], ['ขอนแก่น', 5], ['นครราชสีมา', 5], ['ภูเก็ต', 3], ['สงขลา', 4], ['อุดรธานี', 3], ['นครปฐม', 3], ['สุราษฎร์ธานี', 3], ['พิษณุโลก', 2], ['ระยอง', 3], ['อุบลราชธานี', 2]];
const pick = <T,>(r: () => number, w: [T, number][]) => { const t = w.reduce((s, x) => s + x[1], 0); let v = r() * t; for (const [x, n] of w) { if ((v -= n) < 0) return x; } return w[0][0]; };

export const DEMO_PACKAGES: Pkg[] = [
  { sku: 'beta-oil:1', name: 'เบต้าออยล์', boxes: 1, price: 690, compare: null, active: true },
  { sku: 'beta-oil:4', name: 'เบต้าออยล์', boxes: 4, price: 1790, compare: 2760, active: true },
  { sku: 'beta-oil:8', name: 'เบต้าออยล์', boxes: 8, price: 3290, compare: 5520, active: true },
  { sku: 'beta-oil:15', name: 'เบต้าออยล์', boxes: 15, price: 5690, compare: 10350, active: true },
  { sku: 'beta-oil:24', name: 'เบต้าออยล์', boxes: 24, price: 8290, compare: 16560, active: true },
];

type DemoCust = { key: string; name: string; phone: string; pv: string; acc: boolean; first: number; every: number; pkgW: number; email: string | null; marketing: boolean };

/** ออเดอร์ตัวอย่าง 2 ปีย้อนหลัง ยอดค่อยๆ โต มีลูกค้าประจำ/ลูกค้าครั้งเดียว/ยกเลิก/ส่วนลด */
export const demoData = (pkgs: Pkg[] = DEMO_PACKAGES, now = Date.now()) => {
  const r = rng(20261221);
  const P = (pkgs.filter((p) => p.active).length ? pkgs.filter((p) => p.active) : DEMO_PACKAGES).sort((a, b) => a.boxes - b.boxes);
  const start = now - 730 * DAY;
  const custs: DemoCust[] = [];
  const orders: AOrder[] = [];
  let seq = 1;
  for (let i = 0; i < 420; i++) {
    // ลูกค้าใหม่มาเร็วขึ้นเรื่อยๆ (ร้านโต)
    const first = start + Math.sqrt(r()) * 728 * DAY;
    const loyal = r() < 0.38;
    const c: DemoCust = {
      key: `p:08${String(Math.floor(r() * 1e8)).padStart(8, '0')}`, name: `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`,
      phone: '', pv: pick(r, PROV), acc: r() < 0.45, first, every: loyal ? 25 + r() * 70 : 1e9, pkgW: r(), email: r() < 0.6 ? `customer${i + 1}@example.com` : null, marketing: r() < 0.5,
    };
    c.phone = c.key.slice(2);
    custs.push(c);
    let t = first; let n = 0;
    while (t < now && n < 14) {
      const tt = bkkMidnight(t) + (9 + Math.min(14, Math.floor(-Math.log(1 - r()) * 4 + (r() < 0.45 ? 9 : 2)))) * 3600_000 + Math.floor(r() * 3600_000);
      if (tt >= now) break;
      // ลูกค้าประจำค่อยๆ ซื้อแพ็กใหญ่ขึ้น
      const bias = Math.min(P.length - 1, Math.floor(c.pkgW * 2.2 + n * 0.35 + r() * 1.4));
      const pk = P[Math.max(0, Math.min(P.length - 1, bias))];
      const qty = r() < 0.06 ? 2 : 1;
      const sub = pk.price * qty;
      const promo = r() < 0.14 ? pick(r, [['WELCOME100', 3], ['BETA10', 2], ['LINE50', 2]] as [string, number][]) : null;
      const disc = promo === 'WELCOME100' ? 100 : promo === 'LINE50' ? 50 : promo ? Math.round(sub * 0.1) : 0;
      const pm = pick(r, [['promptpay', 58], ['cod', 30], ['line', 12]] as [string, number][]);
      const ship = sub >= 1000 ? 0 : 50, cod = pm === 'cod' ? 30 : 0;
      const age = (now - tt) / DAY;
      const cancel = r() < 0.045;
      const st = cancel ? 'cancelled' : age < 0.5 ? (r() < 0.7 ? 'new' : 'confirmed') : age < 1.5 ? pick(r, [['confirmed', 2], ['packing', 2], ['shipped', 3]] as [string, number][]) : age < 4 ? pick(r, [['shipped', 3], ['delivered', 2]] as [string, number][]) : 'delivered';
      const conf = st === 'new' || cancel ? null : new Date(tt + (0.3 + r() * 6) * 3600_000).toISOString();
      const shp = ['shipped', 'delivered'].includes(st) ? new Date(Date.parse(conf!) + (4 + r() * 30) * 3600_000).toISOString() : null;
      const dlv = st === 'delivered' ? new Date(Date.parse(shp!) + (24 + r() * 60) * 3600_000).toISOString() : null;
      const ps = cancel ? 'unpaid' : pm === 'cod' ? (st === 'delivered' ? 'paid' : 'unpaid') : st === 'new' ? (r() < 0.5 ? 'slip_uploaded' : 'unpaid') : 'paid';
      const b = bkk(tt);
      orders.push({
        no: `BO${String(b.y).slice(2)}${String(b.m + 1).padStart(2, '0')}${String(b.d).padStart(2, '0')}-${String(seq++).padStart(5, '0')}`,
        at: new Date(tt).toISOString(), st, pm, ps, ch: r() < 0.22 ? 'line' : 'web', pv: c.pv, sub, ship, cod, disc, tot: sub + ship + cod - disc, promo,
        cust: c.key, name: c.name, acc: c.acc, conf, shp, dlv, items: [[pk.sku, `${pk.name} ${pk.boxes} กล่อง`, pk.boxes, qty, pk.price, sub]],
      });
      n++;
      t = tt + c.every * DAY * (0.7 + r() * 0.6);
    }
  }
  orders.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const firstSeen: Record<string, string> = {};
  for (const o of orders) firstSeen[o.cust] ??= o.at;
  const customers: Customer[] = custs.map((c) => {
    const mine = orders.filter((o) => o.cust === c.key);
    const ok = mine.filter(live);
    return {
      key: c.key, name: c.name, phone: c.phone, email: c.email, province: c.pv, account: c.acc, orders: ok.length, cancelled: mine.length - ok.length,
      spent: ok.reduce((s, o) => s + o.tot, 0), boxes: ok.reduce((s, o) => s + boxesOf(o), 0),
      first_at: mine[0]?.at ?? null, last_at: mine.at(-1)?.at ?? null, marketing: c.marketing,
    };
  }).filter((c) => c.orders + c.cancelled > 0);
  for (let i = 0; i < 18; i++) customers.push({ key: `u:demo-${i}`, name: `${FIRST[i % FIRST.length]} (สมาชิกใหม่)`, phone: null, email: `member${i + 1}@example.com`, province: null, account: true, orders: 0, cancelled: 0, spent: 0, boxes: 0, first_at: null, last_at: null, marketing: i % 2 === 0 });
  const analytics: Analytics = { generated_at: new Date(now).toISOString(), orders, first_seen: firstSeen, packages: P, accounts: customers.filter((c) => c.account).length, accounts_new: 9 };
  const detail = (key: string): CustomerDetail | null => {
    const c = customers.find((x) => x.key === key); if (!c) return null;
    const mine = orders.filter((o) => o.cust === key).reverse();
    const dc = custs.find((x) => x.key === key);
    return {
      key, phone: c.phone,
      account: c.account ? { email: c.email ?? '', created_at: mine.at(-1)?.at ?? new Date(now - 5 * DAY).toISOString(), profile: null } : null,
      orders: mine.map((o) => ({ ...o, email: c.email, addr: `99/1 ถนนตัวอย่าง ต.ตัวอย่าง อ.เมือง จ.${o.pv} 10000`, note: null, admin_note: null, tracking: o.shp ? `TH${o.no.slice(-5)}0TEST` : null, carrier: o.shp ? 'Flash Express' : null, marketing: dc?.marketing ?? false })),
      events: mine.flatMap((o) => [
        { no: o.no, type: 'order.placed', payload: {}, actor: 'customer', at: o.at },
        ...(o.conf ? [{ no: o.no, type: 'order.status_changed', payload: { to: 'confirmed' }, actor: 'admin:demo', at: o.conf }] : []),
        ...(o.shp ? [{ no: o.no, type: 'order.shipped', payload: { carrier: 'Flash Express', tracking_no: `TH${o.no.slice(-5)}0TEST` }, actor: 'admin:demo', at: o.shp }] : []),
        ...(o.dlv ? [{ no: o.no, type: 'order.status_changed', payload: { to: 'delivered' }, actor: 'system', at: o.dlv }] : []),
        ...(o.st === 'cancelled' ? [{ no: o.no, type: 'order.cancelled', payload: { reason: 'ลูกค้าขอยกเลิก' }, actor: 'admin:demo', at: new Date(Date.parse(o.at) + 3 * 3600_000).toISOString() }] : []),
      ]).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    };
  };
  return { analytics, customers, detail };
};
