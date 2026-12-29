// Edge Function: order-worker
// ทำงานในคิว (jobs) ที่ฐานข้อมูลสร้างเมื่อเกิดเหตุการณ์ เช่น ออเดอร์ใหม่ → แจ้งกลุ่ม Lark ของร้าน
// ถูกเรียกทุก 1 นาทีโดย pg_cron (ดู docs/BACK-OFFICE.md) ต้องแนบ header x-worker-secret
//
// ความลับใน Vault (อ่านผ่าน worker_settings ดู migration order_alerts_lark):
//   lark_order_webhook_url     webhook ของกลุ่มที่รับออเดอร์กับสลิป (ไม่ตั้ง = ใช้ lark_webhook_url)
//   lark_webhook_url           webhook ของกลุ่มทีม ใช้กับคำถามจากแชตหน้าเว็บด้วย (ไม่ตั้งทั้งคู่ = ข้าม)
//   order_worker_secret        รหัสที่ cron ส่งมา
//   lark_app_id + lark_app_secret  (ไม่บังคับ) แอป Lark ที่มีสิทธิ์อัปโหลดรูป: รูปสลิปขึ้นในกลุ่มเลย (ไม่ตั้ง = ส่งเป็นลิงก์)
// Secrets ที่ไม่บังคับ (Supabase > Edge Functions > Secrets):
//   LINE_CHANNEL_ACCESS_TOKEN  + LINE_ADMIN_TO   แจ้งแอดมินทาง LINE OA (ไม่ตั้ง = ข้าม)
//   ADMIN_WEBHOOK_URL          (ไม่บังคับ) Discord/Slack/Google Chat
//   TRACK17_KEY                ถามสถานะพัสดุจากขนส่ง (17TRACK) ส่งถึงแล้วปิดออเดอร์ให้เอง (ไม่ตั้ง = ใช้ทางสำรอง 7 วัน)
//   TRACK17_CARRIERS           (ไม่บังคับ) JSON รหัสขนส่งของ 17TRACK เช่น {"Flash Express": 123}
//   ADMIN_URL                  ลิงก์หน้าแอดมินในข้อความ (ค่าเริ่มต้น https://betaoil-v2.vercel.app/admin/)
//   WEB_PAY_URL + WEB_PAY_TOKEN ตรวจเงินของลิงก์บัตร (ไม่ตั้ง = ข้าม ดู _shared/web-pay.ts)
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  ระบบใส่ให้เอง
import { processJobs } from './app/process-jobs.ts';
import { checkShipments } from './app/check-shipments.ts';
import { checkPayments } from './app/check-payments.ts';
import { payGate, serviceRpc } from '../_shared/web-pay.ts';
import { supabaseStore } from './adapters/supabase.ts';
import { larkNotifier, lineNotifier, webhookNotifier } from './adapters/notifiers.ts';
import { track17 } from './adapters/track17.ts';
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
  const given = req.headers.get('x-worker-secret') ?? '';
  if (!given) return new Response('forbidden', { status: 403 });
  const store = supabaseStore(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const cfg = await store.settings();
  if (!safeEqual(given, cfg.order_worker_secret ?? '')) return new Response('forbidden', { status: 403 });

  const notifiers: Notifier[] = [];
  const lark = cfg.lark_order_webhook_url || cfg.lark_webhook_url;
  if (lark) {
    const app = cfg.lark_app_id && cfg.lark_app_secret ? { id: cfg.lark_app_id, secret: cfg.lark_app_secret } : undefined;
    notifiers.push(larkNotifier(lark, app));
  }
  if (env('LINE_CHANNEL_ACCESS_TOKEN') && env('LINE_ADMIN_TO')) notifiers.push(lineNotifier(env('LINE_CHANNEL_ACCESS_TOKEN'), env('LINE_ADMIN_TO')));
  if (env('ADMIN_WEBHOOK_URL')) notifiers.push(webhookNotifier(env('ADMIN_WEBHOOK_URL')));

  const courier = env('TRACK17_KEY') ? track17(env('TRACK17_KEY'), JSON.parse(env('TRACK17_CARRIERS') || '{}')) : null;
  const deps = {
    store,
    notifiers,
    courier,
    adminUrl: env('ADMIN_URL') || 'https://betaoil-v2.vercel.app/admin/',
  };
  // ก่อนส่งข้อความ: เงินที่เพิ่งเข้าได้แจ้งในรอบนี้เลย · พังแล้วงานแจ้งเตือนยังเดินต่อ
  const payments = await checkPayments(payGate(env('WEB_PAY_URL'), env('WEB_PAY_TOKEN')), serviceRpc(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY')))
    .catch((e) => { console.error((e as Error).message); return { error: (e as Error).message }; });
  // วนจนคิวว่างหรือครบ 5 รอบ (≤100 งานต่อครั้ง) ไม่ให้ฟังก์ชันรันนานเกิน
  const total = { claimed: 0, done: 0, skipped: 0, retry: 0 };
  // ยังไม่ตั้งช่องทางแจ้งเตือน: ไม่หยิบงานเลย งานรออยู่ในคิวและหน้าแอดมินยังขึ้น "แจ้งเตือนค้าง" (ถ้าหยิบ งานจะถูกปิดเป็น skipped แล้วหายเงียบ)
  for (let i = 0; notifiers.length && i < 5; i++) {
    const s = await processJobs(deps, 20);
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += s[k];
    if (s.claimed < 20) break;
  }
  // ขนส่งล่มไม่กระทบงานแจ้งเตือน: รอบหน้าถามใหม่เอง
  const shipments = await checkShipments(store, courier).catch((e) => { console.error(e); return { error: (e as Error).message }; });
  return Response.json({ ...total, shipments, payments });
});
