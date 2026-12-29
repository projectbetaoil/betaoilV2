// จ่ายบัตรของออเดอร์เดียว: ขอลิงก์ / กดว่าจ่ายแล้ว / ถามสถานะ · ไม่ผูกกับ Supabase หรือ HTTP ทดสอบด้วย node ล้วน
// หน้าเว็บไม่ส่งยอดเงิน: ยอดมาจากฐานข้อมูล และส่งลิงก์ได้เมื่อ pay_opened ตอบ send: true เท่านั้น
import { orderDetail } from './detail.ts';
import { settleOrder, type Due, type Gate, type Rpc } from '../_shared/web-pay.ts';

export type Ask = { order_no: string; token: string; do: 'card' | 'said' | 'status' };
// unknown = เคยได้ลิงก์แล้ว และยังไม่รู้ว่ามีเงินเข้าหรือไม่ (ฐานข้อมูลตัดสินใน pay_view) ห้ามแปลงเป็นสถานะที่มีปุ่มจ่าย
export type PayState = 'ready' | 'unknown' | 'waiting' | 'checking' | 'paid' | 'review' | 'again' | 'cancelled' | 'locked';
export type PayView = { order_no: string; total: number; until: string | null; sent: boolean; state: PayState; received?: number | null };
export type Answer = (PayView & { url?: string }) | { error: 'busy' | 'off' | 'not_found' };

type View = (asked?: boolean) => Promise<PayView>;

export function parseAsk(x: unknown): Ask | null {
  const a = x as Partial<Ask> | null;
  return a && typeof a.order_no === 'string' && /^BO-[A-Z0-9]{6}$/.test(a.order_no)
    && typeof a.token === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(a.token)
    && (a.do === 'card' || a.do === 'said' || a.do === 'status') ? { order_no: a.order_no, token: a.token, do: a.do } : null;
}

export async function answer(ask: Ask, gate: Gate | null, rpc: Rpc): Promise<Answer> {
  const who = { p_order_no: ask.order_no, p_token: ask.token };
  const view: View = (asked = true) => rpc<PayView>('pay_view', { ...who, p_asked: asked });
  try {
    if (ask.do === 'card') return await card(ask, gate, rpc, view);
    if (ask.do === 'said') await rpc('pay_said', who);
    const v = await view();
    // ลิงก์หมดอายุหรือยกเลิกแล้วก็ยังถาม: เงินอาจเข้าไปก่อนหน้านั้น
    if (!gate || !['waiting', 'unknown', 'checking', 'again', 'cancelled'].includes(v.state)) return v;
    return await recheck(ask, gate, rpc, view);
  } catch (e) {
    if ((e as Error).message === 'not_found') return { error: 'not_found' };
    throw e;
  }
}

/** ถามผลเงินแล้วอ่านสถานะเป็นขั้นสุดท้ายเสมอ แม้จองคำถามไม่ได้: งานเบื้องหลังอาจเพิ่งบันทึกเงิน หรือลูกค้าเพิ่งแจ้งว่าจ่าย */
async function recheck(ask: Ask, gate: Gate, rpc: Rpc, view: View): Promise<PayView> {
  const due = await rpc<Due | null>('pay_claim', { p_order_no: ask.order_no }); // ห่าง ≥5 วินาทีต่อออเดอร์
  if (due) await settleOrder(ask.order_no, gate, rpc, due.at);
  return view(!!due); // ไม่ได้ถาม = บอกฐานข้อมูล ให้ตัดสินว่าคำตอบเดิมยังใช้ได้ไหม
}

const DETAIL_WAIT_MS = 3000;
/** รายการสินค้าสำหรับหน้าจ่ายเงิน อ่านจากฐานข้อมูล · อ่านไม่ได้หรือช้า = ไม่ส่ง การจ่ายเงินไปต่อเหมือนเดิม */
async function readDetail(ask: Ask, rpc: Rpc): Promise<string | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const late = new Promise<null>((done) => { timer = setTimeout(() => done(null), DETAIL_WAIT_MS); });
    const rows = await Promise.race([rpc<{ order_no: string; items: unknown }[] | null>('track_orders', { p: [{ no: ask.order_no, token: ask.token }] }), late]);
    return orderDetail(ask.order_no, rows?.find((r) => r.order_no === ask.order_no)?.items) ?? undefined;
  } catch { return undefined; } finally { clearTimeout(timer); }
}

async function card(ask: Ask, gate: Gate | null, rpc: Rpc, view: View): Promise<Answer> {
  if (!gate) return { error: 'off' };
  const b = await rpc<{ state: string; amount?: number; unknown?: boolean }>('pay_begin', { p_order_no: ask.order_no, p_token: ask.token });
  if (b.state === 'off') return { error: 'off' };
  if (b.state !== 'ok') return view(); // paid | review | checking | locked | again
  if (b.unknown) { // เคยส่งลิงก์แล้วและยังไม่รู้ผล: ต้องรู้ว่าไม่มีเงินก่อน จึงเปิดให้จ่ายอีกได้
    const v = await recheck(ask, gate, rpc, view);
    if (v.state !== 'waiting') return v;
  }
  const s = await gate.start(ask.order_no, Number(b.amount), await readDetail(ask, rpc));
  switch (s.state) {
    case 'open': {
      // ระหว่างรอลิงก์ ออเดอร์อาจถูกยกเลิกหรือแก้ยอด: ฐานข้อมูลตรวจและจดว่าส่งแล้วในคำสั่งเดียว
      const { send, ...v } = await rpc<PayView & { send: boolean }>('pay_opened', { p_order_no: ask.order_no, p_ref: s.ref });
      if (send) return { ...v, url: s.url };
      return v.state === 'ready' || v.state === 'waiting' ? { error: 'busy' } : v;
    }
    case 'paid':
      // จดลงฐานก่อนถามรายละเอียด: แท็บอื่นที่กำลังรอลิงก์อยู่ต้องไม่ได้ลิงก์ · จดไม่สำเร็จ = โยน error ไม่มีลิงก์
      await rpc('pay_unsure', { p_order_no: ask.order_no });
      await settleOrder(ask.order_no, gate, rpc);
      return view();
    case 'dead':
      await rpc('pay_failed', { p_order_no: ask.order_no });
      return view();
    default:
      return { error: s.state };
  }
}
