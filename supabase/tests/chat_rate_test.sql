\set ON_ERROR_STOP 1
-- จำกัดจำนวนข้อความแชตที่ส่งเข้ากลุ่ม Lark (now() คงที่ทั้ง transaction จึงอยู่ในนาทีเดียวกันเสมอ)
reset role; reset request.jwt.sub;
begin;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
insert into public.chat_rate values ('old', now() - interval '2 hours', 3);
select pg_temp.ok((select bool_and(public.chat_hit('a')) from generate_series(1, 10)), 'chat: 10 a minute allowed');
select pg_temp.ok(not public.chat_hit('a'), 'chat: 11th from one visitor refused');
select pg_temp.ok(public.chat_hit('b'), 'chat: another visitor still allowed');
select pg_temp.ok(not exists (select 1 from public.chat_rate where key = 'old'), 'chat: old counters are deleted');
update public.chat_rate set hits = 60 where key = 'all';
select pg_temp.ok(not public.chat_hit('c'), 'chat: whole site capped at 60 a minute');
set local role anon;
do $$ begin perform public.chat_hit('x'); raise exception 'FAIL: anon chat_hit'; exception when insufficient_privilege then raise notice 'ok: chat: anon cannot call chat_hit'; end $$;
rollback;
