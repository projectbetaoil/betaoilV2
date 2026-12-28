// คำสั่งซื้อของฉัน: เก็บในเครื่องลูกค้า (localStorage) ตอนลูกค้ากด "ส่งคำสั่งซื้อทาง LINE"
// ระหว่างยังไม่มีระบบหลังบ้าน ร้านยืนยันและแจ้งเลขพัสดุทาง LINE ส่วนหน้า /orders/ ให้ลูกค้าดูย้อนหลังและถามสถานะได้ในแตะเดียว
// ไม่เก็บชื่อ เบอร์ หรือที่อยู่ (เก็บแค่จังหวัด) เผื่อใช้เครื่องร่วมกับคนอื่น
// ระบบหลังบ้าน (shop.recordOrders): สถานะ/เลขพัสดุจริงมาจากฐานข้อมูลผ่าน src/lib/orders-sync.ts
// ในเครื่องเก็บเพิ่มแค่ token (กุญแจสุ่มของออเดอร์ ใช้ถามสถานะ) ยังไม่เก็บชื่อ เบอร์ ที่อยู่

export type OrderStatus = 'placed' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
// ขั้นบนไทม์ไลน์ (ยกเลิกไม่อยู่ในเส้นทาง แสดงแยก)
export const STEPS: OrderStatus[] = ['placed', 'confirmed', 'packed', 'shipped', 'delivered'];
/** ป้ายสถานะฝั่งลูกค้า [ไทย, อังกฤษ] ใช้ร่วมกันทั้งหน้า /orders/ และ /account/ (ฝั่งแอดมินใช้ src/lib/admin/ui.ts) */
export const STATUS_TEXT: Record<OrderStatus, [string, string]> = {
  placed: ['รอยืนยันออเดอร์', 'Awaiting confirmation'],
  confirmed: ['ยืนยันแล้ว', 'Confirmed'],
  packed: ['กำลังแพ็ก', 'Packing'],
  shipped: ['กำลังจัดส่ง', 'On the way'],
  delivered: ['ได้รับแล้ว', 'Received'],
  cancelled: ['ยกเลิกแล้ว', 'Cancelled'],
};

export type OrderItem = { sku: string; name: string; qty: number; image: string; lineTotal: number | null };
export type Order = {
  id: string;
  at: number;                // เวลาที่ส่งทาง LINE (ms)
  items: OrderItem[];
  total: number | null;
  totalText: string;
  pay: string;               // promptpay | cod | card
  province: string;
  status: OrderStatus;
  receivedAt?: number;       // ลูกค้ากด "ได้รับสินค้าแล้ว" เอง
  prev?: OrderStatus;        // สถานะก่อนกดได้รับ (ไว้ย้ายกลับ)
  tracking?: string;         // เลขพัสดุ (จากระบบหลังบ้าน)
  carrier?: string;
  token?: string;            // กุญแจของออเดอร์ในฐานข้อมูล (มี = ดึงสถานะจริงได้)
  times?: Partial<Record<OrderStatus, number>>; // เวลาที่ร้านเปลี่ยนแต่ละสถานะ (ms)
  paid?: boolean;            // ร้านยืนยันว่าได้รับเงินแล้ว
  syncedAt?: number;         // ดึงสถานะจากร้านล่าสุดเมื่อ
  // ยกเลิก / คืนเงิน (จากระบบหลังบ้าน)
  canCancel?: boolean;       // ร้านยังไม่แพ็ก ลูกค้ายกเลิกเองได้
  canRefund?: boolean;       // ขอคืนเงินได้ (ยกเลิกหลังจ่าย หรือได้รับของแล้วไม่เกิน refundUntil)
  refundUntil?: number;
  courier?: 'in_transit' | 'out_for_delivery' | 'pickup' | 'failed' | 'delivered'; // สถานะจากขนส่ง
  autoDeliverAt?: number;    // วันที่ระบบปิดเป็น "ได้รับแล้ว" ให้เอง (ลูกค้าไม่ต้องกด)
  cancelledBy?: 'customer' | 'admin';
  payStatus?: string;        // unpaid | slip_uploaded | paid | refunded | failed
  refund?: { status: 'requested' | 'approved' | 'rejected' | 'refunded'; reason?: string; note?: string; at?: number; updatedAt?: number };
};

const KEY = 'betaoil-orders-v1';
const EVT = 'orders:change';
const MAX = 30;
// ตัดตัวที่อ่านสับสน (0/O, 1/I/L) ออก ลูกค้าพิมพ์ตามได้ง่าย
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ID_RE = /^BO-[A-HJ-NP-Z2-9]{6}$/;

export const newId = () => {
  const b = new Uint8Array(6); crypto.getRandomValues(b);
  return 'BO-' + Array.from(b, (x) => ABC[x % ABC.length]).join('');
};
/** รับที่ลูกค้าพิมพ์ เช่น "bo 24a7k9" แล้วจัดรูปเป็น BO-24A7K9 */
export const normId = (s: string) => {
  const c = s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^BO/, '');
  return `BO-${c}`;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ข้อมูลจาก localStorage เป็นอะไรก็ได้ ตรวจทีละช่องตรงนี้
const ok = (o: any): o is Order => o && typeof o.id === 'string' && ID_RE.test(o.id) && typeof o.at === 'number'
  && Array.isArray(o.items) && (STEPS.includes(o.status) || o.status === 'cancelled');

export const list = (): Order[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(ok).sort((a, b) => b.at - a.at).slice(0, MAX) : [];
  } catch { return []; }
};
const write = (all: Order[]) => {
  try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, MAX))); } catch { /* โหมดส่วนตัว: เขียนไม่ได้ */ }
  dispatchEvent(new CustomEvent(EVT));
};
export const find = (id: string) => list().find((o) => o.id === id) ?? null;
export const save = (o: Order) => write([o, ...list().filter((x) => x.id !== o.id)]);
export const update = (id: string, patch: Partial<Order>) => write(list().map((o) => (o.id === id ? { ...o, ...patch } : o)));
export const remove = (id: string) => write(list().filter((o) => o.id !== id));
export const isDone = (o: Order) => o.status === 'delivered' || o.status === 'cancelled';
/** เขียนหลายออเดอร์ทีเดียว (หลังดึงสถานะจากร้าน) แจ้งเปลี่ยนครั้งเดียว */
export const putMany = (os: Order[]) => { const ids = new Set(os.map((o) => o.id)); write([...os, ...list().filter((x) => !ids.has(x.id))]); };
export const onChange = (cb: () => void) => {
  addEventListener(EVT, cb);
  addEventListener('storage', (e) => { if (e.key === KEY) cb(); });
};
