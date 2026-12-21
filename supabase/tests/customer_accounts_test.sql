\set ON_ERROR_STOP 1
-- บัญชีลูกค้า: รันต่อจาก back_office_test.sql (มีออเดอร์ BO-24A7K9 ของแขก, ผู้ใช้ aaaa = แอดมิน, bbbb = ไม่ใช่แอดมิน)
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
insert into auth.users values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
create temp table c(k text primary key, v text); grant all on c to anon, authenticated;
insert into c select 'tok', public_token::text from orders where order_no = 'BO-24A7K9';
insert into c values ('p', '{"idempotency_key":"c0ffee00-0000-4000-8000-000000000001","channel":"line","payment_method":"cod","pdpa_consent":true,"pdpa_version":"x","customer":{"name":"ลูกค้า ซี","phone":"0811111111","address":"9/9 ถนนพระราม 4","subdistrict":"สีลม","district":"บางรัก","province":"กรุงเทพมหานคร","postcode":"10500"},"items":[{"sku":"beta-oil:1","qty":1}]}');

-- ไม่ล็อกอิน: เรียกฟังก์ชันบัญชีไม่ได้ / แตะตารางโปรไฟล์ไม่ได้
set role anon; reset request.jwt.sub;
do $$ begin perform my_account(); raise exception 'FAIL: anon my_account'; exception when insufficient_privilege then raise notice 'ok: anon cannot call my_account'; end $$;
do $$ begin perform 1 from customer_profiles; raise exception 'FAIL: anon profiles'; exception when insufficient_privilege then raise notice 'ok: anon cannot read profiles'; end $$;

-- ลูกค้า cccc
set role authenticated; set request.jwt.sub = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
do $$ begin perform 1 from customer_profiles; raise exception 'FAIL: auth profiles'; exception when insufficient_privilege then raise notice 'ok: customer cannot read profiles table directly'; end $$;
do $$ begin perform 1 from admins; raise exception 'FAIL: admins'; exception when insufficient_privilege then raise notice 'ok: customer cannot read admins'; end $$;
do $$ begin insert into admins (user_id) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'); raise exception 'FAIL: self admin'; exception when insufficient_privilege then raise notice 'ok: customer cannot make self admin'; end $$;
select pg_temp.ok((my_account()->>'is_admin')::boolean = false, 'new customer is not admin');
do $$ begin perform admin_list_orders(); raise exception 'FAIL: cust admin fn'; exception when insufficient_privilege then raise notice 'ok: customer blocked from admin fn'; end $$;
select pg_temp.ok(my_account()->'profile' = '{}'::jsonb, 'empty profile');
select pg_temp.ok(save_my_profile('{"name":"ลูกค้า ซี","phone":"081-111-1111","postcode":"10500"}')->'profile'->>'phone' = '0811111111', 'save profile normalizes phone');
do $$ begin perform save_my_profile('{"phone":"123"}'); raise exception 'FAIL: bad phone'; exception when sqlstate 'P0001' then raise notice 'ok: bad phone rejected'; end $$;
select pg_temp.ok((place_order(v::jsonb)->>'order_no') is not null, 'logged-in customer places order') from c where k='p';
select pg_temp.ok(jsonb_array_length(my_orders()) = 1, 'my_orders shows own order');
select pg_temp.ok(claim_orders(jsonb_build_array(jsonb_build_object('no','bo-24a7k9','token','00000000-0000-4000-8000-000000000000'))) = 0, 'claim with wrong token = 0');
select pg_temp.ok(claim_orders((select jsonb_build_array(jsonb_build_object('no','BO-24A7K9','token',v)) from c where k='tok')) = 1, 'claim guest order with token');
select pg_temp.ok(jsonb_array_length(my_orders()) = 2, 'claimed order in my_orders');
select pg_temp.ok((my_account()->>'order_count')::int = 2, 'order_count');

-- ลูกค้าอีกคน (bbbb) ไม่เห็นของ cccc และยึดออเดอร์ที่มีเจ้าของแล้วไม่ได้
set request.jwt.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select pg_temp.ok(jsonb_array_length(my_orders()) = 0, 'other customer sees no orders');
select pg_temp.ok(claim_orders((select jsonb_build_array(jsonb_build_object('no','BO-24A7K9','token',v)) from c where k='tok')) = 0, 'cannot steal owned order');

-- แขกสั่ง (ไม่ล็อกอิน) = ไม่ผูกบัญชี แม้แอบส่ง user_id มา
set role anon; reset request.jwt.sub;
select place_order(jsonb_set(jsonb_set(v::jsonb, '{idempotency_key}', '"c0ffee00-0000-4000-8000-000000000002"'), '{customer,phone}', '"0822222222"')) from c where k='p';
reset role;
select pg_temp.ok(user_id is null, 'guest order has no user') from orders where phone = '0822222222';

-- แอดมินลบบัญชีตัวเองไม่ได้ · ลูกค้าลบได้ ออเดอร์ยังอยู่
set role authenticated; set request.jwt.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select pg_temp.ok((my_account()->>'is_admin')::boolean, 'admin flagged in my_account');
do $$ begin perform delete_my_account(); raise exception 'FAIL: admin delete'; exception when insufficient_privilege then raise notice 'ok: admin cannot self-delete'; end $$;
set request.jwt.sub = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select delete_my_account();
reset role;
select pg_temp.ok(not exists (select 1 from auth.users where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'), 'customer deleted');
select pg_temp.ok(not exists (select 1 from customer_profiles), 'profile deleted');
select pg_temp.ok((select count(*) from orders where order_no = 'BO-24A7K9' and user_id is null) = 1, 'orders kept, unlinked');
