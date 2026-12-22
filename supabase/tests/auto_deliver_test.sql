\set ON_ERROR_STOP 1
-- ปิดออเดอร์เป็น "ได้รับแล้ว" อัตโนมัติ (รันต่อจากชุดอื่นในฐานข้อมูลเดียวกัน)
reset role; reset request.jwt.sub;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
select auto_deliver_orders(); -- เคลียร์ของที่ค้างจากชุดก่อน
create temp table ad as
  with i as (insert into orders (order_no, status, payment_method, payment_status, customer_name, phone, address_line, subdistrict, district, province, postcode, subtotal, total, pdpa_consent_at, pdpa_version, tracking_no, carrier, shipped_at)
    select 'BO-ADTST' || n, st, 'cod', 'unpaid', 'ทดสอบ', '0869999999', '99 ถนนทดสอบ', 'ทดสอบ', 'ทดสอบ', 'กรุงเทพมหานคร', '10000', 100, 100, now(), 'test', 'TH' || n, 'Flash Express', now() - age
    from (values (2, 'shipped', interval '8 days'), (3, 'shipped', interval '6 days'), (4, 'packing', null)) v(n, st, age)
    returning id, order_no, public_token)
  select * from i;
grant select on ad to anon;
set role anon;
do $$ begin perform auto_deliver_orders(); raise exception 'FAIL: anon run'; exception when insufficient_privilege then raise notice 'ok: anon cannot run auto deliver'; end $$;
select pg_temp.ok((track_order(order_no, public_token)->>'auto_deliver_at')::timestamptz between now() + interval '23 hours' and now() + interval '25 hours', 'customer sees auto deliver date') from ad where order_no = 'BO-ADTST3';
reset role;
update shop_settings set auto_deliver_days = 0;
select pg_temp.ok(auto_deliver_orders() = 0, '0 days = off');
update shop_settings set auto_deliver_days = 7;
select pg_temp.ok(auto_deliver_orders() = 1, 'only overdue shipped order is closed');
select pg_temp.ok(auto_deliver_orders() = 0, 'second run does nothing');
select pg_temp.ok((select array_agg(status order by order_no) from orders where order_no like 'BO-ADTST%') = array['delivered', 'shipped', 'packing'], 'recent + unshipped untouched');
select pg_temp.ok((select payment_status from orders where order_no = 'BO-ADTST2') = 'unpaid', 'COD payment not touched');
select pg_temp.ok((select count(*) from order_events e join ad on ad.id = e.order_id where e.type = 'order.status_changed' and e.actor = 'system' and e.payload ->> 'to' = 'delivered') = 1, 'one system event');
set role anon;
select pg_temp.ok((x->>'can_refund')::boolean and (x->>'refund_until')::timestamptz > now() + interval '6 days' and x->>'auto_deliver_at' is null, 'refund window starts at auto deliver')
  from (select track_order(order_no, public_token) x from ad where order_no = 'BO-ADTST2') s;
reset role;
