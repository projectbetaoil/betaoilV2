// ใส่ตะกร้าแล้วบอกตามจริง: ใช้กับทุกปุ่มที่ใส่ตะกร้านอกแชต ข้อความตะกร้าเต็มอยู่ที่นี่ที่เดียว
import { add, lines } from '@/lib/cart';
import { tx } from '@/i18n/client';

/** short = ข้อความเมื่อเข้าไม่ครบ (null = เข้าครบ) ห้ามบอกว่าใส่แล้วและห้ามพาไปจ่ายเงิน */
export type Added = { got: number; short: string | null };

export const cartFull = () => tx('ตะกร้าเต็มแล้ว', 'Your cart is full');

export function addToCart(sku: string, qty = 1): Added {
  const got = add(sku, qty);
  if (got >= qty) return { got, short: null };
  if (!got) return { got, short: cartFull() };
  const has = lines().find((l) => l.sku === sku)!.qty;
  return { got, short: tx(`ใส่ได้ ${got} ชุด ตอนนี้ในตะกร้ามีชุดนี้ ${has} ชุด`, `${got} ${got === 1 ? 'set' : 'sets'} added. Your cart now has ${has} sets of this.`) };
}

/** ใส่หลายรายการ · total = จำนวนรายการที่ลูกค้าขอ รวมของที่เลิกขายแล้ว · คืนข้อความเมื่อเข้าไม่ครบ */
export function addAllToCart(items: { sku: string; qty: number }[], total = items.length): string | null {
  const done = items.map((x) => addToCart(x.sku, x.qty));
  if (done.length === total && done.every((d) => !d.short)) return null;
  if (total === 1 || done.every((d) => !d.got)) return done[0]!.short;
  return tx('บางรายการไม่ได้ใส่หรือใส่ไม่ครบ ดูจำนวนในตะกร้าอีกครั้ง', 'Some items were not added in full. Please check your cart.');
}
