-- ============================================================
-- ข้อมูลตั้งต้น: สินค้าเบต้าออยล์ + ชุดราคา (ต้องตรงกับ product.packs ใน src/data/site.ts)
-- รันซ้ำได้: มีอยู่แล้วจะไม่เขียนทับ (แก้ราคาภายหลังใน Table editor > product_packages)
-- ============================================================
insert into public.products (slug, name_th, name_en, form, units_per_box, fda_number, status, sort_order)
values ('beta-oil', 'เบต้าออยล์', 'BETA OIL', 'softgel', 10, '13-1-01566-5-0001', 'active', 1)
on conflict (slug) do nothing;

insert into public.product_packages (product_id, box_count, price)
select p.id, v.box_count, v.price
from public.products p
cross join (values (1, 690), (4, 1790), (8, 3290), (15, 5690), (24, 8290)) as v (box_count, price)
where p.slug = 'beta-oil'
on conflict (product_id, box_count) do nothing;
