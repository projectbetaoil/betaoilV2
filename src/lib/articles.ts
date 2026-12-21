import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
// ตัวช่วยของหน้าบทความ ใช้ร่วมกันระหว่างหน้ารวม (/articles/) กับหน้าอ่าน (/articles/{slug}/)
import { getCollection, type CollectionEntry } from 'astro:content';

export type Article = CollectionEntry<'articles'>;

// หมวด (topic cluster): ชื่อไทยแสดงบนหน้า, id อังกฤษใช้เป็น #anchor (URL ภาษาไทยจะกลายเป็น %E0... ยาว)
export const topics: Record<string, { id: string; intro: string }> = {
  'ไขมันในเลือด': { id: 'blood-lipids', intro: 'ผลตรวจไขมันแต่ละตัวคืออะไร ค่าเท่าไรถือว่าสูง และควรถามหมอเรื่องอะไรต่อ' },
  'อาหารและการใช้ชีวิต': { id: 'food-lifestyle', intro: 'ไขมันในอาหารแต่ละแบบ กินอะไรดี และออกกำลังกายเท่าไรถึงพอ' },
  'น้ำมันและส่วนผสม': { id: 'oils', intro: 'น้ำมันพืชแต่ละชนิดต่างกันอย่างไร มีไขมันแบบไหนอยู่เท่าไร' },
};
export const topicId = (t: string) => topics[t]?.id ?? 'topic';

export async function allArticles() {
  return (await getCollection('articles')).sort((a, b) => +(b.data.updated ?? b.data.published) - +(a.data.updated ?? a.data.published));
}

// เวลาอ่าน: คนไทยอ่านราว 900 ตัวอักษร (ไม่นับช่องว่าง) ต่อนาที ไม่นับ URL ในลิงก์
export function readingMinutes(a: Article) {
  const chars = (a.body ?? '').replace(/\(https?:[^)]*\)/g, '').replace(/[\s|*#>-]/g, '').length
    + a.data.answer.length + a.data.faq.reduce((n, f) => n + f.q.length + f.a.length, 0);
  return Math.max(1, Math.round(chars / 900));
}

export const fmtDate = (d: Date) => d.toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Bangkok' });
export const lastUpdated = (a: Article) => a.data.updated ?? a.data.published;
// รูปแชร์ (OG) ของแต่ละบทความ สร้างด้วย npm run og:articles ไม่ใช้รูปกล่องสินค้า เพื่อไม่ให้บทความเรื่องโรคดูเหมือนโฆษณาสินค้า
export const ogImage = (a: Article) => `/images/og/articles/${a.id}.jpg`;

// รูปปกบนการ์ดและหัวบทความ: ใช้ภาพสมจริง (.webp 1200x675) ถ้ามี ไม่มีค่อยใช้ภาพประกอบ SVG เดิม
// ที่มาภาพ: ภาพถ่ายจาก Pexels (ใช้เชิงพาณิชย์ได้ฟรี ไม่ต้องให้เครดิต https://www.pexels.com/license/)
// ภาพหลอดเลือดแข็ง = ฉาก 3D ของเว็บเราเอง · ภาพน้ำมัน 3 เรื่อง = ภาพของทีมดีไซน์ (public/images/design/oils)
// ต่อท้าย ?v={แฮชของไฟล์} เพราะ /images/ แคชในเบราว์เซอร์ 1 วัน (+ใช้ของเก่าได้อีก 7 วัน, vercel.json)
// พอเปลี่ยนรูปแต่ชื่อไฟล์เดิม เบราว์เซอร์จะยังโชว์รูปเก่าที่ซ้ำกัน ถ้าแฮชเปลี่ยน URL ก็เปลี่ยน เลยโหลดรูปใหม่ทันที
const coverFile = (id: string) => {
  const webp = `${process.cwd()}/public/images/articles/${id}.webp`;
  return existsSync(webp) ? { ext: 'webp', path: webp } : { ext: 'svg', path: `${process.cwd()}/public/images/articles/${id}.svg` };
};
const versionCache = new Map<string, string>();
const fileVersion = (path: string) => {
  if (!versionCache.has(path)) {
    versionCache.set(path, existsSync(path) ? createHash('sha1').update(readFileSync(path)).digest('hex').slice(0, 8) : '');
  }
  return versionCache.get(path)!;
};
export const coverImage = (a: Article) => {
  const { ext, path } = coverFile(a.id);
  const v = fileVersion(path);
  return `/images/articles/${a.id}.${ext}${v ? `?v=${v}` : ''}`;
};

// ลำดับหมวดบนหน้ารวม: ตามลำดับใน topics ก่อน หมวดที่ไม่ได้ตั้งไว้ต่อท้าย
export const topicOrder = (list: Article[]) => {
  const seen = [...new Set(list.map((a) => a.data.topic))];
  const known = Object.keys(topics);
  return [...known.filter((t) => seen.includes(t)), ...seen.filter((t) => !known.includes(t))];
};
