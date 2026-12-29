// Edge Function: chat-pay · จ่ายบัตรในเว็บ (หน้า /orders/ และแชต) ต้องรู้ token ของออเดอร์
// POST { order_no, token, do: "card" | "said" | "status" } → สถานะ + url หรือ { error } (ดู pay.ts)
// deploy: supabase functions deploy chat-pay --no-verify-jwt (ฟังก์ชันตรวจ token ของออเดอร์เอง)
// Secrets: WEB_PAY_URL, WEB_PAY_TOKEN (ดู _shared/web-pay.ts) · SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ระบบใส่ให้เอง
import { payGate, serviceRpc } from '../_shared/web-pay.ts';
import { answer, parseAsk } from './pay.ts';

const SITES = ['https://betaoil-v2.vercel.app', 'https://projectbetaoil-com.vercel.app', 'https://www.betaoil.com', 'https://betaoil.com']; // เหมือน chat-notify
const env = (k: string) => Deno.env.get(k) ?? '';
const gate = payGate(env('WEB_PAY_URL'), env('WEB_PAY_TOKEN'));
const rpc = serviceRpc(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

// ขอลิงก์ไม่เกิน 6 ครั้งต่อนาทีต่อออเดอร์: บริการออกลิงก์มีโควตารวมทั้งร้าน คนเดียวกดรัวต้องไม่กินของคนอื่น
const taps = new Map<string, number[]>();
const tooMany = (no: string) => {
  const now = Date.now();
  if (taps.size > 1000) taps.clear();
  const t = (taps.get(no) ?? []).filter((x) => now - x < 60_000);
  taps.set(no, [...t, now]);
  return t.length >= 6;
};

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  if (!SITES.includes(origin)) return new Response('forbidden', { status: 403 });
  const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST', 'Cache-Control': 'no-store', Vary: 'Origin' };
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const raw = await req.text();
  let body: unknown = null;
  try { if (raw.length <= 500) body = JSON.parse(raw); } catch { /* ไม่ใช่ JSON */ }
  const ask = parseAsk(body);
  if (!ask) return reply(400, { error: 'invalid' });
  if (ask.do === 'card' && tooMany(ask.order_no)) return reply(200, { error: 'busy' });
  try { return reply(200, await answer(ask, gate, rpc)); }
  catch (e) { console.error((e as Error).message.slice(0, 120)); return reply(502, { error: 'failed' }); }
});
