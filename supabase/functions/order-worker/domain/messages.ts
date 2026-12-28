// ข้อความที่ส่งหาแอดมิน: ฟังก์ชันล้วน (pure) รับเหตุการณ์ คืนข้อความ
// ออเดอร์ใหม่และสลิปใช้แบบที่ร้านกำหนด (28 ธ.ค. 2569) มีชื่อ เบอร์ และที่อยู่ลูกค้า: คนในกลุ่มต้องเป็นทีมงานเท่านั้น
// ข้อความอื่น (ยกเลิก คืนเงิน ขนส่ง สต็อก) ไม่ใส่ข้อมูลลูกค้า ให้เปิดดูในหลังบ้าน
import type { Job, OrderSnapshot, PayNow } from './types.ts';

const PAY: Record<string, string> = { promptpay: 'ชำระแบบโอน', cod: 'ชำระแบบเก็บเงินปลายทาง', card: 'ชำระแบบจ่ายออนไลน์ (Payso)', line: 'ตกลงวิธีชำระใน LINE' };
const baht = (n: number) => `฿${Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 })}`;

// ข้อความที่ลูกค้าพิมพ์: เหลือบรรทัดเดียว และตัด < > (Lark อ่าน <at user_id="all"> เป็นการแท็กทุกคน)
const clean = (v: string | null | undefined) => (v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
const phone = (v: string) => v.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3').replace(/^(\d{2})(\d{3})(\d{4})$/, '$1-$2-$3');
/** วัน/เดือน/ปี พ.ศ. 2 หลัก ตามเวลาไทย เช่น 28/12/69 */
const thaiDate = (iso: string) => {
  const [y, m, d] = new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10).split('-');
  return `${d}/${m}/${String(Number(y) + 543).slice(-2)}`;
};
const address = (o: OrderSnapshot) => {
  const bkk = o.province === 'กรุงเทพมหานคร';
  const part = (prefix: string, v: string) => prefix + clean(v).replace(/^(เขต|แขวง|อำเภอ|ตำบล|จังหวัด|อ\.|ต\.|จ\.)\s*/, '');
  return [clean(o.address_line), part(bkk ? 'เขต' : 'อำเภอ', o.district), part(bkk ? 'แขวง' : 'ตำบล', o.subdistrict), bkk ? o.province : part('จังหวัด', o.province), o.postcode].join(' ');
};

/** บัตรที่จ่ายในเว็บ (ออเดอร์บัตรจาก LINE ร้านส่งลิงก์เอง ไม่นับ) */
export const webCard = (o: OrderSnapshot) => o.channel === 'web' && o.payment_method === 'card';
// เหตุผลที่เงินบัตรต้องให้คนดู (pay_apply ใน 20261228120000_card_pay.sql)
const REVIEW: Record<string, string> = {
  ref: 'เลขอ้างอิงไม่ตรงกับลิงก์ของออเดอร์', merchant: 'เงินเข้าร้านอื่น', amount: 'ยอดที่จ่ายไม่ตรงกับลิงก์', unissued: 'จ่ายผ่านลิงก์ที่ไม่ได้ส่งให้ลูกค้า',
  total: 'ร้านแก้ยอดหลังออกลิงก์', cancelled: 'ออเดอร์ยกเลิกไปแล้ว',
  ref_used: 'เลขอ้างอิงนี้เป็นของออเดอร์อื่น', conflict: 'Payso ตอบผลไม่ตรงกับครั้งก่อน เทียบในหน้า Payso',
};
const ST: Record<string, string> = { new: 'รอยืนยัน', confirmed: 'ยืนยันแล้ว', packing: 'กำลังแพ็ก', shipped: 'ส่งแล้ว', delivered: 'ได้รับแล้ว' };

const payLine = (p: PayNow | null) =>
  p?.status === 'cancelled' ? '(ยกเลิกแล้ว ห้ามแพ็ก)' : p?.state === 'review' ? '(มีเรื่องเงินต้องให้คนดู ห้ามแพ็ก)' : p?.state === 'paid' ? '(ชำระผ่าน Payso แล้ว)' : '(รอชำระผ่าน Payso อย่าเพิ่งแพ็ก)';

/** เงินก้อนที่พบไม่ใช่ของออเดอร์นี้: ห้ามบอกให้คืนเงิน */
const NOT_OURS: Record<string, string> = {
  merchant: 'เงินไม่ได้เข้าร้านเรา เช็กกับ Payso',
  ref_used: 'เลข Payso นี้เป็นของออเดอร์อื่น ห้ามคืนเงินจากเลขนี้ ค้นด้วยเลขอ้างอิงของออเดอร์นี้ใน Payso',
};
/** เรื่องคืนเงินของออเดอร์ที่จ่ายออนไลน์ · ยอดมาจาก pay_received() ในฐานข้อมูลเท่านั้น ห้ามใช้ยอดใน event หรือยอดออเดอร์ */
const refundPay = (p: PayNow | null) => (p?.received != null ? `Payso รับจริง ${baht(p.received)}` : NOT_OURS[p?.reason ?? ''] ?? 'เช็กยอดใน Payso ก่อนคืน');
const reviewNext = (p: PayNow) => {
  const at = p.status === 'cancelled' ? 'ออเดอร์ยกเลิกแล้ว' : p.status === 'shipped' || p.status === 'delivered' ? 'ส่งของไปแล้ว' : 'ห้ามแพ็กหรือส่ง';
  const notOurs = NOT_OURS[p.reason ?? ''];
  if (notOurs) return `${at}: ${notOurs}`;
  if (at === 'ส่งของไปแล้ว') return `${at}: เทียบยอดในหน้า Payso`;
  const back = p.received != null ? 'คืนเงินใน Payso' : 'เช็กยอดใน Payso ก่อนคืน';
  return at === 'ออเดอร์ยกเลิกแล้ว' ? `${at}: ${back} แล้วกด "โอนคืนแล้ว" ในหลังบ้าน` : `${at}: ยกเลิกออเดอร์แล้ว${back}`;
};

/** แบบข้อความออเดอร์ของร้าน · paid = ลูกค้าแนบสลิปแล้ว · pay = สถานะเงินล่าสุดของออเดอร์ที่จ่ายออนไลน์ */
function orderText(o: OrderSnapshot, paid: boolean, pay: PayNow | null): string {
  const items = (o.items ?? []).map((i) => `${clean(i.label)}${i.qty > 1 ? ` × ${i.qty}` : ''}`);
  return [
    thaiDate(o.created_at),
    o.order_no,
    '',
    clean(o.customer_name),
    address(o),
    phone(o.phone),
    '',
    items.length > 1 ? `สินค้า :\n${items.map((x) => `- ${x}`).join('\n')}` : `สินค้า : ${items[0] ?? '-'}`,
    `ราคา : ${Number(o.total)} บาท`,
    PAY[o.payment_method] ?? o.payment_method,
    ...(o.promo_code ? [`โค้ดส่วนลด : ${clean(o.promo_code)} (ตรวจและปรับยอด)`] : []),
    ...(o.note ? [`หมายเหตุ : ${clean(o.note)}`] : []),
    ...(o.payment_method === 'promptpay' ? ['', paid ? '(แนบหลักฐานโอนแล้ว)' : '(รอหลักฐานโอน)'] : []),
    ...(webCard(o) ? ['', payLine(pay)] : []),
  ].join('\n');
}

/** null = ไม่ส่ง · ข้อความเรื่องเงินของออเดอร์ที่จ่ายออนไลน์ส่งเฉพาะที่ยังตรงกับสถานะล่าสุด (pay) */
export function adminMessage(job: Job, adminUrl: string, pay: PayNow | null = null): string | null {
  const { event, order: o } = job;
  const link = o ? `${adminUrl}?o=${encodeURIComponent(o.order_no)}` : adminUrl;
  switch (event.type) {
    case 'order.placed':
      return o ? orderText(o, false, pay) : null;
    case 'payment.slip_uploaded':
      return o ? orderText(o, true, null) : null;
    case 'payment.paid': {
      if (!o || pay?.state !== 'paid' || pay.payment_status !== 'paid' || pay.status === 'cancelled') return null;
      const p = event.payload;
      return [orderText(o, true, pay), ...(p.other_no ? [`⚠ เบอร์นี้มีออเดอร์ใหม่กว่า ${p.other_no} (${PAY[String(p.other_method)] ?? p.other_method} · ${ST[String(p.other_status)] ?? p.other_status}) เช็กกับลูกค้าก่อนแพ็ก`, link] : [])].join('\n');
    }
    case 'payment.review': {
      const p = event.payload;
      if (!o || pay?.state !== 'review' || pay.reason !== p.reason || pay.payment_status !== 'paid') return null;
      return [
        p.reason === 'cancelled' ? `⚠ เงินเข้าหลังยกเลิก ต้องคืนเงิน ${o.order_no}` : `⚠ เงิน Payso ไม่ตรง ต้องให้คนดู ${o.order_no}`,
        `เหตุผล: ${REVIEW[String(p.reason)] ?? p.reason}${p.other_no ? ` ${p.other_no}` : ''}`,
        `${pay.received != null ? `Payso รับจริง ${baht(pay.received)} · ` : ''}ยอดลิงก์ ${baht(Number(p.expected))}`,
        reviewNext(pay),
        link,
      ].join('\n');
    }
    case 'payment.slow':
      if (!o || pay?.state !== 'open' || pay.payment_status !== 'unpaid' || (pay.status !== 'new' && pay.status !== 'confirmed')) return null;
      return [`⏳ ${event.payload.said ? 'ลูกค้าแจ้งว่าจ่ายแล้ว' : 'ลูกค้าเคยเปิดหน้า Payso ครบ 49 ชม. แล้ว'} แต่ระบบไม่พบเงิน ${o.order_no} ยอด ${baht(o.total)}`,
        `เทียบในหน้า Payso รวมรายการ QR${event.payload.ref ? ` (เลข ${event.payload.ref})` : ''} อย่าเพิ่งแพ็ก`, 'พบเงินครบ = กด "พบเงินครบ" ในหลังบ้าน · ไม่พบ = ยกเลิกออเดอร์เอง ระบบจะไม่ยกเลิกให้', link].join('\n');
    case 'order.cancelled': {
      if (!o) return null;
      const who = event.payload.by === 'customer' ? 'ลูกค้ายกเลิกเอง' : event.payload.by === 'system' ? 'ระบบยกเลิกให้' : 'ยกเลิกออเดอร์';
      return [
        `✖ ${who} ${o.order_no}${event.payload.reason ? `: ${event.payload.reason}` : ''} (คืนสต็อกแล้ว)`,
        ...(event.payload.refund && (!pay || pay.payment_status === 'paid') ? [webCard(o) ? `💰 ${NOT_OURS[pay?.reason ?? ''] ? '' : 'ต้องคืนเงิน: '}${refundPay(pay)}` : `💰 จ่ายเงินแล้ว ${baht(o.total)} ต้องคืนเงิน`, link] : []),
      ].join('\n');
    }
    case 'refund.requested':
      if (pay && pay.refund_status !== 'requested') return null;
      return o
        ? [`↩ ลูกค้าขอคืนเงิน ${o.order_no} ${webCard(o) ? `· ${refundPay(pay)}` : `ยอด ${baht(o.total)}`}`, `เหตุผล: ${event.payload.reason ?? '-'}`, ...(event.payload.detail ? ['มีรายละเอียดจากลูกค้า'] : []), link].join('\n')
        : null;
    case 'shipment.failed':
      return o ? `🚚 ขนส่งส่งไม่สำเร็จ ${o.order_no}${event.payload.carrier ? ` (${event.payload.carrier})` : ''}\nโทรหาลูกค้าหรือขนส่ง\n${link}` : null;
    case 'stock.low':
      return `⚠ สต็อกใกล้หมด เหลือ ${event.payload.on_hand} กล่อง\n${adminUrl}#stock`;
    default:
      return null;
  }
}

/** LINE ใช้ X-Line-Retry-Key (UUID) กันส่งซ้ำเมื่อ worker ลองใหม่: ได้ค่าเดิมทุกครั้งสำหรับงานเดิม */
export const retryKey = (jobId: number) => `00000000-0000-4000-8000-${String(jobId).padStart(12, '0')}`;
