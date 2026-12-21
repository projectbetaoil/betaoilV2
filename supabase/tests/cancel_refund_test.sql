\set ON_ERROR_STOP 1
-- ลูกค้ายกเลิกเอง + ขอคืนเงิน (รันหลัง back_office_test.sql ในฐานข้อมูลเดียวกัน)
reset role; reset request.jwt.sub; -- ชุดก่อนหน้าอาจค้าง session ของผู้ใช้อื่นไว้
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
create temp table r(k text primary key, v jsonb); grant all on r to anon, authenticated;
insert into r select 'base', jsonb_set(jsonb_set(v, '{order_no}', '""'), '{items}', '[{"sku":"beta-oil:1","qty":1}]') from t where k='p';
insert into r select 'base2', jsonb_set(v, '{customer,phone}', '"0861111111"') from r where k='base';
reset role; update shop_settings set low_stock_at = 0;
set role anon;
-- A: new order, unpaid -> customer cancels
insert into r select 'A', place_order(jsonb_set(jsonb_set(v, '{idempotency_key}', '"a0000000-0000-4000-8000-000000000001"'), '{payment_method}', '"cod"')) from r where k='base2';
select pg_temp.ok((track_order(v->>'order_no', (v->>'token')::uuid)->>'can_cancel')::boolean, 'new order can be cancelled') from r where k='A';
do $$ begin perform customer_cancel_order((select v->>'order_no' from r where k='A'), gen_random_uuid(), 'changed_mind'); raise exception 'FAIL: wrong token'; exception when sqlstate 'P0001' then raise notice 'ok: wrong token refused (%)', sqlerrm; end $$;
do $$ begin perform customer_cancel_order((select v->>'order_no' from r where k='A'), (select (v->>'token')::uuid from r where k='A'), 'bogus'); raise exception 'FAIL: reason'; exception when sqlstate 'P0001' then raise notice 'ok: bad reason refused (%)', sqlerrm; end $$;
do $$ begin perform customer_cancel_order((select v->>'order_no' from r where k='A'), (select (v->>'token')::uuid from r where k='A'), 'other', '  '); raise exception 'FAIL: other'; exception when sqlstate 'P0001' then raise notice 'ok: other needs detail (%)', sqlerrm; end $$;
select pg_temp.ok(customer_cancel_order(v->>'order_no', (v->>'token')::uuid, 'found_cheaper', 'ร้านอื่นถูกกว่า')->>'status' = 'cancelled', 'customer cancels unpaid order') from r where k='A';
select pg_temp.ok((x->>'refund_status') is null and not (x->>'can_refund')::boolean and x->>'cancelled_by' = 'customer', 'unpaid cancel: no refund')
  from (select customer_cancel_order(v->>'order_no', (v->>'token')::uuid, 'found_cheaper') x from r where k='A') s;
reset role;
select pg_temp.ok((select cancel_reason from orders o join r on r.k='A' and o.order_no = r.v->>'order_no') = 'เจอราคาที่ถูกกว่า: ร้านอื่นถูกกว่า', 'cancel reason stored in Thai');
select pg_temp.ok((select count(*) from order_events e join orders o on o.id=e.order_id join r on r.k='A' and o.order_no=r.v->>'order_no' where e.type='order.cancelled') = 1, 'double tap = one cancel event');
-- B: paid order -> cancel needs refund account -> refund requested
set role anon;
insert into r select 'B', place_order(jsonb_set(v, '{idempotency_key}', '"b0000000-0000-4000-8000-000000000002"')) from r where k='base';
reset role; update orders set payment_status = 'paid' where order_no = (select v->>'order_no' from r where k='B'); set role anon;
do $$ begin perform customer_cancel_order((select v->>'order_no' from r where k='B'), (select (v->>'token')::uuid from r where k='B'), 'wrong_order'); raise exception 'FAIL: acct'; exception when sqlstate 'P0001' then raise notice 'ok: paid cancel needs refund account (%)', sqlerrm; end $$;
select pg_temp.ok((x->>'refund_status') = 'requested' and (x->>'refund_reason') = 'cancelled' and not (x ? 'refund_account'), 'paid cancel opens refund request (account hidden)')
  from (select customer_cancel_order(v->>'order_no', (v->>'token')::uuid, 'wrong_order', null, 'พร้อมเพย์ 0812345678') x from r where k='B') s;
reset role;
select pg_temp.ok((select count(*) from jobs j join order_events e on e.id=j.event_id where e.type='order.cancelled' and e.actor='customer') = 2, 'admin notified of customer cancels');
-- C: shipped order cannot be cancelled; delivered -> refund request
set role authenticated; set request.jwt.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
reset role; set role anon;
insert into r select 'C', place_order(jsonb_set(v, '{idempotency_key}', '"c0000000-0000-4000-8000-000000000003"')) from r where k='base2';
reset role; create temp table cc as select v->>'order_no' as no from r where k='C'; grant select on cc to authenticated;
set role authenticated;
select admin_set_status(no, 'confirmed') from cc; select admin_set_status(no, 'shipped', 'TH1', 'Flash Express') from cc;
reset role; set role anon;
do $$ begin perform customer_cancel_order((select v->>'order_no' from r where k='C'), (select (v->>'token')::uuid from r where k='C'), 'too_slow'); raise exception 'FAIL: shipped'; exception when sqlstate 'P0001' then raise notice 'ok: shipped order cannot be cancelled (%)', sqlerrm; end $$;
do $$ begin perform customer_request_refund((select v->>'order_no' from r where k='C'), (select (v->>'token')::uuid from r where k='C'), 'damaged', null, '123'); raise exception 'FAIL: refund early'; exception when sqlstate 'P0001' then raise notice 'ok: no refund before delivery (%)', sqlerrm; end $$;
reset role; set role authenticated; select admin_set_status(no, 'delivered') from cc; reset role; set role anon;
select pg_temp.ok((x->>'can_refund')::boolean and (x->>'refund_until')::timestamptz > now() + interval '6 days', 'delivered: refund window 7 days')
  from (select track_order(v->>'order_no', (v->>'token')::uuid) x from r where k='C') s;
do $$ begin perform customer_request_refund((select v->>'order_no' from r where k='C'), (select (v->>'token')::uuid from r where k='C'), 'damaged', 'กล่องบุบ'); raise exception 'FAIL: acct2'; exception when sqlstate 'P0001' then raise notice 'ok: refund needs account (%)', sqlerrm; end $$;
select pg_temp.ok(customer_request_refund(v->>'order_no', (v->>'token')::uuid, 'damaged', 'กล่องบุบ แคปซูลแตก', 'กสิกร 123-4-56789-0 สมชาย')->>'refund_status' = 'requested', 'refund requested') from r where k='C';
select pg_temp.ok(customer_request_refund(v->>'order_no', (v->>'token')::uuid, 'damaged')->>'refund_status' = 'requested', 'refund double tap ok') from r where k='C';
reset role;
select pg_temp.ok((select count(*) from jobs j join order_events e on e.id=j.event_id where e.type='refund.requested') = 1, 'refund.requested -> admin job');
-- delivered too long ago -> no refund
update orders set delivered_at = now() - interval '8 days', refund_status = null where order_no = (select no from cc);
set role anon;
select pg_temp.ok(not (track_order(v->>'order_no', (v->>'token')::uuid)->>'can_refund')::boolean, 'refund window closes') from r where k='C';
reset role; update orders set delivered_at = now(), refund_status = 'requested', refund_account = 'x' where order_no = (select no from cc);
-- admin handles refunds
set role authenticated; set request.jwt.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select pg_temp.ok((admin_list_orders('refund')->'counts'->>'refund')::int = 2 and jsonb_array_length(admin_list_orders('refund')->'orders') = 2, 'admin refund filter + count');
do $$ begin perform admin_set_refund((select no from cc), 'rejected'); raise exception 'FAIL: note'; exception when sqlstate 'P0001' then raise notice 'ok: reject needs note (%)', sqlerrm; end $$;
select pg_temp.ok(admin_set_refund(no, 'approved', 'ส่งสินค้ากลับมาที่ร้าน ร้านออกค่าส่ง')->>'refund_status' = 'approved', 'admin approves') from cc;
select pg_temp.ok((x->>'refund_status') = 'refunded' and (x->>'payment_status') = 'refunded' and (x->>'refund_account') is null, 'refunded clears account + marks payment')
  from (select admin_set_refund(no, 'refunded') x from cc) s;
do $$ begin perform admin_set_refund((select no from cc), 'approved'); raise exception 'FAIL: back'; exception when sqlstate 'P0001' then raise notice 'ok: refunded is final (%)', sqlerrm; end $$;
reset role; set role anon;
select pg_temp.ok((x->>'refund_note') = 'ส่งสินค้ากลับมาที่ร้าน ร้านออกค่าส่ง' and (x->>'refund_status') = 'refunded', 'customer sees refund result + note')
  from (select track_order(v->>'order_no', (v->>'token')::uuid) x from r where k='C') s;
do $$ begin perform admin_set_refund('BO-24A7K9', 'refunded'); raise exception 'FAIL: anon refund'; exception when insufficient_privilege then raise notice 'ok: anon cannot answer refunds'; end $$;
reset role;
-- admin cancels a paid order -> refund queued automatically
set role anon;
insert into r select 'D', place_order(jsonb_set(jsonb_set(v, '{idempotency_key}', '"d0000000-0000-4000-8000-000000000004"'), '{customer,phone}', '"0862222222"')) from r where k='base';
reset role; update orders set payment_status = 'paid' where order_no = (select v->>'order_no' from r where k='D');
create temp table dd as select v->>'order_no' as no from r where k='D'; grant select on dd to authenticated;
set role authenticated;
select pg_temp.ok((x->>'refund_status') = 'requested' and (x->>'cancelled_by') = 'admin', 'admin cancel of paid order queues refund') from (select admin_set_status(no, 'cancelled', null, null, 'ของหมด') x from dd) s;
reset role;
