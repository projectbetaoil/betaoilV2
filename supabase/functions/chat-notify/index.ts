// Edge Function: chat-notify · ส่งคำถามจากหน้าแชตน้องนุชเข้ากลุ่ม Lark ให้ทีมงานเห็น
// หน้าเว็บเรียกตรง (ไม่มีล็อกอิน) จึงตรวจเอง: มาจากเว็บของเรา รูปแบบถูก ไม่รัวเกิน (chat_hit)
// ส่งเข้ากลุ่มได้อย่างเดียว ทีมงานตอบในกลุ่มแล้วลูกค้าไม่เห็น
//
// ลิงก์ webhook ของกลุ่มอยู่ใน Supabase Vault ชื่อ lark_webhook_url อ่านผ่าน worker_settings() (service_role เท่านั้น ใช้ร่วมกับ order-worker)
// ⚠ ใครมีลิงก์นี้ส่งข้อความเข้ากลุ่มได้ ห้ามใส่ใน repo หรือหน้าเว็บ
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ระบบใส่ให้เอง
import { larkText, parseEvent } from './message.ts';

const SITES = ['https://betaoil-v2.vercel.app', 'https://projectbetaoil-com.vercel.app', 'https://www.betaoil.com', 'https://betaoil.com'];
const env = (k: string) => Deno.env.get(k) ?? '';

/** ผู้เข้าชมคนเดียวกันในวันเดียวกัน = ค่าเดียวกัน ย้อนกลับเป็น IP ไม่ได้ถ้าไม่มี service key */
async function visitor(ip: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(env('SUPABASE_SERVICE_ROLE_KEY')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${ip}|${new Date().toISOString().slice(0, 10)}`));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function rpc(fn: string, args: Record<string, unknown> = {}) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${fn} ${res.status}`);
  return await res.json();
}

let hook = ''; // จำไว้ระหว่างที่ฟังก์ชันยังทำงานอยู่ ไม่ต้องอ่าน Vault ทุกข้อความ
const webhook = async () => (hook ||= String((await rpc('worker_settings'))?.lark_webhook_url ?? ''));

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  if (!SITES.includes(origin)) return new Response('forbidden', { status: 403 });
  const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };
  const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: cors });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method' });

  const raw = await req.text();
  let body: unknown = null;
  try { if (raw.length <= 8000) body = JSON.parse(raw); } catch { /* ไม่ใช่ JSON */ }
  const e = parseEvent(body);
  if (!e) return reply(400, { error: 'invalid' });

  try {
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
    if ((await rpc('chat_hit', { p_key: await visitor(ip) })) !== true) return reply(429, { error: 'rate_limited' });
    const url = await webhook();
    if (!url) return reply(503, { error: 'not_configured' });
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msg_type: 'text', content: { text: larkText(e, origin) } }),
      signal: AbortSignal.timeout(8000),
    });
    // Lark ตอบ 200 แม้ส่งไม่สำเร็จ ต้องดู code ในเนื้อหา
    const out = await res.json().catch(() => null);
    const code = out?.code ?? out?.StatusCode;
    if (!res.ok || code !== 0) throw new Error(`lark ${res.status} code ${code}`);
  } catch (err) {
    hook = ''; // เผื่อเปลี่ยนลิงก์ใน Vault แล้ว
    console.error((err as Error).name, /^(lark|chat_hit|worker_settings) /.test((err as Error).message) ? (err as Error).message : ''); // ไม่บันทึกข้อความลูกค้าหรือลิงก์ webhook
    return reply(502, { error: 'send_failed' });
  }
  return reply(200, { ok: true });
});
