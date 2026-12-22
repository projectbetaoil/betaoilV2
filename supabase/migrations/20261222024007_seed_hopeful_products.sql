-- ============================================================
-- สินค้าในเครือโฮปฟูล 11 ตัว + ชุดราคา (ต้องตรงกับ src/data/products.ts · ราคาตามเว็บทางการโฮปฟูล ธ.ค. 2569)
-- สต็อกเริ่มที่ 0 = ยังสั่งไม่ได้ จนกว่าร้านจะใส่จำนวนจริงในหน้าแอดมิน
-- รันซ้ำได้: มีอยู่แล้วจะไม่เขียนทับ
-- ============================================================
insert into public.products (slug, name_th, name_en, short_description_th, description_th, form, units_per_box, fda_number, image_url, status, sort_order)
values
  ('beta-life', 'เบต้าไลฟ์', 'BETALIFE', 'ใส่ใจสุขภาพไต ด้วยสารสกัดเห็ดหลินจือแดงจากงานวิจัย วว.', 'เบต้าไลฟ์รวมส่วนประกอบสำคัญ 8 รายการไว้ในแคปซูลเดียว ใช้สารสกัดจากเห็ดหลินจือแดงที่โฮปฟูลต่อยอดจากงานวิจัยของสถาบันวิจัยวิทยาศาสตร์และเทคโนโลยีแห่งประเทศไทย (วว.) ร่วมกับผงไข่ขาว กรดอัลฟาไลโปอิก วิตามินอี วิตามินดี 3 บี 6 บี 12 และกรดโฟลิก เพื่อใส่ใจสุขภาพไตอย่างต่อเนื่องในทุกวัน', 'capsule', 10, '13-1-01566-5-0025', '/images/products/beta-life/box.webp', 'active', 2),
  ('beta-cal-pro-plus', 'เบต้า แคล โปร พลัส', 'BETACAL PRO PLUS', 'แคลเซียมหลายรูปแบบ วิตามินดี 3 และคอลลาเจนไทป์ทู', 'เบต้า แคล โปร พลัส รวมแคลเซียมหลายรูปแบบ ทั้งแคลเซียมแอล-ทรีโอเนตและแคลเซียมจากเปลือกหอยมุก ร่วมกับคอลลาเจนไทป์ทู วิตามินดี 3 สารสกัดโรสฮิป ขมิ้นชัน และผงนมน้ำเหลือง', 'capsule', 10, '13-1-01566-5-0027', '/images/products/beta-cal-pro-plus/box.webp', 'active', 3),
  ('beta-liv-pro-plus', 'เบต้า ลีฟ โปร พลัส', 'BETALIV PRO PLUS', 'อาร์ติโชค นัตโตะจากญี่ปุ่น โกจิเบอร์รี และวิตามินรวม', 'เบต้า ลีฟ โปร พลัส นำอาร์ติโชค นัตโตะ (ผงนำเข้าจากญี่ปุ่น) โกจิเบอร์รี และวิตามินรวมมาไว้ในสูตรเดียว ร่วมกับโคลีนไบทาร์เทรต สารสกัดขมิ้นชัน และผงนมน้ำเหลือง', 'capsule', null, '13-1-15859-5-1473', '/images/products/beta-liv-pro-plus/box.webp', 'active', 4),
  ('beta-herb', 'เบต้าเฮิร์บ', 'BETAHERB', 'ส่วนประกอบ 14 รายการ นำโดยมะระขี้นก โสมอเมริกา และอาร์ติโชค', 'เบต้าเฮิร์บรวมส่วนประกอบสำคัญ 14 รายการไว้ในแคปซูลเดียว ทั้งสารสกัดจากพืช มะระขี้นก โสมอเมริกา อาร์ติโชค เจียวกู่หลาน เห็ดหลินจือ น้ำมันปลา และแร่ธาตุ', 'capsule', 10, '10-1-15662-5-0011', '/images/products/beta-herb/box.webp', 'active', 5),
  ('beta-x-plus', 'เบต้า เอ็กซ์ พลัส', 'BETA X PLUS', 'ดูแลระบบทางเดินหายใจ ด้วยส่วนประกอบสำคัญ 17 รายการ', 'เบต้า เอ็กซ์ พลัส รวมส่วนประกอบสำคัญ 17 รายการ ทั้งกรดอะมิโน แอล-ซิสเทอีน แอล-อาร์จินีน สารสกัดอะเซโรลาเชอร์รี ผงกระชาย ผงบรอกโคลี ขิง หม่อน และเบต้ากลูแคนจากยีสต์ เพื่อสนับสนุนสุขภาพทางเดินหายใจในทุกวันที่ต้องเจอมลภาวะรอบตัว', 'capsule', 10, '10-1-15662-5-0098', '/images/products/beta-x-plus/box.webp', 'active', 6),
  ('memora', 'เม็มโมร่า', 'MEMORA', 'ดูแลสมองและความจำ ด้วยสารสกัดเห็ดหัวลิง', 'เม็มโมร่าเป็นผลิตภัณฑ์เสริมอาหารเพื่อดูแลสมองและความจำ โดดเด่นด้วยสารสกัดเห็ดหัวลิง ร่วมกับสารสกัดพรมมิ ใบแปะก๊วย โคลีนไบทาร์เทรต และวิตามินบี 6', 'capsule', 10, '13-1-01566-5-0069', '/images/products/memora/box.webp', 'active', 7),
  ('beta-care', 'เบต้า แคร์', 'BETA CARE', 'ดูแลสุขภาพผิวจากภายใน ด้วยขมิ้นชันและโปรไบโอติก 5 สายพันธุ์', 'เบต้า แคร์ผสานสารสกัดขมิ้นชัน พรีไบโอติก (อินูลิน) โปรไบโอติก 5 สายพันธุ์ และวิตามินไว้ในแคปซูลเดียว เพื่อดูแลสมดุลลำไส้ ภูมิคุ้มกัน และสุขภาพผิวจากภายในอย่างต่อเนื่องทุกวัน', 'capsule', 10, '13-1-01566-5-0066', '/images/products/beta-care/box.webp', 'active', 8),
  ('beta-care-cream', 'เบต้า แคร์ ครีม', 'BETA CARE CREAM', 'ครีมทาผิวกาย มียูเรีย กลีเซอรีน และเซราไมด์', 'เบต้า แคร์ ครีมมาในหลอดบีบ 80 กรัม ใช้ทาผิวกาย มียูเรีย ไนอาซินาไมด์ กลีเซอรีน น้ำมันมะกอก และเซราไมด์ (เลขที่ใบรับจดแจ้งเครื่องสำอาง)', 'cream', null, '10-1-6900018816', '/images/products/beta-care-cream/box.webp', 'active', 9),
  ('beta-life-balance', 'เบต้า ไลฟ์ บาลานซ์', 'BETA LIFE BALANCE', 'ผงชงดื่ม โปรตีนไข่ขาว เห็ดหลินจือแดง และใยอาหารอินูลิน', 'เบต้า ไลฟ์ บาลานซ์เป็นผงชงดื่ม มีโปรตีนไข่ขาว สารสกัดเห็ดหลินจือแดง ใยอาหารอินูลิน น้ำมัน MCT และวิตามินแร่ธาตุ 27 ชนิด กล่องละ 10 ซอง ซองละ 76 กรัม', 'powder', 10, '13-1-01566-5-0068', '/images/products/beta-life-balance/box.webp', 'active', 10),
  ('lab-farm', 'แล็บ ฟาร์ม', 'LAB FARM', 'เบต้ากลูแคนจากยีสต์ ร่วมกับสารสกัดซีบัคธอร์น', 'แล็บ ฟาร์มคัดสรรเบต้ากลูแคนจากยีสต์และสารสำคัญจากธรรมชาติ ทั้งแกมมาออริซานอลจากน้ำมันรำข้าว สารสกัดซีบัคธอร์น และเควอซิทิน เพื่อสนับสนุนกลไกการปกป้องตามธรรมชาติของร่างกาย', 'capsule', 10, '73-1-02663-5-0191', '/images/products/lab-farm/box.webp', 'active', 11),
  ('lab-balance', 'แล็บ บาลานซ์', 'LAB BALANCE', 'ผงชงดื่ม โปรตีนไข่ขาว น้ำมันปลา และใยอาหาร', 'แล็บ บาลานซ์เป็นผงชงดื่ม มีโปรตีนไข่ขาว น้ำมันปลา สารสกัดเห็ดกระด้าง น้ำมันรำข้าว น้ำมัน MCT ใยอาหาร 2 ชนิด กรดอะมิโน และวิตามินแร่ธาตุ 27 ชนิด กล่องละ 10 ซอง ซองละ 60 กรัม', 'powder', 10, '13-1-01566-6-0016', '/images/products/lab-balance/box.webp', 'active', 12)
on conflict (slug) do nothing;

insert into public.product_packages (product_id, box_count, price, compare_at_price)
select p.id, v.box_count, v.price, v.compare_at
from public.products p
join (values
  ('beta-life', 1, 690, 1290::numeric),
  ('beta-life', 4, 1790, null::numeric),
  ('beta-life', 8, 3290, null::numeric),
  ('beta-life', 15, 5690, null::numeric),
  ('beta-life', 24, 8290, null::numeric),
  ('beta-cal-pro-plus', 1, 690, 1290::numeric),
  ('beta-cal-pro-plus', 4, 1790, null::numeric),
  ('beta-cal-pro-plus', 8, 3290, null::numeric),
  ('beta-cal-pro-plus', 15, 5690, null::numeric),
  ('beta-cal-pro-plus', 24, 8290, null::numeric),
  ('beta-liv-pro-plus', 4, 1790, 5160::numeric),
  ('beta-herb', 1, 690, 1290::numeric),
  ('beta-herb', 4, 1790, null::numeric),
  ('beta-herb', 8, 3290, null::numeric),
  ('beta-herb', 15, 5690, null::numeric),
  ('beta-herb', 24, 8290, null::numeric),
  ('beta-x-plus', 1, 690, 1290::numeric),
  ('beta-x-plus', 4, 1790, null::numeric),
  ('beta-x-plus', 8, 3290, null::numeric),
  ('beta-x-plus', 15, 5690, null::numeric),
  ('beta-x-plus', 24, 8290, null::numeric),
  ('memora', 1, 690, 1290::numeric),
  ('memora', 4, 1790, null::numeric),
  ('memora', 8, 3290, null::numeric),
  ('memora', 15, 5690, null::numeric),
  ('memora', 24, 8290, null::numeric),
  ('beta-care', 1, 890, 1590::numeric),
  ('beta-care', 4, 2490, null::numeric),
  ('beta-care', 8, 4590, null::numeric),
  ('beta-care', 15, 7890, null::numeric),
  ('beta-care', 25, 12990, null::numeric),
  ('beta-care-cream', 1, 690, 1290::numeric),
  ('beta-care-cream', 2, 1090, null::numeric),
  ('beta-care-cream', 4, 1790, null::numeric),
  ('beta-care-cream', 8, 3290, null::numeric),
  ('beta-care-cream', 15, 5690, null::numeric),
  ('beta-care-cream', 24, 8290, null::numeric),
  ('beta-life-balance', 1, 1490, null::numeric),
  ('beta-life-balance', 2, 2490, null::numeric),
  ('beta-life-balance', 3, 3490, null::numeric),
  ('beta-life-balance', 6, 6490, null::numeric),
  ('beta-life-balance', 9, 8990, null::numeric),
  ('lab-farm', 1, 890, 990::numeric),
  ('lab-farm', 4, 2490, null::numeric),
  ('lab-farm', 8, 4590, null::numeric),
  ('lab-farm', 15, 7890, null::numeric),
  ('lab-farm', 25, 12990, null::numeric),
  ('lab-balance', 1, 1490, null::numeric),
  ('lab-balance', 2, 2490, null::numeric),
  ('lab-balance', 3, 3490, null::numeric),
  ('lab-balance', 6, 6490, null::numeric),
  ('lab-balance', 9, 8990, null::numeric)
) as v (slug, box_count, price, compare_at) on v.slug = p.slug
on conflict (product_id, box_count) do nothing;

insert into public.inventory (product_id, on_hand)
select p.id, 0 from public.products p
where p.slug in ('beta-life', 'beta-cal-pro-plus', 'beta-liv-pro-plus', 'beta-herb', 'beta-x-plus', 'memora', 'beta-care', 'beta-care-cream', 'beta-life-balance', 'lab-farm', 'lab-balance')
on conflict (product_id) do nothing;
