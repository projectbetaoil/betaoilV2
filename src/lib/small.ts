// ภาพสินค้าขนาดย่อ (scripts/small-images.mjs สร้างให้ตอน build): 240 = ช่องกว้างไม่เกินราว 80px · 480 = ราว 160px
// ภาพที่ไม่ได้อยู่ใน /images/products/ คืนที่อยู่เดิม
export const small = (src: string, w: 240 | 480): string => (src.startsWith('/images/products/') ? src.replace(/\.webp$/, `-${w}.webp`) : src);
/** ให้เบราว์เซอร์เลือกขนาดเอง ใช้คู่กับ sizes */
export const smallSet = (src: string) => (small(src, 240) === src ? undefined : `${small(src, 240)} 240w, ${small(src, 480)} 480w, ${src} 900w`);
