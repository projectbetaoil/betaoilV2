// Edge Function: order-worker
// ทำงานในคิว (jobs) ที่ฐานข้อมูลสร้างเมื่อเกิดเหตุการณ์ เช่น ออเดอร์ใหม่ → แจ้งแอดมินทาง LINE
// ถูกเรียกทุก 1 นาทีโดย pg_cron (ดู docs/BACK-OFFICE.md) ต้องแนบ header x-worker-secret
//
// Secrets (Supabase > Edge Functions > Secrets):
//   WORKER_SECRET              รหัสที่ cron ส่งมา (ตั้งเอง ยาวๆ สุ่ม)
//   LINE_CHANNEL_ACCESS_TOKEN  + LINE_ADMIN_TO   แจ้งแอดมินทาง LINE OA (ไม่ตั้ง = ข้าม)
//   ADMIN_WEBHOOK_URL          (ไม่บังคับ) Discord/Slack/Google Chat
//   ADMIN_URL                  ลิงก์หน้าแอดมินในข้อความ (ค่าเริ่มต้น https://www.betaoil.com/admin/)
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  ระบบใส่ให้เอง
import { processJobs } from './app/process-jobs.ts';
import { supabaseStore } from './adapters/supabase.ts';
import { lineNotifier, webhookNotifier } from './adapters/notifiers.ts';
import type { Notifier } from './domain/types.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const safeEqual = (a: string, b: string) => {
  if (!a || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!safeEqual(req.headers.get('x-worker-secret') ?? '', env('WORKER_SECRET'))) return new Response('forbidden', { status: 403 });

  const notifiers: Notifier[] = [];
  if (env('LINE_CHANNEL_ACCESS_TOKEN') && env('LINE_ADMIN_TO')) notifiers.push(lineNotifier(env('LINE_CHANNEL_ACCESS_TOKEN'), env('LINE_ADMIN_TO')));
  if (env('ADMIN_WEBHOOK_URL')) notifiers.push(webhookNotifier(env('ADMIN_WEBHOOK_URL')));

  const deps = {
    store: supabaseStore(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY')),
    notifiers,
    couriers: [],
    adminUrl: env('ADMIN_URL') || 'https://www.betaoil.com/admin/',
  };
  // วนจนคิวว่างหรือครบ 5 รอบ (≤100 งานต่อครั้ง) ไม่ให้ฟังก์ชันรันนานเกิน
  const total = { claimed: 0, done: 0, skipped: 0, retry: 0 };
  for (let i = 0; i < 5; i++) {
    const s = await processJobs(deps, 20);
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += s[k];
    if (s.claimed < 20) break;
  }
  return Response.json(total);
});
