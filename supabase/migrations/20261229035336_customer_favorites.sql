-- รายการที่ชอบ (กดหัวใจ) ของลูกค้าที่ล็อกอิน: เห็นเหมือนกันทุกเครื่อง
-- คนไม่ล็อกอินเก็บในเครื่องตัวเองอย่างเดียว ไม่เข้าตารางนี้ (หน้าเว็บ: src/lib/favs.ts, favs-sync.ts)
-- ปิดตารางหมดเหมือน customer_profiles ทุกอย่างผ่านฟังก์ชันที่ผูกกับ auth.uid() · ลบบัญชี = รายการหายตาม
create table public.customer_favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  sku text not null check (sku ~ '^[a-z0-9-]{1,60}:[0-9]{1,3}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, sku)
);
revoke all on public.customer_favorites from anon, authenticated;
grant all on public.customer_favorites to service_role;
alter table public.customer_favorites enable row level security;

-- ส่งเฉพาะที่เพิ่งกด/เอาออกจากเครื่องนี้ แล้วรับรายการล่าสุดของบัญชีกลับ (เรียงตามที่กด ล่าสุดอยู่ท้าย)
-- p = { "add": ["beta-oil:4", …], "remove": […] } อย่างละไม่เกิน 100 · บัญชีละไม่เกิน 100 ชุด
create function public.sync_my_favorites(p jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := public.require_user();
  v_add jsonb := coalesce(p -> 'add', '[]'::jsonb);
  v_rem jsonb := coalesce(p -> 'remove', '[]'::jsonb);
begin
  if jsonb_typeof(v_add) <> 'array' or jsonb_typeof(v_rem) <> 'array' then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  if jsonb_array_length(v_add) > 100 or jsonb_array_length(v_rem) > 100 then raise exception 'invalid_request' using errcode = 'P0001'; end if;

  delete from public.customer_favorites f using jsonb_array_elements_text(v_rem) r (sku) where f.user_id = v_uid and f.sku = r.sku;
  insert into public.customer_favorites (user_id, sku, created_at)
  select v_uid, a.sku, now() + a.n * interval '1 microsecond'
    from jsonb_array_elements_text(v_add) with ordinality a (sku, n)
   where a.sku ~ '^[a-z0-9-]{1,60}:[0-9]{1,3}$'
  on conflict do nothing;
  -- เกิน 100 = ตัดชุดที่กดไว้นานที่สุด
  delete from public.customer_favorites f using (
    select sku from public.customer_favorites where user_id = v_uid order by created_at desc, sku offset 100
  ) old where f.user_id = v_uid and f.sku = old.sku;

  return coalesce((select jsonb_agg(sku order by created_at, sku) from public.customer_favorites where user_id = v_uid), '[]'::jsonb);
end;
$$;
revoke execute on function public.sync_my_favorites(jsonb) from public, anon;
grant execute on function public.sync_my_favorites(jsonb) to authenticated, service_role;
