\set ON_ERROR_STOP 1
-- แนบสลิป + ข้อมูลที่ส่งให้ order-worker (ข้อความออเดอร์เข้ากลุ่ม Lark)
reset role; reset request.jwt.sub;
begin;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
insert into public.orders (order_no, public_token, payment_method, customer_name, phone, address_line, subdistrict, district, province, postcode, subtotal, total, pdpa_consent_at, pdpa_version)
values ('BO-SSSSS2', '99999999-9999-4999-8999-999999999992', 'promptpay', 'ทดสอบ สลิป', '0999999999', '76/4 ถนนรามคำแหง', 'มีนบุรี', 'มีนบุรี', 'กรุงเทพมหานคร', '10510', 1790, 1790, now(), 't'),
       ('BO-SSSSS3', '99999999-9999-4999-8999-999999999993', 'cod', 'ทดสอบ ปลายทาง', '0999999998', '1 ถนนทดสอบ', 'มีนบุรี', 'มีนบุรี', 'กรุงเทพมหานคร', '10510', 1790, 1790, now(), 't');
\set tok '99999999-9999-4999-8999-999999999992'
select pg_temp.ok(public.can_upload_slip(:'tok' || '/a.jpg'), 'slip: transfer order can upload');
select pg_temp.ok(not public.can_upload_slip('99999999-9999-4999-8999-999999999993/a.jpg'), 'slip: cash on delivery cannot upload');
insert into storage.objects (bucket_id, name) values ('payment-slips', :'tok' || '/a.jpg');
select public.attach_slip(:'tok', :'tok' || '/a.jpg');
select public.attach_slip(:'tok', :'tok' || '/a.jpg');
select pg_temp.ok((select count(*) from public.order_events e join public.orders o on o.id = e.order_id where o.order_no = 'BO-SSSSS2' and e.type = 'payment.slip_uploaded') = 1, 'slip: same picture twice alerts once');
select pg_temp.ok((select payment_status = 'slip_uploaded' and slip_path is not null from public.orders where order_no = 'BO-SSSSS2'), 'slip: saved on the order');
select pg_temp.ok((select j -> 'order' ->> 'address_line' = '76/4 ถนนรามคำแหง' and j -> 'order' ->> 'postcode' = '10510' and j -> 'order' ->> 'created_at' is not null and j -> 'event' -> 'payload' ->> 'path' like '%/a.jpg'
  from jsonb_array_elements(public.claim_jobs(100)) j where j -> 'order' ->> 'order_no' = 'BO-SSSSS2' and j -> 'event' ->> 'type' = 'payment.slip_uploaded'), 'slip: worker gets address, time and picture');
insert into storage.objects (bucket_id, name) select 'payment-slips', :'tok' || '/' || n || '.jpg' from generate_series(1, 4) n;
select pg_temp.ok(not public.can_upload_slip(:'tok' || '/z.jpg'), 'slip: sixth picture refused');
update public.orders set status = 'cancelled' where order_no = 'BO-SSSSS2';
do $$ begin perform public.attach_slip('99999999-9999-4999-8999-999999999992', '99999999-9999-4999-8999-999999999992/1.jpg'); raise exception 'FAIL: cancelled order'; exception when sqlstate 'P0001' then if sqlerrm <> 'invalid_slip' then raise; end if; raise notice 'ok: slip: cancelled order refused'; end $$;
set local role anon;
do $$ begin perform public.claim_jobs(1); raise exception 'FAIL: anon claim_jobs'; exception when insufficient_privilege then raise notice 'ok: slip: anon cannot read customer details'; end $$;
rollback;
