// Adapter: ช่องทางแจ้งแอดมิน ตั้งค่าผ่าน secret ของ Edge Function (ไม่ตั้ง = ไม่ใช้ช่องนั้น)
import type { Notifier } from '../domain/types.ts';

/** LINE Messaging API: push หาแอดมิน (LINE_ADMIN_TO = userId หรือ groupId ของแอดมิน) */
export function lineNotifier(token: string, to: string): Notifier {
  return {
    name: 'line',
    async send(text, dedupeKey) {
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Line-Retry-Key': dedupeKey },
        body: JSON.stringify({ to, messages: [{ type: 'text', text: text.slice(0, 4900) }] }),
      });
      // 409 = LINE เคยรับข้อความนี้แล้ว (ลองซ้ำ) ถือว่าสำเร็จ
      if (!res.ok && res.status !== 409) throw new Error(`LINE ${res.status}: ${(await res.text()).slice(0, 200)}`);
    },
  };
}

/** webhook ทั่วไป (Discord / Slack / Google Chat): ส่ง { content, text } */
export function webhookNotifier(url: string): Notifier {
  return {
    name: 'webhook',
    async send(text) {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text, text }) });
      if (!res.ok) throw new Error(`webhook ${res.status}`);
    },
  };
}
