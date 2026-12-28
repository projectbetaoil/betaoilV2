\set ON_ERROR_STOP 1
-- ค้นสถานะด้วยเบอร์อย่างเดียว: เห็นแค่สถานะกับวันที่ และจำกัดจำนวนครั้ง
reset role; reset request.jwt.sub;
begin;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
create or replace function pg_temp.limited(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when sqlstate 'P0001' then return sqlerrm = 'too_many_requests'; end $$;
delete from public.chat_rate;
insert into public.orders (order_no, payment_method, customer_name, phone, address_line, subdistrict, district, province, postcode, subtotal, total, pdpa_consent_at, pdpa_version, status, shipped_at, tracking_no, created_at)
values ('BO-PPPPA2', 'cod', 'ชื่อลับ', '0877777771', 'ที่อยู่ลับ', 'ก', 'ข', 'ค', '10510', 1790, 1790, now(), 't', 'shipped', now(), 'THSECRET', now()),
       ('BO-PPPPA3', 'cod', 'ชื่อลับ', '0877777771', 'ที่อยู่ลับ', 'ก', 'ข', 'ค', '10510', 1790, 1790, now(), 't', 'new', null, null, now() - interval '100 days');
set local role anon;
set local request.headers = '{"cf-connecting-ip":"1.1.1.1"}';
select pg_temp.ok((select jsonb_array_length(j) = 1 and j -> 0 ->> 'hint' = 'BO-••••A2' and j -> 0 ->> 'status' = 'shipped' from public.track_by_phone('087-777-7771') j), 'phone: recent order found by phone only');
select pg_temp.ok((select array_agg(k order by k) = array['courier_status','created_at','hint','status','updated_at'] from jsonb_object_keys(public.track_by_phone('0877777771') -> 0) k), 'phone: nothing but status and dates');
select pg_temp.ok(public.track_by_phone('0800000001') = '[]'::jsonb, 'phone: unknown number gives an empty list');
do $$ begin for i in 1..8 loop if public.track_order('BO-PPPPZ2', null, '0877777771') is not null then raise exception 'FAIL: guess'; end if; end loop; raise notice 'ok: phone: guesses within the limit'; end $$;
select pg_temp.ok(pg_temp.limited($$select public.track_by_phone('0877777771')$$), 'phone: 11th lookup of one number refused');
select pg_temp.ok(pg_temp.limited($$select public.track_order('BO-PPPPA2', null, '0877777771')$$), 'phone: order number guesses share the limit');
do $$ begin for i in 1..30 loop begin perform public.track_by_phone('08000001' || lpad(i::text, 2, '0')); exception when sqlstate 'P0001' then null; end; end loop; end $$;
select pg_temp.ok(pg_temp.limited($$select public.track_by_phone('0800000099')$$), 'phone: one visitor cannot scan many numbers');
set local request.headers = '{"cf-connecting-ip":"2.2.2.2"}';
select pg_temp.ok(not pg_temp.limited($$select public.track_by_phone('0800000098')$$), 'phone: another visitor still allowed');
do $$ begin perform public.guard_lookup('0'); raise exception 'FAIL: anon guard_lookup'; exception when insufficient_privilege then raise notice 'ok: phone: anon cannot touch the counters'; end $$;
reset role;
select pg_temp.ok(public.track_order('BO-PPPPA2', (select public_token from public.orders where order_no = 'BO-PPPPA2'), null) ->> 'tracking_no' = 'THSECRET', 'phone: the customer''s own device is not limited');
select pg_temp.ok(not exists (select 1 from public.chat_rate where key like '%0877777771%' or key like '%1.1.1.1%'), 'phone: numbers and addresses are not stored');
rollback;
