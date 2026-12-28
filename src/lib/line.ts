// ลิงก์ไป LINE ของร้าน ใช้ที่เดียวทั้งเว็บ (บัญชีอยู่ที่ brand.line ใน src/data/site.ts)
import { brand } from '@/data/site';

/** มีข้อความ = LINE เปิดแชตของร้านพร้อมข้อความนี้ (ลูกค้ากดส่งเอง) · ไม่มี = หน้าเพิ่มเพื่อน */
export const lineUrl = (msg?: string) => (msg ? `https://line.me/R/oaMessage/${encodeURIComponent(brand.line.id)}/?${encodeURIComponent(msg)}` : brand.line.url);
