// ชุดที่ขายจริงพร้อมราคาและจำนวนวันที่ทานได้ ส่งไปกับทุกข้อความ (ฟังก์ชันล้วน)
// ราคามาจาก checkout_config() ซึ่งเป็นราคาที่หน้าชำระเงินใช้คิดเงินจริง
export type Row = { slug: string; boxes: number; price: number; days: [number, number] | null };

/** หน่วยต่อกล่อง และหน่วยต่อวัน [น้อยสุด, มากสุด] · null = ข้อมูลไม่ครบ ไม่บอกจำนวนวัน
 *  ⚠ เพิ่มสินค้าใหม่ใน src/data/products.ts ต้องเพิ่มที่นี่ด้วย (chat-nuch.test.ts ตรวจให้) */
export const DOSES: Record<string, { perBox: number; perDay: [number, number] } | null> = {
  'beta-oil': { perBox: 10, perDay: [1, 1] },
  'beta-life': { perBox: 10, perDay: [1, 2] },
  'beta-cal-pro-plus': { perBox: 10, perDay: [2, 2] },
  'beta-liv-pro-plus': null,
  'beta-herb': { perBox: 10, perDay: [1, 2] },
  'beta-x-plus': { perBox: 10, perDay: [2, 2] },
  memora: { perBox: 10, perDay: [1, 1] },
  'beta-care': { perBox: 10, perDay: [1, 1] },
  'beta-care-cream': null,
  'beta-life-balance': { perBox: 10, perDay: [1, 2] },
  'lab-farm': { perBox: 10, perDay: [1, 1] },
  'lab-balance': { perBox: 10, perDay: [1, 2] },
};

export function daysOf(slug: string, boxes: number): Row['days'] {
  const dose = Object.hasOwn(DOSES, slug) ? DOSES[slug] : null;
  if (!dose) return null;
  const units = boxes * dose.perBox;
  return [Math.floor(units / dose.perDay[1]), Math.floor(units / dose.perDay[0])];
}

const whole = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;

/** แถวที่ค่าผิดถูกข้ามและนับไว้ เพราะปลายทางทิ้งทั้งชุดถ้ามีแถวผิดแม้แถวเดียว */
export function catalogOf(config: unknown): { rows: Row[]; skipped: number } {
  const packages = (config as { packages?: unknown } | null)?.packages;
  if (!Array.isArray(packages)) throw new Error('checkout_config shape');
  const rows = packages.flatMap((p: { sku?: unknown; price?: unknown } | null): Row[] => {
    const [slug = '', count] = String(p?.sku ?? '').split(':');
    const boxes = Number(count), price = Number(p?.price);
    return slug && slug.length <= 64 && whole(boxes, 99) && whole(price, 100_000) ? [{ slug, boxes, price, days: daysOf(slug, boxes) }] : [];
  });
  return { rows, skipped: packages.length - rows.length };
}
