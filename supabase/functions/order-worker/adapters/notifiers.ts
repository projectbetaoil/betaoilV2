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

/** บอทในกลุ่ม Lark (custom bot webhook) · Lark ตอบ HTTP 200 แม้ไม่สำเร็จ ต้องดู code ในคำตอบ (0 = สำเร็จ) */
export function larkNotifier(url: string, fetcher: typeof fetch = fetch): Notifier {
  return {
    name: 'lark',
    async send(text) {
      const res = await fetcher(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msg_type: 'text', content: { text } }),
        signal: AbortSignal.timeout(10000),
      });
      const r = await res.json().catch(() => null) as { code?: number; msg?: string } | null;
      // ห้ามใส่ url ในข้อความ error: ลิงก์ webhook เป็นความลับ และ error ถูกบันทึกลงฐานข้อมูล
      if (!res.ok || r?.code !== 0) throw new Error(`Lark ${res.status} code ${r?.code ?? '?'}: ${(r?.msg ?? '').slice(0, 120)}`);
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
