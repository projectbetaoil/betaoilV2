// Adapter: ช่องทางแจ้งแอดมิน ตั้งค่าผ่าน secret ของ Edge Function (ไม่ตั้ง = ไม่ใช้ช่องนั้น)
import type { Notifier } from '../domain/types.ts';

const withLink = (text: string, url?: string) => (url ? `${text}\nสลิป: ${url}` : text);

/** LINE Messaging API: push หาแอดมิน (LINE_ADMIN_TO = userId หรือ groupId ของแอดมิน) */
export function lineNotifier(token: string, to: string): Notifier {
  return {
    name: 'line',
    async send(text, dedupeKey, imageUrl) {
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Line-Retry-Key': dedupeKey },
        body: JSON.stringify({ to, messages: [{ type: 'text', text: withLink(text, imageUrl).slice(0, 4900) }] }),
      });
      // 409 = LINE เคยรับข้อความนี้แล้ว (ลองซ้ำ) ถือว่าสำเร็จ
      if (!res.ok && res.status !== 409) throw new Error(`LINE ${res.status}: ${(await res.text()).slice(0, 200)}`);
    },
  };
}

export type LarkApp = { id: string; secret: string };

/** อัปโหลดรูปเข้า Lark แล้วคืน image_key (บอทแบบ webhook อัปโหลดรูปเองไม่ได้ ต้องใช้แอปในองค์กรเดียวกัน) */
async function larkImage(origin: string, app: LarkApp, imageUrl: string, fetcher: typeof fetch): Promise<string> {
  const signal = AbortSignal.timeout(20000);
  const img = await fetcher(imageUrl, { signal });
  if (!img.ok) throw new Error(`slip ${img.status}`);
  const auth = await (await fetcher(`${origin}/open-apis/auth/v3/tenant_access_token/internal`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app_id: app.id, app_secret: app.secret }), signal,
  })).json() as { code: number; tenant_access_token?: string };
  if (auth.code !== 0) throw new Error(`Lark auth code ${auth.code}`);
  const form = new FormData();
  form.set('image_type', 'message');
  form.set('image', await img.blob(), 'slip.jpg');
  const up = await (await fetcher(`${origin}/open-apis/im/v1/images`, {
    method: 'POST', headers: { Authorization: `Bearer ${auth.tenant_access_token}` }, body: form, signal,
  })).json() as { code: number; data?: { image_key?: string } };
  if (up.code !== 0 || !up.data?.image_key) throw new Error(`Lark image code ${up.code}`);
  return up.data.image_key;
}

/** บอทในกลุ่ม Lark (custom bot webhook) · Lark ตอบ HTTP 200 แม้ไม่สำเร็จ ต้องดู code ในคำตอบ (0 = สำเร็จ) */
export function larkNotifier(url: string, app?: LarkApp, fetcher: typeof fetch = fetch): Notifier {
  return {
    name: 'lark',
    async send(text, _key, imageUrl) {
      let body: unknown = { msg_type: 'text', content: { text } };
      if (imageUrl) {
        // อัปโหลดรูปไม่ได้ (ยังไม่ตั้งแอป/ไฟล์ไม่รองรับ) = ส่งเป็นลิงก์ ข้อความต้องเข้ากลุ่มเสมอ
        const key = app ? await larkImage(new URL(url).origin, app, imageUrl, fetcher).catch((e) => { console.warn((e as Error).message); return null; }) : null;
        const slip = key ? { tag: 'img', image_key: key } : { tag: 'a', text: 'เปิดดูรูปสลิป', href: imageUrl };
        body = { msg_type: 'post', content: { post: { en_us: { content: [[{ tag: 'text', text }], [slip]] } } } };
      }
      const res = await fetcher(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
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
    async send(text, _key, imageUrl) {
      const body = withLink(text, imageUrl);
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: body, text: body }) });
      if (!res.ok) throw new Error(`webhook ${res.status}`);
    },
  };
}
