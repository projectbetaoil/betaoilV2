// ข้อความรายการสินค้าบนหน้าจ่ายเงิน เช่น "BetaOil x 4 กล่อง BO-24A7K9"
// หน้าจ่ายเงินบางแบบห้ามอักขระพิเศษ จึงใช้แค่ตัวอักษร ตัวเลข เว้นวรรค และขีดในเลขออเดอร์
// มาจากรายการในออเดอร์ที่ฐานข้อมูลเก็บไว้เท่านั้น · มีแค่ชื่อสินค้า จำนวน และเลขออเดอร์ ห้ามใส่ข้อมูลลูกค้า
export const DETAIL_MAX = 100;

/** ฐานข้อมูลใช้ชื่อไทย แต่หน้าเว็บเรียกตัวนี้ว่า BetaOil (shortName ใน src/data) · ตัวอื่นชื่อตรงกัน */
export const shopName = (slug: string, name: string) => (slug === 'beta-oil' ? 'BetaOil' : name);
/** หน่วยนับบนเว็บ: ฐานข้อมูลเก็บเป็นกล่องทุกตัว */
export const shopUnit = (slug: string) => (slug === 'beta-care-cream' ? 'หลอด' : 'กล่อง');

type Line = { slug: string; name: string; count: number };

/** แถวใน order_items: sku = slug:จำนวนในชุด, label = "ชื่อ จำนวน กล่อง", qty = กี่ชุด */
function parse(x: unknown): Line | null {
  const { sku, label, qty } = (x ?? {}) as Record<string, unknown>;
  if (typeof sku !== 'string' || typeof label !== 'string' || typeof qty !== 'number') return null;
  const [slug, size] = sku.split(':'), boxes = Number(size), tail = ` ${size} กล่อง`;
  if (!Number.isInteger(boxes) || boxes < 1 || !Number.isInteger(qty) || qty < 1 || !label.endsWith(tail)) return null;
  return { slug, name: shopName(slug, label.slice(0, -tail.length)), count: boxes * qty };
}

/** null = อ่านรายการได้ไม่ครบ หรือใส่ไม่พอแม้รายการเดียว */
export function orderDetail(orderNo: string, items: unknown): string | null {
  if (!Array.isArray(items)) return null;
  const bySlug = new Map<string, Line>();
  for (const x of items) {
    const l = parse(x);
    if (!l) return null;
    bySlug.set(l.slug, { ...l, count: l.count + (bySlug.get(l.slug)?.count ?? 0) });
  }
  const all = [...bySlug.values()].map((l) => `${l.name} x ${l.count} ${shopUnit(l.slug)}`);
  for (let n = all.length; n > 0; n--) {
    const text = `${all.slice(0, n).join(' ')}${n < all.length ? ` และอีก ${all.length - n} รายการ` : ''} ${orderNo}`;
    if (text.length <= DETAIL_MAX) return text;
  }
  return null;
}
