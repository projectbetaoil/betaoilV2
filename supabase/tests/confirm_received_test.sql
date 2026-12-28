\set ON_ERROR_STOP 1
-- ลูกค้ากดได้รับสินค้าแล้ว: เฉพาะออเดอร์ที่ส่งแล้ว และต้องมี token
reset role; reset request.jwt.sub;
begin;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
create or replace function pg_temp.err(no text, tk uuid) returns text language plpgsql as $$ begin perform public.customer_confirm_received(no, tk); return null; exception when sqlstate 'P0001' then return sqlerrm; end $$;
insert into public.orders (order_no, public_token, payment_method, customer_name, phone, address_line, subdistrict, district, province, postcode, subtotal, total, pdpa_consent_at, pdpa_version, status, shipped_at, tracking_no)
values ('BO-RRRRA2', '00000000-0000-4000-8000-0000000000a2', 'cod', 'ก', '0877777772', 'ก', 'ก', 'ข', 'ค', '10510', 1790, 1790, now(), 't', 'shipped', now(), 'TH1'),
       ('BO-RRRRA3', '00000000-0000-4000-8000-0000000000a3', 'cod', 'ก', '0877777772', 'ก', 'ก', 'ข', 'ค', '10510', 1790, 1790, now(), 't', 'packing', null, null);
set local role anon;
select pg_temp.ok(pg_temp.err('BO-RRRRA2', '00000000-0000-4000-8000-0000000000a3') = 'not_found', 'received: wrong token refused');
select pg_temp.ok(pg_temp.err('BO-RRRRA3', '00000000-0000-4000-8000-0000000000a3') = 'not_shipped', 'received: not shipped yet refused');
select pg_temp.ok(v ->> 'status' = 'delivered' and (v ->> 'can_refund')::boolean and v ->> 'payment_status' = 'unpaid', 'received: delivered, refund open, payment untouched')
  from public.customer_confirm_received('BO-RRRRA2', '00000000-0000-4000-8000-0000000000a2') v;
reset role;
update public.orders set delivered_at = now() - interval '3 days' where order_no = 'BO-RRRRA2';
set local role anon;
select pg_temp.ok((v ->> 'delivered_at')::timestamptz < now() - interval '2 days', 'received: tapping again changes nothing')
  from public.customer_confirm_received('BO-RRRRA2', '00000000-0000-4000-8000-0000000000a2') v;
reset role;
select pg_temp.ok((select count(*) = 1 from public.order_events e join public.orders o on o.id = e.order_id where o.order_no = 'BO-RRRRA2' and e.actor = 'customer'), 'received: one event, by the customer');
rollback;
