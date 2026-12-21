-- ============================================================
-- Migration: ระบบหลังบ้าน (back office)
--
-- แบ่งตามโดเมน (DDD) ในฐานข้อมูลเดียว
--   • Ordering   : orders, order_items  สร้างออเดอร์แบบกันซ้ำ (idempotent) + กฎเปลี่ยนสถานะ
--   • Inventory  : inventory, stock_movements  ตัดสต็อกแบบขายเกินไม่ได้ คืนสต็อกเมื่อยกเลิก
--   • Events     : order_events (ประวัติ = สิ่งที่เกิดขึ้น) + jobs (คิวงานทำทีหลัง)
--                  บันทึกใน transaction เดียวกับออเดอร์ (transactional outbox) ออเดอร์ไม่หายแม้ LINE/ขนส่งล่ม
--   • Admin      : admins + ฟังก์ชัน admin_* (ต้องล็อกอิน Supabase Auth และอยู่ในตาราง admins)
--   • Tracking   : track_order / track_orders ให้ลูกค้าดูสถานะจริงที่ /orders/
--
-- เพิ่มอย่างเดียว ไม่ลบคอลัมน์หรือข้อมูลเดิม
-- ============================================================

-- ------------------------------------------------------------
-- 0) ค่าตั้งร้านเพิ่มเติม
-- ------------------------------------------------------------
alter table public.shop_settings
  add column max_orders_per_minute integer not null default 600 check (max_orders_per_minute > 0), -- กันสแปม (ทั้งร้าน)
  add column low_stock_at integer not null default 20 check (low_stock_at >= 0);                    -- แจ้งเตือนเมื่อสต็อกเหลือน้อยกว่า (กล่อง)

-- ------------------------------------------------------------
-- 1) Ordering: คอลัมน์ใหม่ของ orders
-- ------------------------------------------------------------
alter table public.orders
  add column idempotency_key uuid unique,                       -- กุญแจกันกดซ้ำ/เน็ตหลุดแล้วส่งซ้ำ (เบราว์เซอร์สร้าง)
  add column channel text not null default 'web' check (channel in ('web', 'line', 'admin')),
  add column lang text not null default 'th' check (lang in ('th', 'en')),
  add column promo_code text check (char_length(promo_code) <= 40), -- โค้ดที่ลูกค้ากรอก (ร้านตรวจเอง)
  add column discount numeric(12, 2) not null default 0 check (discount >= 0),
  add column carrier text check (char_length(carrier) <= 40),
  add column confirmed_at timestamptz,
  add column shipped_at timestamptz,
  add column delivered_at timestamptz,
  add column cancelled_at timestamptz,
  add column cancel_reason text check (char_length(cancel_reason) <= 300),
  add constraint orders_tracking_len check (char_length(tracking_no) <= 40),
  add constraint orders_admin_note_len check (char_length(admin_note) <= 1000);

create index orders_status_created_idx on public.orders (status, created_at desc);

-- เลขคำสั่งซื้อรูปแบบเดียวกับหน้าเว็บ: BO-XXXXXX (ไม่มี 0/O 1/I/L ลูกค้าพิมพ์ตามง่าย)
create function public.order_no_valid(v text)
returns boolean language sql immutable set search_path = ''
as $$ select v ~ '^BO-[A-HJ-NP-Z2-9]{6}$' $$;

create function public.gen_order_no()
returns text language plpgsql volatile set search_path = ''
as $$
declare
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v text;
  b bytea;
begin
  loop
    b := uuid_send(gen_random_uuid());   -- สุ่มแบบปลอดภัย (เดาไม่ได้) ไม่ใช้ random()
    v := 'BO-';
    for i in 0..5 loop
      v := v || substr(abc, 1 + get_byte(b, i) % 31, 1);
    end loop;
    exit when not exists (select 1 from public.orders where order_no = v);
  end loop;
  return v;
end;
$$;

-- ------------------------------------------------------------
-- 2) Inventory: สต็อกต่อสินค้า (หน่วย = กล่อง)
--    สินค้าที่ไม่มีแถวในตารางนี้ = ไม่นับสต็อก (ขายได้ไม่จำกัด)
--    on_hand >= 0 บังคับที่ฐานข้อมูล + ตัดด้วย UPDATE แบบมีเงื่อนไข จึงขายเกินไม่ได้แม้มีคนสั่งพร้อมกันมาก
-- ------------------------------------------------------------
create table public.inventory (
  product_id bigint primary key references public.products (id) on delete restrict,
  on_hand integer not null check (on_hand >= 0),
  updated_at timestamptz not null default now()
);
create trigger inventory_set_updated_at before update on public.inventory
for each row execute function public.set_updated_at();

create table public.stock_movements (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products (id) on delete restrict,
  order_id bigint references public.orders (id) on delete set null,
  delta integer not null,                                   -- ลบ = ออก, บวก = เข้า
  reason text not null check (reason in ('order', 'cancel', 'restock', 'adjust')),
  note text check (char_length(note) <= 300),
  actor text not null default 'system',
  created_at timestamptz not null default now()
);
create index stock_movements_product_idx on public.stock_movements (product_id, created_at desc);
create index stock_movements_order_idx on public.stock_movements (order_id);

-- ------------------------------------------------------------
-- 3) Events + คิวงาน
-- ------------------------------------------------------------
create table public.order_events (
  id bigint generated always as identity primary key,
  order_id bigint references public.orders (id) on delete cascade,
  type text not null,              -- order.placed, order.status_changed, order.shipped, payment.updated, stock.low, ...
  payload jsonb not null default '{}'::jsonb,
  actor text not null default 'system',  -- customer | system | admin:<uuid>
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, id);

create table public.jobs (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.order_events (id) on delete cascade,
  handler text not null,           -- notify_admin, track_shipment, ...
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'skipped', 'dead')),
  attempts integer not null default 0,
  run_after timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
-- index เฉพาะงานที่ยังต้องทำ: ตารางโตแค่ไหนก็ยังหยิบงานได้เร็ว
create index jobs_ready_idx on public.jobs (run_after, id) where status in ('pending', 'running');
create index jobs_event_idx on public.jobs (event_id);

-- ใครรับเหตุการณ์ไหน (เพิ่มตัวรับใหม่ = เพิ่มบรรทัดที่นี่ + เขียน handler ใน supabase/functions/order-worker)
create function public.handlers_for(p_type text)
returns text[] language sql immutable set search_path = ''
as $$
  select case p_type
    when 'order.placed' then array['notify_admin']
    when 'order.cancelled' then array['notify_admin']
    when 'payment.slip_uploaded' then array['notify_admin']
    when 'order.shipped' then array['track_shipment']
    when 'stock.low' then array['notify_admin']
    else array[]::text[]
  end
$$;

-- ประกาศเหตุการณ์: บันทึกประวัติ + สร้างงานในคิว (อยู่ใน transaction ของผู้เรียก)
create function public.emit_event(p_order_id bigint, p_type text, p_payload jsonb, p_actor text)
returns bigint language plpgsql set search_path = ''
as $$
declare v_id bigint;
begin
  insert into public.order_events (order_id, type, payload, actor)
  values (p_order_id, p_type, coalesce(p_payload, '{}'::jsonb), coalesce(p_actor, 'system'))
  returning id into v_id;
  insert into public.jobs (event_id, handler)
  select v_id, h from unnest(public.handlers_for(p_type)) h;
  return v_id;
end;
$$;

-- ------------------------------------------------------------
-- 4) Inventory: ตัด/คืนสต็อกของออเดอร์ (เรียงตาม product_id กัน deadlock)
-- ------------------------------------------------------------
create function public.reserve_stock(p_order_id bigint)
returns void language plpgsql set search_path = ''
as $$
declare
  r record;
  v_left integer;
  v_low integer := (select low_stock_at from public.shop_settings where id);
begin
  for r in
    select pk.product_id, sum(oi.box_count * oi.qty)::integer as boxes
    from public.order_items oi join public.product_packages pk on pk.id = oi.package_id
    where oi.order_id = p_order_id
    group by pk.product_id order by pk.product_id
  loop
    if not exists (select 1 from public.inventory where product_id = r.product_id) then continue; end if; -- ไม่นับสต็อก
    update public.inventory set on_hand = on_hand - r.boxes
     where product_id = r.product_id and on_hand >= r.boxes
    returning on_hand into v_left;
    if not found then raise exception 'out_of_stock' using errcode = 'P0001'; end if;
    insert into public.stock_movements (product_id, order_id, delta, reason)
    values (r.product_id, p_order_id, -r.boxes, 'order');
    if v_left < v_low and v_left + r.boxes >= v_low then
      perform public.emit_event(null, 'stock.low', jsonb_build_object('product_id', r.product_id, 'on_hand', v_left), 'system');
    end if;
  end loop;
end;
$$;

create function public.release_stock(p_order_id bigint, p_actor text)
returns void language plpgsql set search_path = ''
as $$
declare r record;
begin
  -- คืนเท่าที่เคยตัดจริงของออเดอร์นี้ (ยกเลิกซ้ำก็ไม่คืนเกิน)
  for r in
    select product_id, -sum(delta)::integer as boxes
    from public.stock_movements where order_id = p_order_id
    group by product_id having sum(delta) < 0 order by product_id
  loop
    update public.inventory set on_hand = on_hand + r.boxes where product_id = r.product_id;
    insert into public.stock_movements (product_id, order_id, delta, reason, actor)
    values (r.product_id, p_order_id, r.boxes, 'cancel', p_actor);
  end loop;
end;
$$;

-- ------------------------------------------------------------
-- 5) Ordering: place_order ฉบับใหม่ (ลายเซ็นเดิม สิทธิ์เดิม)
--    + idempotency_key: ส่งซ้ำได้ ได้ออเดอร์เดิมกลับไป ไม่สร้างใหม่
--    + order_no จากหน้าเว็บ (BO-XXXXXX) ใช้ได้ถ้ารูปแบบถูกและยังว่าง
--    + ตัดสต็อก + ประกาศเหตุการณ์ order.placed ใน transaction เดียว
-- ------------------------------------------------------------
create or replace function public.place_order(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shop_settings;
  c jsonb := p -> 'customer';
  v_key uuid;
  v_name text := btrim(coalesce(c ->> 'name', ''));
  v_phone text := regexp_replace(coalesce(c ->> 'phone', ''), '[^0-9]', '', 'g');
  v_email text := nullif(lower(btrim(coalesce(c ->> 'email', ''))), '');
  v_addr text := btrim(coalesce(c ->> 'address', ''));
  v_sub text := btrim(coalesce(c ->> 'subdistrict', ''));
  v_dist text := btrim(coalesce(c ->> 'district', ''));
  v_prov text := btrim(coalesce(c ->> 'province', ''));
  v_zip text := btrim(coalesce(c ->> 'postcode', ''));
  v_note text := nullif(btrim(coalesce(p ->> 'note', '')), '');
  v_method text := coalesce(p ->> 'payment_method', '');
  v_channel text := coalesce(nullif(p ->> 'channel', ''), 'web');
  v_lang text := case when p ->> 'lang' = 'en' then 'en' else 'th' end;
  v_promo text := nullif(upper(btrim(coalesce(p ->> 'promo_code', ''))), '');
  v_no text := upper(btrim(coalesce(p ->> 'order_no', '')));
  v_items jsonb := p -> 'items';
  v_item jsonb;
  v_pkg record;
  v_qty integer;
  v_subtotal numeric(12, 2) := 0;
  v_ship numeric(12, 2);
  v_cod numeric(12, 2) := 0;
  v_order public.orders;
  v_lines jsonb := '[]'::jsonb;
  v_seen bigint[] := '{}';
begin
  -- กันซ้ำ: กุญแจเดิม + เบอร์เดิม = คืนออเดอร์เดิม (ต้องเบอร์ตรงด้วย ไม่ให้ใครเอากุญแจคนอื่นมาดูออเดอร์)
  begin
    v_key := nullif(p ->> 'idempotency_key', '')::uuid;
  exception when others then
    raise exception 'invalid_key' using errcode = 'P0001';
  end;
  if v_key is not null then
    select * into v_order from public.orders where idempotency_key = v_key;
    if found then
      if v_order.phone <> v_phone then raise exception 'invalid_key' using errcode = 'P0001'; end if;
      return public.order_receipt(v_order.id);
    end if;
  end if;

  select * into s from public.shop_settings where id;
  if not s.accept_orders then raise exception 'orders_closed' using errcode = 'P0001'; end if;

  if coalesce((p ->> 'pdpa_consent')::boolean, false) is not true then
    raise exception 'consent_required' using errcode = 'P0001';
  end if;

  if char_length(v_name) not between 2 and 100 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if v_phone !~ '^0[0-9]{8,9}$' then raise exception 'invalid_phone' using errcode = 'P0001'; end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'invalid_email' using errcode = 'P0001';
  end if;
  if char_length(v_addr) not between 5 and 300 then raise exception 'invalid_address' using errcode = 'P0001'; end if;
  if char_length(v_sub) not between 2 and 100 then raise exception 'invalid_subdistrict' using errcode = 'P0001'; end if;
  if char_length(v_dist) not between 2 and 100 then raise exception 'invalid_district' using errcode = 'P0001'; end if;
  if char_length(v_prov) not between 2 and 60 then raise exception 'invalid_province' using errcode = 'P0001'; end if;
  if v_zip !~ '^[1-9][0-9]{4}$' then raise exception 'invalid_postcode' using errcode = 'P0001'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'invalid_note' using errcode = 'P0001'; end if;
  if v_promo is not null and (char_length(v_promo) > 40 or v_promo !~ '^[A-Z0-9_-]+$') then v_promo := null; end if;
  if v_channel not in ('web', 'line') then raise exception 'invalid_channel' using errcode = 'P0001'; end if;
  if v_method not in ('promptpay', 'cod', 'line', 'card') then raise exception 'invalid_method' using errcode = 'P0001'; end if;
  -- บัตร: ผ่านเว็บต้องเปิด gateway แล้ว · ผ่าน LINE ร้านส่งลิงก์ชำระเงินให้เอง
  if v_method = 'card' and not s.card_enabled and v_channel <> 'line' then raise exception 'method_unavailable' using errcode = 'P0001'; end if;
  if v_no <> '' and not public.order_no_valid(v_no) then raise exception 'invalid_order_no' using errcode = 'P0001'; end if;

  -- กันยิงรัวๆ: เบอร์เดียวกันไม่เกิน 3 ออเดอร์ใน 10 นาที, ทั้งร้านไม่เกิน max_orders_per_minute
  if (select count(*) from public.orders where phone = v_phone and created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.orders where created_at > now() - interval '1 minute') >= s.max_orders_per_minute then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) not between 1 and 10 then
    raise exception 'invalid_items' using errcode = 'P0001';
  end if;
  for v_item in select * from jsonb_array_elements(v_items) loop
    begin
      v_qty := (v_item ->> 'qty')::integer;
    exception when others then
      raise exception 'invalid_items' using errcode = 'P0001';
    end;
    if v_qty is null or v_qty not between 1 and 20 then raise exception 'invalid_items' using errcode = 'P0001'; end if;
    select pk.id, pk.box_count, pk.price, pr.name_th, pr.slug into v_pkg
    from public.product_packages pk join public.products pr on pr.id = pk.product_id
    where pr.status = 'active' and pk.is_active
      and pr.slug || ':' || pk.box_count = (v_item ->> 'sku');
    if not found or v_pkg.id = any(v_seen) then raise exception 'invalid_items' using errcode = 'P0001'; end if;
    v_seen := v_seen || v_pkg.id;
    v_subtotal := v_subtotal + v_pkg.price * v_qty;
    v_lines := v_lines || jsonb_build_object('package_id', v_pkg.id, 'sku', v_pkg.slug || ':' || v_pkg.box_count, 'name', v_pkg.name_th, 'box_count', v_pkg.box_count, 'price', v_pkg.price, 'qty', v_qty);
  end loop;

  v_ship := case when s.free_shipping_min is not null and v_subtotal >= s.free_shipping_min then 0 else s.shipping_fee end;
  if v_method = 'cod' then v_cod := s.cod_fee; end if;
  -- เลขจากหน้าเว็บถูกใช้ไปแล้ว (แทบเป็นไปไม่ได้) = ออกเลขใหม่ หน้าเว็บอ่านเลขจริงจากผลลัพธ์
  if v_no = '' or exists (select 1 from public.orders where order_no = v_no) then v_no := public.gen_order_no(); end if;

  begin
  insert into public.orders (
    order_no, idempotency_key, channel, lang, promo_code, payment_method, customer_name, phone, email,
    address_line, subdistrict, district, province, postcode, note,
    subtotal, shipping_fee, cod_fee, total, pdpa_consent_at, pdpa_version, marketing_consent
  ) values (
    v_no, v_key, v_channel, v_lang, v_promo, v_method, v_name, v_phone, v_email,
    v_addr, v_sub, v_dist, v_prov, v_zip, v_note,
    v_subtotal, v_ship, v_cod, v_subtotal + v_ship + v_cod, now(),
    left(coalesce(p ->> 'pdpa_version', 'unknown'), 40), coalesce((p ->> 'marketing_consent')::boolean, false)
  ) returning * into v_order;
  exception when unique_violation then
    -- กดส่ง 2 ครั้งพร้อมกันเป๊ะ: ครั้งที่สองได้ออเดอร์ของครั้งแรก
    select * into v_order from public.orders where idempotency_key = v_key;
    if found and v_order.phone = v_phone then return public.order_receipt(v_order.id); end if;
    raise exception 'try_again' using errcode = 'P0001';
  end;

  insert into public.order_items (order_id, package_id, sku, label, box_count, unit_price, qty, line_total)
  select v_order.id, (l ->> 'package_id')::bigint, l ->> 'sku', (l ->> 'name') || ' ' || (l ->> 'box_count') || ' กล่อง',
         (l ->> 'box_count')::integer, (l ->> 'price')::numeric, (l ->> 'qty')::integer,
         (l ->> 'price')::numeric * (l ->> 'qty')::integer
  from jsonb_array_elements(v_lines) l;

  perform public.reserve_stock(v_order.id);
  perform public.emit_event(v_order.id, 'order.placed',
    jsonb_build_object('order_no', v_order.order_no, 'total', v_order.total, 'channel', v_channel), 'customer');

  return public.order_receipt(v_order.id);
end;
$$;

-- สรุปที่คืนให้ลูกค้าหลังสั่ง (ไม่มีชื่อ/เบอร์/ที่อยู่)
create function public.order_receipt(p_id bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'order_no', o.order_no,
    'token', o.public_token,
    'status', o.status,
    'payment_method', o.payment_method,
    'subtotal', o.subtotal,
    'shipping_fee', o.shipping_fee,
    'cod_fee', o.cod_fee,
    'discount', o.discount,
    'total', o.total,
    'items', (select jsonb_agg(jsonb_build_object('sku', sku, 'label', label, 'qty', qty, 'unit_price', unit_price, 'line_total', line_total) order by id)
              from public.order_items where order_id = o.id),
    'created_at', o.created_at
  )
  from public.orders o where o.id = p_id;
$$;

-- ------------------------------------------------------------
-- 6) Tracking: ลูกค้าดูสถานะจริง (ต้องรู้ token จากเครื่องที่สั่ง หรือเลขออเดอร์ + เบอร์โทร)
-- ------------------------------------------------------------
create function public.order_public_view(p_id bigint)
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
    'items', (select jsonb_agg(jsonb_build_object('sku', sku, 'label', label, 'qty', qty, 'line_total', line_total) order by id)
              from public.order_items where order_id = o.id),
    'history', (select jsonb_agg(jsonb_build_object('status', e.payload ->> 'to', 'at', e.created_at) order by e.id)
                from public.order_events e where e.order_id = o.id and e.type = 'order.status_changed')
  )
  from public.orders o where o.id = p_id;
$$;

create function public.track_order(p_order_no text, p_token uuid default null, p_phone text default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_id bigint;
begin
  select id into v_id from public.orders
   where order_no = upper(btrim(p_order_no))
     and ((p_token is not null and public_token = p_token)
          or (p_phone is not null and phone = regexp_replace(p_phone, '[^0-9]', '', 'g')));
  if v_id is null then return null; end if;
  return public.order_public_view(v_id);
end;
$$;

-- อัปเดตทั้งรายการในเครื่องลูกค้าในครั้งเดียว: [{ "no": "BO-…", "token": "…" }, …] สูงสุด 30
create function public.track_orders(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 30 then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(public.order_public_view(o.id))
    from jsonb_array_elements(p) x
    join public.orders o on o.order_no = x ->> 'no'
      and o.public_token::text = x ->> 'token'
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------
-- 7) Admin
-- ------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  created_at timestamptz not null default now()
);

create function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create function public.require_admin()
returns text language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return 'admin:' || auth.uid()::text;
end;
$$;

-- กฎเปลี่ยนสถานะ (โดเมน Ordering): เดินหน้าตามลำดับ ยกเลิกได้ก่อนส่งของ
create function public.order_transition_ok(p_from text, p_to text)
returns boolean language sql immutable set search_path = ''
as $$
  select (p_from, p_to) in (
    ('new', 'confirmed'), ('new', 'cancelled'),
    ('confirmed', 'packing'), ('confirmed', 'shipped'), ('confirmed', 'cancelled'),
    ('packing', 'shipped'), ('packing', 'cancelled'),
    ('shipped', 'delivered')
  )
$$;

create function public.admin_order_view(p_id bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select to_jsonb(o) - 'public_token' - 'idempotency_key'
    || jsonb_build_object(
      'items', (select jsonb_agg(to_jsonb(i) order by i.id) from public.order_items i where i.order_id = o.id),
      'events', (select jsonb_agg(jsonb_build_object('type', e.type, 'payload', e.payload, 'actor', e.actor, 'at', e.created_at) order by e.id)
                 from public.order_events e where e.order_id = o.id),
      'next', (select coalesce(jsonb_agg(t), '[]'::jsonb) from unnest(array['confirmed', 'packing', 'shipped', 'delivered', 'cancelled']) t
               where public.order_transition_ok(o.status, t))
    )
  from public.orders o where o.id = p_id;
$$;

-- รายการออเดอร์: กรองสถานะ ค้นด้วยเลขออเดอร์/ชื่อ/เบอร์ แบ่งหน้าแบบ keyset (เร็วแม้มีหลายแสนแถว)
create function public.admin_list_orders(p_status text default null, p_q text default null, p_before bigint default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  perform public.require_admin();
  return jsonb_build_object(
    'orders', coalesce((
      select jsonb_agg(x order by x.id desc) from (
        select o.id, o.order_no, o.status, o.payment_method, o.payment_status, o.customer_name, o.phone, o.province,
               o.total, o.tracking_no, o.carrier, o.created_at,
               (select sum(qty) from public.order_items where order_id = o.id) as sets
        from public.orders o
        where (p_status is null or o.status = p_status)
          and (p_before is null or o.id < p_before)
          and (v_q is null
               or o.order_no = upper(v_q)
               or o.phone = regexp_replace(v_q, '[^0-9]', '', 'g')
               or o.customer_name ilike '%' || v_q || '%')
        order by o.id desc
        limit least(greatest(coalesce(p_limit, 50), 1), 200)
      ) x
    ), '[]'::jsonb),
    'counts', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.orders group by status) c)
  );
end;
$$;

create function public.admin_get_order(p_order_no text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_id bigint;
begin
  perform public.require_admin();
  select id into v_id from public.orders where order_no = upper(btrim(p_order_no));
  if v_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public.admin_order_view(v_id);
end;
$$;

-- เปลี่ยนสถานะ + เลขพัสดุ: ส่งของต้องมีเลขพัสดุ · ยกเลิกคืนสต็อก
create function public.admin_set_status(p_order_no text, p_status text, p_tracking_no text default null, p_carrier text default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  o public.orders;
  v_track text := nullif(upper(regexp_replace(coalesce(p_tracking_no, ''), '\s', '', 'g')), '');
  v_carrier text := nullif(btrim(coalesce(p_carrier, '')), '');
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  if p_status = o.status then
    -- สถานะเดิม: แก้เลขพัสดุอย่างเดียว (กรอกผิด)
    if o.status not in ('shipped', 'delivered') or v_track is null then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    update public.orders set tracking_no = v_track, carrier = coalesce(v_carrier, carrier) where id = o.id;
    perform public.emit_event(o.id, 'order.tracking_updated', jsonb_build_object('tracking_no', v_track, 'carrier', coalesce(v_carrier, o.carrier)), v_actor);
    return public.admin_order_view(o.id);
  end if;

  if not public.order_transition_ok(o.status, p_status) then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if p_status = 'shipped' and coalesce(v_track, o.tracking_no) is null then raise exception 'tracking_required' using errcode = 'P0001'; end if;

  update public.orders set
    status = p_status,
    tracking_no = case when p_status = 'shipped' then coalesce(v_track, tracking_no) else tracking_no end,
    carrier = case when p_status = 'shipped' then coalesce(v_carrier, carrier) else carrier end,
    confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
    shipped_at = case when p_status = 'shipped' then now() else shipped_at end,
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    cancel_reason = case when p_status = 'cancelled' then left(p_reason, 300) else cancel_reason end
  where id = o.id
  returning * into o;

  if p_status = 'cancelled' then perform public.release_stock(o.id, v_actor); end if;

  perform public.emit_event(o.id, 'order.status_changed', jsonb_build_object('to', p_status), v_actor);
  if p_status = 'shipped' then
    perform public.emit_event(o.id, 'order.shipped', jsonb_build_object('order_no', o.order_no, 'tracking_no', o.tracking_no, 'carrier', o.carrier), v_actor);
  elsif p_status = 'cancelled' then
    perform public.emit_event(o.id, 'order.cancelled', jsonb_build_object('order_no', o.order_no, 'reason', p_reason), v_actor);
  end if;
  return public.admin_order_view(o.id);
end;
$$;

-- ยืนยันยอด: แก้ค่าส่ง/ส่วนลด ได้ก่อนส่งของ แล้วคิดยอดรวมใหม่
create function public.admin_set_amounts(p_order_no text, p_shipping_fee numeric, p_discount numeric)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  o public.orders;
begin
  select * into o from public.orders where order_no = upper(btrim(p_order_no)) for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if o.status not in ('new', 'confirmed', 'packing') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if p_shipping_fee < 0 or p_discount < 0 or o.subtotal + p_shipping_fee + o.cod_fee - p_discount <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  update public.orders set shipping_fee = p_shipping_fee, discount = p_discount,
         total = subtotal + p_shipping_fee + cod_fee - p_discount
   where id = o.id;
  perform public.emit_event(o.id, 'order.amounts_changed', jsonb_build_object('shipping_fee', p_shipping_fee, 'discount', p_discount), v_actor);
  return public.admin_order_view(o.id);
end;
$$;

create function public.admin_set_payment(p_order_no text, p_payment_status text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  o public.orders;
begin
  if p_payment_status not in ('unpaid', 'paid', 'refunded', 'failed') then raise exception 'invalid_payment_status' using errcode = 'P0001'; end if;
  update public.orders set payment_status = p_payment_status where order_no = upper(btrim(p_order_no)) returning * into o;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public.emit_event(o.id, 'payment.updated', jsonb_build_object('payment_status', p_payment_status), v_actor);
  return public.admin_order_view(o.id);
end;
$$;

create function public.admin_set_note(p_order_no text, p_note text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_id bigint;
begin
  perform public.require_admin();
  update public.orders set admin_note = nullif(left(btrim(coalesce(p_note, '')), 1000), '')
   where order_no = upper(btrim(p_order_no)) returning id into v_id;
  if v_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return public.admin_order_view(v_id);
end;
$$;

-- สต็อก: ดู / ตั้งค่า (null = เลิกนับสต็อกของสินค้านั้น)
create function public.admin_stock()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('product_id', p.id, 'slug', p.slug, 'name', p.name_th, 'on_hand', i.on_hand,
      'reserved_open', (select coalesce(sum(oi.box_count * oi.qty), 0) from public.order_items oi
                        join public.orders o on o.id = oi.order_id join public.product_packages pk on pk.id = oi.package_id
                        where pk.product_id = p.id and o.status in ('new', 'confirmed', 'packing'))) order by p.sort_order, p.id)
    from public.products p left join public.inventory i on i.product_id = p.id
    where p.status <> 'archived'
  ), '[]'::jsonb);
end;
$$;

create function public.admin_set_stock(p_product_id bigint, p_on_hand integer, p_note text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor text := public.require_admin();
  v_old integer;
begin
  if p_on_hand is not null and p_on_hand < 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  select on_hand into v_old from public.inventory where product_id = p_product_id for update;
  if p_on_hand is null then
    delete from public.inventory where product_id = p_product_id;
  else
    insert into public.inventory (product_id, on_hand) values (p_product_id, p_on_hand)
    on conflict (product_id) do update set on_hand = excluded.on_hand;
    insert into public.stock_movements (product_id, delta, reason, note, actor)
    values (p_product_id, p_on_hand - coalesce(v_old, 0), case when p_on_hand >= coalesce(v_old, 0) then 'restock' else 'adjust' end, left(p_note, 300), v_actor);
  end if;
  return public.admin_stock();
end;
$$;

-- คิวงานที่ค้าง/ล้มเหลว (ให้แอดมินเห็นว่าระบบแจ้งเตือนทำงานไหม)
create function public.admin_job_health()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'pending', (select count(*) from public.jobs where status in ('pending', 'running')),
    'dead', (select count(*) from public.jobs where status = 'dead'),
    'oldest_pending', (select min(created_at) from public.jobs where status in ('pending', 'running')),
    'recent_errors', coalesce((select jsonb_agg(jsonb_build_object('handler', handler, 'error', last_error, 'at', created_at))
                      from (select * from public.jobs where last_error is not null order by id desc limit 5) j), '[]'::jsonb)
  );
end;
$$;

-- ------------------------------------------------------------
-- 8) Worker: หยิบงานจากคิว (ใช้ service_role จาก Edge Function เท่านั้น)
--    for update skip locked = รัน worker หลายตัวพร้อมกันได้ ไม่หยิบงานชนกัน
-- ------------------------------------------------------------
create function public.claim_jobs(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_ids bigint[] := '{}';
  r record;
begin
  for r in
    with picked as (
      select j.id from public.jobs j
      where (j.status = 'pending' and j.run_after <= now())
         or (j.status = 'running' and j.locked_until < now())   -- worker ตัวก่อนตายกลางทาง
      order by j.run_after, j.id
      limit least(greatest(coalesce(p_limit, 20), 1), 100)
      for update skip locked
    )
    update public.jobs j set status = 'running', attempts = j.attempts + 1, locked_until = now() + interval '2 minutes'
    from picked where j.id = picked.id
    returning j.id
  loop
    v_ids := v_ids || r.id;
  end loop;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', u.id, 'handler', u.handler, 'attempts', u.attempts,
      'event', jsonb_build_object('id', e.id, 'type', e.type, 'payload', e.payload, 'at', e.created_at),
      'order', case when e.order_id is null then null else (
        select jsonb_build_object('order_no', o.order_no, 'status', o.status, 'channel', o.channel, 'lang', o.lang,
          'customer_name', o.customer_name, 'phone', o.phone, 'province', o.province,
          'payment_method', o.payment_method, 'payment_status', o.payment_status, 'promo_code', o.promo_code,
          'total', o.total, 'carrier', o.carrier, 'tracking_no', o.tracking_no, 'note', o.note,
          'items', (select jsonb_agg(jsonb_build_object('label', label, 'qty', qty) order by id) from public.order_items where order_id = o.id))
        from public.orders o where o.id = e.order_id) end
    ) order by u.id)
    from public.jobs u join public.order_events e on e.id = u.event_id
    where u.id = any(v_ids)
  ), '[]'::jsonb);
end;
$$;

-- ผลของงาน: done / skipped (ยังไม่ตั้งค่าช่องทาง) / retry (ลองใหม่แบบเว้นระยะยาวขึ้นเรื่อยๆ ครบ 8 ครั้ง = dead)
create function public.finish_job(p_id bigint, p_result text, p_error text default null)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_result in ('done', 'skipped') then
    update public.jobs set status = p_result, finished_at = now(), locked_until = null, last_error = left(p_error, 500) where id = p_id;
  elsif p_result = 'retry' then
    update public.jobs set
      status = case when attempts >= 8 then 'dead' else 'pending' end,
      run_after = now() + make_interval(secs => least(3600, 30 * power(2, attempts - 1))),
      locked_until = null, last_error = left(p_error, 500),
      finished_at = case when attempts >= 8 then now() else null end
    where id = p_id;
  else
    raise exception 'invalid_result' using errcode = 'P0001';
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 9) slip ที่ลูกค้าแนบ = เหตุการณ์ (ให้แอดมินรู้ทันที) · แอดมินเปิดดูสลิปได้
-- ------------------------------------------------------------
create or replace function public.attach_slip(p_token uuid, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_id bigint; v_no text;
begin
  if split_part(p_path, '/', 1) <> p_token::text
     or not exists (select 1 from storage.objects where bucket_id = 'payment-slips' and name = p_path) then
    raise exception 'invalid_slip' using errcode = 'P0001';
  end if;
  update public.orders
     set slip_path = p_path, slip_uploaded_at = now(), payment_status = 'slip_uploaded'
   where public_token = p_token and payment_method = 'promptpay' and payment_status in ('unpaid', 'slip_uploaded')
  returning id, order_no into v_id, v_no;
  if v_no is null then raise exception 'invalid_slip' using errcode = 'P0001'; end if;
  perform public.emit_event(v_id, 'payment.slip_uploaded', jsonb_build_object('order_no', v_no), 'customer');
  return jsonb_build_object('order_no', v_no, 'payment_status', 'slip_uploaded');
end;
$$;

create policy "Admins read payment slips"
on storage.objects for select to authenticated
using (bucket_id = 'payment-slips' and public.is_admin());

-- ------------------------------------------------------------
-- 10) สิทธิ์
-- ------------------------------------------------------------
revoke all on public.inventory, public.stock_movements, public.order_events, public.jobs, public.admins from anon, authenticated;
grant all on public.inventory, public.stock_movements, public.order_events, public.jobs, public.admins to service_role;
alter table public.inventory enable row level security;
alter table public.stock_movements enable row level security;
alter table public.order_events enable row level security;
alter table public.jobs enable row level security;
alter table public.admins enable row level security;

-- ฟังก์ชันภายใน: ไม่มีใครเรียกตรงได้ (ยกเว้น service_role)
revoke execute on function
  public.order_no_valid(text), public.gen_order_no(), public.handlers_for(text), public.emit_event(bigint, text, jsonb, text),
  public.reserve_stock(bigint), public.release_stock(bigint, text), public.order_receipt(bigint), public.order_public_view(bigint),
  public.require_admin(), public.order_transition_ok(text, text), public.admin_order_view(bigint),
  public.claim_jobs(integer), public.finish_job(bigint, text, text)
from public, anon, authenticated;
grant execute on function public.claim_jobs(integer), public.finish_job(bigint, text, text) to service_role;

-- ลูกค้า (หน้าเว็บ)
revoke execute on function public.track_order(text, uuid, text), public.track_orders(jsonb) from public;
grant execute on function public.track_order(text, uuid, text), public.track_orders(jsonb) to anon, authenticated, service_role;

-- แอดมิน (ต้องล็อกอิน + อยู่ในตาราง admins ฟังก์ชันตรวจเองอีกชั้น)
revoke execute on function
  public.is_admin(), public.admin_list_orders(text, text, bigint, integer), public.admin_get_order(text),
  public.admin_set_status(text, text, text, text, text), public.admin_set_amounts(text, numeric, numeric),
  public.admin_set_payment(text, text), public.admin_set_note(text, text), public.admin_stock(),
  public.admin_set_stock(bigint, integer, text), public.admin_job_health()
from public, anon;
grant execute on function
  public.is_admin(), public.admin_list_orders(text, text, bigint, integer), public.admin_get_order(text),
  public.admin_set_status(text, text, text, text, text), public.admin_set_amounts(text, numeric, numeric),
  public.admin_set_payment(text, text), public.admin_set_note(text, text), public.admin_stock(),
  public.admin_set_stock(bigint, integer, text), public.admin_job_health()
to authenticated, service_role;
