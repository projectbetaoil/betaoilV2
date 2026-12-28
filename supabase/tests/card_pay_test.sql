\set ON_ERROR_STOP 1
-- จ่ายบัตรในเว็บ (20261228120000_card_pay.sql): ใบเดียวต่อออเดอร์ · จุดตัดสินเงินจุดเดียว · ด่านแพ็ก · ยกเลิกใบที่ไม่จ่ายและคืนสต็อกครั้งเดียว
reset role; reset request.jwt.sub;
begin;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
-- ตัวช่วยเป็น plpgsql: อ่านข้อมูลล่าสุดทุกครั้งที่เรียก แม้อยู่ใน select เดียวกัน
-- รหัส error ของคำสั่ง (null = สำเร็จ)
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return null; exception when sqlstate 'P0001' or unique_violation then return sqlerrm; end $$;
-- ออเดอร์สมมติ: เบอร์ไม่ซ้ำกันเว้นแต่ระบุ
create or replace function pg_temp.mk(p_no text, p_method text default 'card', p_channel text default 'web', p_phone text default null, p_age interval default '0') returns void language plpgsql as $$
declare v_id bigint; v_phone text := coalesce(p_phone, '09' || lpad((abs(hashtext(p_no)) % 100000000)::text, 8, '0'));
begin
  insert into public.orders (order_no, public_token, channel, payment_method, customer_name, phone, address_line, subdistrict, district, province, postcode, subtotal, total, pdpa_consent_at, pdpa_version, created_at)
  values (p_no, md5(p_no)::uuid, p_channel, p_method, 'ก', v_phone, 'ก', 'ก', 'ข', 'ค', '10510', 1790, 1790, now(), 't', now() - p_age) returning id into v_id;
  insert into public.order_items (order_id, package_id, sku, label, box_count, unit_price, qty, line_total)
  select v_id, pk.id, 'beta-oil:4', 'x', 4, 1790, 1, 1790 from public.product_packages pk join public.products p on p.id = pk.product_id where p.slug = 'beta-oil' and pk.box_count = 4;
  perform public.reserve_stock(v_id);
end $$;
create or replace function pg_temp.o(p_no text) returns public.orders language plpgsql as $$ declare r public.orders; begin select * into r from public.orders where order_no = p_no; return r; end $$;
create or replace function pg_temp.p(p_no text) returns public.order_payments language plpgsql as $$ declare r public.order_payments; begin select * into r from public.order_payments where order_no = p_no; return r; end $$;
create or replace function pg_temp.view(p_no text) returns text language plpgsql as $$ declare r text; begin select public.pay_view(p_no, md5(p_no)::uuid) ->> 'state' into r; return r; end $$;
create or replace function pg_temp.beg(p_no text) returns text language plpgsql as $$ declare r text; begin select public.pay_begin(p_no, md5(p_no)::uuid) ->> 'state' into r; return r; end $$;
-- เปิดลิงก์แล้ว รอเงิน
create or replace function pg_temp.opened(p_no text, p_ref text, p_phone text default null) returns void language plpgsql as $$
begin perform pg_temp.mk(p_no, p_phone => p_phone); perform pg_temp.beg(p_no); perform public.pay_opened(p_no, p_ref); end $$;
create or replace function pg_temp.events(p_no text, p_type text) returns bigint language plpgsql as $$ declare r bigint; begin select count(*) into r from public.order_events e where e.order_id = (pg_temp.o(p_no)).id and e.type = p_type; return r; end $$;
create or replace function pg_temp.boxes() returns integer language plpgsql as $$ declare r integer; begin select i.on_hand into r from public.inventory i join public.products p on p.id = i.product_id where p.slug = 'beta-oil'; return r; end $$;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000ca4d', 'card-admin@example.com');
insert into public.admins (user_id) values ('00000000-0000-4000-8000-00000000ca4d');
select set_config('request.jwt.sub', '00000000-0000-4000-8000-00000000ca4d', true);
insert into public.inventory (product_id, on_hand) select id, 1000 from public.products where slug = 'beta-oil' on conflict (product_id) do update set on_hand = 1000;

-- สวิตช์ปิด
select pg_temp.ok((select not card_enabled from public.shop_settings where id), 'card: switched off by default');
select pg_temp.mk('BO-CCCCA2');
select pg_temp.ok(pg_temp.beg('BO-CCCCA2') = 'off' and (pg_temp.p('BO-CCCCA2')).order_id is null, 'card: off = no payment row');
update public.shop_settings set card_enabled = true where id;

-- ใบเดียวต่อออเดอร์
select pg_temp.ok(pg_temp.err($$select public.pay_begin('BO-CCCCA2', gen_random_uuid())$$) = 'not_found', 'card: wrong token refused');
select pg_temp.ok(pg_temp.view('BO-CCCCA2') = 'ready' and pg_temp.beg('BO-CCCCA2') = 'ok' and pg_temp.beg('BO-CCCCA2') = 'ok' and pg_temp.view('BO-CCCCA2') = 'waiting', 'card: begin twice = same row');
select pg_temp.ok(public.pay_opened('BO-CCCCA2', '100000000001') and public.pay_opened('BO-CCCCA2', '100000000001') and not public.pay_opened('BO-CCCCA2', '100000000002'), 'card: one ref for life');
select pg_temp.mk('BO-CCCCA3'); select pg_temp.beg('BO-CCCCA3'); select public.pay_failed('BO-CCCCA3');
select pg_temp.ok(not public.pay_opened('BO-CCCCA3', '100000000003') and pg_temp.beg('BO-CCCCA3') = 'again' and pg_temp.view('BO-CCCCA3') = 'again', 'card: a failed link never opens, order again');
select pg_temp.mk('BO-CCCCA4', p_age => '25 hours');
select pg_temp.ok(pg_temp.beg('BO-CCCCA4') = 'again' and pg_temp.view('BO-CCCCA4') = 'again', 'card: first payment only within 24 hours');
select pg_temp.mk('BO-CCCCA5', 'cod'); select pg_temp.mk('BO-CCCCA6', 'card', 'line');
select pg_temp.ok(pg_temp.beg('BO-CCCCA5') = 'locked' and pg_temp.beg('BO-CCCCA6') = 'locked' and pg_temp.view('BO-CCCCA6') = 'locked', 'card: other orders cannot start one');

-- ถาม gateway: ห่าง 5 วินาที
select pg_temp.ok(public.pay_claim('BO-CCCCA2') = '["BO-CCCCA2"]' and public.pay_claim('BO-CCCCA2') = '[]', 'claim: not twice within 5 seconds');
update public.order_payments set next_check_at = now() - interval '1 second', last_check_at = null;
select pg_temp.ok(public.pay_claim() @> '["BO-CCCCA2", "BO-CCCCA3"]' and public.pay_claim() = '[]', 'claim: due rows (failed ones too), once');

-- เงินเข้า
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'confirmed')$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'packing')$$) = 'pay_unpaid', 'guard: unpaid card order cannot be packed');
select pg_temp.ok(public.pay_apply('BO-CCCCA2', '100000000001', 1790, 'paid') = 'paid' and public.pay_apply('BO-CCCCA2', '100000000001', 1790, 'paid') = 'seen' and pg_temp.events('BO-CCCCA2', 'payment.paid') = 1, 'apply: paid once, repeat changes nothing');
select pg_temp.ok(pg_temp.err($$select public.pay_apply('BO-CCCCA2', '100000000001', 1, 'wrong_amount')$$) = 'pay_conflict', 'apply: a different result never overwrites');
select pg_temp.ok(pg_temp.view('BO-CCCCA2') = 'paid' and pg_temp.beg('BO-CCCCA2') = 'paid', 'apply: customer sees paid');
select pg_temp.ok(pg_temp.err($$select public.admin_set_amounts('BO-CCCCA2', 50, 0)$$) = 'amount_locked', 'amounts: locked once paid');
update public.orders set total = 1840 where order_no = 'BO-CCCCA2';
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'packing')$$) = 'pay_amount', 'guard: total edited in the table cannot be packed');
update public.orders set total = 1790 where order_no = 'BO-CCCCA2';
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'packing')$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'shipped', 'TH1')$$) is null, 'guard: paid in full can be packed and shipped');

-- ให้คนดู
select pg_temp.opened('BO-CCCCB2', '100000000011'); select pg_temp.opened('BO-CCCCB3', '100000000012'); select pg_temp.opened('BO-CCCCB4', '100000000013');
select pg_temp.opened('BO-CCCCB5', '100000000014'); select pg_temp.opened('BO-CCCCB6', '100000000015', '0811111111'); select pg_temp.opened('BO-CCCCB7', '100000000016');
select pg_temp.ok(public.pay_apply('BO-CCCCB2', '100000000011', 1789.99, 'paid') = 'review' and (pg_temp.p('BO-CCCCB2')).reason = 'amount' and (pg_temp.o('BO-CCCCB2')).payment_status = 'unpaid', 'review: one satang short');
select pg_temp.ok(public.pay_apply('BO-CCCCB3', '100000000099', 1790, 'paid') = 'review' and (pg_temp.p('BO-CCCCB3')).reason = 'ref', 'review: another ref');
select pg_temp.ok(public.pay_apply('BO-CCCCB4', '100000000013', 1790, 'wrong_merchant') = 'review' and (pg_temp.p('BO-CCCCB4')).reason = 'merchant', 'review: another merchant');
select public.admin_set_amounts('BO-CCCCB5', 50, 0);
select pg_temp.ok(pg_temp.view('BO-CCCCB5') = 'again' and public.pay_apply('BO-CCCCB5', '100000000014', 1790, 'paid') = 'review' and (pg_temp.p('BO-CCCCB5')).reason = 'total', 'review: shop changed the total after the link');
select pg_temp.mk('BO-CCCCC2', 'cod', p_phone => '0811111111');
select pg_temp.ok(public.pay_apply('BO-CCCCB6', '100000000015', 1790, 'paid') = 'review' and (pg_temp.p('BO-CCCCB6')).reason = 'newer_order', 'review: the same phone ordered again by COD');
select pg_temp.ok((select payload ->> 'other_no' = 'BO-CCCCC2' and payload ->> 'other_method' = 'cod' from public.order_events where order_id = (pg_temp.o('BO-CCCCB6')).id and type = 'payment.review'), 'review: the alert names the newer order');
select public.pay_failed('BO-CCCCA3');
select pg_temp.ok(public.pay_apply('BO-CCCCA3', '100000000003', 1790, 'unissued') = 'review' and (pg_temp.p('BO-CCCCA3')).reason = 'unissued' and (pg_temp.p('BO-CCCCA3')).ref = '100000000003', 'review: money on a link never handed out');
select pg_temp.ok(pg_temp.view('BO-CCCCB6') = 'review' and pg_temp.err($$select public.admin_set_status('BO-CCCCB6', 'confirmed')$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCB6', 'packing')$$) = 'pay_review', 'review: cannot be packed');
select pg_temp.ok(pg_temp.err($$select public.admin_set_payment('BO-CCCCB6', 'paid', '200000000001')$$) = 'pay_review', 'review: cannot be marked paid by hand');

-- ยกเลิกแล้วเงินเข้า
select public.customer_cancel_order('BO-CCCCB7', md5('BO-CCCCB7')::uuid, 'changed_mind');
select pg_temp.ok(public.pay_apply('BO-CCCCB7', '100000000016', 1790, 'paid') = 'review' and (pg_temp.o('BO-CCCCB7')).status = 'cancelled', 'review: paid after cancelling stays cancelled');
select pg_temp.ok((public.order_public_view((pg_temp.o('BO-CCCCB7')).id) ->> 'can_refund')::boolean, 'review: the customer can ask for the refund');

-- ปิดเรื่อง
select pg_temp.ok(pg_temp.err($$select public.admin_pay_resolve('BO-CCCCB2', 'accept')$$) = 'invalid_amount' and pg_temp.err($$select public.admin_pay_resolve('BO-CCCCB3', 'accept')$$) = 'invalid_transition', 'resolve: accept needs the exact amount and the right ref');
select pg_temp.ok(pg_temp.err($$select public.admin_pay_resolve('BO-CCCCB6', 'refund')$$) = 'cancel_first', 'resolve: refund needs the order cancelled first');
select public.admin_pay_resolve('BO-CCCCB6', 'accept');
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCB6', 'packing')$$) is null and pg_temp.err($$select public.admin_pay_resolve('BO-CCCCB6', 'refund')$$) = 'not_found', 'resolve: accepted once, then packed');
select public.admin_pay_resolve('BO-CCCCB7', 'refund');
select pg_temp.ok((pg_temp.o('BO-CCCCB7')).payment_status = 'refunded', 'resolve: refunded');

-- บันทึกจ่ายด้วยมือ
select pg_temp.opened('BO-CCCCD2', '100000000021'); select pg_temp.opened('BO-CCCCD3', '100000000022'); select pg_temp.mk('BO-CCCCD4');
select pg_temp.ok(pg_temp.err($$select public.admin_set_payment('BO-CCCCD2', 'paid')$$) = 'payso_ref_required' and pg_temp.err($$select public.admin_set_payment('BO-CCCCD2', 'paid', '12345')$$) = 'payso_ref_required', 'manual: needs the 12-digit ref');
select pg_temp.ok(pg_temp.err($$select public.admin_set_payment('BO-CCCCD2', 'paid', '100000000022')$$) = 'payso_ref_used', 'manual: another order''s ref refused');
select pg_temp.ok(pg_temp.err($$select public.admin_set_payment('BO-CCCCD2', 'paid', '100000000021')$$) is null and pg_temp.err($$select public.admin_set_payment('BO-CCCCD4', 'paid', '100000000021')$$) = 'payso_ref_used', 'manual: one ref, one order');
select pg_temp.ok(public.pay_apply('BO-CCCCD2', '100000000021', 1790, 'paid') = 'paid' and pg_temp.events('BO-CCCCD2', 'payment.paid') = 0, 'manual: gateway agrees later, no second alert');
select public.admin_set_payment('BO-CCCCD3', 'paid', '200000000003');
select pg_temp.ok(public.pay_apply('BO-CCCCD3', '100000000022', 1790, 'paid') = 'review' and (pg_temp.p('BO-CCCCD3')).reason = 'manual_ref', 'manual: a different ref found later = review');

-- ออเดอร์แบบอื่นเหมือนเดิม
select pg_temp.ok(pg_temp.err($$select public.admin_set_payment('BO-CCCCA6', 'paid')$$) is null and (pg_temp.o('BO-CCCCA6')).payso_manual_ref is null and pg_temp.err($$select public.admin_set_amounts('BO-CCCCA6', 50, 0)$$) is null, 'others: paid without a ref, amounts still editable');
select public.admin_set_status('BO-CCCCA5', 'confirmed'); select public.admin_set_status('BO-CCCCA6', 'confirmed');
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCA5', 'packing')$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCA6', 'packing')$$) is null, 'others: unpaid COD and LINE card orders pack as before');

-- งานกวาด
do $$ begin while public.pay_sweep() loop null; end loop; end $$;
select pg_temp.opened('BO-CCCCE2', '100000000031'); select pg_temp.mk('BO-CCCCE3', p_age => '50 hours'); select pg_temp.mk('BO-CCCCE4', 'cod', p_age => '50 hours'); select pg_temp.mk('BO-CCCCE5', p_age => '48 hours');
select public.pay_said('BO-CCCCE2', md5('BO-CCCCE2')::uuid);
update public.order_payments set said_paid_at = now() - interval '11 minutes' where order_no = 'BO-CCCCE2';
create temp table stock as select pg_temp.boxes() as n;
do $$ begin while public.pay_sweep() loop null; end loop; end $$;
select pg_temp.ok(pg_temp.events('BO-CCCCE2', 'payment.slow') = 1 and (pg_temp.o('BO-CCCCE2')).status = 'new', 'sweep: slow payment alerts once');
select pg_temp.ok((pg_temp.o('BO-CCCCE3')).status = 'cancelled' and pg_temp.events('BO-CCCCE3', 'order.cancelled') = 1 and pg_temp.boxes() = (select n + 4 from stock), 'sweep: unpaid after 49 hours cancelled, stock back');
select pg_temp.ok((pg_temp.o('BO-CCCCE4')).status = 'new' and (pg_temp.o('BO-CCCCE5')).status = 'new', 'sweep: COD and younger orders untouched');
select pg_temp.ok(not public.pay_sweep() and pg_temp.boxes() = (select n + 4 from stock), 'sweep: again changes nothing');

-- สิทธิ์
select pg_temp.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated']) r
  where n.nspname = 'public' and (p.proname like 'pay\_%' or p.proname = 'orders_pay_guard') and has_function_privilege(r, p.oid, 'execute')), 'rights: browsers cannot call pay_*');
select pg_temp.ok(not has_function_privilege('anon', 'public.admin_set_payment(text, text, text)', 'execute') and not has_function_privilege('anon', 'public.admin_pay_resolve(text, text)', 'execute') and not has_table_privilege('authenticated', 'public.order_payments', 'select') and not has_table_privilege('service_role', 'public.order_payments', 'update'), 'rights: payment rows change only through the functions');
select set_config('request.jwt.sub', '', true);
do $$ begin perform public.admin_payment('BO-CCCCA2'); raise exception 'FAIL: not an admin'; exception when insufficient_privilege then raise notice 'ok: rights: admin functions check the admin'; end $$;
rollback;
