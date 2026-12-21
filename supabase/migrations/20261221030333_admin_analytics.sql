-- ============================================================
-- แดชบอร์ดแอดมิน: รายได้ / วิเคราะห์ราคา / ติดตามลูกค้า
--
-- อ่านอย่างเดียว ไม่แก้ข้อมูล · ทุกฟังก์ชันเรียก require_admin() ก่อน (ลูกค้าและคนไม่ล็อกอินเรียกไม่ได้)
-- หน้าเว็บคำนวณกราฟเองจากข้อมูลที่ได้ (ร้านขนาดนี้ออเดอร์ต่อปีไม่ถึงหลักแสน ส่งครั้งเดียวพอ)
--
-- ลูกค้า 1 คน = เบอร์โทร 1 เบอร์ (ทุกออเดอร์ต้องมีเบอร์) · ถ้าเบอร์นั้นเคยสั่งตอนล็อกอิน จะผูกกับบัญชีให้เห็นว่าเป็นสมาชิก
-- บัญชีที่สมัครแล้วแต่ยังไม่เคยสั่ง แสดงด้วย key 'u:<uuid>'
-- ============================================================

-- ------------------------------------------------------------
-- 1) ออเดอร์ในช่วงเวลา (สำหรับกราฟ) + ราคาแพ็กเกจปัจจุบัน
--    items เป็น array สั้น [sku, label, box_count, qty, unit_price, line_total] ให้ไฟล์เล็ก
-- ------------------------------------------------------------
create function public.admin_analytics(p_from timestamptz, p_to timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_to timestamptz := coalesce(p_to, now() + interval '1 day');
begin
  perform public.require_admin();
  if p_from is null or p_from > v_to then raise exception 'invalid_range' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'generated_at', now(),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'no', o.order_no, 'at', o.created_at, 'st', o.status, 'pm', o.payment_method, 'ps', o.payment_status,
        'ch', o.channel, 'pv', o.province, 'sub', o.subtotal, 'ship', o.shipping_fee, 'cod', o.cod_fee,
        'disc', o.discount, 'tot', o.total, 'promo', o.promo_code,
        'cust', 'p:' || o.phone, 'name', o.customer_name, 'acc', o.user_id is not null,
        'conf', o.confirmed_at, 'shp', o.shipped_at, 'dlv', o.delivered_at,
        'items', (select coalesce(jsonb_agg(jsonb_build_array(i.sku, i.label, i.box_count, i.qty, i.unit_price, i.line_total) order by i.id), '[]'::jsonb)
                  from public.order_items i where i.order_id = o.id)
      ) order by o.created_at)
      from (select * from public.orders where created_at >= p_from and created_at < v_to order by created_at desc limit 50000) o
    ), '[]'::jsonb),
    -- ครั้งแรกที่ลูกค้าแต่ละคนสั่ง (บอกว่าเป็นลูกค้าใหม่หรือซื้อซ้ำ แม้ออเดอร์แรกอยู่นอกช่วง)
    'first_seen', coalesce((
      select jsonb_object_agg('p:' || phone, first_at)
      from (select phone, min(created_at) first_at from public.orders
            where phone in (select phone from public.orders where created_at >= p_from and created_at < v_to)
            group by phone) f
    ), '{}'::jsonb),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('sku', p.slug || ':' || k.box_count, 'name', p.name_th, 'boxes', k.box_count,
                                          'price', k.price, 'compare', k.compare_at_price, 'active', k.is_active) order by p.id, k.box_count)
      from public.product_packages k join public.products p on p.id = k.product_id
    ), '[]'::jsonb),
    'accounts', (select count(*) from public.customer_profiles),
    'accounts_new', (select count(*) from public.customer_profiles where created_at >= p_from and created_at < v_to)
  );
end;
$$;

-- ------------------------------------------------------------
-- 2) รายชื่อลูกค้าทั้งหมด พร้อมสถิติ (ยอดซื้อไม่นับออเดอร์ที่ยกเลิก)
-- ------------------------------------------------------------
create function public.admin_customers()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin();
  return coalesce((
    select jsonb_agg(c order by c.last_at desc nulls last) from (
      select 'p:' || o.phone as key,
             (array_agg(o.customer_name order by o.created_at desc))[1] as name,
             o.phone,
             (array_agg(o.email order by o.created_at desc) filter (where o.email is not null))[1] as email,
             (array_agg(o.province order by o.created_at desc))[1] as province,
             (array_agg(o.user_id order by o.created_at desc) filter (where o.user_id is not null))[1] is not null as account,
             count(*) filter (where o.status <> 'cancelled') as orders,
             count(*) filter (where o.status = 'cancelled') as cancelled,
             coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as spent,
             coalesce(sum((select sum(i.box_count * i.qty) from public.order_items i where i.order_id = o.id)) filter (where o.status <> 'cancelled'), 0) as boxes,
             min(o.created_at) as first_at,
             max(o.created_at) as last_at,
             bool_or(o.marketing_consent) as marketing
      from public.orders o
      group by o.phone
      union all
      -- สมัครแล้วยังไม่เคยสั่ง
      select 'u:' || p.user_id, nullif(p.name, ''), nullif(p.phone, ''), u.email::text, nullif(p.province, ''), true,
             0, 0, 0, 0, null, null, p.marketing_consent
      from public.customer_profiles p left join auth.users u on u.id = p.user_id
      where not exists (select 1 from public.orders o where o.user_id = p.user_id)
    ) c
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------
-- 3) ลูกค้า 1 คน: โปรไฟล์ + ทุกออเดอร์ + ทุกเหตุการณ์ (ไทม์ไลน์)
--    key = 'p:<เบอร์>' หรือ 'u:<uuid>' จาก admin_customers()
-- ------------------------------------------------------------
create function public.admin_get_customer(p_key text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_phone text;
  v_uid uuid;
  v_ids bigint[];
begin
  perform public.require_admin();
  if p_key like 'p:%' then
    v_phone := substr(p_key, 3);
    select (array_agg(user_id order by created_at desc) filter (where user_id is not null))[1] into v_uid from public.orders where phone = v_phone;
  elsif p_key ~ '^u:[0-9a-f-]{36}$' then
    v_uid := substr(p_key, 3)::uuid;
    select nullif(phone, '') into v_phone from public.customer_profiles where user_id = v_uid;
  else
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(id), '{}') into v_ids from public.orders
  where (v_phone is not null and phone = v_phone) or (v_uid is not null and user_id = v_uid);
  if cardinality(v_ids) = 0 and not exists (select 1 from public.customer_profiles where user_id = v_uid) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'key', p_key,
    'phone', v_phone,
    'account', case when v_uid is null then null else (
      select jsonb_build_object('email', u.email, 'created_at', p.created_at, 'profile', to_jsonb(p) - 'user_id')
      from auth.users u left join public.customer_profiles p on p.user_id = u.id where u.id = v_uid) end,
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'no', o.order_no, 'at', o.created_at, 'st', o.status, 'pm', o.payment_method, 'ps', o.payment_status,
        'tot', o.total, 'disc', o.discount, 'promo', o.promo_code, 'ch', o.channel, 'name', o.customer_name, 'email', o.email,
        'addr', o.address_line || ' ต.' || o.subdistrict || ' อ.' || o.district || ' จ.' || o.province || ' ' || o.postcode,
        'note', o.note, 'admin_note', o.admin_note, 'tracking', o.tracking_no, 'carrier', o.carrier, 'marketing', o.marketing_consent,
        'items', (select coalesce(jsonb_agg(jsonb_build_array(i.sku, i.label, i.box_count, i.qty, i.unit_price, i.line_total) order by i.id), '[]'::jsonb)
                  from public.order_items i where i.order_id = o.id)
      ) order by o.created_at desc)
      from public.orders o where o.id = any (v_ids)
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('no', o.order_no, 'type', e.type, 'payload', e.payload, 'actor', e.actor, 'at', e.created_at) order by e.created_at desc, e.id desc)
      from public.order_events e join public.orders o on o.id = e.order_id where e.order_id = any (v_ids)
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.admin_analytics(timestamptz, timestamptz), public.admin_customers(), public.admin_get_customer(text) from public, anon;
grant execute on function public.admin_analytics(timestamptz, timestamptz), public.admin_customers(), public.admin_get_customer(text) to authenticated, service_role;
