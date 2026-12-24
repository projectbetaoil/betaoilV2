-- เปิดแจ้งเตือนออเดอร์บนโปรเจกต์ Supabase ใหม่ (โปรเจกต์ปัจจุบันเปิดแล้ว 24 ธ.ค. 2569)
-- migration order_alerts_lark ตั้ง cron และสุ่มรหัสให้แล้ว เหลือใส่ 2 ค่านี้ใน Vault หลัง deploy Edge Function order-worker
-- ⚠ ไม่อยู่ใน migrations เพราะเป็นความลับ ห้ามใส่ค่าจริงในไฟล์นี้
select vault.create_secret('<ลิงก์ webhook ของกลุ่ม Lark>', 'lark_webhook_url');
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/order-worker', 'order_worker_url');

-- ⚠ มีงานเก่าค้างและไม่อยากให้ส่งย้อนหลัง: พักไว้ก่อนใส่ค่าด้านบน (ไม่ถูกส่งและไม่ถูกลบ)
-- update public.jobs set run_after = 'infinity' where handler = 'notify_admin' and status = 'pending';

-- หยุดแจ้งเตือน: select cron.unschedule('order-worker');
