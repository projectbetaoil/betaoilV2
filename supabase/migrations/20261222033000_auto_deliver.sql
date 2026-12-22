-- ============================================================
-- ปิดออเดอร์เป็น "ได้รับแล้ว" ให้เอง (ลูกค้าส่วนใหญ่ไม่กลับมากดในเว็บ)
--
-- ส่งของแล้วครบ shop_settings.auto_deliver_days วัน (ค่าเริ่มต้น 7, 0 = ปิดระบบนี้) → delivered
--   ลูกค้าขอคืนเงิน/แจ้งยังไม่ได้รับของได้ต่ออีก refund_days วันนับจากวันที่ระบบปิดให้
-- ไม่แตะสถานะการชำระเงิน (เก็บเงินปลายทาง: ร้านกดยืนยันรับเงินเองเหมือนเดิม)
-- แอดมินกด "ลูกค้าได้รับแล้ว" ก่อนครบกำหนดได้ตามเดิม
-- ============================================================

alter table public.shop_settings
  add column auto_deliver_days integer not null default 7 check (auto_deliver_days between 0 and 60);

create index orders_shipped_idx on public.orders (shipped_at) where status = 'shipped';

-- วันที่ระบบจะปิดออเดอร์นี้ให้ (null = ไม่ปิดเอง) กฎอยู่ที่เดียว ใช้ทั้งตอนแสดงและตอนทำจริง
create function public.auto_deliver_at(o public.orders)
returns timestamptz language sql stable set search_path = ''
as $$
  select case when o.status = 'shipped' and s.auto_deliver_days > 0
    then o.shipped_at + make_interval(days => s.auto_deliver_days) end
  from public.shop_settings s where s.id
$$;

create function public.auto_deliver_orders()
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select o.id from public.orders o
    where o.status = 'shipped' and public.auto_deliver_at(o) <= now()
    order by o.shipped_at limit 500
    for update skip locked
  loop
    update public.orders set status = 'delivered', delivered_at = now() where id = r.id;
    perform public.emit_event(r.id, 'order.status_changed', jsonb_build_object('to', 'delivered', 'auto', true), 'system');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.auto_deliver_at(public.orders), public.auto_deliver_orders() from public, anon, authenticated;

-- หน้าติดตามของลูกค้า: เพิ่ม auto_deliver_at (ที่เหลือเหมือน 20261221030000)
create or replace function public.order_public_view(p_id bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'order_no', o.order_no,
    'token', o.public_token,
    'status', o.status,
    'payment_method', o.payment_method,
    'payment_status', o.payment_status,
    'province', o.province,
    'subtotal', o.subtotal, 'shipping_fee', o.shipping_fee, 'cod_fee', o.cod_fee, 'discount', o.discount, 'total', o.total,
    'carrier', o.carrier,
    'tracking_no', o.tracking_no,
    'created_at', o.created_at,
    'confirmed_at', o.confirmed_at,
    'shipped_at', o.shipped_at,
    'delivered_at', o.delivered_at,
    'cancelled_at', o.cancelled_at,
    'cancelled_by', o.cancelled_by,
    'refund_status', o.refund_status,
    'refund_reason', o.refund_reason,
    'refund_note', o.refund_note,
    'refund_requested_at', o.refund_requested_at,
    'refund_updated_at', o.refund_updated_at,
    'refund_until', public.refund_until(o),
    'auto_deliver_at', public.auto_deliver_at(o),
    'can_cancel', public.can_customer_cancel(o),
    'can_refund', public.can_customer_refund(o),
    'items', (select jsonb_agg(jsonb_build_object('sku', sku, 'label', label, 'qty', qty, 'line_total', line_total) order by id)
              from public.order_items where order_id = o.id),
    'history', (select jsonb_agg(jsonb_build_object('status', e.payload ->> 'to', 'at', e.created_at) order by e.id)
                from public.order_events e where e.order_id = o.id and e.type = 'order.status_changed')
  )
  from public.orders o where o.id = p_id;
$$;

-- ตรวจทุกชั่วโมง (Postgres ในเครื่อง/CI ไม่มี pg_cron ข้ามได้)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('auto-deliver', '7 * * * *', 'select public.auto_deliver_orders()');
  end if;
end $$;
