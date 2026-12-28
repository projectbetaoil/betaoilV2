-- ============================================================
-- จ่ายบัตรในเว็บผ่าน payment gateway (ลิงก์ชำระเงิน 1 ลิงก์ต่อ 1 ออเดอร์)
--
-- "ออเดอร์บัตรของเว็บ" = channel 'web' และ payment_method 'card' · ออเดอร์แบบอื่นทำงานเหมือนเดิมทุกอย่าง
-- เริ่มปิด: shop_settings.card_enabled = false (ค่าเดิม) ไฟล์นี้ไม่เปิดให้
-- หลัก: แพ็กได้ทางเดียวคือใบจ่ายเป็น 'paid' และยอดออเดอร์ = ยอดลิงก์ · ผลจาก gateway เปลี่ยนสถานะเงินที่ pay_apply() ที่เดียว
--       'paid' = เงินเข้าครบตามยอดลิงก์ (gateway ยืนยัน หรือร้านกด "พบเงินครบ") ย้อนไม่ได้ · ผลจาก gateway ที่มาทีหลังชนะเสมอ
--       'review' = มีเงินเข้าแต่ไม่ตรง แพ็กไม่ได้เสมอ ทางออกเดียวคือยกเลิกออเดอร์แล้วคืนเงิน (คำขอคืนเงินเดิมของระบบ)
--       ร้านไม่กรอกยอด ไม่ปรับยอด ไม่ย้อนสถานะเงินของออเดอร์บัตรของเว็บ
--       เลขอ้างอิงมาจากระบบออกลิงก์เท่านั้น 1 เลข = 1 ออเดอร์ (unique) ร้านไม่ต้องกรอกเลข
--       ยกเลิกเองได้เฉพาะใบที่ถาม gateway สำเร็จหลังครบกำหนดแล้วว่าไม่มีเงิน (none_at) ถามไม่ได้ = ไม่ยกเลิก
--       เคยได้ลิงก์แล้ว = ไม่ยกเลิกเอง (หน้า gateway อาจมีวิธีจ่ายที่ตัวตรวจมองไม่เห็น) แจ้งร้าน รอคนบันทึกจ่ายหรือยกเลิก
--       ทุกคำสั่งล็อกแถว orders → order_payments ตามลำดับนี้เสมอ
-- ลำดับขึ้นระบบ: ไฟล์นี้ → Edge Function order-worker → chat-pay → หน้าเว็บ → เปิด card_enabled
-- ถอย: update public.shop_settings set card_enabled = false where id;  (ตัวตรวจเงินยังทำงานต่อ)
--      ถอยทั้งฐาน ทำได้เฉพาะตอนยังไม่มีใบจ่าย: supabase/drafts/card_pay_rollback.sql
-- ============================================================

create table public.order_payments (
  order_id bigint primary key references public.orders (id) on delete restrict,   -- 1 ออเดอร์ = 1 ลิงก์
  order_no text not null unique,
  amount numeric(12, 2) not null check (amount > 0),
  state text not null default 'creating' check (state in ('creating', 'open', 'failed', 'paid', 'review')),
  ref text unique check (ref ~ '^[0-9]{12}$'),                            -- เลขของลิงก์
  sent_at timestamptz,                                                     -- ส่ง URL ให้ลูกค้าแล้ว: ตั้งแต่นี้ไม่ยกเลิกเอง และลูกค้ายกเลิกเองไม่ได้
  expires_at timestamptz not null default now() + interval '60 minutes',   -- ใช้แสดงผลเท่านั้น ไม่ใช้ตัดสินเรื่องเงิน
  next_check_at timestamptz not null default now() + interval '1 minute',
  last_check_at timestamptz,
  said_paid_at timestamptz, slow_sent_at timestamptz,                      -- ลูกค้ากดว่าจ่ายแล้ว / แจ้งร้านว่าไม่พบเงินแล้ว
  none_at timestamptz,                                                     -- เริ่มถามครั้งล่าสุดที่ gateway ตอบได้ว่ายังไม่มีเงิน
  got_ref text, got_amount numeric(12, 2), got_verdict text,               -- เงินที่ gateway ยืนยันครั้งแรก ไม่เขียนทับ
  shop_by text,                                                            -- คนที่กด "พบเงินครบ"
  conflict jsonb,                                                          -- ผลล่าสุดที่ขัดกับครั้งแรก
  reason text check (reason in ('ref', 'ref_used', 'merchant', 'amount', 'unissued', 'total', 'cancelled', 'newer_order', 'conflict')),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index order_payments_due_idx on public.order_payments (next_check_at) where got_amount is null;
alter table public.order_payments enable row level security;
revoke all on public.order_payments from anon, authenticated, service_role;
grant select on public.order_payments to service_role;    -- เขียนผ่านฟังก์ชันข้างล่างเท่านั้น

-- ยอดสูงสุดที่ออกลิงก์ได้ · เกินนี้เลือกจ่ายออนไลน์ไม่ได้ตั้งแต่ตอนสั่ง
create function public.pay_limit() returns numeric language sql immutable set search_path = '' as $$ select 100000::numeric $$;
create function public.orders_pay_limit() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'method_unavailable' using errcode = 'P0001'; end $$;
create trigger orders_pay_limit before insert on public.orders for each row
  when (new.channel = 'web' and new.payment_method = 'card' and new.total > public.pay_limit())
  execute function public.orders_pay_limit();

-- 1) ขอจ่ายบัตร: ได้ใบเดิมเสมอ ไม่มีใบที่สอง · again = ให้ลูกค้าสั่งใหม่
create function public.pay_begin(p_order_no text, p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; a public.order_payments;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) and public_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into a from public.order_payments where order_id = o.id;
  if a.state = 'review' then return '{"state":"review"}'; end if;
  if o.payment_status = 'paid' or a.state = 'paid' then return '{"state":"paid"}'; end if;
  if o.channel <> 'web' or o.payment_method <> 'card' or o.status not in ('new', 'confirmed') or o.payment_status <> 'unpaid' then return '{"state":"locked"}'; end if;
  if a.state = 'open' and a.said_paid_at is not null then return '{"state":"checking"}'; end if;   -- แจ้งว่าจ่ายแล้ว ไม่ส่งลิงก์ให้จ่ายซ้ำ
  if not (select card_enabled from public.shop_settings where id) or o.total > public.pay_limit() then return '{"state":"off"}'; end if;   -- ปิดแล้วไม่ออกลิงก์ แม้มีใบค้างอยู่
  if a.order_id is null then
    if o.created_at < now() - interval '24 hours' then return '{"state":"again"}'; end if;
    insert into public.order_payments (order_id, order_no, amount) values (o.id, o.order_no, o.total) returning * into a;
  end if;
  if a.state not in ('creating', 'open') or a.expires_at <= now() or a.amount <> o.total then return '{"state":"again"}'; end if;
  return jsonb_build_object('state', 'ok', 'amount', a.amount, 'until', a.expires_at, 'unknown', public.pay_view(o.order_no, o.public_token) ->> 'state' = 'unknown');
end $$;

-- 2) บริการออกลิงก์ตอบแล้ว: จดเลขไว้ตรวจเงินเสมอ · คืนสถานะ + send: true = ส่ง URL ให้ลูกค้าได้ (ออเดอร์ยังรอจ่ายและยอดยังตรง)
--    จด sent_at ในคำสั่งเดียวกัน จึงนับว่าส่งเฉพาะครั้งที่ส่งจริง
create function public.pay_opened(p_order_no text, p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; a public.order_payments; v jsonb; v_send boolean;
begin
  select * into o from public.orders where order_no = p_order_no for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into a from public.order_payments where order_id = o.id for update;
  if a.state = 'creating' then
    begin update public.order_payments set state = 'open', ref = p_ref where order_id = o.id returning * into a;
    exception when unique_violation then null; end;   -- เลขซ้ำกับออเดอร์อื่น: ไม่ส่ง
  end if;
  -- ตัดสินจากสถานะเดียวกับที่ลูกค้าเห็น อ่านใต้ล็อกเป็นขั้นสุดท้าย: มีผลเงินแล้ว หรือยังไม่รู้ผล = ไม่ส่ง
  v := public.pay_view(o.order_no, o.public_token);
  v_send := coalesce(a.ref = p_ref and v ->> 'state' in ('ready', 'waiting') and (select card_enabled from public.shop_settings where id), false);
  if v_send then
    update public.order_payments set sent_at = coalesce(sent_at, now()) where order_id = o.id;
    v := v || '{"state":"waiting","sent":true}';
  end if;
  return v || jsonb_build_object('send', v_send);
end $$;
--    ลิงก์ใช้ไม่ได้แล้ว: ไม่ส่งซ้ำ (ใบที่เคยส่งยังถามเงินต่อ)
create function public.pay_failed(p_order_no text) returns void
language sql security definer set search_path = '' as $$
  update public.order_payments set state = case when state = 'creating' then 'failed' else state end, expires_at = least(expires_at, now())
   where order_no = p_order_no and state in ('creating', 'open') $$;

-- 3) จองสิทธิ์ถามผลเงินทีละใบ: ของออเดอร์นี้ (หน้าเว็บ ห่าง ≥5 วินาที) หรือใบที่ถึงคิวนานที่สุด (cron) · ถามจนกว่า gateway จะยืนยันเงิน ครบ 30 วัน
--    จอง = กันถามซ้อน 50 วินาที ถามไม่ได้ = ไปต่อท้ายใบที่รออยู่ · คืน {no, at} หรือ null
create function public.pay_claim(p_order_no text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  update public.order_payments p set last_check_at = now(), next_check_at = now() + interval '50 seconds'
   where p.order_id = (
    select q.order_id from public.order_payments q
    where q.got_amount is null and q.created_at > now() - interval '30 days'
      and case when p_order_no is null then q.next_check_at <= now()
               else q.order_no = p_order_no and (q.last_check_at is null or q.last_check_at < now() - interval '5 seconds') end
    order by q.next_check_at, q.order_id limit 1 for update skip locked)
  returning jsonb_build_object('no', p.order_no, 'at', p.last_check_at) into v;
  return v;
end $$;
--    gateway ตอบได้ว่ายังไม่มีเงิน: นัดครั้งหน้า ทุก 1 นาทีช่วงแรก → ทุก 1 ชม. → วันละครั้ง · มีคนถามใหม่กว่าแล้ว = ไม่แตะนัด
create function public.pay_none(p_order_no text, p_at timestamptz) returns void
language sql security definer set search_path = '' as $$
  update public.order_payments p set none_at = greatest(p.none_at, p_at),
    next_check_at = case when p.last_check_at is distinct from p_at then p.next_check_at
      else now() + case when p.created_at > now() - interval '75 minutes' then interval '1 minute'
        when p.created_at > now() - interval '49 hours' then interval '1 hour' else interval '1 day' end end
   where p.order_no = p_order_no and p.got_amount is null $$;

-- ทางเดียวที่ใบจ่ายเป็น 'paid' (gateway ยืนยัน / ร้านพบเงิน) และไม่มีทางย้อน จึงแจ้งร้านครั้งเดียว
--    เบอร์เดียวกันมีออเดอร์ใหม่กว่าที่ยังไม่ยกเลิก = ลูกค้าอาจสั่งใหม่แทนใบนี้: เงินครบจึงแพ็กได้ แต่เตือนร้านในข้อความและหลังบ้าน
create function public.pay_mark_paid(p_order_id bigint, p_actor text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.order_payments; n public.orders;
begin
  select x.* into n from public.orders x join public.orders o on o.id = p_order_id and x.phone = o.phone
   where x.id > o.id and x.status <> 'cancelled' order by x.id desc limit 1;
  update public.orders set payment_status = 'paid' where id = p_order_id;
  update public.order_payments set state = 'paid', reason = case when n.id is not null then 'newer_order' end, decided_at = now()
   where order_id = p_order_id returning * into a;
  perform public.emit_event(p_order_id, 'payment.paid', jsonb_build_object('ref', a.ref, 'amount', a.amount,
    'other_no', n.order_no, 'other_method', n.payment_method, 'other_status', n.status), p_actor);
end $$;

-- 4) จุดเดียวที่ตัดสินว่าเงินจาก Payso ทำให้ออเดอร์ "จ่ายแล้ว" หรือ "ให้คนดู" · มาทีหลังชนะเสมอ แม้ร้านกดพบเงินไปแล้ว
create function public.pay_apply(p_order_no text, p_ref text, p_amount numeric, p_verdict text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders; a public.order_payments; v text; v_other text; v_got jsonb := jsonb_build_object('ref', p_ref, 'amount', p_amount, 'verdict', p_verdict);
begin
  if p_verdict is null or p_verdict not in ('paid', 'wrong_amount', 'wrong_merchant', 'unissued') or p_ref is null or p_amount is null then
    raise exception 'invalid_result' using errcode = 'P0001'; end if;
  select * into o from public.orders where order_no = p_order_no for update;
  select * into a from public.order_payments where order_id = o.id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if a.got_ref = p_ref and a.got_amount = p_amount and a.got_verdict = p_verdict or a.conflict = v_got then return 'seen'; end if;
  if a.ref is null then
    begin update public.order_payments set ref = p_ref where order_id = o.id;
    exception when unique_violation then select order_no into v_other from public.order_payments where ref = p_ref; end;
  end if;
  v := case
    when a.got_amount is not null then 'conflict'             -- ไม่ทับผลแรก
    when v_other is not null then 'ref_used'                  -- เลขนี้เป็นของออเดอร์อื่น
    when a.ref <> p_ref then 'ref'
    when p_verdict = 'wrong_merchant' then 'merchant'
    when p_verdict = 'wrong_amount' or p_amount <> a.amount then 'amount'
    when p_verdict = 'unissued' and a.state <> 'paid' then 'unissued'
    when a.amount <> o.total then 'total'
    when a.state = 'paid' and o.payment_status = 'refunded' then null   -- ร้านพบเงินก้อนนี้และคืนไปแล้ว
    when o.status = 'cancelled' or o.payment_status = 'refunded' then 'cancelled' end;
  if v = 'conflict' then
    update public.order_payments set state = 'review', reason = v, conflict = v_got, decided_at = now() where order_id = o.id;
  else
    update public.order_payments set got_ref = p_ref, got_amount = p_amount, got_verdict = p_verdict where order_id = o.id;
    if v is null and a.state = 'paid' then return 'seen'; end if;   -- ร้านกดพบเงินไว้แล้วและตรงกัน
    if v is null then perform public.pay_mark_paid(o.id, 'payso'); return 'paid'; end if;
    update public.order_payments set state = 'review', reason = v, decided_at = now() where order_id = o.id;
  end if;
  -- payment_status 'paid' = มีเงินเข้าแล้วยังไม่คืน (ด่านแพ็กดูใบจ่าย ไม่ใช่ช่องนี้) · ยกเลิกหลังจากนี้ คำขอคืนเงินเปิดเองด้วยขั้นตอนเดิม
  -- ยกเลิกไปก่อนแล้ว = เปิดคำขอคืนเงินตรงนี้ ออเดอร์ไม่ฟื้น
  update public.orders set payment_status = 'paid' where id = o.id;
  if o.status = 'cancelled' and o.refund_status is distinct from 'approved' then
    update public.orders set refund_status = 'requested', refund_reason = 'cancelled', refund_requested_at = now(), refund_updated_at = now() where id = o.id;
  end if;
  perform public.emit_event(o.id, 'payment.review', jsonb_build_object('ref', p_ref, 'amount', p_amount, 'expected', a.amount, 'reason', v, 'other_no', v_other), 'payso');
  return 'review';
end $$;

-- 5) ลูกค้ากด "จ่ายแล้ว"
create function public.pay_said(p_order_no text, p_token uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) and public_token = p_token for update;
  update public.order_payments set said_paid_at = now()
   where order_id = o.id and state = 'open' and sent_at is not null and said_paid_at is null;
end $$;
-- ของเดิม + ออเดอร์บัตรของเว็บ: ลูกค้ายกเลิกเองได้เฉพาะตอนยังไม่เคยได้ลิงก์ (เงินอาจเข้าแล้วโดยระบบยังไม่เห็น) · ใช้ทั้งตอนแสดงปุ่มและตอนยกเลิกจริง
create or replace function public.can_customer_cancel(o public.orders)
returns boolean language sql stable set search_path = ''
as $$ select o.status in ('new', 'confirmed') and not (o.channel = 'web' and o.payment_method = 'card' and (o.payment_status = 'paid'
  or exists (select 1 from public.order_payments p where p.order_id = o.id and (p.sent_at is not null or p.state in ('paid', 'review'))))) $$;

-- 6) งานกวาด: 1 ครั้งที่เรียก = 1 ออเดอร์ = 1 transaction · ล็อก orders ก่อนใบจ่ายเสมอ (ลำดับเดียวกับ pay_apply) · worker เรียกซ้ำจนได้ false ไม่เกิน 20 ครั้งต่อนาที
--    ก) เคยได้ลิงก์ ไม่พบเงิน แจ้งใบละครั้ง: กด "จ่ายแล้ว" = แจ้งร้านรอบถัดไป (รอ 30 วินาทีให้คำถามที่ค้างอยู่ตอบก่อน) · ไม่ได้กด = แจ้งเมื่อครบ 49 ชม. · ไม่ยกเลิกเอง
--    ข) ไม่เคยได้ลิงก์ ไม่จ่ายใน 49 ชม. = ยกเลิกและคืนสต็อกด้วยขั้นตอนเดิม
--       มีใบจ่ายแล้ว ต้องมีคำตอบ "ไม่มีเงิน" ที่เริ่มถามหลังครบ 49 ชม. (ลิงก์ออกได้ถึง 25 ชม. จึงหมดอายุไปแล้วแน่นอน)
create function public.pay_sweep() returns boolean
language plpgsql security definer set search_path = '' as $$
declare o public.orders; a public.order_payments;
begin
  select x.* into o from public.orders x
   where x.channel = 'web' and x.payment_method = 'card' and (
     (x.payment_status = 'unpaid' and x.status in ('new', 'confirmed') and exists (select 1 from public.order_payments p where p.order_id = x.id
       and p.state = 'open' and p.sent_at is not null and p.slow_sent_at is null and (p.said_paid_at < now() - interval '30 seconds' or x.created_at < now() - interval '49 hours')))
     or (x.payment_status = 'unpaid' and x.status in ('new', 'confirmed') and x.created_at < now() - interval '49 hours'
         and not exists (select 1 from public.order_payments p where p.order_id = x.id
           and (p.sent_at is not null or p.state in ('paid', 'review') or p.none_at is null or p.none_at < x.created_at + interval '49 hours'))))
   order by x.id limit 1 for update of x skip locked;
  if not found then return false; end if;
  -- อ่านใบจ่ายใหม่หลังล็อกออเดอร์แล้ว: เงินอาจเพิ่งเข้า
  select * into a from public.order_payments where order_id = o.id for update;
  if o.payment_status = 'unpaid' and o.status in ('new', 'confirmed') and a.state = 'open' and a.sent_at is not null and a.slow_sent_at is null
     and (a.said_paid_at < now() - interval '30 seconds' or o.created_at < now() - interval '49 hours') then
    update public.order_payments set slow_sent_at = now() where order_id = o.id;
    perform public.emit_event(o.id, 'payment.slow', jsonb_build_object('ref', a.ref, 'amount', a.amount, 'said', a.said_paid_at is not null), 'system');
  end if;
  if o.payment_status = 'unpaid' and o.status in ('new', 'confirmed') and o.created_at < now() - interval '49 hours'
     and (a.order_id is null or (a.sent_at is null and a.state not in ('paid', 'review') and a.none_at >= o.created_at + interval '49 hours')) then
    update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = 'ไม่ได้ชำระเงินภายใน 48 ชม.' where id = o.id;
    perform public.release_stock(o.id, 'system');
    perform public.emit_event(o.id, 'order.status_changed', jsonb_build_object('to', 'cancelled', 'auto', true), 'system');
    perform public.emit_event(o.id, 'order.cancelled', jsonb_build_object('order_no', o.order_no, 'by', 'system',
      'reason', 'ไม่ได้ชำระเงินภายใน 48 ชม.', 'refund', false), 'system');
  end if;
  return true;
end $$;

-- ยอดที่ต้องคืนจริง: เฉพาะยอดที่ Payso ยืนยันเอง · null = ไม่รู้ (ร้านกดพบเงิน ผลขัดกัน หรือเลขเป็นของออเดอร์อื่น) ให้คนเช็กใน Payso ก่อนคืน ห้ามใช้ยอดออเดอร์แทน
create function public.pay_received(a public.order_payments) returns numeric
language sql immutable set search_path = '' as $$ select case when a.reason in ('conflict', 'ref_used') then null else a.got_amount end $$;

-- 7) สถานะการจ่ายให้การ์ดในแชทและหน้า /orders/
create function public.pay_view(p_order_no text, p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.orders; a public.order_payments;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) and public_token = p_token;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into a from public.order_payments where order_id = o.id;
  return jsonb_build_object('order_no', o.order_no, 'total', o.total, 'until', a.expires_at, 'sent', a.sent_at is not null, 'received', public.pay_received(a),
    'state', case when o.status = 'cancelled' then 'cancelled'
      when a.state = 'review' then case when o.status in ('shipped', 'delivered') then 'locked' else 'review' end   -- ส่งของแล้ว: เรื่องของร้าน ลูกค้าเห็นสถานะส่งของตามปกติ
      when o.payment_status = 'paid' then 'paid'
      when o.channel <> 'web' or o.payment_method <> 'card' or o.status not in ('new', 'confirmed') or o.payment_status <> 'unpaid' then 'locked'
      when a.state = 'open' and a.said_paid_at is not null then 'checking'
      -- เคยได้ลิงก์ = อาจจ่ายไปแล้ว: ให้จ่ายหรือสั่งใหม่ได้เมื่อคำถามล่าสุดตอบได้ว่าไม่มีเงินเท่านั้น
      when a.sent_at is not null and not coalesce(a.none_at >= a.last_check_at, false) then 'unknown'
      when (a.order_id is null and o.created_at >= now() - interval '24 hours')
        or (a.state in ('creating', 'open') and a.expires_at > now() and a.amount = o.total) then case when a.sent_at is null then 'ready' else 'waiting' end
      else 'again' end);
end $$;
-- สถานะเงินล่าสุด ให้ order-worker อ่านก่อนส่งข้อความทุกครั้ง (เหตุการณ์ในคิวอาจเก่าแล้ว)
create function public.pay_now(p_order_no text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', o.status, 'payment_status', o.payment_status, 'refund_status', o.refund_status, 'state', a.state, 'reason', a.reason, 'received', public.pay_received(a))
    from public.orders o left join public.order_payments a on a.order_id = o.id where o.order_no = p_order_no $$;

-- 8) แอดมิน: ดูใบจ่าย · กด "พบเงินครบ"
create function public.admin_payment(p_order_no text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select to_jsonb(p) || jsonb_build_object('received', public.pay_received(p)) from public.order_payments p where p.order_no = upper(btrim(p_order_no)));
end $$;
--    ร้านพบเงินครบในหน้า Payso (ค้นด้วยเลขอ้างอิงที่ระบบออกให้) · p_amount = ยอดที่จอร้านแสดงตอนกด ต้องยังเท่ายอดออเดอร์และยอดลิงก์
create function public.admin_pay_found(p_order_no text, p_amount numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_actor text := public.require_admin(); o public.orders; a public.order_payments;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into a from public.order_payments where order_id = o.id for update;
  if a.state = 'review' then raise exception 'pay_review' using errcode = 'P0001'; end if;
  if a.state = 'paid' then raise exception 'pay_confirmed' using errcode = 'P0001'; end if;
  if a.sent_at is null then raise exception 'pay_no_link' using errcode = 'P0001'; end if;
  if o.status not in ('new', 'confirmed') or o.payment_status <> 'unpaid' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if p_amount is distinct from o.total or p_amount is distinct from a.amount then raise exception 'pay_amount_changed' using errcode = 'P0001'; end if;
  update public.order_payments set shop_by = v_actor where order_id = o.id;
  perform public.pay_mark_paid(o.id, v_actor);
  return public.admin_order_view(o.id);
end $$;

-- ของเดิม + ออเดอร์บัตรของเว็บ เปลี่ยนสถานะเงินทางนี้ไม่ได้เลย: จ่ายแล้ว = admin_pay_found · คืนเงิน = ยกเลิกออเดอร์แล้วปิดคำขอคืนเงิน (admin_set_refund)
create or replace function public.admin_set_payment(p_order_no text, p_payment_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_actor text := public.require_admin(); o public.orders;
begin
  if p_payment_status is null or p_payment_status not in ('unpaid', 'paid', 'refunded', 'failed') then raise exception 'invalid_payment_status' using errcode = 'P0001'; end if;
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.channel = 'web' and o.payment_method = 'card' then raise exception 'pay_use_found' using errcode = 'P0001'; end if;
  update public.orders set payment_status = p_payment_status where id = o.id;
  perform public.emit_event(o.id, 'payment.updated', jsonb_build_object('payment_status', p_payment_status), v_actor);
  return public.admin_order_view(o.id);
end $$;

-- ของเดิม + ออเดอร์บัตรของเว็บที่เคยส่งลิงก์หรือมีเงินเข้าแล้ว ห้ามแก้ยอด (คัดจาก 20261219150000_back_office.sql เพิ่มบรรทัด amount_locked)
create or replace function public.admin_set_amounts(p_order_no text, p_shipping_fee numeric, p_discount numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor text := public.require_admin(); o public.orders;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status not in ('new', 'confirmed', 'packing') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if o.channel = 'web' and o.payment_method = 'card' and (o.payment_status = 'paid'
     or exists (select 1 from public.order_payments p where p.order_id = o.id and (p.sent_at is not null or p.state in ('paid', 'review')))) then raise exception 'amount_locked' using errcode = 'P0001'; end if;
  if p_shipping_fee < 0 or p_discount < 0 or o.subtotal + p_shipping_fee + o.cod_fee - p_discount <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  update public.orders set shipping_fee = p_shipping_fee, discount = p_discount,
         total = subtotal + p_shipping_fee + cod_fee - p_discount
   where id = o.id;
  perform public.emit_event(o.id, 'order.amounts_changed', jsonb_build_object('shipping_fee', p_shipping_fee, 'discount', p_discount), v_actor);
  return public.admin_order_view(o.id);
end $$;

-- ของเดิม + pay_state, pay_reason: รายการออเดอร์ไม่บอกว่า "ชำระแล้ว" เมื่อเงินไม่ตรง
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
               o.total, o.tracking_no, o.carrier, o.created_at, o.refund_status, o.cancelled_by, p.state as pay_state, p.reason as pay_reason,
               (select sum(qty) from public.order_items where order_id = o.id) as sets
        from public.orders o left join public.order_payments p on p.order_id = o.id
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

-- 9) ออเดอร์บัตรของเว็บแพ็กหรือส่งได้ทางเดียว: ใบจ่ายเป็น 'paid' ยังไม่คืนเงิน และยอดออเดอร์ = ยอดลิงก์ · review แพ็กไม่ได้เสมอ
create function public.orders_pay_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.order_payments;
begin
  select * into a from public.order_payments where order_id = new.id;
  if a.state = 'review' then raise exception 'pay_review' using errcode = 'P0001'; end if;
  if new.payment_status <> 'paid' or a.state is distinct from 'paid' then raise exception 'pay_unpaid' using errcode = 'P0001'; end if;
  if a.amount <> new.total then raise exception 'pay_amount' using errcode = 'P0001'; end if;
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

revoke execute on function public.pay_begin(text, uuid), public.pay_opened(text, text), public.pay_failed(text), public.pay_claim(text), public.pay_none(text, timestamptz),
  public.pay_apply(text, text, numeric, text), public.pay_said(text, uuid), public.pay_sweep(), public.pay_view(text, uuid),
  public.pay_now(text), public.admin_payment(text), public.admin_pay_found(text, numeric), public.orders_pay_guard(), public.orders_pay_limit(), public.pay_limit(), public.pay_received(public.order_payments) from public, anon, authenticated;
revoke execute on function public.pay_mark_paid(bigint, text) from public, anon, authenticated, service_role;   -- เรียกจากฟังก์ชันข้างบนเท่านั้น
grant execute on function public.pay_begin(text, uuid), public.pay_opened(text, text), public.pay_failed(text), public.pay_claim(text), public.pay_none(text, timestamptz),
  public.pay_apply(text, text, numeric, text), public.pay_said(text, uuid), public.pay_sweep(), public.pay_view(text, uuid), public.pay_now(text), public.pay_limit() to service_role;
grant execute on function public.admin_payment(text), public.admin_pay_found(text, numeric) to authenticated, service_role;
