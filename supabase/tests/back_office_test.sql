\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
-- base order payload
create temp table t(k text primary key, v jsonb); grant all on t to anon, authenticated;
insert into t values ('p', '{"idempotency_key":"11111111-1111-4111-8111-111111111111","order_no":"BO-24A7K9","channel":"line","lang":"th","payment_method":"card","pdpa_consent":true,"pdpa_version":"2026-12-17","promo_code":"new10","customer":{"name":"สมชาย ใจดี","phone":"081-234-5678","address":"1/2 ถนนสุขุมวิท","subdistrict":"คลองเตย","district":"คลองเตย","province":"กรุงเทพมหานคร","postcode":"10110"},"items":[{"sku":"beta-oil:4","qty":2},{"sku":"beta-oil:1","qty":1}]}');
set role anon;
select pg_temp.ok((place_order(v)->>'order_no') = 'BO-24A7K9', 'place_order uses client order no') from t where k='p';
select pg_temp.ok((place_order(v)->>'total')::numeric = 1790*2+690, 'replay returns same order (idempotent)') from t where k='p';
-- กุญแจเดิมแต่ข้อมูลเปลี่ยน = บอกว่ามีออเดอร์แล้ว ไม่คืนออเดอร์เดิมเงียบๆ (20261224013826)
select pg_temp.ok((place_order(jsonb_set(jsonb_set(v, '{lang}', '"en"'), '{customer,phone}', '"081-234-5678"'))->>'order_no') = 'BO-24A7K9', 'replay ignores phone format and language') from t where k='p';
do $$ begin perform place_order(jsonb_set((select v from t where k='p'), '{customer,address}', '"555 ถนนใหม่"')); raise exception 'FAIL: replay with new address refused'; exception when sqlstate 'P0001' then if sqlerrm <> 'already_placed' then raise exception 'FAIL: replay with new address refused (%)', sqlerrm; end if; raise notice 'ok: replay with new address refused'; end $$;
do $$ begin perform place_order(jsonb_set((select v from t where k='p'), '{items}', '[{"sku":"beta-oil:4","qty":1}]')); raise exception 'FAIL: replay with new items refused'; exception when sqlstate 'P0001' then if sqlerrm <> 'already_placed' then raise exception 'FAIL: replay with new items refused (%)', sqlerrm; end if; raise notice 'ok: replay with new items refused'; end $$;
do $$ begin perform place_order(jsonb_set((select v from t where k='p'), '{payment_method}', '"cod"')); raise exception 'FAIL: replay with new payment method refused'; exception when sqlstate 'P0001' then if sqlerrm <> 'already_placed' then raise exception 'FAIL: replay with new payment method refused (%)', sqlerrm; end if; raise notice 'ok: replay with new payment method refused'; end $$;
reset role;
select pg_temp.ok(count(*) = 1, 'only one order row') from orders;
select pg_temp.ok(promo_code = 'NEW10' and channel='line', 'promo + channel stored') from orders;
select pg_temp.ok(count(*) = 1, 'one order.placed event') from order_events where type='order.placed';
select pg_temp.ok(count(*) = 1 and min(handler)='notify_admin', 'notify job queued') from jobs;
-- key reuse with different phone is rejected
set role anon;
do $$ begin perform place_order(jsonb_set((select v from t where k='p'), '{customer,phone}', '"0899999999"')); raise exception 'FAIL: key reuse'; exception when sqlstate 'P0001' then raise notice 'ok: key reuse with other phone rejected (%)', sqlerrm; end $$;
-- card via web blocked
do $$ begin perform place_order(jsonb_set(jsonb_set((select v from t where k='p'), '{channel}', '"web"'), '{idempotency_key}', '"22222222-2222-4222-8222-222222222222"')); raise exception 'FAIL: card web'; exception when sqlstate 'P0001' then raise notice 'ok: card on web blocked (%)', sqlerrm; end $$;
-- ที่อยู่: บ้านเลขที่ล้วนผ่าน ว่างไม่ผ่าน (ยกเลิกออเดอร์ทดสอบทันที ไม่ให้กระทบข้อถัดไป)
do $$ declare a text; begin
  foreach a in array array['56', '7', '56/1'] loop
    begin
      perform place_order(jsonb_set(jsonb_set(jsonb_set((select v from t where k='p'), '{customer,address}', to_jsonb(a)), '{idempotency_key}', to_jsonb(gen_random_uuid()::text)), '{order_no}', '""'));
      raise exception using errcode = 'P0002', message = 'undo';
    exception when sqlstate 'P0002' then raise notice 'ok: address "%" accepted', a; end;
  end loop;
  begin
    perform place_order(jsonb_set(jsonb_set((select v from t where k='p'), '{customer,address}', '"  "'), '{idempotency_key}', to_jsonb(gen_random_uuid()::text)));
    raise exception 'FAIL: empty address';
  exception when sqlstate 'P0001' then if sqlerrm <> 'invalid_address' then raise; end if; raise notice 'ok: empty address refused'; end;
end $$;
do $$ begin perform public.order_replay(null::public.orders, '[]'); raise exception 'FAIL: anon replay'; exception when insufficient_privilege then raise notice 'ok: anon cannot call order_replay'; end $$;
-- anon cannot touch tables or admin fns
do $$ begin perform 1 from orders; raise exception 'FAIL: anon read'; exception when insufficient_privilege then raise notice 'ok: anon cannot read orders'; end $$;
do $$ begin perform admin_list_orders(); raise exception 'FAIL: anon admin'; exception when insufficient_privilege then raise notice 'ok: anon cannot call admin fn'; end $$;
do $$ begin perform claim_jobs(5); raise exception 'FAIL: anon claim'; exception when insufficient_privilege then raise notice 'ok: anon cannot claim jobs'; end $$;
-- tracking
select pg_temp.ok(track_order('bo-24a7k9', null, '0812345678')->>'status' = 'new', 'track by phone');
select pg_temp.ok(track_order('BO-24A7K9', null, '0800000000') is null, 'wrong phone -> null');
select pg_temp.ok(jsonb_array_length(track_orders((select jsonb_build_array(jsonb_build_object('no', 'BO-24A7K9', 'token', track_order('BO-24A7K9', null, '0812345678')->>'token')))))=1, 'track_orders by token');
reset role;
-- admin
insert into auth.users values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into admins (user_id, name) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'แอดมิน');
set role authenticated; set request.jwt.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
do $$ begin perform admin_list_orders(); raise exception 'FAIL: non-admin'; exception when insufficient_privilege then raise notice 'ok: logged-in non-admin refused'; end $$;
set request.jwt.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select pg_temp.ok(jsonb_array_length(admin_list_orders()->'orders') = 1, 'admin lists orders');
select pg_temp.ok(jsonb_array_length(admin_list_orders(null, 'สมชาย')->'orders') = 1, 'admin search by name');
select pg_temp.ok((admin_set_amounts('BO-24A7K9', 50, 100)->>'total')::numeric = 4270+50-100, 'admin adjusts shipping/discount');
do $$ begin perform admin_set_status('BO-24A7K9', 'delivered'); raise exception 'FAIL: skip'; exception when sqlstate 'P0001' then raise notice 'ok: cannot skip to delivered'; end $$;
select pg_temp.ok(admin_set_status('BO-24A7K9', 'confirmed')->>'status' = 'confirmed', 'confirm');
do $$ begin perform admin_set_status('BO-24A7K9', 'shipped'); raise exception 'FAIL: tracking'; exception when sqlstate 'P0001' then raise notice 'ok: ship needs tracking (%)', sqlerrm; end $$;
select pg_temp.ok(admin_set_status('BO-24A7K9', 'shipped', ' th 1234 5678 ', 'Flash Express')->>'tracking_no' = 'TH12345678', 'ship with tracking');
select pg_temp.ok(admin_set_status('BO-24A7K9', 'shipped', 'TH999', null)->>'tracking_no' = 'TH999', 'fix tracking no');
select pg_temp.ok(admin_set_payment('BO-24A7K9', 'paid')->>'payment_status' = 'paid', 'mark paid');
reset role;
set role anon;
select pg_temp.ok((select track_order('BO-24A7K9', null, '0812345678')->>'tracking_no') = 'TH999' and jsonb_array_length(track_order('BO-24A7K9', null, '0812345678')->'history') = 2, 'customer sees tracking + history');
reset role;
select pg_temp.ok((select count(*) from jobs where handler='track_shipment') = 1, 'track_shipment job queued on ship');
-- stock: set 10 boxes, order 4x2=8 ok, then 4 more -> out of stock
set role authenticated; set request.jwt.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select admin_set_stock(1, 10, 'รับของเข้า');
reset role; update shop_settings set low_stock_at = 5; set role authenticated;
reset role; set role anon;
select pg_temp.ok((place_order(jsonb_set(jsonb_set(jsonb_set((select v from t where k='p'), '{idempotency_key}', '"33333333-3333-4333-8333-333333333333"'), '{order_no}', '""'), '{items}', '[{"sku":"beta-oil:4","qty":2}]'))->>'order_no') ~ '^BO-', 'order within stock (server-made order no)');
do $$ begin perform place_order(jsonb_set(jsonb_set(jsonb_set((select v from t where k='p'), '{idempotency_key}', '"44444444-4444-4444-8444-444444444444"'), '{order_no}', '""'), '{items}', '[{"sku":"beta-oil:4","qty":1}]')); raise exception 'FAIL: oversell'; exception when sqlstate 'P0001' then raise notice 'ok: oversell refused (%)', sqlerrm; end $$;
reset role;
select pg_temp.ok((select on_hand from inventory where product_id=1) = 2, 'stock is 2');
select pg_temp.ok((select count(*) from order_events where type='stock.low') = 1, 'stock.low event');
set role authenticated; set request.jwt.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
reset role; create temp table cno as select order_no from orders where order_no <> 'BO-24A7K9'; grant select on cno to authenticated; set role authenticated;
select admin_set_status(order_no, 'cancelled', null, null, 'ลูกค้าขอยกเลิก') from cno;
reset role;
select pg_temp.ok((select on_hand from inventory where product_id=1) = 10, 'cancel returns stock');
-- worker
set role service_role;
select pg_temp.ok(jsonb_array_length(claim_jobs(50)) >= 4, 'claim jobs');
select pg_temp.ok(jsonb_array_length(claim_jobs(50)) = 0, 'claimed jobs not re-claimed');
reset role; create temp table jj as select id, handler from jobs; grant select on jj to service_role; set role service_role;
select finish_job(id, 'retry', 'line down') from jj where handler='track_shipment';
select finish_job(id, 'done') from jj where handler='notify_admin';
reset role;
select pg_temp.ok((select status='pending' and run_after > now() from jobs where handler='track_shipment'), 'retry backs off');
select pg_temp.ok((select count(*) from jobs where status='done') >= 3, 'done jobs');
