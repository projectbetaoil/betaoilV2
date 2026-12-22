-- ============================================================
-- ปิดออเดอร์เป็น "ได้รับแล้ว" ให้เอง (ลูกค้าส่วนใหญ่ไม่กลับมากดในเว็บ)
--
-- ทางหลัก: ขนส่งยืนยัน  order-worker ถามสถานะพัสดุทุก 1 ชม. (claim_shipments) แล้วบันทึกด้วย courier_update
--   ขนส่งบอก "ส่งถึงแล้ว" → delivered ทันที · ส่งไม่สำเร็จ/มีปัญหา → แจ้งแอดมิน ไม่ปิดออเดอร์
-- ทางสำรอง: ไม่มีข้อมูลจากขนส่งเลย (ยังไม่ต่อ API หรือหาเลขไม่เจอ)
-- ส่งของแล้วครบ shop_settings.auto_deliver_days วัน (ค่าเริ่มต้น 7, 0 = ปิดระบบนี้) → delivered
--   ลูกค้าขอคืนเงิน/แจ้งยังไม่ได้รับของได้ต่ออีก refund_days วันนับจากวันที่ระบบปิดให้
-- ไม่แตะสถานะการชำระเงิน (เก็บเงินปลายทาง: ร้านกดยืนยันรับเงินเองเหมือนเดิม)
-- แอดมินกด "ลูกค้าได้รับแล้ว" ก่อนครบกำหนดได้ตามเดิม
-- ============================================================

alter table public.shop_settings
  add column auto_deliver_days integer not null default 7 check (auto_deliver_days between 0 and 60);

alter table public.orders
  add column courier_status text check (courier_status in ('in_transit', 'out_for_delivery', 'pickup', 'failed', 'delivered')), -- null = ยังไม่มีข้อมูลจากขนส่ง
  add column courier_status_at timestamptz,
  add column courier_checked_at timestamptz;

-- แก้เลขพัสดุ/ขนส่ง = ข้อมูลเดิมเป็นของพัสดุอื่น ล้างแล้วเริ่มถามใหม่
create function public.reset_courier_status()
returns trigger language plpgsql set search_path = ''
as $$ begin new.courier_status := null; new.courier_status_at := null; new.courier_checked_at := null; return new; end; $$;
create trigger orders_reset_courier before update of tracking_no, carrier on public.orders
  for each row when (old.tracking_no is distinct from new.tracking_no or old.carrier is distinct from new.carrier)
  execute function public.reset_courier_status();

create index orders_shipped_idx on public.orders (shipped_at) where status = 'shipped';

-- วันที่ระบบจะปิดออเดอร์นี้ให้ (null = ไม่ปิดเอง) กฎอยู่ที่เดียว ใช้ทั้งตอนแสดงและตอนทำจริง
create function public.auto_deliver_at(o public.orders)
returns timestamptz language sql stable set search_path = ''
as $$
  select case when o.status = 'shipped' and o.courier_status is null and s.auto_deliver_days > 0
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

-- ------------------------------------------------------------
-- ขนส่งยืนยัน (เรียกโดย order-worker ด้วย service role เท่านั้น)
-- ------------------------------------------------------------
-- หยิบพัสดุที่ถึงเวลาถาม (ครั้งล่าสุดเกิน 1 ชม.) เลิกถามเมื่อส่งไปเกิน 60 วัน
create function public.claim_shipments(p_limit integer default 40)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v jsonb;
begin
  with picked as (
    select o.id from public.orders o
    where o.status = 'shipped' and o.tracking_no is not null and o.shipped_at > now() - interval '60 days'
      and (o.courier_checked_at is null or o.courier_checked_at < now() - interval '1 hour')
    order by o.courier_checked_at nulls first, o.id
    limit least(greatest(coalesce(p_limit, 40), 1), 40)
    for update skip locked
  ), upd as (
    update public.orders o set courier_checked_at = now() from picked where o.id = picked.id
    returning o.order_no, o.carrier, o.tracking_no
  )
  select coalesce(jsonb_agg(to_jsonb(upd)), '[]'::jsonb) into v from upd;
  return v;
end;
$$;

-- บันทึกสถานะจากขนส่ง คืน true เมื่อมีอะไรเปลี่ยน
create function public.courier_update(p_order_no text, p_tracking_no text, p_status text, p_at timestamptz default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  o public.orders;
begin
  if p_status is null or p_status not in ('in_transit', 'out_for_delivery', 'pickup', 'failed', 'delivered') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  select * into o from public.orders where order_no = p_order_no for update;
  -- เลขพัสดุถูกแก้ระหว่างถาม หรือออเดอร์ปิดไปแล้ว: ทิ้งผลนี้
  if not found or o.status <> 'shipped' or o.tracking_no is distinct from p_tracking_no then return false; end if;
  -- ผลที่เก่ากว่าวันส่งของ = เลขซ้ำของพัสดุอื่น ไม่เชื่อ
  if p_at < o.shipped_at - interval '2 days' then return false; end if;
  if o.courier_status is not distinct from p_status then return false; end if;

  update public.orders set
    courier_status = p_status,
    courier_status_at = least(coalesce(p_at, now()), now()),
    status = case when p_status = 'delivered' then 'delivered' else status end,
    -- เวลาจริงจากขนส่ง แต่ถ้าเรารู้ช้ากว่า 1 วัน ให้นับจากตอนรู้ ลูกค้าจะได้ไม่เสียช่วงขอคืนเงิน
    delivered_at = case when p_status = 'delivered' then least(greatest(coalesce(p_at, now()), shipped_at, now() - interval '1 day'), now()) else delivered_at end
  where id = o.id;

  if p_status = 'delivered' then
    perform public.emit_event(o.id, 'order.status_changed', jsonb_build_object('to', 'delivered', 'by', 'courier'), 'courier');
  elsif p_status = 'failed' then
    perform public.emit_event(o.id, 'shipment.failed', jsonb_build_object('carrier', o.carrier, 'tracking_no', o.tracking_no), 'courier');
  end if;
  return true;
end;
$$;

-- เหตุการณ์ที่แจ้งแอดมิน: เพิ่ม shipment.failed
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

revoke all on function public.auto_deliver_at(public.orders), public.auto_deliver_orders(), public.reset_courier_status(),
  public.claim_shipments(integer), public.courier_update(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_shipments(integer), public.courier_update(text, text, text, timestamptz) to service_role;

-- หน้าติดตามของลูกค้า: เพิ่ม auto_deliver_at + courier_status (ที่เหลือเหมือน 20261221030000)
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
    'courier_status', o.courier_status,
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
