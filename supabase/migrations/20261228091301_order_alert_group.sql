-- ออเดอร์กับสลิปเข้ากลุ่ม Lark แยกจากคำถามในแชตหน้าเว็บ: order-worker อ่าน lark_order_webhook_url ก่อน (ไม่ตั้ง = กลุ่มเดิม)
create or replace function public.worker_settings()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce((
    select jsonb_object_agg(s.name, s.decrypted_secret) from vault.decrypted_secrets s
    where s.name in ('lark_order_webhook_url', 'lark_webhook_url', 'order_worker_secret', 'lark_app_id', 'lark_app_secret')
  ), '{}'::jsonb);
end;
$$;
