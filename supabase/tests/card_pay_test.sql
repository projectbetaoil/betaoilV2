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
create or replace function pg_temp.sent(p_no text, p_ref text) returns boolean language plpgsql as $$ begin return (public.pay_opened(p_no, p_ref) ->> 'send')::boolean; end $$;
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
select pg_temp.ok(pg_temp.view('BO-CCCCA2') = 'ready' and pg_temp.beg('BO-CCCCA2') = 'ok' and pg_temp.beg('BO-CCCCA2') = 'ok' and pg_temp.view('BO-CCCCA2') = 'ready', 'card: begin twice = same row, still payable before a link is sent');
select pg_temp.ok(pg_temp.sent('BO-CCCCA2', '100000000001') and not pg_temp.sent('BO-CCCCA2', '100000000001'), 'card: link sent once, not sent again before a check says no money');
savepoint a2;
select public.pay_claim('BO-CCCCA2'); select public.pay_none('BO-CCCCA2', now());
select pg_temp.ok(pg_temp.sent('BO-CCCCA2', '100000000001') and not pg_temp.sent('BO-CCCCA2', '100000000002'), 'card: one ref for life');
rollback to a2;
select pg_temp.mk('BO-CCCCA3'); select pg_temp.beg('BO-CCCCA3'); select public.pay_failed('BO-CCCCA3');
select pg_temp.ok(not pg_temp.sent('BO-CCCCA3', '100000000003') and pg_temp.beg('BO-CCCCA3') = 'again' and pg_temp.view('BO-CCCCA3') = 'again', 'card: a failed link never opens, order again');
select pg_temp.mk('BO-CCCCA4', p_age => '25 hours');
select pg_temp.ok(pg_temp.beg('BO-CCCCA4') = 'again' and pg_temp.view('BO-CCCCA4') = 'again', 'card: first payment only within 24 hours');
select pg_temp.mk('BO-CCCCA5', 'cod'); select pg_temp.mk('BO-CCCCA6', 'card', 'line');
select pg_temp.ok(pg_temp.beg('BO-CCCCA5') = 'locked' and pg_temp.beg('BO-CCCCA6') = 'locked' and pg_temp.view('BO-CCCCA6') = 'locked', 'card: other orders cannot start one');

-- ถาม gateway: ห่าง 5 วินาที
select pg_temp.ok(pg_temp.view('BO-CCCCA2') = 'unknown', 'view: had a link and never asked = not known');
select pg_temp.ok(public.pay_claim('BO-CCCCA2') ->> 'no' = 'BO-CCCCA2' and public.pay_claim('BO-CCCCA2') is null, 'claim: not twice within 5 seconds');
select public.pay_none('BO-CCCCA2', now());
select pg_temp.ok(pg_temp.view('BO-CCCCA2') = 'waiting', 'view: asked and no money = can pay');
update public.order_payments set last_check_at = now() + interval '1 second' where order_no = 'BO-CCCCA2';
select pg_temp.ok(pg_temp.view('BO-CCCCA2') = 'unknown', 'view: a newer ask without an answer = not known');
update public.order_payments set next_check_at = now() - interval '1 second', last_check_at = null;
select pg_temp.ok((select array_agg(public.pay_claim() ->> 'no') from generate_series(1, 3)) @> array['BO-CCCCA2', 'BO-CCCCA3'] and public.pay_claim() is null, 'claim: due rows one at a time (failed ones too), once');

-- เงินเข้า
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'confirmed')$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'packing')$$) = 'pay_unpaid', 'guard: unpaid card order cannot be packed');
select pg_temp.ok(public.pay_apply('BO-CCCCA2', '100000000001', 1790, 'paid') = 'paid' and public.pay_apply('BO-CCCCA2', '100000000001', 1790, 'paid') = 'seen' and pg_temp.events('BO-CCCCA2', 'payment.paid') = 1, 'apply: paid once, repeat changes nothing');
select pg_temp.opened('BO-CCCCA7', '100000000007'); select public.pay_apply('BO-CCCCA7', '100000000007', 1790, 'paid');
select pg_temp.ok(public.pay_apply('BO-CCCCA7', '100000000007', 1790, 'wrong_merchant') = 'review' and public.pay_apply('BO-CCCCA7', '100000000007', 1790, 'wrong_merchant') = 'seen' and public.pay_apply('BO-CCCCA7', '100000000007', 1790, 'paid') = 'seen', 'conflict: a different result goes to a person, once');
select pg_temp.ok((pg_temp.p('BO-CCCCA7')).got_verdict = 'paid' and (pg_temp.p('BO-CCCCA7')).conflict ->> 'verdict' = 'wrong_merchant' and pg_temp.events('BO-CCCCA7', 'payment.review') = 1, 'conflict: the first result is kept, one alert');
select pg_temp.ok(pg_temp.view('BO-CCCCA2') = 'paid' and pg_temp.beg('BO-CCCCA2') = 'paid', 'apply: customer sees paid');
select pg_temp.ok(pg_temp.err($$select public.admin_set_amounts('BO-CCCCA2', 50, 0)$$) = 'amount_locked', 'amounts: locked once paid');
update public.orders set total = 1840 where order_no = 'BO-CCCCA2';
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'packing')$$) = 'pay_amount', 'guard: total edited in the table cannot be packed');
update public.orders set total = 1790 where order_no = 'BO-CCCCA2';
select pg_temp.ok(pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'packing')$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCA2', 'shipped', 'TH1')$$) is null, 'guard: paid in full can be packed and shipped');

-- ให้คนดู
select pg_temp.opened('BO-CCCCB2', '100000000011'); select pg_temp.opened('BO-CCCCB3', '100000000012'); select pg_temp.opened('BO-CCCCB4', '100000000013');
select pg_temp.opened('BO-CCCCB5', '100000000014'); select pg_temp.opened('BO-CCCCB6', '100000000015', '0811111111'); select pg_temp.mk('BO-CCCCB7'); select pg_temp.beg('BO-CCCCB7');
select pg_temp.ok(public.pay_apply('BO-CCCCB2', '100000000011', 1789.99, 'paid') = 'review' and (pg_temp.p('BO-CCCCB2')).reason = 'amount' and (pg_temp.o('BO-CCCCB2')).payment_status = 'paid' and pg_temp.view('BO-CCCCB2') = 'review' and pg_temp.events('BO-CCCCB2', 'payment.paid') = 0, 'review: one satang short');
select pg_temp.ok(public.pay_apply('BO-CCCCB3', '100000000099', 1790, 'paid') = 'review' and (pg_temp.p('BO-CCCCB3')).reason = 'ref', 'review: another ref');
select pg_temp.ok(public.pay_apply('BO-CCCCB4', '100000000013', 1790, 'wrong_merchant') = 'review' and (pg_temp.p('BO-CCCCB4')).reason = 'merchant', 'review: another merchant');
select pg_temp.ok(pg_temp.err($$select public.admin_set_amounts('BO-CCCCB5', 50, 0)$$) = 'amount_locked', 'amounts: locked once a link was sent');
update public.orders set total = 1840 where order_no = 'BO-CCCCB5';
select pg_temp.ok(public.pay_apply('BO-CCCCB5', '100000000014', 1790, 'paid') = 'review' and (pg_temp.p('BO-CCCCB5')).reason = 'total', 'review: total edited in the table after the link');
select pg_temp.mk('BO-CCCCC2', 'cod', p_phone => '0811111111');
select pg_temp.ok(public.pay_apply('BO-CCCCB6', '100000000015', 1790, 'paid') = 'paid' and (pg_temp.p('BO-CCCCB6')).reason = 'newer_order', 'paid: the same phone ordered again by COD = paid with a warning');
select pg_temp.ok((select payload ->> 'other_no' = 'BO-CCCCC2' and payload ->> 'other_method' = 'cod' from public.order_events where order_id = (pg_temp.o('BO-CCCCB6')).id and type = 'payment.paid'), 'paid: the alert names the newer order');
select public.pay_failed('BO-CCCCA3');
select pg_temp.ok(public.pay_apply('BO-CCCCA3', '100000000003', 1790, 'unissued') = 'review' and (pg_temp.p('BO-CCCCA3')).reason = 'unissued' and (pg_temp.p('BO-CCCCA3')).got_ref = '100000000003', 'review: money on a link never handed out');
select pg_temp.ok(pg_temp.view('BO-CCCCB4') = 'review' and pg_temp.err($$select public.admin_set_status('BO-CCCCB4', 'confirmed')$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCB4', 'packing')$$) = 'pay_review', 'review: cannot be packed');
select pg_temp.ok(pg_temp.err($$select public.admin_pay_found('BO-CCCCB4', 1790)$$) = 'pay_review' and pg_temp.err($$select public.admin_pay_found('BO-CCCCB6', 1790)$$) = 'pay_confirmed', 'review: the shop cannot press over the gateway');

-- ยกเลิกแล้วเงินเข้า
select public.customer_cancel_order('BO-CCCCB7', md5('BO-CCCCB7')::uuid, 'changed_mind');
select pg_temp.ok(public.pay_apply('BO-CCCCB7', '100000000016', 1790, 'paid') = 'review' and (pg_temp.o('BO-CCCCB7')).status = 'cancelled', 'review: paid after cancelling stays cancelled');
select pg_temp.ok((pg_temp.o('BO-CCCCB7')).refund_status = 'requested' and (pg_temp.o('BO-CCCCB7')).payment_status = 'paid', 'review: paid after cancelling opens the refund');

-- ลูกค้ายกเลิกเอง
create temp table cstock as select pg_temp.boxes() as n;
select pg_temp.opened('BO-CCCCG2', '100000000051'); select pg_temp.opened('BO-CCCCG3', '100000000052'); select pg_temp.opened('BO-CCCCG4', '100000000053');
select public.pay_apply('BO-CCCCG2', '100000000051', 1790, 'paid'); select public.pay_said('BO-CCCCG3', md5('BO-CCCCG3')::uuid);
select pg_temp.ok((select bool_and(pg_temp.err(format($$select public.customer_cancel_order(%L, %L, 'changed_mind', null, 'x')$$, no, md5(no)::uuid)) = 'cannot_cancel') from unnest(array['BO-CCCCG2', 'BO-CCCCG3', 'BO-CCCCG4', 'BO-CCCCB2']) no) and pg_temp.boxes() = (select n - 12 from cstock), 'cancel: paid, said paid, link sent or under review = not by the customer, stock kept');
select pg_temp.ok(not (public.order_public_view((pg_temp.o('BO-CCCCG3')).id) ->> 'can_cancel')::boolean and (public.order_public_view((pg_temp.o('BO-CCCCA4')).id) ->> 'can_cancel')::boolean, 'cancel: the button follows the same rule');

-- ทางออกเดียวของ review: ยกเลิกแล้วคืนเงินด้วยคำขอคืนเงินเดิม
select pg_temp.ok((select bool_and(pg_temp.err(format($$select public.admin_set_payment('BO-CCCCB2', %L)$$, st)) = 'pay_use_found') from unnest(array['unpaid', 'paid', 'refunded', 'failed']) st), 'review: no manual payment status');
select public.admin_set_status('BO-CCCCB2', 'cancelled');
select pg_temp.ok((pg_temp.o('BO-CCCCB2')).refund_status = 'requested' and pg_temp.view('BO-CCCCB2') = 'cancelled', 'review: cancelling opens the refund by itself');
select public.admin_set_refund('BO-CCCCB2', 'refunded'); select public.admin_set_refund('BO-CCCCB7', 'refunded');
select pg_temp.ok((pg_temp.o('BO-CCCCB2')).payment_status = 'refunded' and public.pay_apply('BO-CCCCB2', '100000000011', 1789.99, 'paid') = 'seen' and (pg_temp.o('BO-CCCCB2')).refund_status = 'refunded', 'review: refunded, the same answer changes nothing');
select pg_temp.ok(public.pay_apply('BO-CCCCB7', '100000000016', 5, 'wrong_amount') = 'review' and (pg_temp.o('BO-CCCCB7')).refund_status = 'requested', 'review: different money after the refund opens it again');

-- ร้านพบเงินครบในหน้า Payso
select pg_temp.opened('BO-CCCCD2', '100000000021'); select pg_temp.opened('BO-CCCCD3', '100000000022'); select pg_temp.mk('BO-CCCCD4'); select pg_temp.opened('BO-CCCCD5', '100000000025');
select pg_temp.ok(pg_temp.err($$select public.admin_pay_found('BO-CCCCD4', 1790)$$) = 'pay_no_link' and (select bool_and(pg_temp.err(format($$select public.admin_pay_found('BO-CCCCD2', %s)$$, m)) = 'pay_amount_changed') from unnest(array['1789.99', '1790.001', 'null', '''NaN''']) m) and (pg_temp.o('BO-CCCCD2')).payment_status = 'unpaid', 'found: only with a link, only for the full amount');
select pg_temp.ok(pg_temp.err($$select public.admin_pay_found('BO-CCCCD2', 1790)$$) is null and (pg_temp.o('BO-CCCCD2')).payment_status = 'paid' and pg_temp.events('BO-CCCCD2', 'payment.paid') = 1 and pg_temp.err($$select public.admin_pay_found('BO-CCCCD2', 1790)$$) = 'pay_confirmed', 'found: paid, one alert, once');
select pg_temp.ok(public.pay_apply('BO-CCCCD2', '100000000021', 1790, 'paid') = 'seen' and pg_temp.events('BO-CCCCD2', 'payment.paid') = 1 and (pg_temp.p('BO-CCCCD2')).got_amount = 1790, 'found: the gateway agrees later, silent');
select public.admin_pay_found('BO-CCCCD3', 1790); select public.admin_set_status('BO-CCCCD3', 'confirmed');
select pg_temp.ok(public.pay_apply('BO-CCCCD3', '100000000022', 1790, 'wrong_merchant') = 'review' and pg_temp.err($$select public.admin_set_status('BO-CCCCD3', 'packing')$$) = 'pay_review', 'found: the gateway wins later, packing blocked');
select public.admin_pay_found('BO-CCCCD5', 1790); select public.admin_set_status('BO-CCCCD5', 'cancelled'); select public.admin_set_refund('BO-CCCCD5', 'rejected', 'ไม่พบเงิน');
select pg_temp.ok(public.pay_apply('BO-CCCCD5', '100000000025', 1790, 'paid') = 'review' and (pg_temp.o('BO-CCCCD5')).refund_status = 'requested', 'found: pressed on the wrong order, real money later is not lost');
select pg_temp.mk('BO-CCCCD6'); select pg_temp.beg('BO-CCCCD6');
select pg_temp.ok(not pg_temp.sent('BO-CCCCD6', '100000000025') and public.pay_apply('BO-CCCCD6', '100000000025', 1790, 'paid') = 'review' and (pg_temp.p('BO-CCCCD6')).reason = 'ref_used', 'ref: another order''s ref is never sent and never pays');
select pg_temp.ok((select payload ->> 'other_no' = 'BO-CCCCD5' from public.order_events where order_id = (pg_temp.o('BO-CCCCD6')).id and type = 'payment.review'), 'ref: the alert names the other order');
select pg_temp.ok(public.pay_now('BO-CCCCD3') @> '{"status": "confirmed", "payment_status": "paid", "state": "review", "reason": "merchant"}' and public.pay_now('BO-CCCCD4') ->> 'state' is null, 'now: the worker reads the latest state');

-- ออกลิงก์แล้วออเดอร์เปลี่ยน หรือปิดสวิตช์
select pg_temp.mk('BO-CCCCD7'); select pg_temp.beg('BO-CCCCD7'); select public.admin_set_amounts('BO-CCCCD7', 50, 0);
select pg_temp.ok(not pg_temp.sent('BO-CCCCD7', '100000000027') and (pg_temp.p('BO-CCCCD7')).ref = '100000000027' and (pg_temp.p('BO-CCCCD7')).sent_at is null, 'opened: total changed = not handed out, still checked for money');
select pg_temp.mk('BO-CCCCD8'); select pg_temp.beg('BO-CCCCD8');
update public.shop_settings set card_enabled = false where id;
select pg_temp.ok(pg_temp.beg('BO-CCCCD8') = 'off' and not pg_temp.sent('BO-CCCCD8', '100000000028') and public.pay_claim('BO-CCCCD8') is not null, 'switch off: no link, money still checked');
update public.shop_settings set card_enabled = true where id;

-- ออเดอร์แบบอื่นเหมือนเดิม
select pg_temp.ok(pg_temp.err($$select public.admin_set_payment('BO-CCCCA6', 'paid')$$) is null and pg_temp.err($$select public.admin_set_payment('BO-CCCCA6', 'unpaid')$$) is null and pg_temp.err($$select public.admin_set_amounts('BO-CCCCA6', 50, 0)$$) is null, 'others: paid without a ref, amounts still editable');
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

-- ยกเลิกเองเฉพาะใบที่ไม่เคยได้ลิงก์ และถามได้ว่าไม่มีเงินหลังครบ 49 ชม. · เคยได้ลิงก์ = แจ้งร้าน รอคนปิด
create or replace function pg_temp.old(p_no text, p_ref text default null) returns void language plpgsql as $$ begin
  if p_ref is null then perform pg_temp.mk(p_no); perform pg_temp.beg(p_no); else perform pg_temp.opened(p_no, p_ref); end if;
  update public.orders set created_at = now() - interval '50 hours' where order_no = p_no; update public.order_payments set expires_at = now() - interval '49 hours' where order_no = p_no; end $$;
create or replace function pg_temp.sweep() returns void language plpgsql as $$ begin while public.pay_sweep() loop null; end loop; end $$;
select pg_temp.old('BO-CCCCF2'); select pg_temp.old('BO-CCCCF3'); select pg_temp.old('BO-CCCCF4', '100000000043'); select pg_temp.opened('BO-CCCCF5', '100000000044'); select pg_temp.opened('BO-CCCCF6', '100000000045');
select public.pay_none('BO-CCCCF3', now() - interval '2 hours'); select public.pay_claim('BO-CCCCF4'); select public.pay_none('BO-CCCCF4', now());
select public.pay_claim('BO-CCCCF5'); select public.pay_none('BO-CCCCF5', now());
select public.pay_said('BO-CCCCF6', md5('BO-CCCCF6')::uuid);
select pg_temp.sweep();
select pg_temp.ok((pg_temp.o('BO-CCCCF2')).status = 'new' and (pg_temp.o('BO-CCCCF3')).status = 'new', 'sweep: never asked, or asked too early = not cancelled');
select pg_temp.ok((pg_temp.o('BO-CCCCF4')).status = 'new' and pg_temp.events('BO-CCCCF4', 'payment.slow') = 1 and pg_temp.view('BO-CCCCF4') = 'again', 'sweep: had a link, no money after 49 hours = one alert, a person cancels');
select pg_temp.ok(pg_temp.events('BO-CCCCF5', 'payment.slow') = 0 and pg_temp.events('BO-CCCCF6', 'payment.slow') = 0, 'sweep: only looked = no alert yet; said a moment ago = the running check answers first');
update public.order_payments set said_paid_at = now() - interval '31 seconds' where order_no = 'BO-CCCCF6'; select public.pay_none('BO-CCCCF2', now());
select pg_temp.sweep(); select pg_temp.sweep();
select pg_temp.ok(pg_temp.events('BO-CCCCF6', 'payment.slow') = 1 and pg_temp.events('BO-CCCCF4', 'payment.slow') = 1 and (pg_temp.o('BO-CCCCF2')).status = 'cancelled', 'sweep: said paid = alerted on the next run, once; never had a link and no money = cancelled');
select pg_temp.ok(pg_temp.view('BO-CCCCF6') = 'checking' and pg_temp.beg('BO-CCCCF6') = 'checking', 'said: the customer is told the shop is checking, no link to pay twice');
select pg_temp.ok(pg_temp.err($$select public.admin_pay_found('BO-CCCCF4', 1790)$$) is null and pg_temp.err($$select public.admin_set_status('BO-CCCCF6', 'cancelled')$$) is null, 'sweep: a person closes it by recording the money or cancelling');

-- ยอดคืนเงิน = ยอดที่ Payso ยืนยันเท่านั้น · ไม่รู้ = null ทุกที่ (Lark, หลังบ้าน, ลูกค้า)
select pg_temp.opened('BO-CCCCH1', '100000000091', '0899900051'); select pg_temp.opened('BO-CCCCH2', '100000000092', '0899900052'); select pg_temp.opened('BO-CCCCH3', '100000000093', '0899900053');
create or replace function pg_temp.got(p_no text) returns text language sql as $$
  select concat_ws(' ', coalesce(public.pay_now(p_no) ->> 'received', '-'), coalesce(public.admin_payment(p_no) ->> 'received', '-'), coalesce(public.pay_view(p_no, (pg_temp.o(p_no)).public_token) ->> 'received', '-')) $$;
select public.pay_apply('BO-CCCCH1', '100000000091', 1700, 'wrong_amount'); select public.admin_pay_found('BO-CCCCH2', 1790);
select pg_temp.ok(pg_temp.got('BO-CCCCH1') in ('1700 1700 1700', '1700.00 1700.00 1700.00') and pg_temp.got('BO-CCCCH2') = '- - -', 'received: what the gateway confirmed; pressed by the shop = not known');
select public.pay_apply('BO-CCCCH1', '100000000091', 1600, 'wrong_amount');
select pg_temp.ok(pg_temp.got('BO-CCCCH1') = '- - -' and pg_temp.got('BO-CCCCD6') = '- - -', 'received: two different answers, or another order''s ref = not known');
select pg_temp.ok(public.admin_pay_reviews() @> '{"BO-CCCCH1": "conflict"}' and not public.admin_pay_reviews() ? 'BO-CCCCH2'
  and (select bool_and(o.payment_status = 'paid') from jsonb_object_keys(public.admin_pay_reviews()) k join public.orders o on o.order_no = k), 'labels: which orders have money that does not match');
-- เหตุผลทุกแบบ รวมแบบที่ยังไม่มี: ยอดออกเฉพาะที่อนุญาต
select pg_temp.ok((select string_agg(r || '=' || coalesce(public.pay_received(jsonb_populate_record(null::public.order_payments, jsonb_build_object('ref', '100000000001', 'got_ref', '100000000001', 'got_amount', 1700, 'got_verdict', v, 'reason', nullif(r, 'ok')) || x))::text, 'null'), ' ' order by n)
  from (values (1, 'ok', 'paid', '{}'::jsonb), (2, 'newer_order', 'paid', '{}'), (3, 'amount', 'wrong_amount', '{}'), (4, 'total', 'paid', '{}'), (5, 'cancelled', 'paid', '{}'), (6, 'unissued', 'unissued', '{}'),
    (7, 'merchant', 'wrong_merchant', '{}'), (8, 'cancelled', 'wrong_merchant', '{}'), (9, 'ref', 'paid', '{"got_ref": "100000000002"}'), (10, 'ref_used', 'paid', '{"ref": null}'), (11, 'conflict', 'paid', '{"conflict": {"ref": "100000000001"}}'),
    (12, 'something_new', 'paid', '{}'), (13, 'ok', 'new_verdict', '{}'), (14, 'ok', null, '{"got_ref": null, "got_amount": null}')) t(n, r, v, x))
  = 'ok=1700.00 newer_order=1700.00 amount=1700.00 total=1700.00 cancelled=1700.00 unissued=1700.00 merchant=null cancelled=null ref=null ref_used=null conflict=null something_new=null ok=null ok=null', 'received: every reason, only what is on the list gives an amount');
-- ส่งของแล้วเงินไม่ตรง: ลูกค้าเห็นสถานะส่งของตามปกติ
select public.admin_pay_found('BO-CCCCH3', 1790); select public.admin_set_status('BO-CCCCH3', 'confirmed'); select public.admin_set_status('BO-CCCCH3', 'packing'); select public.admin_set_status('BO-CCCCH3', 'shipped', 'TH3'); select public.pay_apply('BO-CCCCH3', '100000000093', 1700, 'wrong_amount');
select pg_temp.ok((pg_temp.p('BO-CCCCH3')).state = 'review' and pg_temp.view('BO-CCCCH3') = 'locked', 'view: shipped, then the money does not match = nothing about checking for the customer');

-- สิทธิ์
select pg_temp.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated']) r
  where n.nspname = 'public' and (p.proname like 'pay\_%' or p.proname = 'orders_pay_guard') and has_function_privilege(r, p.oid, 'execute')), 'rights: browsers cannot call pay_*');
select pg_temp.ok(not has_function_privilege('anon', 'public.admin_set_payment(text, text)', 'execute') and not has_function_privilege('anon', 'public.admin_pay_found(text, numeric)', 'execute') and not has_table_privilege('authenticated', 'public.order_payments', 'select') and not has_table_privilege('service_role', 'public.order_payments', 'update'), 'rights: payment rows change only through the functions');
select set_config('request.jwt.sub', '', true);
do $$ begin perform public.admin_payment('BO-CCCCA2'); raise exception 'FAIL: not an admin'; exception when insufficient_privilege then raise notice 'ok: rights: admin functions check the admin'; end $$;
rollback;
