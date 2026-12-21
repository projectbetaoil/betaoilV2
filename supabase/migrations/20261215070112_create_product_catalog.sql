-- ============================================================
-- Migration: สินค้า (products) และชุดราคา (product_packages)
-- (คัดลอกจากที่รันในฐานข้อมูลเดิมแล้ว เก็บใน repo ให้สร้างฐานข้อมูลใหม่ได้ครบชุด)
--
-- ความสัมพันธ์: สินค้า 1 ตัว มีได้หลายชุดราคา
--   เบต้าออยล์ -> 1 กล่อง 690, 4 กล่อง 1,790, ...
-- ============================================================

-- 1) ตารางสินค้า
create table public.products (
  id bigint generated always as identity primary key,
  -- ชื่อที่ใช้ใน URL เช่น /products/beta-oil (a-z, 0-9, ขีดกลาง)
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_th text not null check (btrim(name_th) <> ''),
  name_en text,
  short_description_th text,           -- ข้อความสั้น ใช้ในหน้ารายการ
  description_th text,                 -- ข้อความยาว ใช้เฉพาะหน้าสินค้า
  form text not null
    check (form in ('softgel', 'capsule', 'powder', 'cream', 'other')),
  units_per_box integer check (units_per_box > 0),
  fda_number text,                     -- เลขสารบบอาหาร
  image_url text,
  model_3d_url text,
  -- draft = ยังไม่เปิดขาย, active = แสดงบนเว็บ, archived = เลิกขาย
  status text not null default 'draft'
    check (status in ('draft', 'active', 'archived')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) ตารางชุดราคา
create table public.product_packages (
  id bigint generated always as identity primary key,
  product_id bigint not null
    references public.products (id) on delete restrict,
  box_count integer not null check (box_count > 0),
  -- ราคารวมทั้งชุด (บาท) ใช้ numeric เพราะ float ทำให้เงินเพี้ยนได้
  price numeric(12, 2) not null check (price > 0),
  compare_at_price numeric(12, 2),     -- ราคาเต็มที่ขีดฆ่า
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compare_at_price_above_price
    check (compare_at_price > price),
  constraint one_package_per_box_count unique (product_id, box_count)
);

-- 3) อัปเดต updated_at อัตโนมัติทุกครั้งที่แก้ไขแถว
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

create trigger product_packages_set_updated_at
before update on public.product_packages
for each row execute function public.set_updated_at();

-- 4) สิทธิ์: anon = คนเข้าเว็บ, authenticated = ล็อกอินแล้ว, service_role = ฝั่ง server
revoke all on public.products, public.product_packages
  from anon, authenticated;
grant select on public.products, public.product_packages
  to anon, authenticated;
grant select, insert, update, delete
  on public.products, public.product_packages
  to service_role;

-- 5) RLS: ลูกค้าเห็นเฉพาะสินค้า/ชุดที่เปิดขาย ไม่มี policy แก้ไข (หน้าเว็บแก้สินค้าหรือราคาไม่ได้)
alter table public.products enable row level security;
alter table public.product_packages enable row level security;

create policy "Public can view active products"
on public.products
for select
to anon, authenticated
using (status = 'active');

create policy "Public can view active packages"
on public.product_packages
for select
to anon, authenticated
using (
  is_active
  and exists (
    select 1
    from public.products p
    where p.id = product_packages.product_id
      and p.status = 'active'
  )
);
