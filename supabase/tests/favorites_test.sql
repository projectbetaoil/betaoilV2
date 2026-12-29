\set ON_ERROR_STOP 1
-- รายการที่ชอบในบัญชี: แต่ละคนเห็นแค่ของตัวเอง
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
insert into auth.users values ('ffffffff-0000-4000-8000-000000000001'), ('ffffffff-0000-4000-8000-000000000002');
set role anon; reset request.jwt.sub;
do $$ begin perform sync_my_favorites('{}'); raise exception 'FAIL: anon favorites'; exception when insufficient_privilege then raise notice 'ok: anon cannot sync favorites'; end $$;
set role authenticated; set request.jwt.sub = 'ffffffff-0000-4000-8000-000000000001';
do $$ begin perform 1 from customer_favorites; raise exception 'FAIL: favorites table'; exception when insufficient_privilege then raise notice 'ok: customer cannot read favorites table directly'; end $$;
select pg_temp.ok(sync_my_favorites('{}') = '[]', 'no favorites yet');
select pg_temp.ok(sync_my_favorites('{"add":["beta-oil:4","beta-life:8","beta-oil:4","<b>x"]}') = '["beta-oil:4","beta-life:8"]', 'favorites keep order, no duplicates, bad sku skipped');
select pg_temp.ok(sync_my_favorites('{"add":["memora:1"],"remove":["beta-oil:4"]}') = '["beta-life:8","memora:1"]', 'add and remove favorites');
do $$ begin perform sync_my_favorites('{"add":"x"}'); raise exception 'FAIL: bad favorites'; exception when sqlstate 'P0001' then raise notice 'ok: bad favorites rejected'; end $$;
set request.jwt.sub = 'ffffffff-0000-4000-8000-000000000002';
select pg_temp.ok(sync_my_favorites('{"remove":["beta-life:8"]}') = '[]', 'other customer sees no favorites');
set request.jwt.sub = 'ffffffff-0000-4000-8000-000000000001';
select pg_temp.ok(jsonb_array_length(sync_my_favorites('{}')) = 2, 'other customer cannot remove my favorites');
select pg_temp.ok(jsonb_array_length(sync_my_favorites((select jsonb_build_object('add', jsonb_agg('x:' || n)) from generate_series(1, 100) n))) = 100, 'favorites capped at 100');
select delete_my_account();
reset role;
select pg_temp.ok(not exists (select 1 from customer_favorites), 'favorites deleted with account');
