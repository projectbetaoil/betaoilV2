// Use case: ถามเงินของลิงก์บัตรที่ถึงเวลา แล้วกวาดใบที่ช้าหรือไม่จ่าย (ถูกเรียกทุก 1 นาทีก่อนส่งข้อความ)
// ความถี่ต่อใบอยู่ในฐานข้อมูล (pay_none): ทุก 1 นาทีช่วงแรก → ทุก 1 ชม. → วันละครั้งจนครบ 30 วัน
import { settleOrder, type Due, type Gate, type Rpc } from '../../_shared/web-pay.ts';

const START_WITHIN_MS = 10_000;
const MAX_ASKS = 10;
const MAX_SWEEPS = 20;

export async function checkPayments(gate: Gate | null, rpc: Rpc, now: () => number = Date.now) {
  // ยังไม่ตั้งบริการบัตร: ไม่กวาดด้วย เพราะการยกเลิกใบที่ไม่จ่ายต้องมาหลังถามเงินได้จริง
  if (!gate) return null;
  const stat = { asked: 0, money: 0, failed: 0, swept: 0 };
  const from = now();
  // จองทีละใบตอนจะถามจริง: ใบที่ยังไม่ได้ถามอยู่หน้าคิวเสมอ ใบที่ถามไม่ได้ไปต่อท้าย
  while (stat.asked < MAX_ASKS && now() - from <= START_WITHIN_MS) {
    const due = await rpc<Due | null>('pay_claim', {});
    if (!due) break;
    const { no, at } = due;
    stat.asked++;
    // ใบหนึ่งพังไม่หยุดใบอื่น
    try { const s = await settleOrder(no, gate, rpc, at); if (s !== 'none' && s !== 'unknown') stat.money++; }
    catch (e) { stat.failed++; console.error(`pay ${no} ${(e as Error).message.slice(0, 80)}`); }
  }
  while (stat.swept < MAX_SWEEPS && await rpc<boolean>('pay_sweep', {})) stat.swept++;
  return stat;
}
