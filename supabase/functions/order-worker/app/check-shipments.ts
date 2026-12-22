// Use case: ถามขนส่งว่าพัสดุถึงไหนแล้ว → บันทึกลงออเดอร์ (ขนส่งบอกว่าส่งถึง = ปิดเป็น "ได้รับแล้ว")
import type { CourierTracker, CourierUpdate, Shipment } from '../domain/types.ts';

export type ShipmentStore = {
  /** พัสดุที่ถึงเวลาถาม (ฐานข้อมูลคุมไม่ให้ถามเลขเดิมถี่กว่า 1 ชม.) */
  claimShipments(limit: number): Promise<Shipment[]>;
  courierUpdate(orderNo: string, u: CourierUpdate): Promise<boolean>;
};

export async function checkShipments(store: ShipmentStore, courier: CourierTracker | null): Promise<{ checked: number; changed: number }> {
  if (!courier) return { checked: 0, changed: 0 };
  const list = await store.claimShipments(40);
  if (!list.length) return { checked: 0, changed: 0 };
  const byNo = new Map((await courier.check(list)).map((u) => [u.tracking_no, u]));
  let changed = 0;
  for (const s of list) {
    const u = byNo.get(s.tracking_no);
    if (u && await store.courierUpdate(s.order_no, u)) changed++;
  }
  return { checked: list.length, changed };
}
