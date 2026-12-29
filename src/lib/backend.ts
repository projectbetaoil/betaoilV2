// ตัวเชื่อมฐานข้อมูล (Supabase) ฝั่งหน้าเว็บ: เรียกฟังก์ชันในฐานข้อมูล (RPC) ผ่าน fetch ล้วน ไม่ต้องโหลดไลบรารี
// หน้าเว็บแตะตารางตรงๆ ไม่ได้ ทุกอย่างผ่านฟังก์ชันที่ตรวจสิทธิ์ในฐานข้อมูล (ดู supabase/migrations/*_back_office.sql)
import { backend } from '@/data/site';
import type { OrderReview } from '@/lib/reviews';

export class RpcError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

type Opt = { token?: string; keepalive?: boolean; timeoutMs?: number };

/** เรียก public.<fn>(args) · error จากฐานข้อมูลคืนเป็น RpcError(code) เช่น 'out_of_stock', 'forbidden' */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}, o: Opt = {}): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 15000);
  try {
    const res = await fetch(`${backend.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: backend.key, 'Content-Type': 'application/json', ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) },
      body: JSON.stringify(args),
      keepalive: o.keepalive,
      signal: ctl.signal,
    });
    if (!res.ok) {
      let code = `http_${res.status}`;
      try { const j = await res.json(); code = j.message || j.code || code; } catch { /* ไม่ใช่ JSON */ }
      if (code !== 'forbidden' && (res.status === 401 || res.status === 403)) code = 'unauthorized'; // ไม่ได้ล็อกอิน / session หมดอายุ
      throw new RpcError(code, res.status);
    }
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T; // ฟังก์ชันคืน null ได้ (เช่น ค้นแล้วไม่เจอ)
  } catch (e) {
    if (e instanceof RpcError) throw e;
    throw new RpcError(ctl.signal.aborted ? 'timeout' : 'network', 0);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * ตัวเรียก RPC ที่ต้องล็อกอิน (หน้าบัญชี, หน้าแอดมิน): แนบ token ให้เอง
 * ไม่มี session หรือฐานข้อมูลตอบ code ที่อยู่ใน kick (ค่าเริ่มต้น unauthorized) = เรียก onAuthFail แล้วโยน error ต่อ
 */
export const authedRpc = (
  getToken: () => Promise<string | null>,
  onAuthFail: (e: RpcError, noSession: boolean) => unknown,
  kick: string[] = ['unauthorized'],
) => async <T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
  const t = await getToken();
  if (!t) { const e = new RpcError('unauthorized', 401); await onAuthFail(e, true); throw e; }
  try { return await rpc<T>(fn, args, { token: t }); }
  catch (e) { if (e instanceof RpcError && kick.includes(e.code)) await onAuthFail(e, false); throw e; }
};

// ---------- คำสั่งซื้อ (ฝั่งลูกค้า) ----------
export type DbStatus = 'new' | 'confirmed' | 'packing' | 'shipped' | 'delivered' | 'cancelled';
export type PublicOrder = {
  order_no: string; token: string; status: DbStatus;
  payment_method: string; payment_status: string; province: string;
  subtotal: number; shipping_fee: number; cod_fee: number; discount: number; total: number;
  carrier: string | null; tracking_no: string | null;
  created_at: string; confirmed_at: string | null; shipped_at: string | null; delivered_at: string | null; cancelled_at: string | null;
  // ยกเลิก / คืนเงิน (migration 20261221030000)
  cancelled_by?: 'customer' | 'admin' | null;
  refund_status?: RefundStatus | null; refund_reason?: string | null; refund_note?: string | null;
  refund_requested_at?: string | null; refund_updated_at?: string | null; refund_until?: string | null;
  can_cancel?: boolean; can_refund?: boolean;
  courier_status?: CourierStatus | null; // จากขนส่ง (null = ยังไม่มีข้อมูล)
  auto_deliver_at?: string | null; // วันที่ระบบปิดเป็น "ได้รับแล้ว" ให้เอง (migration 20261222035602)
  reviews?: OrderReview[]; // รีวิวของออเดอร์นี้ (migration 20261229035341) ไม่มีช่องนี้ = ฐานข้อมูลยังไม่เปิดรีวิว
  items: { sku: string; label: string; qty: number; line_total: number }[];
};
export type CourierStatus = 'in_transit' | 'out_for_delivery' | 'pickup' | 'failed' | 'delivered';
export type RefundStatus = 'requested' | 'approved' | 'rejected' | 'refunded';
/** ใบสรุปที่ place_order คืนมา (order_receipt) = ยอดที่ร้านบันทึกจริง */
export type Receipt = {
  order_no: string; token: string; status: DbStatus;
  subtotal: number; shipping_fee: number; cod_fee: number; discount: number; total: number;
  items: { sku: string; label: string; qty: number; unit_price: number; line_total: number }[];
};

/** token = ลูกค้าล็อกอินอยู่ ออเดอร์ผูกเข้าบัญชีให้เอง (ฐานข้อมูลใส่ user_id จาก token ไม่เชื่อค่าจากหน้าเว็บ) */
export const placeOrder = (p: Record<string, unknown>, token?: string | null) => rpc<Receipt>('place_order', { p }, { keepalive: true, timeoutMs: 20000, token: token ?? undefined });
/** ค้นด้วยเบอร์อย่างเดียว: ฐานข้อมูลคืนแค่สถานะกับวันที่ (ใครรู้เบอร์ก็ค้นได้) */
export type PhoneOrder = { hint: string; status: DbStatus; courier_status: CourierStatus | null; created_at: string; updated_at: string | null };
export const trackByPhone = (phone: string) => rpc<PhoneOrder[]>('track_by_phone', { p_phone: phone });
export const trackOrders = (list: { no: string; token: string }[]) => rpc<PublicOrder[]>('track_orders', { p: list });
/** ลูกค้ายกเลิกเอง (ร้านยังไม่แพ็ก) · จ่ายเงินแล้วต้องส่งบัญชีรับเงินคืน · error: cannot_cancel, refund_account_required, detail_required */
export const cancelOrder = (no: string, token: string, reason: string, detail: string | null, account: string | null) =>
  rpc<PublicOrder>('customer_cancel_order', { p_order_no: no, p_token: token, p_reason: reason, p_detail: detail, p_refund_account: account });
/** ลูกค้ากดได้รับสินค้าแล้ว (เฉพาะออเดอร์ที่ส่งแล้ว ย้อนกลับไม่ได้) · error: not_shipped, not_found */
export const confirmReceived = (no: string, token: string) => rpc<PublicOrder>('customer_confirm_received', { p_order_no: no, p_token: token });
/** ขอคืนเงิน / แจ้งปัญหาสินค้า · error: cannot_refund, refund_account_required, detail_required */
export const requestRefund = (no: string, token: string, reason: string, detail: string | null, account: string) =>
  rpc<PublicOrder>('customer_request_refund', { p_order_no: no, p_token: token, p_reason: reason, p_detail: detail, p_refund_account: account });

/** แนบสลิปโอนเงิน: รูปเข้าโฟลเดอร์ของออเดอร์ใน bucket ส่วนตัว แล้วผูกกับออเดอร์ · error: invalid_slip, network, timeout */
export const uploadSlip = async (token: string, img: Blob) => {
  const path = `${token}/${crypto.randomUUID()}.jpg`;
  let res: Response;
  try {
    res = await fetch(`${backend.url}/storage/v1/object/payment-slips/${path}`, { method: 'POST', headers: { apikey: backend.key, 'Content-Type': 'image/jpeg' }, body: img, signal: AbortSignal.timeout(60000) });
  } catch (e) { throw new RpcError((e as Error).name === 'TimeoutError' ? 'timeout' : 'network', 0); }
  // storage ตอบ 4xx = กฎไม่ให้แนบ (จ่ายแล้ว ยกเลิก เกิน 7 วัน หรือครบ 5 รูป)
  if (!res.ok) throw new RpcError(res.status < 500 ? 'invalid_slip' : `http_${res.status}`, res.status);
  await rpc('attach_slip', { p_token: token, p_path: path });
};

// ---------- จ่ายบัตรในเว็บ (Edge Function chat-pay) ----------
/** ready = ยังไม่เคยขอลิงก์ · waiting = มีลิงก์แล้วรอเงิน · again = ลิงก์ใช้ไม่ได้แล้ว ต้องสั่งใหม่ · review = ร้านกำลังตรวจ · locked = ไม่ใช่ออเดอร์ที่จ่ายบัตรในเว็บได้ */
export type PayState = 'ready' | 'unknown' | 'waiting' | 'checking' | 'paid' | 'review' | 'again' | 'cancelled' | 'locked';
export type PayAnswer = { state: PayState; total: number; until: string | null; sent: boolean; received?: number | null; url?: string; error?: undefined } | { error: 'busy' | 'off' | 'not_found' };
/** card = ขอลิงก์ (ได้ลิงก์เดิมเสมอ) · said = ลูกค้าบอกว่าจ่ายแล้ว · status = ถามผล · เรียกไม่ได้ = โยน RpcError (เกิน ms = 'timeout') */
export const cardPay = async (no: string, token: string, what: 'card' | 'said' | 'status', ms = 40000): Promise<PayAnswer> => {
  let res: Response | undefined;
  try {
    res = await fetch(`${backend.url}/functions/v1/chat-pay`, {
      method: 'POST', headers: { apikey: backend.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_no: no, token, do: what }), signal: AbortSignal.timeout(ms),
    });
    if (res.ok) return await res.json();
  } catch (e) { throw new RpcError((e as Error).name === 'TimeoutError' ? 'timeout' : res ? 'bad_answer' : 'network', res?.status ?? 0); }
  throw new RpcError(`http_${res.status}`, res.status);
};

/** ลิงก์ติดตามพัสดุตามบริษัทขนส่ง (ไม่รู้จัก = null) ⚠ ลองกดจริงก่อนเปิดใช้ เว็บขนส่งเปลี่ยนรูปแบบลิงก์ได้ */
export const trackingUrl = (carrier: string | null, no: string | null): string | null => {
  if (!carrier || !no) return null;
  const c = carrier.toLowerCase(); const n = encodeURIComponent(no);
  if (/ไปรษณีย์|thailand ?post|ems/.test(c)) return `https://track.thailandpost.co.th/?trackNumber=${n}`;
  if (/flash/.test(c)) return `https://www.flashexpress.co.th/fle/tracking?se=${n}`;
  if (/kerry|kex/.test(c)) return `https://th.kex-express.com/th/track/?track=${n}`;
  return null; // ขนส่งอื่น: ลูกค้าคัดลอกเลขไปค้นในแอปขนส่งเอง (เพิ่มลิงก์ได้ที่นี่)
};
export const CARRIERS = ['Flash Express', 'Kerry Express (KEX)', 'J&T Express', 'ไปรษณีย์ไทย (EMS)', 'Best Express', 'Ninja Van'];
