// รีวิวจากผู้ซื้อ: ใช้ร่วมกันในหน้า /orders/ (เขียน) หน้าสินค้า (แสดง) และหลังบ้าน (ดู/ซ่อน)
// กฎจริงอยู่ในฐานข้อมูล (supabase/migrations/20261229035341_order_reviews.sql) · ส่งแล้วขึ้นหน้าสินค้าทันที ร้านซ่อนทีหลังได้
import { backend } from '@/data/site';
import { rpc, RpcError, type PublicOrder } from '@/lib/backend';
import { timeout, uuid } from '@/lib/compat';
import { tx } from '@/i18n/client';

export type OrderReview = { slug: string; rating: number; tags: string[]; body: string | null; name: string | null; photo_key: string; photos: string[]; status: 'public' | 'hidden'; note: string | null };
export type PublicReview = { id: number; rating: number; tags: string[]; body: string | null; name: string | null; province: string; photos: string[]; at: string };
export type ProductReviews = { count: number; average: number | null; stars: number[]; items: PublicReview[] };

export const MAX_PHOTOS = 3;
export const RATING_TEXT: [string, string][] = [['แย่มาก', 'Very poor'], ['ไม่ค่อยดี', 'Poor'], ['พอใช้', 'Okay'], ['ดี', 'Good'], ['ดีมาก', 'Very good']];
// ป้ายแตะเลือก: เรื่องสินค้าและบริการเท่านั้น ไม่มีเรื่องผลต่อสุขภาพ · รหัสต้องตรงกับรายการใน customer_save_review
export const TAGS: Record<string, [string, string]> = {
  fast: ['ส่งไว', 'Fast delivery'], packed: ['แพ็กมาดี', 'Well packed'], genuine: ['ของแท้ ตรวจเลขได้', 'Genuine, number checks out'],
  easy: ['ทานง่าย', 'Easy to take'], service: ['ร้านตอบดี', 'Helpful store'], value: ['คุ้มราคา', 'Good value'],
  slow: ['ส่งช้า', 'Slow delivery'], damaged: ['กล่องเสียหาย', 'Damaged box'], hard: ['ทานยาก', 'Hard to take'], reply: ['ร้านตอบช้า', 'Slow replies'],
};
export const tagsFor = (rating: number) => (rating >= 4 ? ['fast', 'packed', 'genuine', 'easy', 'service', 'value'] : ['slow', 'damaged', 'hard', 'reply', 'fast', 'packed']);
export const tagText = (k: string) => (TAGS[k] ? tx(...TAGS[k]) : '');

/** คำเรื่องโรค/การรักษา: หลังบ้านติดป้ายให้ร้านเห็นก่อน (ไม่ซ่อนเอง ร้านเป็นคนตัดสิน) */
export const HEALTH_RE = /รักษา|หาย(?:ขาด|จาก|ปวด|ป่วย|ดี)|บรรเทา|ป้องกันโรค|โรค|มะเร็ง|เบาหวาน|ความดัน|ไขมัน|คอเลสเตอรอล|หัวใจ|หลอดเลือด|เส้นเลือด|สโตรก|อัมพ|น้ำตาล|ยาหมอ|หยุดยา|เลิกยา|ตับ|ไต(?!้)|ปวด|อาการ|cure|cholesterol|diabet|blood pressure|cancer|heart/i;

export const starsEl = (n: number, size = 18) => {
  const box = document.createElement('span'); box.className = 'rv-stars'; box.setAttribute('role', 'img');
  box.setAttribute('aria-label', tx(`${n} จาก 5 ดาว`, `${n} out of 5 stars`)); box.style.setProperty('--v', String(n / 5)); box.style.setProperty('--s', `${size}px`);
  return box;
};

export const saveReview = (no: string, token: string, p: { slug: string; rating: number; tags: string[]; body: string; name: string }) =>
  rpc<PublicOrder>('customer_save_review', { p_order_no: no, p_token: token, p });
export const setReviewPhotos = (no: string, token: string, slug: string, paths: string[]) =>
  rpc<PublicOrder>('customer_set_review_photos', { p_order_no: no, p_token: token, p_slug: slug, p_paths: paths });
export const productReviews = (slug: string, before: number | null = null) => rpc<ProductReviews>('product_reviews', { p_slug: slug, p_before: before });

const objectUrl = (path: string) => `${backend.url}/storage/v1/object/review-photos/${path}`;
/** อัปโหลดรูปเข้าโฟลเดอร์ของรีวิว คืนที่อยู่รูป */
export const uploadReviewPhoto = async (key: string, img: Blob) => {
  const path = `${key}/${uuid()}.jpg`;
  const signal = timeout(60000);
  let res: Response;
  try { res = await fetch(objectUrl(path), { method: 'POST', headers: { apikey: backend.key, 'Content-Type': 'image/jpeg' }, body: img, signal }); }
  catch { throw new RpcError(signal.aborted ? 'timeout' : 'network', 0); }
  if (!res.ok) throw new RpcError('invalid_photo', res.status);
  return path;
};
/** รูปอยู่ใน bucket ส่วนตัว ต้องแนบ key ตอนขอ จึงโหลดเป็น blob แล้วค่อยใส่ใน <img> · token = แอดมิน (เห็นรูปของรีวิวที่ซ่อนด้วย) */
export const reviewPhoto = async (path: string, token?: string | null): Promise<string | null> => {
  try {
    const res = await fetch(objectUrl(path), { headers: { apikey: backend.key, ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    return res.ok ? URL.createObjectURL(await res.blob()) : null;
  } catch { return null; }
};
