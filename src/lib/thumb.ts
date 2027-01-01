// รูปย่อของชุดสินค้า ใช้ที่เดียวกันทั้งตะกร้า หน้าชำระเงิน และหน้าคำสั่งซื้อ
// variant.image มี 2 แบบ: ที่อยู่รูปเต็ม (ขึ้นต้นด้วย /) หรือชื่อรูปของ BetaOil (box-front, pack4, pack8, ...)
// คำสั่งซื้อเก่าในเครื่องลูกค้าเก็บชื่อแบบเดิมไว้ จึงแปลงตอนแสดงผล ไม่เปลี่ยนค่าที่เก็บ
import { small } from './small';
export const thumb = (image?: string | null): string => {
  if (image?.startsWith('/')) return small(image, 240);
  const n = Number(image?.match(/^pack(\d+)$/)?.[1]);
  // ภาพชุดเดียวกับการ์ดเลือกจำนวนกล่องหน้าแรก · ชื่ออื่นหรือชุดที่ไม่มีภาพ ใช้ภาพ 1 กล่อง
  return `/images/product/set-${[4, 8, 15, 24].includes(n) ? n : 1}-240.webp`;
};
