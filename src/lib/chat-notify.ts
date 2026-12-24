// ส่งคำถามในแชตให้ทีมงานเห็นในกลุ่ม Lark ผ่าน Edge Function chat-notify (ลิงก์ webhook อยู่ฝั่งเซิร์ฟเวอร์เท่านั้น)
// ส่งไม่สำเร็จไม่กวนลูกค้า: น้องนุชตอบได้ตามปกติ
import { backend } from '@/data/site';
import type { Reply } from '@/lib/chat-answers';

const KEY = 'betaoil-chat-id';
let id = '';
/** รหัสสุ่มของแท็บนี้: ทีมงานรู้ว่าข้อความไหนมาจากลูกค้าคนเดียวกัน ไม่ผูกกับตัวตน */
function threadId() {
  if (id) return id;
  try { id = sessionStorage.getItem(KEY) || ''; } catch { /* โหมดส่วนตัว */ }
  if (!/^[A-Z0-9]{5}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(5))].map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
    try { sessionStorage.setItem(KEY, id); } catch { /* ใช้เฉพาะหน้านี้ */ }
  }
  return id;
}

export function notifyTeam(q: string, r: Reply) {
  void fetch(`${backend.url}/functions/v1/chat-notify`, {
    method: 'POST',
    headers: { apikey: backend.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: threadId(), q, a: r.text.join('\n'), page: location.pathname, handoff: r.action?.kind === 'line' }),
    keepalive: true, // ลูกค้าถามแล้วเปลี่ยนหน้าทันที ข้อความยังไปถึง
  }).catch(() => {});
}
