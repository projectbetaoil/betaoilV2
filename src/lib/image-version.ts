import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
// ต่อท้าย URL รูปใน public/ ด้วย ?v={แฮชของไฟล์} (ใช้ตอน build เท่านั้น ห้าม import ในสคริปต์ฝั่งเบราว์เซอร์)
// เหตุผล: /images/ แคชในเบราว์เซอร์ 1 วัน (+ใช้ของเก่าได้อีก 7 วัน, vercel.json) เปลี่ยนรูปแต่ชื่อไฟล์เดิม คนที่เคยเปิดจะยังเห็นรูปเก่า
// แฮชเปลี่ยนเมื่อเนื้อไฟล์เปลี่ยน URL จึงเปลี่ยนเฉพาะรูปที่แก้ รูปอื่นยังใช้จากแคชได้
const cache = new Map<string, string>();
export const fileVersion = (path: string) => {
  if (!cache.has(path)) cache.set(path, existsSync(path) ? createHash('sha1').update(readFileSync(path)).digest('hex').slice(0, 8) : '');
  return cache.get(path)!;
};
export const iv = (url: string) => {
  const v = fileVersion(`${process.cwd()}/public${url}`);
  return v ? `${url}?v=${v}` : url;
};
