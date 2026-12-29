\set ON_ERROR_STOP 1
-- รีวิวจากผู้ซื้อ: เฉพาะออเดอร์ที่ได้รับแล้ว ขึ้นเว็บทันที ร้านซ่อนได้ และไม่มีข้อมูลส่วนตัวหลุดไปหน้าสาธารณะ
reset role; reset request.jwt.sub;
begin;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
insert into public.orders (order_no, public_token, payment_method, customer_name, phone, address_line, subdistrict, district, province, postcode, subtotal, total, pdpa_consent_at, pdpa_version, status, delivered_at)
values ('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', 'cod', 'สมหญิง ชื่อจริง', '0877777773', 'ก', 'ก', 'ข', 'ชลบุรี', '10510', 1790, 1790, now(), 't', 'delivered', now()),
       ('BO-VVVVA3', '00000000-0000-4000-8000-0000000000b3', 'cod', 'ก', '0877777773', 'ก', 'ก', 'ข', 'ค', '10510', 1790, 1790, now(), 't', 'shipped', null);
insert into public.order_items (order_id, package_id, sku, label, box_count, unit_price, qty, line_total)
select o.id, k.id, 'beta-oil:' || k.box_count, 'x', k.box_count, 1790, 1, 1790 from public.orders o, lateral (select k.* from public.product_packages k join public.products d on d.id = k.product_id where d.slug = 'beta-oil' order by k.id limit 1) k where o.order_no like 'BO-VVVVA_';
insert into auth.users values ('00000000-0000-4000-8000-0000000000ad', 'rv@test') on conflict do nothing;
insert into public.admins (user_id) values ('00000000-0000-4000-8000-0000000000ad') on conflict do nothing;
set local role anon;
select pg_temp.ok(pg_temp.err($$select public.customer_save_review('BO-VVVVA3', '00000000-0000-4000-8000-0000000000b3', '{"slug":"beta-oil","rating":5}')$$) = 'not_delivered', 'review: not received yet refused');
select pg_temp.ok(pg_temp.err($$select public.customer_save_review('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b3', '{"slug":"beta-oil","rating":5}')$$) = 'not_found', 'review: wrong token refused');
select pg_temp.ok(pg_temp.err($$select public.customer_save_review('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', '{"slug":"beta-herb","rating":5}')$$) = 'not_in_order', 'review: product not bought refused');
select pg_temp.ok(pg_temp.err($$select public.customer_save_review('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', '{"slug":"beta-oil","rating":6}')$$) = 'rating_required', 'review: six stars refused');
select pg_temp.ok(v -> 'reviews' -> 0 ->> 'status' = 'public' and v -> 'reviews' -> 0 -> 'tags' = '["fast"]', 'review: saved, unknown tag dropped')
  from public.customer_save_review('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', '{"slug":"beta-oil","rating":4,"tags":["fast","<b>"],"body":" ส่งไว ","name":"หญิง"}') v;
select pg_temp.ok((public.product_reviews('beta-oil') ->> 'count')::int = 1, 'review: on the product page at once');
select pg_temp.ok(pg_temp.err('select * from public.order_reviews') like 'permission denied%', 'review: table closed to the public');
select pg_temp.ok(pg_temp.err('select public.admin_reviews()') like 'permission denied%', 'review: anon cannot open admin list');
reset role;
select photo_key as key from public.order_reviews order by id desc limit 1 \gset
\set pic :key '/00000000-0000-4000-8000-0000000000f1.jpg'
select pg_temp.ok(public.can_upload_review_photo(:'pic') and not public.can_upload_review_photo('00000000-0000-4000-8000-0000000000f9/00000000-0000-4000-8000-0000000000f1.jpg'), 'review: photos only into own folder');
select pg_temp.ok(pg_temp.err(format($$select public.customer_set_review_photos('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', 'beta-oil', array[%L])$$, :'pic')) = 'invalid_photo', 'review: photo that was never uploaded refused');
insert into storage.objects (bucket_id, name) values ('review-photos', :'pic');
select public.customer_set_review_photos('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', 'beta-oil', array[:'pic']);
select pg_temp.ok(public.review_photo_public(:'pic') and not public.can_upload_review_photo(:'pic'), 'review: photo is public, and its visible folder takes no more uploads');
select pg_temp.ok(v -> 'reviews' -> 0 -> 'photos' ->> 0 = :'pic', 'review: editing the text keeps the photo') from public.customer_save_review('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', '{"slug":"beta-oil","rating":4,"body":"ส่งไวมาก","name":"หญิง"}') v;
select pg_temp.ok(v -> 'reviews' -> 0 -> 'photos' ->> 0 = :'pic', 'review: an old photo can be kept') from public.customer_set_review_photos('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', 'beta-oil', array[:'pic']) v;
set local role anon;
select pg_temp.ok((v ->> 'count')::int = 1 and (v ->> 'average')::numeric = 4 and v -> 'stars' = '[0,1,0,0,0]' and v -> 'items' -> 0 ->> 'body' = 'ส่งไวมาก', 'review: one review, average and stars') from public.product_reviews('beta-oil') v;
select pg_temp.ok(v::text not like '%สมหญิง%' and v::text not like '%0877777773%' and v::text not like '%BO-VVVV%' and v::text not like '%0000000000b2%', 'review: no real name, phone, order number or token in public') from public.product_reviews('beta-oil') v;
reset role;
select id as rid, updated_at as seen from public.order_reviews order by id desc limit 1 \gset
set local request.jwt.sub = '00000000-0000-4000-8000-0000000000ad'; set local role authenticated;
select pg_temp.ok(v -> 'reviews' -> 0 ->> 'order_no' = 'BO-VVVVA2' and (v -> 'counts' ->> 'new')::int = 1, 'review: shop sees it as new') from public.admin_reviews('new') v;
select pg_temp.ok(pg_temp.err(format('select public.admin_set_review(%s, ''hidden'', %L)', :rid, :'seen')) = 'note_required', 'review: hiding needs a reason');
select public.admin_set_review(:rid, 'hidden', :'seen', 'อ้างว่ารักษาโรค');
select pg_temp.ok((public.admin_reviews('new') -> 'counts' ->> 'new')::int = 0, 'review: no longer new');
reset role; reset request.jwt.sub; set local role anon;
select pg_temp.ok((public.product_reviews('beta-oil') ->> 'count')::int = 0 and not public.review_photo_public(:'pic'), 'review: hidden from the page, photo too');
select pg_temp.ok(v -> 'reviews' -> 0 ->> 'status' = 'hidden' and v -> 'reviews' -> 0 ->> 'note' = 'อ้างว่ารักษาโรค', 'review: customer edit does not undo the hiding')
  from public.customer_save_review('BO-VVVVA2', '00000000-0000-4000-8000-0000000000b2', '{"slug":"beta-oil","rating":5}') v;
reset role; update public.order_reviews set updated_at = now() + interval '1 second' where id = :rid;
set local request.jwt.sub = '00000000-0000-4000-8000-0000000000ad'; set local role authenticated;
select pg_temp.ok(pg_temp.err(format('select public.admin_set_review(%s, ''public'', %L)', :rid, :'seen')) = 'review_changed', 'review: cannot show a version the shop has not read');
reset role; reset request.jwt.sub;
rollback;
