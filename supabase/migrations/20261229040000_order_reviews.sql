-- ============================================================
-- รีวิวจากผู้ซื้อ: ลูกค้าที่ได้รับสินค้าแล้วให้ดาว เขียนรีวิว และแนบรูปได้จากหน้า /orders/
-- - 1 ออเดอร์ + 1 สินค้า = 1 รีวิว · เขียนได้เฉพาะออเดอร์ที่ "ได้รับแล้ว" และต้องมี token ของออเดอร์ (ล็อกอินหรือไม่ก็ได้)
-- - ส่งแล้วขึ้นหน้าสินค้าทันที ร้านซ่อนทีหลังได้ (เจ้าของร้านเลือก 29 ธ.ค. 2569) · ร้านซ่อนแล้ว ลูกค้าแก้ข้อความก็ยังซ่อนอยู่ จนกว่าร้านจะกดแสดง
-- - หน้าเว็บสาธารณะได้แค่ ดาว ข้อความ รูป ชื่อที่ลูกค้าตั้งเอง จังหวัด เดือนที่รีวิว · ไม่มีเลขออเดอร์ ชื่อจริง หรือเบอร์
-- - รูปอยู่ใน bucket ส่วนตัว คนทั่วไปเปิดได้เฉพาะรูปของรีวิวที่ไม่ได้ซ่อน
-- ลำดับขึ้นระบบ: ไฟล์นี้ก่อน แล้วค่อยหน้าเว็บ (หน้าเว็บซ่อนส่วนรีวิวเองถ้ายังไม่มีไฟล์นี้)
-- ============================================================
create table public.order_reviews (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  product_id bigint not null references public.products (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  tags text[] not null default '{}',
  body text check (char_length(body) between 1 and 1000),
  display_name text check (char_length(display_name) between 1 and 40),
  -- โฟลเดอร์ที่รับรูปรอบถัดไป เห็นเฉพาะเจ้าของออเดอร์ · เปลี่ยนใหม่ทุกครั้งที่ผูกรูป คนที่เห็นที่อยู่รูปบนเว็บจึงอัปโหลดใส่ไม่ได้
  photo_key uuid not null default gen_random_uuid() unique,
  photo_rounds smallint not null default 0,
  photos text[] not null default '{}' check (cardinality(photos) <= 3),
  status text not null default 'public' check (status in ('public', 'hidden')),
  shop_note text check (char_length(shop_note) <= 300),       -- เหตุผลที่ซ่อน ลูกค้าเห็น
  decided_by text,
  seen_at timestamptz,                                       -- ร้านดูแล้ว (null = ใหม่ หรือลูกค้าเพิ่งแก้)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, product_id)
);
create index order_reviews_public_idx on public.order_reviews (product_id, id desc) where status = 'public';
alter table public.order_reviews enable row level security;
revoke all on public.order_reviews from anon, authenticated;
grant all on public.order_reviews to service_role;

-- ---------- รูปรีวิว ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', false, 5242880, array['image/jpeg']) on conflict (id) do nothing;

create function public.can_upload_review_photo(object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select object_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
    and exists (select 1 from public.order_reviews r where r.photo_key::text = split_part(object_name, '/', 1) and r.photo_rounds < 10)
    and (select count(*) from storage.objects s where s.bucket_id = 'review-photos' and split_part(s.name, '/', 1) = split_part(object_name, '/', 1)) < 6;
$$;
create function public.review_photo_public(object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.order_reviews r
    where r.status = 'public' and r.photos @> array[object_name]);
$$;
create policy "Buyers upload review photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'review-photos' and public.can_upload_review_photo(name));
create policy "Anyone reads shown review photos" on storage.objects for select to anon, authenticated
  using (bucket_id = 'review-photos' and public.review_photo_public(name));
create policy "Admins read review photos" on storage.objects for select to authenticated
  using (bucket_id = 'review-photos' and public.is_admin());

-- ---------- ลูกค้า ----------
-- ใบออเดอร์ของลูกค้า: เพิ่ม reviews (เห็นเฉพาะคนที่มี token ของออเดอร์) ที่เหลือเหมือนเดิมทุกช่อง
create or replace function public.order_public_view(p_id bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'order_no', o.order_no,
    'token', o.public_token,
    'status', o.status,
    'payment_method', o.payment_method,
    'payment_status', o.payment_status,
    'province', o.province,
    'subtotal', o.subtotal, 'shipping_fee', o.shipping_fee, 'cod_fee', o.cod_fee, 'discount', o.discount, 'total', o.total,
    'carrier', o.carrier,
    'tracking_no', o.tracking_no,
    'created_at', o.created_at,
    'confirmed_at', o.confirmed_at,
    'shipped_at', o.shipped_at,
    'delivered_at', o.delivered_at,
    'cancelled_at', o.cancelled_at,
    'cancelled_by', o.cancelled_by,
    'refund_status', o.refund_status,
    'refund_reason', o.refund_reason,
    'refund_note', o.refund_note,
    'refund_requested_at', o.refund_requested_at,
    'refund_updated_at', o.refund_updated_at,
    'refund_until', public.refund_until(o),
    'auto_deliver_at', public.auto_deliver_at(o),
    'courier_status', o.courier_status,
    'can_cancel', public.can_customer_cancel(o),
    'can_refund', public.can_customer_refund(o),
    'items', (select jsonb_agg(jsonb_build_object('sku', sku, 'label', label, 'qty', qty, 'line_total', line_total) order by id)
              from public.order_items where order_id = o.id),
    'history', (select jsonb_agg(jsonb_build_object('status', e.payload ->> 'to', 'at', e.created_at) order by e.id)
                from public.order_events e where e.order_id = o.id and e.type = 'order.status_changed'),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('slug', d.slug, 'rating', r.rating, 'tags', r.tags, 'body', r.body, 'name', r.display_name,
                  'photo_key', r.photo_key, 'photos', r.photos, 'status', r.status, 'note', r.shop_note) order by r.id), '[]'::jsonb)
                from public.order_reviews r join public.products d on d.id = r.product_id where r.order_id = o.id)
  )
  from public.orders o where o.id = p_id;
$$;

-- p: { slug, rating, tags[], body, name } · ส่งซ้ำ = แก้รีวิวเดิม (รูปเดิมยังอยู่) · รีวิวที่ร้านซ่อนไว้ แก้แล้วยังซ่อน รอร้านดูใหม่
create function public.customer_save_review(p_order_no text, p_token uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  o public.orders; v_product bigint;
  v_tags text[];
  v_body text := nullif(btrim(coalesce(p ->> 'body', '')), '');
  v_name text := nullif(btrim(regexp_replace(coalesce(p ->> 'name', ''), '\s+', ' ', 'g')), '');
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) and public_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status <> 'delivered' then raise exception 'not_delivered' using errcode = 'P0001'; end if;
  select k.product_id into v_product from public.order_items i
    join public.product_packages k on k.id = i.package_id join public.products d on d.id = k.product_id
   where i.order_id = o.id and d.slug = p ->> 'slug' limit 1;
  if v_product is null then raise exception 'not_in_order' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'rating', '') !~ '^[1-5]$' then raise exception 'rating_required' using errcode = 'P0001'; end if;
  if char_length(v_body) > 1000 or char_length(v_name) > 40 then raise exception 'too_long' using errcode = 'P0001'; end if;
  -- เก็บเฉพาะป้ายที่ระบบรู้จัก (หน้าเว็บแปลเป็นข้อความเอง ดู src/lib/reviews.ts)
  if jsonb_typeof(p -> 'tags') = 'array' then
    select array_agg(distinct x) into v_tags from jsonb_array_elements_text(p -> 'tags') x
     where x in ('fast', 'packed', 'genuine', 'easy', 'service', 'value', 'slow', 'damaged', 'hard', 'reply');
  end if;

  insert into public.order_reviews (order_id, product_id, rating, tags, body, display_name)
  values (o.id, v_product, (p ->> 'rating')::smallint, coalesce(v_tags, '{}'), v_body, v_name)
  on conflict (order_id, product_id) do update set
    rating = excluded.rating, tags = excluded.tags, body = excluded.body, display_name = excluded.display_name,
    seen_at = null, updated_at = now();
  return public.order_public_view(o.id);
end;
$$;

-- ผูกรูปกับรีวิว (อัปโหลดเข้าโฟลเดอร์ photo_key ก่อน) · ส่งรายการทั้งหมดที่ต้องการเก็บ (รูปเดิมหรือรูปใหม่) ไม่เกิน 3 รูป
create function public.customer_set_review_photos(p_order_no text, p_token uuid, p_slug text, p_paths text[])
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare o public.orders; r public.order_reviews; v_paths text[] := coalesce(p_paths, '{}');
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) and public_token = p_token;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select t.* into r from public.order_reviews t join public.products d on d.id = t.product_id
   where t.order_id = o.id and d.slug = p_slug for update of t;
  if r.id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if cardinality(v_paths) > 3 or exists (
    select 1 from unnest(v_paths) x where x is null or (x <> all (r.photos) and (split_part(x, '/', 1) <> r.photo_key::text
      or not exists (select 1 from storage.objects s where s.bucket_id = 'review-photos' and s.name = x)))
  ) then raise exception 'invalid_photo' using errcode = 'P0001'; end if;
  update public.order_reviews set photos = v_paths, photo_key = gen_random_uuid(), photo_rounds = r.photo_rounds + 1, seen_at = null, updated_at = now() where id = r.id;
  return public.order_public_view(o.id);
end;
$$;

-- ---------- หน้าสินค้า ----------
create function public.product_reviews(p_slug text, p_before bigint default null, p_limit integer default 6)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with ok as (
    select r.*, o.province from public.order_reviews r
    join public.products d on d.id = r.product_id join public.orders o on o.id = r.order_id
    where d.slug = p_slug and r.status = 'public'
  )
  select jsonb_build_object(
    'count', (select count(*) from ok),
    'average', (select round(avg(rating), 1) from ok),
    'stars', (select jsonb_agg((select count(*) from ok where rating = n) order by n desc) from generate_series(1, 5) n),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'rating', x.rating, 'tags', x.tags, 'body', x.body,
        'name', x.display_name, 'province', x.province, 'photos', x.photos, 'at', x.created_at) order by x.id desc)
      from (select * from ok where p_before is null or id < p_before order by id desc limit least(greatest(coalesce(p_limit, 6), 1), 20)) x), '[]'::jsonb));
$$;

-- ---------- แอดมิน ----------
-- p_view: new = ร้านยังไม่ได้ดู · public · hidden · ว่าง = ทั้งหมด
create function public.admin_reviews(p_view text default null, p_before bigint default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'counts', (select jsonb_build_object('new', count(*) filter (where seen_at is null), 'public', count(*) filter (where status = 'public'), 'hidden', count(*) filter (where status = 'hidden')) from public.order_reviews),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'order_no', x.order_no, 'customer_name', x.customer_name, 'product', x.name_th,
        'province', x.province, 'rating', x.rating, 'tags', x.tags, 'body', x.body, 'name', x.display_name, 'photos', x.photos,
        'status', x.status, 'shop_note', x.shop_note, 'seen', x.seen_at is not null, 'at', x.created_at, 'updated_at', x.updated_at) order by x.id desc)
      from (select r.*, o.order_no, o.customer_name, o.province, d.name_th from public.order_reviews r
            join public.orders o on o.id = r.order_id join public.products d on d.id = r.product_id
            where (p_view is null or r.status = p_view or (p_view = 'new' and r.seen_at is null)) and (p_before is null or r.id < p_before)
            order by r.id desc limit least(greatest(coalesce(p_limit, 50), 1), 100)) x), '[]'::jsonb));
end;
$$;

-- public = แสดง (หรือรับทราบว่าดูแล้ว) · hidden = ซ่อน ต้องมีเหตุผล
-- p_seen = updated_at ที่จอแสดงอยู่: ลูกค้าแก้รีวิวระหว่างนั้น = ไม่ให้กดแสดงข้อความที่ร้านยังไม่ได้อ่าน (ซ่อนได้เสมอ)
create function public.admin_set_review(p_id bigint, p_status text, p_seen timestamptz, p_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_actor text := public.require_admin(); r public.order_reviews; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_status is null or p_status not in ('public', 'hidden') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  select * into r from public.order_reviews where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_status = 'public' and r.updated_at is distinct from p_seen then raise exception 'review_changed' using errcode = 'P0001'; end if;
  if p_status = 'hidden' and v_note is null then raise exception 'note_required' using errcode = 'P0001'; end if;
  update public.order_reviews set status = p_status, shop_note = case when p_status = 'hidden' then left(v_note, 300) end,
    decided_by = v_actor, seen_at = now() where id = r.id;
end;
$$;

-- ---------- สิทธิ์ ----------
revoke all on function public.can_upload_review_photo(text), public.review_photo_public(text),
  public.customer_save_review(text, uuid, jsonb), public.customer_set_review_photos(text, uuid, text, text[]),
  public.product_reviews(text, bigint, integer) from public;
grant execute on function public.can_upload_review_photo(text), public.review_photo_public(text),
  public.customer_save_review(text, uuid, jsonb), public.customer_set_review_photos(text, uuid, text, text[]),
  public.product_reviews(text, bigint, integer) to anon, authenticated, service_role;
revoke all on function public.admin_reviews(text, bigint, integer), public.admin_set_review(bigint, text, timestamptz, text) from public, anon;
grant execute on function public.admin_reviews(text, bigint, integer), public.admin_set_review(bigint, text, timestamptz, text) to authenticated, service_role;
