-- ============================================================
-- บัญชีลูกค้า: สมัครสมาชิก / เข้าสู่ระบบ / ที่อยู่จัดส่ง / ประวัติคำสั่งซื้อ
--
-- ความปลอดภัย
-- - ลูกค้าล็อกอินด้วย Supabase Auth (อีเมล + รหัสผ่าน) ตัวเดียวกับแอดมิน
--   สิทธิ์แอดมินมาจากตาราง public.admins เท่านั้น (เพิ่มได้ทาง SQL/service_role) สมัครเองจึงไม่ได้สิทธิ์แอดมิน
-- - ตารางใหม่ปิดหมด (RLS ไม่มี policy + revoke) ทุกอย่างผ่านฟังก์ชันที่ผูกกับ auth.uid() ของคนที่ล็อกอิน
--   ลูกค้าเห็น/แก้ได้แค่ข้อมูลของตัวเอง ไม่มีพารามิเตอร์ให้ระบุ user_id คนอื่น
-- ============================================================

-- ------------------------------------------------------------
-- 1) ผูกออเดอร์กับบัญชี
--    สั่งตอนล็อกอินอยู่: ใส่ user_id ให้เองตอน insert (trigger) ไม่ต้องแก้ place_order
--    ลบบัญชี: ออเดอร์ยังอยู่ให้ร้าน (user_id = null)
-- ------------------------------------------------------------
alter table public.orders add column user_id uuid references auth.users (id) on delete set null;
create index orders_user_created_idx on public.orders (user_id, created_at desc) where user_id is not null;

create function public.orders_set_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.user_id := auth.uid(); -- ไม่ล็อกอิน = null · ค่าที่ส่งมาเองถูกทับเสมอ
  return new;
end;
$$;
create trigger orders_set_user before insert on public.orders
  for each row execute function public.orders_set_user();

-- ------------------------------------------------------------
-- 2) โปรไฟล์ลูกค้า (ที่อยู่จัดส่งหลัก ใช้เติมหน้าชำระเงินให้อัตโนมัติ)
-- ------------------------------------------------------------
create table public.customer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 100),
  phone text not null default '' check (phone = '' or phone ~ '^0[0-9]{8,9}$'),
  address_line text not null default '' check (char_length(address_line) <= 300),
  subdistrict text not null default '' check (char_length(subdistrict) <= 100),
  district text not null default '' check (char_length(district) <= 100),
  province text not null default '' check (char_length(province) <= 60),
  postcode text not null default '' check (postcode = '' or postcode ~ '^[1-9][0-9]{4}$'),
  marketing_consent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
revoke all on public.customer_profiles from anon, authenticated;
grant all on public.customer_profiles to service_role;
alter table public.customer_profiles enable row level security;

create function public.require_user()
returns uuid language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  return auth.uid();
end;
$$;

-- ข้อมูลบัญชีของฉัน: โปรไฟล์ + สิทธิ์แอดมินหรือไม่ (หน้าเข้าสู่ระบบใช้เลือกว่าจะพาไป /account/ หรือ /admin/)
create function public.my_account()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_uid uuid := public.require_user();
begin
  return jsonb_build_object(
    'is_admin', public.is_admin(),
    'profile', coalesce((select to_jsonb(p) - 'user_id' - 'created_at' from public.customer_profiles p where p.user_id = v_uid), '{}'::jsonb),
    'order_count', (select count(*) from public.orders where user_id = v_uid)
  );
end;
$$;

-- บันทึกโปรไฟล์ (ช่องว่างได้ทุกช่อง ลูกค้ากรอกทีละส่วนได้ · กรอกแล้วต้องถูกรูปแบบ)
create function public.save_my_profile(p jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := public.require_user();
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '[^0-9]', '', 'g');
  v_addr text := btrim(coalesce(p ->> 'address', ''));
  v_sub text := btrim(coalesce(p ->> 'subdistrict', ''));
  v_dist text := btrim(coalesce(p ->> 'district', ''));
  v_prov text := btrim(coalesce(p ->> 'province', ''));
  v_zip text := btrim(coalesce(p ->> 'postcode', ''));
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  if char_length(v_name) > 100 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if v_phone <> '' and v_phone !~ '^0[0-9]{8,9}$' then raise exception 'invalid_phone' using errcode = 'P0001'; end if;
  if char_length(v_addr) > 300 then raise exception 'invalid_address' using errcode = 'P0001'; end if;
  if char_length(v_sub) > 100 then raise exception 'invalid_subdistrict' using errcode = 'P0001'; end if;
  if char_length(v_dist) > 100 then raise exception 'invalid_district' using errcode = 'P0001'; end if;
  if char_length(v_prov) > 60 then raise exception 'invalid_province' using errcode = 'P0001'; end if;
  if v_zip <> '' and v_zip !~ '^[1-9][0-9]{4}$' then raise exception 'invalid_postcode' using errcode = 'P0001'; end if;

  insert into public.customer_profiles as cp (user_id, name, phone, address_line, subdistrict, district, province, postcode, marketing_consent)
  values (v_uid, v_name, v_phone, v_addr, v_sub, v_dist, v_prov, v_zip, coalesce((p ->> 'marketing_consent')::boolean, false))
  on conflict (user_id) do update set
    name = excluded.name, phone = excluded.phone, address_line = excluded.address_line, subdistrict = excluded.subdistrict,
    district = excluded.district, province = excluded.province, postcode = excluded.postcode,
    marketing_consent = excluded.marketing_consent, updated_at = now();
  return public.my_account();
end;
$$;

-- คำสั่งซื้อของฉัน (ล่าสุดก่อน สูงสุด 50) รูปแบบเดียวกับ track_order
create function public.my_orders()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_uid uuid := public.require_user();
begin
  return coalesce((
    select jsonb_agg(public.order_public_view(x.id) order by x.created_at desc)
    from (select id, created_at from public.orders where user_id = v_uid order by created_at desc limit 50) x
  ), '[]'::jsonb);
end;
$$;

-- ย้ายออเดอร์ที่สั่งจากเครื่องนี้ก่อนล็อกอิน เข้าบัญชี: ต้องมีเลข + token ลับของออเดอร์ (มีเฉพาะเครื่องที่สั่ง)
-- ออเดอร์ที่เป็นของบัญชีอื่นแล้วไม่ถูกย้าย · [{ "no": "BO-…", "token": "…" }, …] สูงสุด 30 · คืนจำนวนที่ย้าย
create function public.claim_orders(p jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := public.require_user(); v_n integer;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 30 then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  update public.orders o set user_id = v_uid
    from jsonb_array_elements(p) x
   where o.user_id is null and o.order_no = upper(x ->> 'no') and o.public_token::text = x ->> 'token';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ลบบัญชีของฉัน (สิทธิ์ตาม PDPA): ลบล็อกอิน + โปรไฟล์ ออเดอร์เดิมยังอยู่ให้ร้านจัดส่ง/ทำบัญชี แต่ไม่ผูกกับบัญชีแล้ว
-- แอดมินลบตัวเองทางนี้ไม่ได้ (กันเผลอลบแอดมินคนสุดท้าย)
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := public.require_user();
begin
  if public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from auth.users where id = v_uid;
end;
$$;

-- ------------------------------------------------------------
-- 3) สิทธิ์: ฟังก์ชันลูกค้าเรียกได้เฉพาะคนที่ล็อกอิน
-- ------------------------------------------------------------
revoke execute on function public.orders_set_user(), public.require_user() from public, anon, authenticated;
revoke execute on function
  public.my_account(), public.save_my_profile(jsonb), public.my_orders(), public.claim_orders(jsonb), public.delete_my_account()
from public, anon;
grant execute on function
  public.my_account(), public.save_my_profile(jsonb), public.my_orders(), public.claim_orders(jsonb), public.delete_my_account()
to authenticated, service_role;
