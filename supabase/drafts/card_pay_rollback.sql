-- ถอย 20261228120000_card_pay.sql ทั้งฐาน · ไม่อยู่ใน migrations เพราะไม่ต้องรันตามปกติ
-- ปกติถอยด้วย: update public.shop_settings set card_enabled = false where id;
-- ไฟล์นี้หยุดเองถ้ามีใบจ่ายแม้แถวเดียว (ห้ามลบประวัติเงิน)
-- ก่อนรัน: ถอย chat-pay และ order-worker เป็นรุ่นก่อน แล้วลบแถวรุ่น 20261228120000 ออกจาก supabase_migrations.schema_migrations หลังรัน
begin;
set local lock_timeout = '3s';
lock table public.orders in access exclusive mode;
do $$ begin
  if exists (select 1 from public.order_payments) then
    raise exception 'card payments exist: switch card_enabled off instead';
  end if;
end $$;

drop trigger orders_pay_guard on public.orders;
drop trigger orders_pay_limit on public.orders;
drop function public.orders_pay_guard(), public.orders_pay_limit(), public.pay_limit(), public.pay_received(public.order_payments), public.pay_mark_paid(bigint, text), public.pay_begin(text, uuid), public.pay_opened(text, text), public.pay_failed(text), public.pay_claim(text), public.pay_none(text, timestamptz), 
  public.pay_apply(text, text, numeric, text), public.pay_said(text, uuid), public.pay_sweep(), public.pay_view(text, uuid),
  public.admin_payment(text), public.pay_now(text), public.admin_pay_found(text, numeric);
create or replace function public.can_customer_cancel(o public.orders)
returns boolean language sql stable set search_path = ''
as $$ select o.status in ('new', 'confirmed') $$;
drop table public.order_payments;

-- ของเดิมก่อนมีบัตร
create or replace function public.admin_list_orders(p_status text default null, p_q text default null, p_before bigint default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  perform public.require_admin();
  return jsonb_build_object(
    'orders', coalesce((
      select jsonb_agg(x order by x.id desc) from (
        select o.id, o.order_no, o.status, o.payment_method, o.payment_status, o.customer_name, o.phone, o.province,
               o.total, o.tracking_no, o.carrier, o.created_at, o.refund_status, o.cancelled_by,
               (select sum(qty) from public.order_items where order_id = o.id) as sets
        from public.orders o
        where (p_status is null
               or (p_status = 'refund' and o.refund_status in ('requested', 'approved'))
               or o.status = p_status)
          and (p_before is null or o.id < p_before)
          and (v_q is null
               or o.order_no = upper(v_q)
               or o.phone = regexp_replace(v_q, '[^0-9]', '', 'g')
               or o.customer_name ilike '%' || v_q || '%')
        order by o.id desc
        limit least(greatest(coalesce(p_limit, 50), 1), 200)
      ) x
    ), '[]'::jsonb),
    'counts', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from public.orders group by status) c), '{}'::jsonb)
              || jsonb_build_object('refund', (select count(*) from public.orders where refund_status in ('requested', 'approved')))
  );
end;
$$;

create or replace function public.admin_set_payment(p_order_no text, p_payment_status text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  o public.orders;
begin
  if p_payment_status not in ('unpaid', 'paid', 'refunded', 'failed') then raise exception 'invalid_payment_status' using errcode = 'P0001'; end if;
  update public.orders set payment_status = p_payment_status where order_no = upper(btrim(p_order_no)) returning * into o;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public.emit_event(o.id, 'payment.updated', jsonb_build_object('payment_status', p_payment_status), v_actor);
  return public.admin_order_view(o.id);
end;
$$;
revoke execute on function public.admin_set_payment(text, text) from public, anon;
grant execute on function public.admin_set_payment(text, text) to authenticated, service_role;

create or replace function public.admin_set_amounts(p_order_no text, p_shipping_fee numeric, p_discount numeric)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  o public.orders;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status not in ('new', 'confirmed', 'packing') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if p_shipping_fee < 0 or p_discount < 0 or o.subtotal + p_shipping_fee + o.cod_fee - p_discount <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  update public.orders set shipping_fee = p_shipping_fee, discount = p_discount,
         total = subtotal + p_shipping_fee + cod_fee - p_discount
   where id = o.id;
  perform public.emit_event(o.id, 'order.amounts_changed', jsonb_build_object('shipping_fee', p_shipping_fee, 'discount', p_discount), v_actor);
  return public.admin_order_view(o.id);
end;
$$;

create or replace function public.handlers_for(p_type text)
returns text[] language sql immutable set search_path = ''
as $$
  select case p_type
    when 'order.placed' then array['notify_admin']
    when 'order.cancelled' then array['notify_admin']
    when 'payment.slip_uploaded' then array['notify_admin']
    when 'refund.requested' then array['notify_admin']
    when 'shipment.failed' then array['notify_admin']
    when 'order.shipped' then array['track_shipment']
    when 'stock.low' then array['notify_admin']
    else array[]::text[]
  end
$$;
commit;
