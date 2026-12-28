// ข้อความที่ส่งหาแอดมิน: ฟังก์ชันล้วน (pure) รับเหตุการณ์ คืนข้อความ
// ออเดอร์ใหม่และสลิปใช้แบบที่ร้านกำหนด (28 ธ.ค. 2569) มีชื่อ เบอร์ และที่อยู่ลูกค้า: คนในกลุ่มต้องเป็นทีมงานเท่านั้น
// ข้อความอื่น (ยกเลิก คืนเงิน ขนส่ง สต็อก) ไม่ใส่ข้อมูลลูกค้า ให้เปิดดูในหลังบ้าน
import type { Job, OrderSnapshot } from './types.ts';

const PAY: Record<string, string> = { promptpay: 'ชำระแบบโอน', cod: 'ชำระแบบเก็บเงินปลายทาง', card: 'ชำระแบบบัตรเครดิต', line: 'ตกลงวิธีชำระใน LINE' };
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

/** แบบข้อความออเดอร์ของร้าน · slip = ข้อความตอนลูกค้าแนบสลิปแล้ว */
function orderText(o: OrderSnapshot, slip: boolean): string {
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
    ...(o.payment_method === 'promptpay' ? ['', slip ? '(แนบหลักฐานโอนแล้ว)' : '(รอหลักฐานโอน)'] : []),
  ].join('\n');
}

export function adminMessage(job: Job, adminUrl: string): string | null {
  const { event, order: o } = job;
  const link = o ? `${adminUrl}?o=${encodeURIComponent(o.order_no)}` : adminUrl;
  switch (event.type) {
    case 'order.placed':
      return o ? orderText(o, false) : null;
    case 'payment.slip_uploaded':
      return o ? orderText(o, true) : null;
    case 'order.cancelled': {
      if (!o) return null;
      const who = event.payload.by === 'customer' ? 'ลูกค้ายกเลิกเอง' : 'ยกเลิกออเดอร์';
      return [
        `✖ ${who} ${o.order_no}${event.payload.reason ? `: ${event.payload.reason}` : ''} (คืนสต็อกแล้ว)`,
        ...(event.payload.refund ? [`💰 จ่ายเงินแล้ว ${baht(o.total)} ต้องคืนเงิน`, link] : []),
      ].join('\n');
    }
    case 'refund.requested':
      return o
        ? [`↩ ลูกค้าขอคืนเงิน ${o.order_no} ยอด ${baht(o.total)}`, `เหตุผล: ${event.payload.reason ?? '-'}`, ...(event.payload.detail ? ['มีรายละเอียดจากลูกค้า'] : []), link].join('\n')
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
