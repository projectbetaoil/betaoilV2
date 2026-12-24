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

-- ขนส่งยืนยัน
create temp table cd as
  with i as (insert into orders (order_no, status, payment_method, payment_status, customer_name, phone, address_line, subdistrict, district, province, postcode, subtotal, total, pdpa_consent_at, pdpa_version, tracking_no, carrier, shipped_at)
    select 'BO-CRTST' || n, 'shipped', 'cod', 'unpaid', 'ทดสอบ', '0869999999', '99 ถนนทดสอบ', 'ทดสอบ', 'ทดสอบ', 'กรุงเทพมหานคร', '10000', 100, 100, now(), 'test', 'CR' || n, 'Flash Express', now() - interval '9 days'
    from generate_series(2, 5) n returning id, order_no, public_token)
  select * from i;
grant select on cd to anon, service_role;
set role anon;
do $$ begin perform courier_update('BO-CRTST2', 'CR2', 'delivered', now()); raise exception 'FAIL: anon courier'; exception when insufficient_privilege then raise notice 'ok: anon cannot fake courier updates'; end $$;
reset role; set role service_role;
select pg_temp.ok((select count(*) from jsonb_array_elements(claim_shipments(40)) x where x->>'order_no' like 'BO-CRTST%') = 4, 'claim shipments to check');
select pg_temp.ok(claim_shipments(40) = '[]'::jsonb, 'not asked again within the hour');
select pg_temp.ok(not courier_update('BO-CRTST2', 'OTHER', 'delivered', now()), 'result for an old tracking number ignored');
select pg_temp.ok(not courier_update('BO-CRTST2', 'CR2', 'delivered', now() - interval '90 days'), 'delivery before shipping ignored');
select pg_temp.ok(courier_update('BO-CRTST2', 'CR2', 'delivered', now() - interval '2 hours'), 'courier confirms delivery');
select pg_temp.ok(not courier_update('BO-CRTST2', 'CR2', 'failed', now()), 'closed order stays closed');
select pg_temp.ok(courier_update('BO-CRTST3', 'CR3', 'failed', now()) and not courier_update('BO-CRTST3', 'CR3', 'failed', now()), 'failed attempt recorded once');
select pg_temp.ok(courier_update('BO-CRTST4', 'CR4', 'delivered', now() - interval '8 days'), 'late news of delivery');
reset role;
select pg_temp.ok((select status = 'delivered' and delivered_at between now() - interval '3 hours' and now() - interval '1 hour' from orders where order_no = 'BO-CRTST2'), 'delivered_at = courier time');
select pg_temp.ok((select refund_until(o) > now() + interval '5 days' from orders o where order_no = 'BO-CRTST4'), 'late news keeps refund window');
select pg_temp.ok((select count(*) from jobs j join order_events e on e.id = j.event_id where e.type = 'shipment.failed') = 1, 'admin told about failed delivery');
select pg_temp.ok(auto_deliver_orders() = 1, 'fallback closes one');
select pg_temp.ok((select status from orders where order_no = 'BO-CRTST3') = 'shipped' and (select status from orders where order_no = 'BO-CRTST5') = 'delivered', 'fallback only when courier has no data');
update orders set tracking_no = 'CR3B' where order_no = 'BO-CRTST3';
select pg_temp.ok((select courier_status is null and courier_checked_at is null from orders where order_no = 'BO-CRTST3'), 'new tracking number starts fresh');

-- ความลับของ worker: อ่านได้เฉพาะ service role · งานที่พักไว้ไม่ถูกหยิบ
do $$ begin
  if has_function_privilege('anon', 'public.worker_settings()', 'execute') or has_function_privilege('authenticated', 'public.worker_settings()', 'execute')
    then raise exception 'FAIL: worker_settings open to the public'; end if;
  if not has_function_privilege('service_role', 'public.worker_settings()', 'execute') then raise exception 'FAIL: worker cannot read settings'; end if;
  raise notice 'ok: only the worker can read its settings';
end $$;
do $$ declare v_id bigint; begin
  insert into public.jobs (event_id, handler, run_after) select id, 'notify_admin', 'infinity' from public.order_events order by id desc limit 1 returning id into v_id;
  if exists (select 1 from jsonb_array_elements(public.claim_jobs(100)) x where (x->>'id')::bigint = v_id) then raise exception 'FAIL: held job claimed'; end if;
  raise notice 'ok: a held job (run_after = infinity) is never claimed';
end $$;
