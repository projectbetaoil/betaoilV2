// ตัวช่วยหน้าแอดมิน: สร้าง element แบบปลอดภัย (ข้อความลูกค้าใส่เป็น text เสมอ ไม่ตีความเป็น HTML) + รูปแบบตัวเลข/วันที่ภาษาไทย

type Kid = Node | string | number | null | false | undefined;
type Attrs = Record<string, string | number | boolean | undefined | null>;

export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];

const put = (e: Element, a: Attrs, kids: Kid[]) => {
  for (const [k, v] of Object.entries(a)) {
    if (v === false || v == null) continue;
    if (k === 'class') e.setAttribute('class', String(v));
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c != null && c !== false) e.append(typeof c === 'number' ? String(c) : c);
  return e;
};
/** HTML element */
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, a: Attrs = {}, ...kids: Kid[]) => put(document.createElement(tag), a, kids) as HTMLElementTagNameMap[K];
/** SVG element */
export const s = (tag: string, a: Attrs = {}, ...kids: Kid[]) => put(document.createElementNS('http://www.w3.org/2000/svg', tag), a, kids) as SVGElement;

// ---------- ตัวเลข ----------
const nf = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 });
export const num = (n: number) => nf.format(n);
export const baht = (n: number) => `฿${nf.format(Math.round(n))}`;
export const baht2 = (n: number) => `฿${Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 })}`;
/** ฿12.5K / ฿1.2M สำหรับแกนกราฟ */
export const bahtShort = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `฿${nf1.format(n / 1e6)}M`;
  if (a >= 1e3) return `฿${nf1.format(n / 1e3)}K`;
  return `฿${nf.format(n)}`;
};
export const pct = (n: number, d = 1) => `${n.toLocaleString('th-TH', { maximumFractionDigits: d, minimumFractionDigits: 0 })}%`;
/** เปลี่ยนแปลงเทียบช่วงก่อน (null = ช่วงก่อนเป็น 0 เทียบไม่ได้) */
export const change = (cur: number, prev: number) => (prev ? ((cur - prev) / Math.abs(prev)) * 100 : null);

// ---------- วันที่ (เวลาไทย UTC+7 ไม่มีปรับเวลาฤดูร้อน) ----------
export const TZ = 7 * 3600_000;
export const DAY = 86_400_000;
const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const TH_DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export const TH_DOW_LONG = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
/** แยกส่วนของวันที่ตามเวลาไทย */
export const bkk = (t: number | string) => {
  const d = new Date((typeof t === 'string' ? Date.parse(t) : t) + TZ);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay(), hr: d.getUTCHours() };
};
/** เที่ยงคืนเวลาไทยของวันนั้น (เป็น ms UTC) */
export const bkkMidnight = (t: number) => Math.floor((t + TZ) / DAY) * DAY - TZ;
export const monthStart = (y: number, m: number) => Date.UTC(y, m, 1) - TZ;
export const thMonth = (m: number) => TH_MONTH[m];
export const dShort = (t: number | string) => { const b = bkk(t); return `${b.d} ${TH_MONTH[b.m]}`; };
export const dLong = (t: number | string) => { const b = bkk(t); return `${b.d} ${TH_MONTH[b.m]} ${b.y + 543}`; };
export const dTime = (t: number | string) => {
  const b = bkk(t); const d = new Date((typeof t === 'string' ? Date.parse(t) : t) + TZ);
  return `${b.d} ${TH_MONTH[b.m]} ${String(b.y + 543).slice(2)} · ${String(b.hr).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};
/** "วันนี้", "3 วันที่แล้ว", "2 เดือนที่แล้ว" */
export const ago = (t: string | null, now = Date.now()) => {
  if (!t) return '—';
  const days = Math.floor((bkkMidnight(now) - bkkMidnight(Date.parse(t))) / DAY);
  if (days <= 0) return 'วันนี้';
  if (days === 1) return 'เมื่อวาน';
  if (days < 30) return `${days} วันที่แล้ว`;
  if (days < 365) return `${Math.floor(days / 30)} เดือนที่แล้ว`;
  return `${nf1.format(days / 365)} ปีที่แล้ว`;
};
export const telFmt = (p: string) => p.replace(/^(\d{3})(\d{3})(\d+)$/, '$1-$2-$3');

// ---------- ป้ายสถานะ ----------
export const STATUS: Record<string, string> = { new: 'ใหม่ รอยืนยัน', confirmed: 'ยืนยันแล้ว', packing: 'กำลังแพ็ก', shipped: 'ส่งแล้ว', delivered: 'ได้รับแล้ว', cancelled: 'ยกเลิก' };
export const PAY: Record<string, string> = { promptpay: 'พร้อมเพย์/โอน', cod: 'เก็บเงินปลายทาง', card: 'จ่ายออนไลน์ (Payso)', line: 'ตกลงใน LINE' };
export const PAYST: Record<string, string> = { unpaid: 'ยังไม่ชำระ', slip_uploaded: 'แนบสลิปแล้ว รอตรวจ', paid: 'ชำระแล้ว', refunded: 'คืนเงินแล้ว', failed: 'ชำระไม่สำเร็จ', review: 'เงินไม่ตรง', late: 'เงินเข้าหลังยกเลิก ต้องคืนเงิน' };
/** สถานะเงินที่ใช้แสดงและนับยอดทุกหน้า · reason = เหตุผลจาก admin_pay_reviews (มี = เงินเข้าแล้วแต่ไม่ตรง ไม่ใช่ "ชำระแล้ว") */
export const payKey = (status: string, reason?: string | null) => (status !== 'paid' || !reason ? status : reason === 'cancelled' ? 'late' : 'review');
export const CHANNEL: Record<string, string> = { web: 'หน้าเว็บ', line: 'LINE', admin: 'แอดมินบันทึก' };

/** ดาวน์โหลด CSV (เปิดใน Excel ภาษาไทยได้: ใส่ BOM) */
export const downloadCsv = (name: string, rows: (string | number | null | undefined)[][]) => {
  const esc = (v: string | number | null | undefined) => {
    const t = v == null ? '' : String(v);
    // กันสูตร Excel จากข้อมูลที่ลูกค้าพิมพ์ (=, +, -, @)
    const safe = /^[=+\-@\t\r]/.test(t) && !/^-?\d/.test(t) ? `'${t}` : t;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
