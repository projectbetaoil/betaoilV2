// ยอดในตะกร้า ใช้แสดงผลเท่านั้น (ยอดจริงคิดที่ระบบหลังบ้าน)
// ช่องโค้ดส่วนลดฝั่งลูกค้าเอาออกแล้วตามที่ทีมขอ (29 ธ.ค. 2569) ร้านยังปรับส่วนลดให้ออเดอร์ได้ในหลังบ้าน
import { rows, subtotal, shippingFor } from '@/lib/cart';

export function totals() {
  const sub = subtotal(rows());
  const ship = shippingFor(sub);
  return { sub, ship, total: sub == null ? null : sub + (ship ?? 0) };
}
