// Edge Function: chat-nuch · พาข้อความจากหน้าแชตไปถามน้องนุช แล้วส่งคำตอบกลับ (แยกจาก chat-notify เพื่อปิดได้โดยไม่กระทบกัน)
// หน้าเว็บเรียกตรง (ไม่มีล็อกอิน) จึงตรวจเองใน handle.ts · ปลายทางล่ม ช้า หรือปิดอยู่ = บอกให้หน้าเว็บใช้คำตอบเดิม
//
// Secrets: NUCH_WEB_URL (ที่อยู่ปลายทางเต็ม https), NUCH_WEB_TOKEN (กุญแจ) · ไม่ตั้ง = ปิด
//   ⚠ ห้ามใส่ทั้งสองค่าใน repo หรือหน้าเว็บ · SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ระบบใส่ให้เอง
// Deploy: supabase functions deploy chat-nuch --no-verify-jwt
import { createHandler } from './handle.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(createHandler({
  supabaseUrl: env('SUPABASE_URL'),
  serviceKey: env('SUPABASE_SERVICE_ROLE_KEY'),
  nuchUrl: env('NUCH_WEB_URL'),
  nuchToken: env('NUCH_WEB_TOKEN'),
}));
