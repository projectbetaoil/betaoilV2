-- ============================================================
-- ตั้งเวลาเรียก order-worker ทุก 1 นาที (pg_cron + pg_net)
-- รันครั้งเดียวใน Supabase > SQL Editor หลัง deploy Edge Function order-worker แล้ว
-- ไม่อยู่ใน migrations เพราะต้องใส่ secret ของจริง (เก็บใน Vault ไม่อยู่ใน git)
-- ============================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1) เก็บ URL + รหัสของ worker ใน Vault (แทน <...> ด้วยค่าจริง รหัสต้องตรงกับ secret WORKER_SECRET ของ Edge Function)
select vault.create_secret('https://gviaeyfdulbofovvotux.supabase.co/functions/v1/order-worker', 'order_worker_url');
select vault.create_secret('<WORKER_SECRET>', 'order_worker_secret');

-- 2) เรียกทุกนาที (ถ้าคิวว่าง worker จบทันที แทบไม่กินโควตา)
select cron.schedule('order-worker', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'order_worker_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'order_worker_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);

-- 3) เก็บกวาด: ลบงานที่เสร็จแล้วเกิน 30 วัน (ประวัติใน order_events ยังอยู่ครบ) ทุกวันตี 3 เวลาไทย
select cron.schedule('jobs-cleanup', '0 20 * * *', $$
  delete from public.jobs where status in ('done', 'skipped') and finished_at < now() - interval '30 days';
$$);

-- ยกเลิก: select cron.unschedule('order-worker'); select cron.unschedule('jobs-cleanup');
