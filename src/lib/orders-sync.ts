// ดึงสถานะจริงจากระบบหลังบ้านมาอัปเดตคำสั่งซื้อในเครื่อง (ใช้เมื่อ shop.recordOrders = true)
import { shop } from '@/data/site';
import { findSku } from '@/data/catalog';
import { list, putMany, isDone, type Order, type OrderStatus } from '@/lib/orders';
import { trackOrders, trackByPhone, cancelOrder, requestRefund, confirmReceived, type PublicOrder, type DbStatus } from '@/lib/backend';
import { baht } from '@/lib/cart';

export const enabled = shop.recordOrders;

const MAP: Record<DbStatus, OrderStatus> = { new: 'placed', confirmed: 'confirmed', packing: 'packed', shipped: 'shipped', delivered: 'delivered', cancelled: 'cancelled' };
const ms = (s: string | null | undefined) => (s ? Date.parse(s) : undefined);

/** รวมข้อมูลจากร้านเข้ากับของในเครื่อง: สถานะจากร้านชนะ ยกเว้นออเดอร์ที่ลูกค้าเคยกด "ได้รับแล้ว" ตอนปุ่มยังเปลี่ยนแค่ในเครื่อง (ก่อน 28 ธ.ค. 2569) */
export const merge = (r: PublicOrder, local: Order | null, lang: 'th' | 'en' = 'th'): Order => {
  const remote = MAP[r.status];
  const keepReceived = local?.receivedAt && local.status === 'delivered' && remote !== 'cancelled' && remote !== 'delivered';
  const items = r.items?.length
    ? r.items.map((x) => {
      const hit = findSku(x.sku);
      const name = hit ? `${hit.product.name} ${lang === 'en' ? hit.variant.labelEn : hit.variant.label}` : x.label;
      return { sku: x.sku, name, qty: x.qty, image: hit?.variant.image ?? 'box-front', lineTotal: Number(x.line_total) };
    })
    : local?.items ?? [];
  return {
    ...(local ?? {}),
    id: r.order_no,
    at: local?.at ?? ms(r.created_at)!,
    items: local?.items?.length ? local.items : items,
    total: Number(r.total),
    totalText: baht(Number(r.total)),
    pay: r.payment_method,
    province: r.province,
    status: keepReceived ? 'delivered' : remote,
    tracking: r.tracking_no ?? undefined,
    carrier: r.carrier ?? undefined,
    token: r.token,
    paid: r.payment_status === 'paid',
    payStatus: r.payment_status,
    canCancel: !!r.can_cancel,
    canRefund: !!r.can_refund,
    refundUntil: ms(r.refund_until),
    courier: r.courier_status ?? undefined,
    cancelledBy: r.cancelled_by ?? undefined,
    refund: r.refund_status
      ? { status: r.refund_status, reason: r.refund_reason ?? undefined, note: r.refund_note ?? undefined, at: ms(r.refund_requested_at), updatedAt: ms(r.refund_updated_at) }
      : undefined,
    reviews: r.reviews?.map((x) => ({ slug: x.slug, rating: x.rating, status: x.status, note: x.note ?? undefined })),
    times: { placed: ms(r.created_at), confirmed: ms(r.confirmed_at), shipped: ms(r.shipped_at), delivered: ms(r.delivered_at), cancelled: ms(r.cancelled_at) },
    syncedAt: Date.now(),
  };
};

const same = (a: Order, b: Order) => JSON.stringify({ ...a, syncedAt: 0 }) === JSON.stringify({ ...b, syncedAt: 0 });

let busy: Promise<void> | null = null;
/** อัปเดตทุกออเดอร์ในเครื่องที่มี token (ครั้งเดียวต่อการเรียก ไม่ยิงซ้อน) */
export const syncAll = (lang: 'th' | 'en' = 'th') => (busy ??= (async () => {
  try {
    if (!enabled) return;
    const mine = list().filter((o) => o.token);
    if (!mine.length) return;
    const got = await trackOrders(mine.map((o) => ({ no: o.id, token: o.token! })));
    // อ่านในเครื่องใหม่หลังได้คำตอบ: ระหว่างรอ ลูกค้าอาจสั่งเพิ่มหรือกดได้รับแล้ว · เขียนเฉพาะออเดอร์ที่เปลี่ยน หน้าจอไม่วาดซ้ำทุกรอบ
    const now = new Map(list().map((o) => [o.id, o]));
    const next = got.flatMap((r) => { const o = now.get(r.order_no); if (!o) return []; const n = merge(r, o, lang); return same(n, o) ? [] : [n]; });
    if (next.length) putMany(next);
  } catch { /* เน็ตหลุด: ใช้ข้อมูลเดิมในเครื่อง */ }
  // .finally ทำงานหลัง busy ถูกตั้งค่าเสมอ (ถ้าล้างในฟังก์ชัน ตอนยังไม่มีออเดอร์จะล้างก่อนตั้ง แล้วค้างไม่ถามร้านอีกเลย)
})().finally(() => { busy = null; }));

const REFRESH_MS = 15000;
/** ร้านยังเปลี่ยนอะไรได้อีก: ยังไม่จบ หรือรอคืนเงินอยู่ */
const active = (o: Order) => !!o.token && (!isDone(o) || o.refund?.status === 'requested' || o.refund?.status === 'approved');
/** ให้หน้าที่เปิดค้างไว้ตามสถานะจากร้านเอง: ทันทีที่เปิดหรือกลับมาที่แท็บ และทุก 15 วินาทีระหว่างที่มองอยู่ */
export const keepFresh = (lang: 'th' | 'en' = 'th') => {
  if (!enabled) return;
  const seen = () => document.visibilityState === 'visible';
  syncAll(lang);
  document.addEventListener('visibilitychange', () => { if (seen()) syncAll(lang); });
  setInterval(() => { if (seen() && list().some(active)) syncAll(lang); }, REFRESH_MS);
};

/** ค้นด้วยเบอร์ที่ใช้สั่ง: ได้แค่สถานะ ไม่เก็บลงเครื่อง (ไม่มี token จึงเปิดรายละเอียดหรือยกเลิกไม่ได้) */
export const lookupPhone = async (phone: string) => (await trackByPhone(phone)).map((r) => ({
  hint: r.hint, status: MAP[r.status], courier: r.courier_status ?? undefined, at: ms(r.created_at)!, updatedAt: ms(r.updated_at),
}));

/** ยกเลิกเอง: สำเร็จแล้วอัปเดตในเครื่องทันที (หน้าแสดงสถานะใหม่จาก onChange) */
export const cancel = async (o: Order, reason: string, detail: string | null, account: string | null, lang: 'th' | 'en' = 'th') => {
  const r = await cancelOrder(o.id, o.token!, reason, detail, account);
  const n = merge(r, o, lang); putMany([n]); return n;
};
/** ได้รับสินค้าแล้ว: ร้านเห็นทันที และเปิดให้แจ้งปัญหา/ขอคืนเงินได้ */
export const received = async (o: Order, lang: 'th' | 'en' = 'th') => {
  const r = await confirmReceived(o.id, o.token!);
  const n = merge(r, o, lang); putMany([n]); return n;
};
/** ขอคืนเงิน / แจ้งปัญหาสินค้า */
export const askRefund = async (o: Order, reason: string, detail: string | null, account: string, lang: 'th' | 'en' = 'th') => {
  const r = await requestRefund(o.id, o.token!, reason, detail, account);
  const n = merge(r, o, lang); putMany([n]); return n;
};
