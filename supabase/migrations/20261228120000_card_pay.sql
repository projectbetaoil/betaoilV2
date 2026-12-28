-- ============================================================
-- จ่ายบัตรในเว็บผ่าน payment gateway (ลิงก์ชำระเงิน 1 ลิงก์ต่อ 1 ออเดอร์)
--
-- "ออเดอร์บัตรของเว็บ" = channel 'web' และ payment_method 'card' · ออเดอร์แบบอื่นทำงานเหมือนเดิมทุกอย่าง
-- เริ่มปิด: shop_settings.card_enabled = false (ค่าเดิม) ไฟล์นี้ไม่เปิดให้
-- หลัก: แพ็กได้ทางเดียวคือจ่ายแล้วและยอดออเดอร์ = ยอดที่รับจริง · ผลจาก gateway เปลี่ยนสถานะเงินที่ pay_apply() ที่เดียว
--       ทุกคำสั่งล็อกแถว orders ก่อน order_payments เสมอ
-- ลำดับขึ้นระบบ: ไฟล์นี้ → Edge Function order-worker → chat-pay → หน้าเว็บ → เปิด card_enabled
-- ถอย: update public.shop_settings set card_enabled = false where id;  (ตัวตรวจเงินยังทำงานต่อ)
--      ถอยทั้งฐาน ทำได้เฉพาะตอนยังไม่มีใบจ่าย: supabase/drafts/card_pay_rollback.sql
-- ============================================================

alter table public.orders
  add column payso_manual_ref text unique check (payso_manual_ref ~ '^[0-9]{12}$'),   -- เลขที่คนกรอกตอนบันทึกจ่ายเอง: 1 เลขใช้ได้ออเดอร์เดียว
  add column payso_paid_amount numeric(12, 2);                                        -- ยอดที่รับจริง ด่านแพ็กเทียบกับยอดออเดอร์

create table public.order_payments (
  order_id bigint primary key references public.orders (id) on delete restrict,   -- 1 ออเดอร์ = 1 ลิงก์
  order_no text not null unique,
  amount numeric(12, 2) not null check (amount > 0),
  state text not null default 'creating' check (state in ('creating', 'open', 'failed', 'paid', 'review')),
  ref text unique check (ref ~ '^[0-9]{12}$'),
  expires_at timestamptz not null default now() + interval '60 minutes',   -- ใช้แสดงผลเท่านั้น ไม่ใช้ตัดสินเรื่องเงิน
  next_check_at timestamptz not null default now() + interval '1 minute',
  last_check_at timestamptz, said_paid_at timestamptz, slow_sent_at timestamptz,
  got_amount numeric(12, 2),
  reason text check (reason in ('ref', 'merchant', 'amount', 'unissued', 'total', 'refunded', 'cancelled', 'manual_ref', 'newer_order')),
  decided_at timestamptz,
  resolution text check (resolution in ('accept', 'refund')), resolved_by text, resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index order_payments_due_idx on public.order_payments (next_check_at) where state in ('creating', 'open', 'failed');
alter table public.order_payments enable row level security;
revoke all on public.order_payments from anon, authenticated, service_role;
grant select on public.order_payments to service_role;    -- เขียนผ่านฟังก์ชันข้างล่างเท่านั้น

-- 1) ขอจ่ายบัตร: ได้ใบเดิมเสมอ ไม่มีใบที่สอง · again = ให้ลูกค้าสั่งใหม่
create function public.pay_begin(p_order_no text, p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; a public.order_payments;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) and public_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into a from public.order_payments where order_id = o.id;
  if a.state = 'review' and a.resolved_at is null then return '{"state":"review"}'; end if;
  if o.payment_status = 'paid' or a.state = 'paid' then return '{"state":"paid"}'; end if;
  if o.channel <> 'web' or o.payment_method <> 'card' or o.status not in ('new', 'confirmed') or o.payment_status <> 'unpaid' then return '{"state":"locked"}'; end if;
  if a.order_id is null then
    if not (select card_enabled from public.shop_settings where id) then return '{"state":"off"}'; end if;
    if o.created_at < now() - interval '24 hours' then return '{"state":"again"}'; end if;
    insert into public.order_payments (order_id, order_no, amount) values (o.id, o.order_no, o.total) returning * into a;
  end if;
  if a.state not in ('creating', 'open') or a.expires_at <= now() or a.amount <> o.total then return '{"state":"again"}'; end if;
  return jsonb_build_object('state', 'ok', 'amount', a.amount, 'until', a.expires_at);
end $$;

-- 2) บริการออกลิงก์ตอบแล้ว: มีลิงก์ (ต้องได้ true ก่อนส่งลิงก์ให้ลูกค้า) / สร้างไม่สำเร็จ (ยังตรวจเงินต่อ)
create function public.pay_opened(p_order_no text, p_ref text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.order_payments set state = 'open', ref = p_ref where order_no = p_order_no and state = 'creating';
  return found or exists (select 1 from public.order_payments where order_no = p_order_no and state = 'open' and ref = p_ref);
end $$;
create function public.pay_failed(p_order_no text) returns void
language sql security definer set search_path = '' as $$
  update public.order_payments set state = 'failed' where order_no = p_order_no and state = 'creating' $$;

-- 3) จองสิทธิ์ถามผลเงิน: ใบเดียว (หน้าเว็บ ห่าง ≥5 วินาที) หรือทุกใบที่ถึงเวลา (cron) · หลังยกเลิกแล้วยังถามวันละครั้งจนครบ 30 วัน
create function public.pay_claim(p_order_no text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  with due as (
    select p.order_id from public.order_payments p
    where p.state in ('creating', 'open', 'failed') and p.created_at > now() - interval '30 days'
      and case when p_order_no is null then p.next_check_at <= now()
               else p.order_no = p_order_no and (p.last_check_at is null or p.last_check_at < now() - interval '5 seconds') end
    order by p.next_check_at limit 10 for update skip locked
  ), upd as (
    update public.order_payments p set last_check_at = now(),
      next_check_at = now() + case when p.created_at > now() - interval '75 minutes' then interval '1 minute'
        when p.created_at > now() - interval '49 hours' then interval '1 hour' else interval '1 day' end
    from due where p.order_id = due.order_id returning p.order_no
  ) select coalesce(jsonb_agg(upd.order_no), '[]'::jsonb) into v from upd;
  return v;
end $$;

-- 4) จุดเดียวที่ตัดสินว่าเงินจาก Payso ทำให้ออเดอร์ "จ่ายแล้ว" หรือ "ให้คนดู"
create function public.pay_apply(p_order_no text, p_ref text, p_amount numeric, p_verdict text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders; a public.order_payments; n public.orders; v text;
begin
  if p_verdict is null or p_verdict not in ('paid', 'wrong_amount', 'wrong_merchant', 'unissued') or p_ref is null or p_amount is null then
    raise exception 'invalid_result' using errcode = 'P0001'; end if;
  select * into o from public.orders where order_no = p_order_no for update;
  select * into a from public.order_payments where order_id = o.id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if a.state in ('paid', 'review') then
    if a.got_amount = p_amount and (a.ref = p_ref or a.reason = 'ref') then return 'seen'; end if;
    raise exception 'pay_conflict' using errcode = 'P0001';   -- ไม่ทับผลเดิม
  end if;
  -- ออเดอร์ใหม่กว่าของเบอร์เดียวกันที่ยังไม่ยกเลิก = ลูกค้าอาจสั่งใหม่แทนใบนี้แล้ว
  select * into n from public.orders where phone = o.phone and id > o.id and status <> 'cancelled' order by id desc limit 1;
  v := case
    when a.ref is not null and a.ref <> p_ref then 'ref'
    when p_verdict = 'wrong_merchant' then 'merchant'
    when p_verdict = 'wrong_amount' or p_amount <> a.amount then 'amount'
    when p_verdict = 'unissued' then 'unissued'
    when a.amount <> o.total then 'total'
    when o.payment_status = 'refunded' then 'refunded'
    when o.status = 'cancelled' then 'cancelled'
    when o.payment_status = 'paid' and o.payso_manual_ref is distinct from p_ref then 'manual_ref'   -- คนบันทึกไว้ด้วยเลขอื่น
    when o.payment_status = 'paid' then null                  -- คนบันทึกไว้ก่อนแล้ว: เลขและยอดตรงกับ Payso
    when n.id is not null then 'newer_order' end;
  update public.order_payments set state = case when v is null then 'paid' else 'review' end, ref = coalesce(ref, p_ref),
    got_amount = p_amount, reason = v, decided_at = now() where order_id = o.id;
  -- ยกเลิกแล้วเงินเข้า: ลง paid เพื่อให้ปุ่มขอคืนเงินเดิมของลูกค้าใช้ได้ ออเดอร์ไม่ฟื้น
  if v is null or v = 'cancelled' then update public.orders set payment_status = 'paid', payso_paid_amount = p_amount where id = o.id; end if;
  if v is not null or o.payment_status <> 'paid' then
    perform public.emit_event(o.id, case when v is null then 'payment.paid' else 'payment.review' end,
      jsonb_build_object('ref', p_ref, 'amount', p_amount, 'expected', a.amount, 'reason', v,
        'other_no', n.order_no, 'other_method', n.payment_method, 'other_status', n.status), 'payso');
  end if;
  return case when v is null then 'paid' else 'review' end;
end $$;

-- 5) ลูกค้ากด "จ่ายแล้ว"
create function public.pay_said(p_order_no text, p_token uuid) returns void
language sql security definer set search_path = '' as $$
  update public.order_payments p set said_paid_at = now() from public.orders o
   where o.id = p.order_id and o.order_no = upper(btrim(p_order_no)) and o.public_token = p_token
     and p.state = 'open' and p.said_paid_at is null $$;

-- 6) งานกวาด: 1 ครั้งที่เรียก = 1 ออเดอร์ = 1 transaction · ล็อก orders ก่อนใบจ่ายเสมอ (ลำดับเดียวกับ pay_apply) · worker เรียกซ้ำจนได้ false ไม่เกิน 20 ครั้งต่อนาที
--    ก) กด "จ่ายแล้ว" 10 นาทียังไม่พบ = แจ้งทีม ใบละครั้ง  ข) ไม่จ่ายใน 49 ชม. = ยกเลิกและคืนสต็อกด้วยขั้นตอนเดิม
create function public.pay_sweep() returns boolean
language plpgsql security definer set search_path = '' as $$
declare o public.orders; a public.order_payments;
begin
  select x.* into o from public.orders x
   where x.channel = 'web' and x.payment_method = 'card' and (
     exists (select 1 from public.order_payments p where p.order_id = x.id and p.state = 'open' and p.slow_sent_at is null and p.said_paid_at < now() - interval '10 minutes')
     or (x.payment_status = 'unpaid' and x.status in ('new', 'confirmed') and x.created_at < now() - interval '49 hours'
         and not exists (select 1 from public.order_payments p where p.order_id = x.id and p.state in ('paid', 'review'))))
   order by x.id limit 1 for update of x skip locked;
  if not found then return false; end if;
  -- อ่านใบจ่ายใหม่หลังล็อกออเดอร์แล้ว: เงินอาจเพิ่งเข้า
  select * into a from public.order_payments where order_id = o.id for update;
  if a.state = 'open' and a.slow_sent_at is null and a.said_paid_at < now() - interval '10 minutes' then
    update public.order_payments set slow_sent_at = now() where order_id = o.id;
    perform public.emit_event(o.id, 'payment.slow', jsonb_build_object('ref', a.ref, 'amount', a.amount), 'system');
  end if;
  if o.payment_status = 'unpaid' and o.status in ('new', 'confirmed') and o.created_at < now() - interval '49 hours'
     and coalesce(a.state, '') not in ('paid', 'review') then
    update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = 'ไม่ได้ชำระบัตรภายใน 48 ชม.' where id = o.id;
    perform public.release_stock(o.id, 'system');
    perform public.emit_event(o.id, 'order.status_changed', jsonb_build_object('to', 'cancelled', 'auto', true), 'system');
    perform public.emit_event(o.id, 'order.cancelled', jsonb_build_object('order_no', o.order_no, 'by', 'system',
      'reason', 'ไม่ได้ชำระบัตรภายใน 48 ชม.', 'refund', false), 'system');
  end if;
  return true;
end $$;

-- 7) สถานะการจ่ายให้การ์ดในแชทและหน้า /orders/
create function public.pay_view(p_order_no text, p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.orders; a public.order_payments;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) and public_token = p_token;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into a from public.order_payments where order_id = o.id;
  return jsonb_build_object('order_no', o.order_no, 'total', o.total, 'until', a.expires_at,
    'state', case when a.state = 'review' and a.resolved_at is null then 'review' when o.status = 'cancelled' then 'cancelled'
      when o.payment_status = 'paid' then 'paid'
      when o.channel <> 'web' or o.payment_method <> 'card' or o.status not in ('new', 'confirmed') or o.payment_status <> 'unpaid' then 'locked'
      when a.order_id is null and o.created_at >= now() - interval '24 hours' then 'ready'
      when a.state in ('creating', 'open') and a.expires_at > now() and a.amount = o.total then 'waiting' else 'again' end);
end $$;

-- 8) แอดมิน: ดูใบจ่าย · ปิดเรื่องที่ต้องดู · บันทึกว่าจ่ายแล้วด้วยมือ
create function public.admin_payment(p_order_no text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select to_jsonb(p) from public.order_payments p where p.order_no = upper(btrim(p_order_no)));
end $$;
create function public.admin_pay_resolve(p_order_no text, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_actor text := public.require_admin(); o public.orders; a public.order_payments;
begin
  if p_action is null or p_action not in ('accept', 'refund') then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  select * into a from public.order_payments where order_id = o.id and state = 'review' and resolved_at is null for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_action = 'accept' then
    if o.status = 'cancelled' or o.payment_status = 'refunded' or a.reason in ('merchant', 'ref') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    -- ยอดไม่เท่ากัน แอดมินต้องแก้ค่าส่ง/ส่วนลดก่อน
    if a.got_amount <> o.total then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
    update public.orders set payment_status = 'paid', payso_paid_amount = a.got_amount where id = o.id;
  else
    -- ต้องยกเลิกออเดอร์ด้วยปุ่มเดิมก่อน สต็อกจึงถูกคืน
    if o.status in ('new', 'confirmed', 'packing') then raise exception 'cancel_first' using errcode = 'P0001'; end if;
    update public.orders set payment_status = 'refunded', refund_account = null,
      refund_updated_at = case when refund_status in ('requested', 'approved') then now() else refund_updated_at end,
      refund_status = case when refund_status in ('requested', 'approved') then 'refunded' else refund_status end where id = o.id;
  end if;
  update public.order_payments set resolution = p_action, resolved_by = v_actor, resolved_at = now() where order_id = o.id;
  perform public.emit_event(o.id, 'payment.resolved', jsonb_build_object('action', p_action, 'reason', a.reason), v_actor);
  return public.admin_order_view(o.id);
end $$;

-- ของเดิม + เลขอ้างอิง Payso (ReferenceNo 12 หลัก): เป็นข้อมูลให้คนเทียบ ไม่ได้ตรวจกับ Payso ตอนบันทึก · บังคับเฉพาะออเดอร์บัตรของเว็บ · หน้าหลังบ้านเดิมที่ส่ง 2 ช่องยังเรียกได้
drop function public.admin_set_payment(text, text);
create function public.admin_set_payment(p_order_no text, p_payment_status text, p_payso_ref text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_actor text := public.require_admin(); o public.orders; v_ref text := nullif(btrim(coalesce(p_payso_ref, '')), '');
begin
  if p_payment_status is null or p_payment_status not in ('unpaid', 'paid', 'refunded', 'failed') then raise exception 'invalid_payment_status' using errcode = 'P0001'; end if;
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_payment_status = 'paid' and o.channel = 'web' and o.payment_method = 'card' then
    if v_ref is null or v_ref !~ '^[0-9]{12}$' then raise exception 'payso_ref_required' using errcode = 'P0001'; end if;
    if exists (select 1 from public.orders where payso_manual_ref = v_ref and id <> o.id)
       or exists (select 1 from public.order_payments where ref = v_ref and order_id <> o.id) then raise exception 'payso_ref_used' using errcode = 'P0001'; end if;
    if exists (select 1 from public.order_payments where order_id = o.id and state = 'review' and resolved_at is null) then raise exception 'pay_review' using errcode = 'P0001'; end if;
  else v_ref := null; end if;
  update public.orders set payment_status = p_payment_status, payso_manual_ref = v_ref,
    payso_paid_amount = case when v_ref is not null then o.total end where id = o.id;
  perform public.emit_event(o.id, 'payment.updated', jsonb_strip_nulls(jsonb_build_object('payment_status', p_payment_status, 'payso_ref', v_ref)), v_actor);
  return public.admin_order_view(o.id);
end $$;

-- ของเดิม + ออเดอร์บัตรของเว็บที่จ่ายแล้ว ห้ามแก้ยอด (คัดจาก 20261219150000_back_office.sql เพิ่มบรรทัด amount_locked)
create or replace function public.admin_set_amounts(p_order_no text, p_shipping_fee numeric, p_discount numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor text := public.require_admin(); o public.orders;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status not in ('new', 'confirmed', 'packing') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if o.channel = 'web' and o.payment_method = 'card' and o.payment_status = 'paid' then raise exception 'amount_locked' using errcode = 'P0001'; end if;
  if p_shipping_fee < 0 or p_discount < 0 or o.subtotal + p_shipping_fee + o.cod_fee - p_discount <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  update public.orders set shipping_fee = p_shipping_fee, discount = p_discount,
         total = subtotal + p_shipping_fee + cod_fee - p_discount
   where id = o.id;
  perform public.emit_event(o.id, 'order.amounts_changed', jsonb_build_object('shipping_fee', p_shipping_fee, 'discount', p_discount), v_actor);
  return public.admin_order_view(o.id);
end $$;

-- 9) ออเดอร์บัตรของเว็บแพ็กหรือส่งได้ทางเดียว: จ่ายแล้ว ยอดออเดอร์ = ยอดที่รับจริง และไม่มีเรื่องรอคนดู · ไม่มีเงื่อนไขเวลา
create function public.orders_pay_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.order_payments where order_id = new.id and state = 'review' and resolved_at is null) then raise exception 'pay_review' using errcode = 'P0001'; end if;
  if new.payment_status <> 'paid' then raise exception 'pay_unpaid' using errcode = 'P0001'; end if;
  if new.payso_paid_amount is distinct from new.total then raise exception 'pay_amount' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger orders_pay_guard before update of status on public.orders for each row
  when (new.channel = 'web' and new.payment_method = 'card' and new.status in ('packing', 'shipped') and new.status is distinct from old.status)
  execute function public.orders_pay_guard();

create or replace function public.handlers_for(p_type text) returns text[] language sql immutable set search_path = '' as $$
  select case p_type
    when 'order.placed' then array['notify_admin']
    when 'order.cancelled' then array['notify_admin']
    when 'payment.slip_uploaded' then array['notify_admin']
    when 'refund.requested' then array['notify_admin']
    when 'shipment.failed' then array['notify_admin']
    when 'order.shipped' then array['track_shipment']
    when 'stock.low' then array['notify_admin']
    when 'payment.paid' then array['notify_admin']
    when 'payment.review' then array['notify_admin']
    when 'payment.slow' then array['notify_admin']
    else array[]::text[]
  end $$;

revoke execute on function public.pay_begin(text, uuid), public.pay_opened(text, text), public.pay_failed(text), public.pay_claim(text),
  public.pay_apply(text, text, numeric, text), public.pay_said(text, uuid), public.pay_sweep(), public.pay_view(text, uuid),
  public.admin_payment(text), public.admin_pay_resolve(text, text), public.admin_set_payment(text, text, text), public.orders_pay_guard() from public, anon, authenticated;
grant execute on function public.pay_begin(text, uuid), public.pay_opened(text, text), public.pay_failed(text), public.pay_claim(text),
  public.pay_apply(text, text, numeric, text), public.pay_said(text, uuid), public.pay_sweep(), public.pay_view(text, uuid) to service_role;
grant execute on function public.admin_payment(text), public.admin_pay_resolve(text, text), public.admin_set_payment(text, text, text) to authenticated, service_role;
