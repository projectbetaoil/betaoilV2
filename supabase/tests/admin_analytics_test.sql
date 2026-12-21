\set ON_ERROR_STOP 1
-- แดชบอร์ดแอดมิน: รันต่อจาก customer_accounts_test.sql (มีออเดอร์แขกหลายรายการ, aaaa = แอดมิน, bbbb = ไม่ใช่แอดมิน)
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
insert into auth.users (id, email) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'd@example.com');
insert into customer_profiles (user_id, name) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'สมาชิก ดี');

set role anon; reset request.jwt.sub;
do $$ begin perform admin_analytics(now() - interval '1 day'); raise exception 'FAIL: anon analytics'; exception when insufficient_privilege then raise notice 'ok: anon cannot call admin_analytics'; end $$;
set role authenticated; set request.jwt.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
do $$ begin perform admin_customers(); raise exception 'FAIL: customer list'; exception when insufficient_privilege then raise notice 'ok: non-admin cannot list customers'; end $$;
do $$ begin perform admin_get_customer('p:0811111111'); raise exception 'FAIL: customer get'; exception when insufficient_privilege then raise notice 'ok: non-admin cannot read a customer'; end $$;

set request.jwt.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
create temp table ra(k text primary key, v jsonb); grant all on ra to authenticated;
insert into ra values ('a', admin_analytics(now() - interval '1 day')), ('e', admin_analytics(now() + interval '1 day', now() + interval '2 day')),
  ('c', admin_customers()), ('c1', admin_get_customer('p:0811111111')), ('cu', admin_get_customer('u:dddddddd-dddd-4ddd-8ddd-dddddddddddd'));
do $$ begin perform admin_analytics(null); raise exception 'FAIL: null range'; exception when sqlstate 'P0001' then raise notice 'ok: null range rejected'; end $$;
do $$ begin perform admin_get_customer('x'); raise exception 'FAIL: bad key'; exception when sqlstate 'P0001' then raise notice 'ok: bad key rejected'; end $$;
do $$ begin perform admin_get_customer('p:0999999999'); raise exception 'FAIL: unknown'; exception when sqlstate 'P0001' then raise notice 'ok: unknown customer = not_found'; end $$;
reset role;
select pg_temp.ok(jsonb_array_length(v->'orders') = (select count(*) from orders), 'analytics returns every order in range') from ra where k='a';
select pg_temp.ok(jsonb_array_length(v->'orders') = 0, 'empty range') from ra where k='e';
select pg_temp.ok(jsonb_array_length(v->'orders'->0->'items') >= 1, 'orders carry items') from ra where k='a';
select pg_temp.ok(jsonb_array_length(v->'packages') >= 1 and (v->'first_seen') <> '{}'::jsonb, 'packages + first_seen listed') from ra where k='a';
select pg_temp.ok((select count(*) from jsonb_array_elements(v) c where c->>'key' like 'p:%') = (select count(distinct phone) from orders), 'one customer per phone') from ra where k='c';
select pg_temp.ok(exists (select 1 from jsonb_array_elements(v) c where c->>'key' = 'u:dddddddd-dddd-4ddd-8ddd-dddddddddddd' and (c->>'orders')::int = 0), 'account without orders listed') from ra where k='c';
select pg_temp.ok((select (c->>'cancelled')::int + (c->>'orders')::int from jsonb_array_elements(v) c where c->>'key' = 'p:0811111111') = (select count(*) from orders where phone = '0811111111'), 'cancelled counted apart') from ra where k='c';
select pg_temp.ok(jsonb_array_length(v->'orders') = (select count(*) from orders where phone = '0811111111'), 'customer detail has all orders') from ra where k='c1';
select pg_temp.ok(jsonb_array_length(v->'events') >= 1, 'customer timeline has events') from ra where k='c1';
select pg_temp.ok(v->'account'->>'email' = 'd@example.com', 'account email shown') from ra where k='cu';
