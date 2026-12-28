-- เบต้า ลีฟ โปร พลัส ชุด 1 กล่อง ฿690 (ราคาจากเจ้าของร้าน 28 ธ.ค. 2569)
-- ราคาเต็ม 1,290 = ราคาเต็มเดิมของชุด 4 กล่อง (5,160) หาร 4 เท่ากับสินค้าราคา 690 ตัวอื่น · หน้าเว็บ: src/data/products.ts
insert into public.product_packages (product_id, box_count, price, compare_at_price)
select id, 1, 690, 1290 from public.products where slug = 'beta-liv-pro-plus'
on conflict (product_id, box_count) do nothing;
