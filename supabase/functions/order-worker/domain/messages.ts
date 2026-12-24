// ข้อความที่ส่งหาแอดมิน: ฟังก์ชันล้วน (pure) รับเหตุการณ์ คืนข้อความ
// ⚠ กลุ่มแชตของร้านมีคนนอกอยู่ด้วยได้: ห้ามใส่ชื่อ เบอร์ ที่อยู่ เลขพัสดุ หรือข้อความที่ลูกค้าพิมพ์เอง ให้เปิดดูในหลังบ้านแทน
import type { Job } from './types.ts';

const PAY: Record<string, string> = { promptpay: 'พร้อมเพย์/โอน', cod: 'เก็บเงินปลายทาง', card: 'บัตรเครดิต', line: 'ตกลงใน LINE' };
const baht = (n: number) => `฿${Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 })}`;

export function adminMessage(job: Job, adminUrl: string): string | null {
  const { event, order: o } = job;
  const link = o ? `${adminUrl}?o=${encodeURIComponent(o.order_no)}` : adminUrl;
  switch (event.type) {
    case 'order.placed': {
      if (!o) return null;
      const items = (o.items ?? []).map((i) => `• ${i.label} × ${i.qty}`).join('\n');
      return [
        `🛒 ออเดอร์ใหม่ ${o.order_no}`,
        items,
        `ยอด ${baht(o.total)} · ${PAY[o.payment_method] ?? o.payment_method}`,
        ...(o.promo_code ? [`โค้ด: ${o.promo_code} (ตรวจและปรับยอด)`] : []),
        ...(o.lang === 'en' ? ['ลูกค้าสั่งจากหน้าภาษาอังกฤษ'] : []),
        ...(o.note ? ['มีหมายเหตุจากลูกค้า'] : []),
        link,
      ].join('\n');
    }
    case 'payment.slip_uploaded':
      return o ? `💸 ลูกค้าแนบสลิปแล้ว ${o.order_no} ยอด ${baht(o.total)}\nตรวจแล้วกด "ชำระแล้ว"\n${link}` : null;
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
