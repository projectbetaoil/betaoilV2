-- ============================================================
-- ลูกค้ายกเลิกออเดอร์เอง + ขอคืนเงิน/แจ้งปัญหาสินค้า (ต่อจาก 20261219150000_back_office.sql)
--
-- ยกเลิกเอง: ได้เฉพาะตอนร้านยังไม่แพ็ก (สถานะ new / confirmed) ต้องมี token ของออเดอร์
--   (เครื่องที่สั่ง หรือเครื่องที่ค้นด้วยเลขออเดอร์ + เบอร์โทรแล้ว) จ่ายเงินแล้ว = เปิดคำขอคืนเงินให้อัตโนมัติ
-- ขอคืนเงิน: ออเดอร์ที่ยกเลิกหลังจ่ายเงิน หรือได้รับสินค้าแล้วไม่เกิน shop_settings.refund_days วัน
--   ขอได้ครั้งเดียวต่อออเดอร์ แอดมินตอบ: อนุมัติ / ไม่อนุมัติ / คืนเงินแล้ว (+ ข้อความถึงลูกค้า)
-- เลขบัญชีรับเงินคืน: แอดมินเห็นคนเดียว ลบทิ้งเมื่อคืนเงินแล้วหรือไม่อนุมัติ (เก็บเท่าที่จำเป็น)
-- ============================================================

alter table public.shop_settings
  add column refund_days integer not null default 7 check (refund_days between 0 and 60);

alter table public.orders
  add column cancelled_by text check (cancelled_by in ('customer', 'admin')),
  add column refund_status text check (refund_status in ('requested', 'approved', 'rejected', 'refunded')),
  add column refund_reason text check (refund_reason in ('cancelled', 'damaged', 'missing', 'wrong_item', 'expired', 'not_received', 'other')),
  add column refund_detail text check (char_length(refund_detail) <= 500),
  add column refund_account text check (char_length(refund_account) <= 120),
  add column refund_note text check (char_length(refund_note) <= 300),   -- ข้อความจากร้านถึงลูกค้า
  add column refund_requested_at timestamptz,
  add column refund_updated_at timestamptz;

create index orders_refund_idx on public.orders (refund_status, id desc) where refund_status in ('requested', 'approved');

-- ข้อความเหตุผล (ภาษาไทย ใช้ใน cancel_reason และข้อความแจ้งแอดมิน)
create function public.reason_label(p_code text)
returns text language sql immutable set search_path = ''
as $$
  select case p_code
    when 'wrong_order' then 'สั่งผิดรายการ/จำนวน'
    when 'change_info' then 'ต้องการแก้ที่อยู่หรือข้อมูล'
    when 'found_cheaper' then 'เจอราคาที่ถูกกว่า'
    when 'too_slow' then 'รอนานเกินไป'
    when 'changed_mind' then 'เปลี่ยนใจ ไม่ต้องการแล้ว'
    when 'damaged' then 'สินค้าเสียหาย'
    when 'missing' then 'ได้รับไม่ครบ'
    when 'wrong_item' then 'ได้รับสินค้าผิด'
    when 'expired' then 'สินค้าหมดอายุ/ใกล้หมดอายุ'
    when 'not_received' then 'ยังไม่ได้รับสินค้า'
    when 'cancelled' then 'ยกเลิกหลังชำระเงิน'
    else 'อื่นๆ'
  end
$$;

-- เหตุการณ์ใหม่ที่แจ้งแอดมิน
create or replace function public.handlers_for(p_type text)
returns text[] language sql immutable set search_path = ''
as $$
  select case p_type
    when 'order.placed' then array['notify_admin']
    when 'order.cancelled' then array['notify_admin']
    when 'payment.slip_uploaded' then array['notify_admin']
    when 'refund.requested' then array['notify_admin']
    when 'order.shipped' then array['track_shipment']
    when 'stock.low' then array['notify_admin']
    else array[]::text[]
  end
$$;

-- ลูกค้ายกเลิกเองได้ไหม / ขอคืนเงินได้ไหม (กฎโดเมนที่เดียว ใช้ทั้งตอนแสดงปุ่มและตอนทำจริง)
create function public.can_customer_cancel(o public.orders)
returns boolean language sql stable set search_path = ''
as $$ select o.status in ('new', 'confirmed') $$;

create function public.refund_until(o public.orders)
returns timestamptz language sql stable set search_path = ''
as $$
  select case when o.status = 'delivered' and o.delivered_at is not null
    then o.delivered_at + make_interval(days => coalesce((select refund_days from public.shop_settings limit 1), 7)) end
$$;

create function public.can_customer_refund(o public.orders)
returns boolean language sql stable set search_path = ''
as $$
  select o.refund_status is null and (
    (o.status = 'cancelled' and o.payment_status in ('paid', 'slip_uploaded'))
    or (o.status = 'delivered' and now() <= public.refund_until(o))
  )
$$;

-- หน้าติดตามของลูกค้า: เพิ่มข้อมูลยกเลิก/คืนเงิน + ปุ่มที่กดได้ (ไม่ส่งเลขบัญชีกลับไป)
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
    'can_cancel', public.can_customer_cancel(o),
    'can_refund', public.can_customer_refund(o),
    'items', (select jsonb_agg(jsonb_build_object('sku', sku, 'label', label, 'qty', qty, 'line_total', line_total) order by id)
              from public.order_items where order_id = o.id),
    'history', (select jsonb_agg(jsonb_build_object('status', e.payload ->> 'to', 'at', e.created_at) order by e.id)
                from public.order_events e where e.order_id = o.id and e.type = 'order.status_changed')
  )
  from public.orders o where o.id = p_id;
$$;

-- ทำความสะอาดข้อความจากลูกค้า
create function public.clean_text(p text, p_max integer)
returns text language sql immutable set search_path = ''
as $$ select nullif(left(btrim(regexp_replace(coalesce(p, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g')), p_max), '') $$;

-- ------------------------------------------------------------
-- ลูกค้ายกเลิกเอง
-- ------------------------------------------------------------
create function public.customer_cancel_order(p_order_no text, p_token uuid, p_reason text, p_detail text default null, p_refund_account text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  o public.orders;
  v_detail text := public.clean_text(p_detail, 300);
  v_account text := public.clean_text(p_refund_account, 120);
  v_paid boolean;
begin
  if p_reason is null or p_reason not in ('wrong_order', 'change_info', 'found_cheaper', 'too_slow', 'changed_mind', 'other') then
    raise exception 'invalid_reason' using errcode = 'P0001';
  end if;
  if p_reason = 'other' and v_detail is null then raise exception 'detail_required' using errcode = 'P0001'; end if;

  select * into o from public.orders
   where order_no = upper(btrim(p_order_no)) and public_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  -- กดซ้ำ (เน็ตช้า): ยกเลิกไปแล้วโดยลูกค้า = สำเร็จเหมือนเดิม
  if o.status = 'cancelled' and o.cancelled_by = 'customer' then return public.order_public_view(o.id); end if;
  if not public.can_customer_cancel(o) then raise exception 'cannot_cancel' using errcode = 'P0001'; end if;

  v_paid := o.payment_status in ('paid', 'slip_uploaded');
  if v_paid and v_account is null then raise exception 'refund_account_required' using errcode = 'P0001'; end if;

  update public.orders set
    status = 'cancelled', cancelled_at = now(), cancelled_by = 'customer',
    cancel_reason = left(public.reason_label(p_reason) || coalesce(': ' || v_detail, ''), 300),
    refund_status = case when v_paid then 'requested' end,
    refund_reason = case when v_paid then 'cancelled' end,
    refund_account = case when v_paid then v_account end,
    refund_requested_at = case when v_paid then now() end,
    refund_updated_at = case when v_paid then now() end
  where id = o.id
  returning * into o;

  perform public.release_stock(o.id, 'customer');
  perform public.emit_event(o.id, 'order.status_changed', jsonb_build_object('to', 'cancelled'), 'customer');
  perform public.emit_event(o.id, 'order.cancelled',
    jsonb_build_object('order_no', o.order_no, 'by', 'customer', 'reason', o.cancel_reason, 'refund', v_paid), 'customer');
  return public.order_public_view(o.id);
end;
$$;

-- ------------------------------------------------------------
-- ลูกค้าขอคืนเงิน / แจ้งปัญหาสินค้า
-- ------------------------------------------------------------
create function public.customer_request_refund(p_order_no text, p_token uuid, p_reason text, p_detail text default null, p_refund_account text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  o public.orders;
  v_detail text := public.clean_text(p_detail, 500);
  v_account text := public.clean_text(p_refund_account, 120);
begin
  select * into o from public.orders
   where order_no = upper(btrim(p_order_no)) and public_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.refund_status = 'requested' then return public.order_public_view(o.id); end if; -- กดซ้ำ
  if not public.can_customer_refund(o) then raise exception 'cannot_refund' using errcode = 'P0001'; end if;

  if o.status = 'cancelled' then
    p_reason := 'cancelled';
  elsif p_reason is null or p_reason not in ('damaged', 'missing', 'wrong_item', 'expired', 'not_received', 'other') then
    raise exception 'invalid_reason' using errcode = 'P0001';
  end if;
  if p_reason = 'other' and v_detail is null then raise exception 'detail_required' using errcode = 'P0001'; end if;
  if v_account is null then raise exception 'refund_account_required' using errcode = 'P0001'; end if;

  update public.orders set
    refund_status = 'requested', refund_reason = p_reason, refund_detail = v_detail, refund_account = v_account,
    refund_note = null, refund_requested_at = now(), refund_updated_at = now()
  where id = o.id
  returning * into o;

  perform public.emit_event(o.id, 'refund.requested',
    jsonb_build_object('order_no', o.order_no, 'reason', public.reason_label(p_reason), 'detail', v_detail), 'customer');
  return public.order_public_view(o.id);
end;
$$;

-- ------------------------------------------------------------
-- แอดมิน: ตอบคำขอคืนเงิน
--   requested → approved / rejected / refunded · approved → refunded / rejected
--   refunded = payment_status 'refunded' · refunded/rejected = ลบเลขบัญชีลูกค้าทิ้ง
-- ------------------------------------------------------------
create function public.admin_set_refund(p_order_no text, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  o public.orders;
  v_note text := public.clean_text(p_note, 300);
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not ((o.refund_status, p_status) in (
      ('requested', 'approved'), ('requested', 'rejected'), ('requested', 'refunded'),
      ('approved', 'refunded'), ('approved', 'rejected'))) then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if p_status = 'rejected' and v_note is null then raise exception 'note_required' using errcode = 'P0001'; end if;

  update public.orders set
    refund_status = p_status,
    refund_note = coalesce(v_note, refund_note),
    refund_updated_at = now(),
    refund_account = case when p_status in ('refunded', 'rejected') then null else refund_account end,
    payment_status = case when p_status = 'refunded' then 'refunded' else payment_status end
  where id = o.id;
  perform public.emit_event(o.id, 'refund.updated', jsonb_build_object('to', p_status, 'note', v_note), v_actor);
  return public.admin_order_view(o.id);
end;
$$;

-- แอดมินยกเลิกออเดอร์ที่จ่ายเงินแล้ว: เปิดคำขอคืนเงินให้เอง (ไม่ให้ลืมคืน) · บันทึกว่าใครยกเลิก
create or replace function public.admin_set_status(p_order_no text, p_status text, p_tracking_no text default null, p_carrier text default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  o public.orders;
  v_track text := nullif(upper(regexp_replace(coalesce(p_tracking_no, ''), '\s', '', 'g')), '');
  v_carrier text := nullif(btrim(coalesce(p_carrier, '')), '');
  v_paid boolean;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  if p_status = o.status then
    -- สถานะเดิม: แก้เลขพัสดุอย่างเดียว (กรอกผิด)
    if o.status not in ('shipped', 'delivered') or v_track is null then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    update public.orders set tracking_no = v_track, carrier = coalesce(v_carrier, carrier) where id = o.id;
    perform public.emit_event(o.id, 'order.tracking_updated', jsonb_build_object('tracking_no', v_track, 'carrier', coalesce(v_carrier, o.carrier)), v_actor);
    return public.admin_order_view(o.id);
  end if;

  if not public.order_transition_ok(o.status, p_status) then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if p_status = 'shipped' and coalesce(v_track, o.tracking_no) is null then raise exception 'tracking_required' using errcode = 'P0001'; end if;
  v_paid := p_status = 'cancelled' and o.payment_status in ('paid', 'slip_uploaded') and o.refund_status is null;

  update public.orders set
    status = p_status,
    tracking_no = case when p_status = 'shipped' then coalesce(v_track, tracking_no) else tracking_no end,
    carrier = case when p_status = 'shipped' then coalesce(v_carrier, carrier) else carrier end,
    confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
    shipped_at = case when p_status = 'shipped' then now() else shipped_at end,
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    cancelled_by = case when p_status = 'cancelled' then 'admin' else cancelled_by end,
    cancel_reason = case when p_status = 'cancelled' then left(p_reason, 300) else cancel_reason end,
    refund_status = case when v_paid then 'requested' else refund_status end,
    refund_reason = case when v_paid then 'cancelled' else refund_reason end,
    refund_requested_at = case when v_paid then now() else refund_requested_at end,
    refund_updated_at = case when v_paid then now() else refund_updated_at end
  where id = o.id
  returning * into o;

  if p_status = 'cancelled' then perform public.release_stock(o.id, v_actor); end if;

  perform public.emit_event(o.id, 'order.status_changed', jsonb_build_object('to', p_status), v_actor);
  if p_status = 'shipped' then
    perform public.emit_event(o.id, 'order.shipped', jsonb_build_object('order_no', o.order_no, 'tracking_no', o.tracking_no, 'carrier', o.carrier), v_actor);
  elsif p_status = 'cancelled' then
    perform public.emit_event(o.id, 'order.cancelled', jsonb_build_object('order_no', o.order_no, 'by', 'admin', 'reason', p_reason, 'refund', v_paid), v_actor);
  end if;
  return public.admin_order_view(o.id);
end;
$$;

-- รายการออเดอร์: p_status = 'refund' = คำขอคืนเงินที่ยังต้องทำ (รอตรวจ + อนุมัติแล้วรอโอน) · counts.refund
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

-- ------------------------------------------------------------
-- สิทธิ์
-- ------------------------------------------------------------
revoke execute on function
  public.reason_label(text), public.can_customer_cancel(public.orders), public.refund_until(public.orders),
  public.can_customer_refund(public.orders), public.clean_text(text, integer)
from public, anon, authenticated;

revoke execute on function
  public.customer_cancel_order(text, uuid, text, text, text), public.customer_request_refund(text, uuid, text, text, text)
from public;
grant execute on function
  public.customer_cancel_order(text, uuid, text, text, text), public.customer_request_refund(text, uuid, text, text, text)
to anon, authenticated, service_role;

revoke execute on function public.admin_set_refund(text, text, text) from public, anon;
grant execute on function public.admin_set_refund(text, text, text) to authenticated, service_role;
