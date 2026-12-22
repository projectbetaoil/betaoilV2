// รูปย่อของชุดสินค้า ใช้ที่เดียวกันทั้งตะกร้า หน้าชำระเงิน และหน้าคำสั่งซื้อ
// variant.image มี 2 แบบ: ที่อยู่รูปเต็ม (ขึ้นต้นด้วย /) หรือชื่อรูปของ BetaOil (box-front, pack4, pack8, ...)
// คำสั่งซื้อเก่าในเครื่องลูกค้าเก็บชื่อแบบเดิมไว้ จึงแปลงตอนแสดงผล ไม่เปลี่ยนค่าที่เก็บ
export const thumb = (image?: string | null): string => {
  if (image?.startsWith('/')) return image;
  const pack = image?.match(/^pack(\d+)$/);
  return pack ? `/images/product/pack-${pack[1]}-trim-240.webp` : '/images/products/beta-oil/box.webp';
};
