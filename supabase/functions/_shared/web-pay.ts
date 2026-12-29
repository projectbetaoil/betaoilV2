// ตัวเชื่อมบริการออกลิงก์บัตร (ใช้ร่วมกัน: chat-pay และ order-worker)
// บริการนั้นทำแค่ 2 อย่าง: ออกลิงก์ของออเดอร์ (ออเดอร์ละลิงก์เดียวตลอดไป) และตอบว่าเห็นเงินหรือยัง
// ใครจ่ายแล้วตัดสินในฐานข้อมูลที่เดียว: pay_apply() ใน supabase/migrations/20261228120000_card_pay.sql
//
// Secrets ของ Edge Functions (ไม่ตั้ง = ยังไม่เปิดบัตร): WEB_PAY_URL (https ไม่มี / ท้าย), WEB_PAY_TOKEN
// ⚠ ห้าม log token ลิงก์จ่ายเงิน หรือข้อมูลลูกค้า

export type StartAnswer = { state: 'open'; ref: string; url: string } | { state: 'paid' | 'busy' | 'dead' | 'off' };
export type Money = { state: 'paid' | 'wrong_amount' | 'wrong_merchant' | 'unissued'; ref: string; amount: number };
/** none = อ่านจาก gateway ได้ และยังไม่มีเงิน · unknown = ถามไม่ได้ (ห้ามใช้เป็นเหตุยกเลิกออเดอร์) */
export type CheckAnswer = Money | { state: 'none' | 'unknown' };
/** detail = รายการสินค้าที่หน้าจ่ายเงินแสดง ไม่มีก็ออกลิงก์ได้ */
export type Gate = { start(orderNo: string, amount: number, detail?: string): Promise<StartAnswer>; check(orderNo: string): Promise<CheckAnswer> };
export type Rpc = <T>(fn: string, args: Record<string, unknown>) => Promise<T>;

const REF = /^[0-9]{12}$/;
const MONEY = ['paid', 'wrong_amount', 'wrong_merchant', 'unissued'];

export function payGate(url: string, token: string, fetcher: typeof fetch = fetch): Gate | null {
  if (!url || !token) return null;
  const post = async (path: string, body: unknown, ms: number) => {
    try {
      const res = await fetcher(`${url}/api/web-pay/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error', // ไม่ส่ง token ตามไปที่อื่น
        signal: AbortSignal.timeout(ms),
      });
      return { status: res.status, body: await res.json().catch(() => null) as Record<string, unknown> | null };
    } catch { return { status: 0, body: null }; } // เน็ตหลุด/ตอบช้า: ถามซ้ำด้วยเลขเดิมได้ลิงก์เดิม
  };
  return {
    async start(orderNo, amount, detail) {
      const { status, body } = await post('start', { order_no: orderNo, amount, ...(detail ? { detail } : {}) }, 25000);
      const s = body?.state;
      if (status === 200 && s === 'open' && REF.test(String(body!.ref)) && /^https:\/\/\S+$/.test(String(body!.url))) return { state: 'open', ref: String(body!.ref), url: String(body!.url) };
      if (status === 200 && (s === 'paid' || s === 'busy' || s === 'dead' || s === 'off')) return { state: s };
      console.error(`web-pay start ${status}`);
      // 4xx (ยกเว้นถี่เกิน) และ 503 = ตั้งค่าหรือข้อมูลผิด ลองซ้ำก็ไม่หาย
      return { state: (status >= 400 && status < 500 && status !== 429) || status === 503 ? 'off' : 'busy' };
    },
    async check(orderNo) {
      const { status, body } = await post('check', { order_no: orderNo }, 15000);
      const s = String(body?.state);
      if (status === 200 && MONEY.includes(s) && REF.test(String(body!.ref)) && typeof body!.amount === 'number') return { state: s, ref: body!.ref, amount: body!.amount } as Money;
      if (status === 200 && s === 'none') return { state: 'none' };
      if (status !== 200) console.error(`web-pay check ${status}`);
      return { state: 'unknown' };
    },
  };
}

/** ใบที่จองไว้ถามด้วย pay_claim · at = เวลาที่จอง */
export type Due = { no: string; at: string };

/** ถามเงินของออเดอร์เดียวแล้วบันทึกผล · ดับก่อนบันทึก หรือถามไม่ได้ = รอบหน้าถามใหม่ · ไม่มี at = ไม่จดว่า "ไม่มีเงิน" */
export async function settleOrder(orderNo: string, gate: Gate, rpc: Rpc, at?: string): Promise<CheckAnswer['state']> {
  const a = await gate.check(orderNo);
  if ('ref' in a) await rpc('pay_apply', { p_order_no: orderNo, p_ref: a.ref, p_amount: a.amount, p_verdict: a.state });
  else if (a.state === 'none' && at) await rpc('pay_none', { p_order_no: orderNo, p_at: at });
  return a.state;
}

/** เรียกฟังก์ชันในฐานข้อมูลด้วย service role · error = ข้อความจากฐานข้อมูล เช่น not_found */
export const serviceRpc = (url: string, key: string, fetcher: typeof fetch = fetch): Rpc => async <T>(fn: string, args: Record<string, unknown>) => {
  const res = await fetcher(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) {
    let code = `${fn} ${res.status}`;
    try { code = JSON.parse(text).message || code; } catch { /* ไม่ใช่ JSON */ }
    throw new Error(code);
  }
  return (text ? JSON.parse(text) : null) as T;
};
