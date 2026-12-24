// โค้ดส่วนลด (ฝั่งหน้าเว็บ)
// เก็บโค้ดที่ลูกค้ากรอกไว้เป็น "รอร้านตรวจสอบ" แล้วส่งไปกับออเดอร์ ร้านตรวจและหักส่วนลดให้ตอนยืนยันยอด หน้าเว็บไม่หักเงินเอง
// ⚠ ห้ามใส่รายการโค้ดจริงในไฟล์นี้ ใครเปิดดูโค้ดหน้าเว็บก็เห็น
// ถ้าจะให้ระบบตรวจและหักเอง: ร่างฐานข้อมูลอยู่ที่ supabase/drafts/promotions.sql (check_promo) และ place_order ต้องคิดส่วนลดซ้ำเอง
import { rows, subtotal, shippingFor } from '@/lib/cart';
import { tx } from '@/i18n/client';

export type PromoState = { status: 'none' } | { status: 'pending'; code: string };

const KEY = 'betaoil-promo-v1';
const EVT = 'promo:change';
export const normalize = (s: string) => s.normalize('NFKC').toUpperCase().replace(/\s+/g, '');
export const validFormat = (c: string) => /^[A-Z0-9-]{3,20}$/.test(c);

let state: PromoState = { status: 'none' };
const save = () => {
  try { state.status === 'none' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, JSON.stringify({ code: state.code })); } catch {}
  dispatchEvent(new CustomEvent(EVT));
};
export const get = () => state;
export const onPromoChange = (fn: () => void) => addEventListener(EVT, fn);

/** กด "ใช้โค้ด" · คืนข้อความผิดพลาด หรือ null เมื่อรับโค้ดไว้แล้ว */
export function apply(raw: string): string | null {
  const code = normalize(raw);
  if (!validFormat(code)) return tx('โค้ดใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และขีด (-) ยาว 3–20 ตัว', 'Codes use English letters, numbers and hyphens (-) only, 3–20 characters');
  state = { status: 'pending', code }; save();
  return null;
}
export const clear = () => { state = { status: 'none' }; save(); };

/** โหลดโค้ดที่เคยกรอกไว้ */
export function restore() {
  let code = '';
  try { code = JSON.parse(localStorage.getItem(KEY) || '{}').code || ''; } catch {}
  if (code && apply(code)) clear();
}

/** ยอดในตะกร้า ใช้แสดงผลเท่านั้น (ยอดจริงคิดที่ระบบหลังบ้าน) */
export function totals() {
  const sub = subtotal(rows());
  const ship = shippingFor(sub);
  return { sub, ship, total: sub == null ? null : sub + (ship ?? 0) };
}
