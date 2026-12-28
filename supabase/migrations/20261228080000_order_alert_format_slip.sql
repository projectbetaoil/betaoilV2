-- ข้อความออเดอร์เข้ากลุ่ม Lark แบบที่ร้านกำหนด (28 ธ.ค. 2569) + ลูกค้าแนบสลิปโอนเงินจากหน้า /orders/
-- 1) claim_jobs: ส่งที่อยู่เต็ม เวลาสั่ง และไฟล์สลิปให้ order-worker (เรียกได้เฉพาะ service role เหมือนเดิม)
-- 2) สลิป: ออเดอร์ละไม่เกิน 5 รูป · แนบรูปเดิมซ้ำไม่แจ้งซ้ำ · ออเดอร์ที่ยกเลิกแล้วแนบไม่ได้

create or replace function public.claim_jobs(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_ids bigint[] := '{}';
  r record;
begin
  for r in
    with picked as (
      select j.id from public.jobs j
      where (j.status = 'pending' and j.run_after <= now())
         or (j.status = 'running' and j.locked_until < now())   -- worker ตัวก่อนตายกลางทาง
      order by j.run_after, j.id
      limit least(greatest(coalesce(p_limit, 20), 1), 100)
      for update skip locked
    )
    update public.jobs j set status = 'running', attempts = j.attempts + 1, locked_until = now() + interval '2 minutes'
    from picked where j.id = picked.id
    returning j.id
  loop
    v_ids := v_ids || r.id;
  end loop;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', u.id, 'handler', u.handler, 'attempts', u.attempts,
      'event', jsonb_build_object('id', e.id, 'type', e.type, 'payload', e.payload, 'at', e.created_at),
      'order', case when e.order_id is null then null else (
        select jsonb_build_object('order_no', o.order_no, 'status', o.status, 'channel', o.channel, 'lang', o.lang,
          'customer_name', o.customer_name, 'phone', o.phone, 'province', o.province,
          'address_line', o.address_line, 'subdistrict', o.subdistrict, 'district', o.district, 'postcode', o.postcode,
          'created_at', o.created_at, 'slip_path', o.slip_path,
          'payment_method', o.payment_method, 'payment_status', o.payment_status, 'promo_code', o.promo_code,
          'total', o.total, 'carrier', o.carrier, 'tracking_no', o.tracking_no, 'note', o.note,
          'items', (select jsonb_agg(jsonb_build_object('label', label, 'qty', qty) order by id) from public.order_items where order_id = o.id))
        from public.orders o where o.id = e.order_id) end
    ) order by u.id)
    from public.jobs u join public.order_events e on e.id = u.event_id
    where u.id = any(v_ids)
  ), '[]'::jsonb);
end;
$$;
grant execute on function public.claim_jobs(integer), public.finish_job(bigint, text, text) to service_role;

-- ลูกค้า (หน้าเว็บ)
revoke execute on function public.track_order(text, uuid, text), public.track_orders(jsonb) from public;
grant execute on function public.track_order(text, uuid, text), public.track_orders(jsonb) to anon, authenticated, service_role;

-- แอดมิน (ต้องล็อกอิน + อยู่ในตาราง admins ฟังก์ชันตรวจเองอีกชั้น)
revoke execute on function
  public.is_admin(), public.admin_list_orders(text, text, bigint, integer), public.admin_get_order(text),
  public.admin_set_status(text, text, text, text, text), public.admin_set_amounts(text, numeric, numeric),
  public.admin_set_payment(text, text), public.admin_set_note(text, text), public.admin_stock(),
  public.admin_set_stock(bigint, integer, text), public.admin_job_health()
from public, anon;
grant execute on function
  public.is_admin(), public.admin_list_orders(text, text, bigint, integer), public.admin_get_order(text),
  public.admin_set_status(text, text, text, text, text), public.admin_set_amounts(text, numeric, numeric),
  public.admin_set_payment(text, text), public.admin_set_note(text, text), public.admin_stock(),
  public.admin_set_stock(bigint, integer, text), public.admin_job_health()
to authenticated, service_role;

create or replace function public.can_upload_slip(object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.public_token::text = split_part(object_name, '/', 1)
      and object_name ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'
      and o.payment_method = 'promptpay'
      and o.payment_status in ('unpaid', 'slip_uploaded')
      and o.status <> 'cancelled'
      and o.created_at > now() - interval '7 days'
  ) and (
    select count(*) from storage.objects s
    where s.bucket_id = 'payment-slips' and split_part(s.name, '/', 1) = split_part(object_name, '/', 1)
  ) < 5;
$$;

create or replace function public.attach_slip(p_token uuid, p_path text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare o public.orders;
begin
  if split_part(p_path, '/', 1) <> p_token::text
     or not exists (select 1 from storage.objects where bucket_id = 'payment-slips' and name = p_path) then
    raise exception 'invalid_slip' using errcode = 'P0001';
  end if;
  select * into o from public.orders
   where public_token = p_token and payment_method = 'promptpay' and payment_status in ('unpaid', 'slip_uploaded') and status <> 'cancelled'
   for update;
  if not found then raise exception 'invalid_slip' using errcode = 'P0001'; end if;
  -- รูปนี้แนบไปแล้ว (เน็ตหลุดแล้วส่งซ้ำ): ไม่แจ้งกลุ่มซ้ำ
  if not exists (select 1 from public.order_events e where e.order_id = o.id and e.type = 'payment.slip_uploaded' and e.payload ->> 'path' = p_path) then
    update public.orders set slip_path = p_path, slip_uploaded_at = now(), payment_status = 'slip_uploaded' where id = o.id;
    perform public.emit_event(o.id, 'payment.slip_uploaded', jsonb_build_object('order_no', o.order_no, 'path', p_path), 'customer');
  end if;
  return jsonb_build_object('order_no', o.order_no, 'payment_status', 'slip_uploaded');
end;
$$;

-- ให้ worker อ่านค่าแอป Lark ด้วย (ไม่บังคับ): มี = รูปสลิปขึ้นในกลุ่มเลย · ไม่มี = ส่งเป็นลิงก์เปิดรูป
create or replace function public.worker_settings()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce((
    select jsonb_object_agg(s.name, s.decrypted_secret) from vault.decrypted_secrets s
    where s.name in ('lark_webhook_url', 'order_worker_secret', 'lark_app_id', 'lark_app_secret')
  ), '{}'::jsonb);
end;
$$;
