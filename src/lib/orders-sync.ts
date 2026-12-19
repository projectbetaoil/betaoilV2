// ดึงสถานะจริงจากระบบหลังบ้านมาอัปเดตคำสั่งซื้อในเครื่อง (ใช้เมื่อ shop.recordOrders = true)
import { shop } from '@/data/site';
import { findSku } from '@/data/catalog';
import { list, putMany, type Order, type OrderStatus } from '@/lib/orders';
import { trackOrders, trackOrder, type PublicOrder, type DbStatus } from '@/lib/backend';
import { baht } from '@/lib/cart';

export const enabled = shop.recordOrders;

const MAP: Record<DbStatus, OrderStatus> = { new: 'placed', confirmed: 'confirmed', packing: 'packed', shipped: 'shipped', delivered: 'delivered', cancelled: 'cancelled' };
const ms = (s: string | null | undefined) => (s ? Date.parse(s) : undefined);

/** รวมข้อมูลจากร้านเข้ากับของในเครื่อง: สถานะจากร้านชนะ ยกเว้นลูกค้ากด "ได้รับแล้ว" เองระหว่างที่ร้านยังไม่อัปเดต */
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
    prev: keepReceived ? remote : local?.prev,
    tracking: r.tracking_no ?? undefined,
    carrier: r.carrier ?? undefined,
    token: r.token,
    paid: r.payment_status === 'paid',
    times: { placed: ms(r.created_at), confirmed: ms(r.confirmed_at), shipped: ms(r.shipped_at), delivered: ms(r.delivered_at), cancelled: ms(r.cancelled_at) },
    syncedAt: Date.now(),
  };
};

let busy: Promise<void> | null = null;
/** อัปเดตทุกออเดอร์ในเครื่องที่มี token (ครั้งเดียวต่อการเรียก ไม่ยิงซ้อน) */
export const syncAll = (lang: 'th' | 'en' = 'th') => (busy ??= (async () => {
  try {
    if (!enabled) return;
    const mine = list().filter((o) => o.token);
    if (!mine.length) return;
    const got = await trackOrders(mine.map((o) => ({ no: o.id, token: o.token! })));
    putMany(got.map((r) => merge(r, mine.find((o) => o.id === r.order_no) ?? null, lang)));
  } catch { /* เน็ตหลุด: ใช้ข้อมูลเดิมในเครื่อง */ } finally { busy = null; }
})());

/** ค้นออเดอร์ด้วยเลข + เบอร์ (สั่งจากเครื่องอื่น) เจอแล้วเก็บไว้ในเครื่องนี้ด้วย token */
export const lookup = async (id: string, phone: string, lang: 'th' | 'en' = 'th'): Promise<Order | null> => {
  const r = await trackOrder(id, phone);
  if (!r) return null;
  const o = merge(r, list().find((x) => x.id === r.order_no) ?? null, lang);
  putMany([o]);
  return o;
};
