-- ส่งคำสั่งซื้อซ้ำด้วยกุญแจเดิม (idempotency_key) แต่ข้อมูลเปลี่ยน
-- เดิม: เน็ตหลุดหลังออเดอร์เข้าแล้ว ลูกค้าแก้ที่อยู่/สินค้าแล้วกดยืนยันอีกครั้ง ฐานข้อมูลคืนออเดอร์เดิมเงียบๆ
--       ลูกค้าเห็น "สั่งซื้อสำเร็จ" พร้อมที่อยู่ใหม่ แต่ร้านได้ที่อยู่เก่า
-- ใหม่: ข้อมูลเหมือนเดิม = คืนออเดอร์เดิม (ส่งซ้ำได้เหมือนเดิม) · ข้อมูลเปลี่ยน = error already_placed ไม่แตะออเดอร์เดิม
-- ไม่เพิ่มคอลัมน์ ลายเซ็นและสิทธิ์ของ place_order เท่าเดิม หน้าเว็บรุ่นเก่ายังสั่งซื้อและส่งซ้ำได้ตามปกติ
-- place_order ด้านล่างคัดลอกจาก 20261219150000_back_office.sql เปลี่ยนเฉพาะส่วนกันซ้ำ

-- คืนใบสรุปของออเดอร์เดิม · ไม่มีออเดอร์ของกุญแจนี้ = null
create function public.order_replay(p_new public.orders, p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_old text[];
  v_now text[];
begin
  select * into o from public.orders where idempotency_key = p_new.idempotency_key;
  if not found then return null; end if;
  -- ต้องเบอร์ตรงด้วย ไม่ให้ใครเอากุญแจคนอื่นมาดูออเดอร์
  if o.phone <> p_new.phone then raise exception 'invalid_key' using errcode = 'P0001'; end if;

  select array_agg(sku || ' ' || qty order by sku) into v_old from public.order_items where order_id = o.id;
  if jsonb_typeof(p_items) = 'array' then
    select array_agg((i ->> 'sku') || ' ' || (i ->> 'qty') order by i ->> 'sku') into v_now from jsonb_array_elements(p_items) i;
  end if;
  if v_old is distinct from v_now
     or (o.payment_method, o.promo_code, o.note, o.customer_name, o.email, o.address_line, o.subdistrict, o.district, o.province, o.postcode)
        is distinct from
        (p_new.payment_method, p_new.promo_code, p_new.note, p_new.customer_name, p_new.email, p_new.address_line, p_new.subdistrict, p_new.district, p_new.province, p_new.postcode)
  then
    raise exception 'already_placed' using errcode = 'P0001';
  end if;
  return public.order_receipt(o.id);
end;
$$;
revoke execute on function public.order_replay(public.orders, jsonb) from public, anon, authenticated;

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
  v_new public.orders; -- ข้อมูลรอบนี้ ใช้เทียบกับออเดอร์เดิมตอนส่งซ้ำ
  v_replay jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_seen bigint[] := '{}';
begin
  if v_promo is not null and (char_length(v_promo) > 40 or v_promo !~ '^[A-Z0-9_-]+$') then v_promo := null; end if;

  -- กันซ้ำ: กุญแจเดิม + ข้อมูลเดิม = คืนออเดอร์เดิม · ข้อมูลเปลี่ยน = already_placed (ดู order_replay)
  begin
    v_key := nullif(p ->> 'idempotency_key', '')::uuid;
  exception when others then
    raise exception 'invalid_key' using errcode = 'P0001';
  end;
  if v_key is not null then
    v_new.idempotency_key := v_key; v_new.payment_method := v_method; v_new.promo_code := v_promo; v_new.note := v_note;
    v_new.customer_name := v_name; v_new.phone := v_phone; v_new.email := v_email; v_new.address_line := v_addr;
    v_new.subdistrict := v_sub; v_new.district := v_dist; v_new.province := v_prov; v_new.postcode := v_zip;
    v_replay := public.order_replay(v_new, v_items);
    if v_replay is not null then return v_replay; end if;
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
    if v_key is not null then v_replay := public.order_replay(v_new, v_items); end if;
    if v_replay is not null then return v_replay; end if;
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
