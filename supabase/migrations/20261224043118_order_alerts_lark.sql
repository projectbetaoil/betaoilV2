-- แจ้งเตือนออเดอร์เข้ากลุ่ม Lark ของร้าน
-- 1) worker_settings(): ให้ Edge Function (service role เท่านั้น) อ่านความลับจาก Vault จุดเดียว
--      lark_webhook_url     ลิงก์ webhook ของกลุ่ม (ใช้ร่วมกันทั้งแจ้งเตือนออเดอร์และแชตน้องนุช)
--      order_worker_secret  รหัสที่ cron ส่งให้ order-worker (สุ่มเองในฐานข้อมูล ไม่มีใครต้องพิมพ์)
--    เปลี่ยนกลุ่ม: select vault.update_secret((select id from vault.secrets where name = 'lark_webhook_url'), '<ลิงก์ใหม่>');
-- 2) admin_job_health(): ไม่นับงานที่พักไว้ (run_after = infinity) เป็นงานค้าง
-- 3) เรียก order-worker ทุก 1 นาที เมื่อมี pg_cron + pg_net (Postgres ในเครื่อง/CI ไม่มี ข้ามได้)

create function public.worker_settings()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce((
    select jsonb_object_agg(s.name, s.decrypted_secret) from vault.decrypted_secrets s
    where s.name in ('lark_webhook_url', 'order_worker_secret')
  ), '{}'::jsonb);
end;
$$;
revoke execute on function public.worker_settings() from public, anon, authenticated;
grant execute on function public.worker_settings() to service_role;

create or replace function public.admin_job_health()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'pending', (select count(*) from public.jobs where status in ('pending', 'running') and run_after < 'infinity'),
    'dead', (select count(*) from public.jobs where status = 'dead'),
    'oldest_pending', (select min(created_at) from public.jobs where status in ('pending', 'running') and run_after < 'infinity'),
    'recent_errors', coalesce((select jsonb_agg(jsonb_build_object('handler', handler, 'error', last_error, 'at', created_at))
                      from (select * from public.jobs where last_error is not null order by id desc limit 5) j), '[]'::jsonb)
  );
end;
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and exists (select 1 from pg_available_extensions where name = 'supabase_vault')
     and exists (select 1 from pg_extension where extname = 'pg_cron') then
    create extension if not exists pg_net;
    if not exists (select 1 from vault.secrets where name = 'order_worker_secret') then
      perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'order_worker_secret');
    end if;
    -- ยังไม่ได้ใส่ order_worker_url (ที่อยู่ของ Edge Function) = ไม่เรียกอะไร
    perform cron.schedule('order-worker', '* * * * *', $cron$
      select net.http_post(
        url := u.decrypted_secret,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', k.decrypted_secret),
        body := '{}'::jsonb,
        timeout_milliseconds := 20000)
      from vault.decrypted_secrets u, vault.decrypted_secrets k
      where u.name = 'order_worker_url' and k.name = 'order_worker_secret';
    $cron$);
  end if;
end $$;
