-- rls_auto_enable() มีเฉพาะโปรเจกต์ที่ติ๊ก "Enable RLS on new tables automatically" ตอนสร้าง
-- ไม่ให้หน้าเว็บเรียกฟังก์ชันนี้ได้ (โปรเจกต์ที่ไม่มีฟังก์ชันนี้: ข้าม)
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
