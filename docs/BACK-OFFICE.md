# ระบบหลังบ้าน (Back office)

บันทึกออเดอร์ลงฐานข้อมูล ให้แอดมินยืนยัน แพ็ก ส่งของ ใส่เลขพัสดุ แล้วลูกค้าเห็นสถานะจริงที่ `/orders/`
ออกแบบตาม Clean Architecture + Domain-Driven Design + Event-driven แต่ยังอยู่ในโปรเจกต์เดียว ฐานข้อมูลเดียว (เรียบง่าย ดูแลคนเดียวได้)

## ภาพรวม

```
ลูกค้า (หน้าเว็บนิ่งบน Vercel)                       แอดมิน (/admin/)
   │ กด "ส่งคำสั่งซื้อทาง LINE"                          │ ล็อกอิน Supabase Auth
   │  ├─ ข้อความเข้า LINE ร้าน (สำรอง)                    │
   │  └─ place_order()  ─────────┐                      │ admin_set_status() / admin_set_amounts() / ...
   │                             ▼                      ▼
   │                ┌──────────── Supabase Postgres ────────────┐
   │                │ Ordering   orders, order_items             │
   │                │ Inventory  inventory, stock_movements      │
   │                │ Events     order_events ──► jobs (คิว)     │
   │                └───────────────────────────────┬───────────┘
   │ track_orders() ◄── สถานะจริง + เลขพัสดุ           │ ทุก 1 นาที (pg_cron)
   ▼                                                 ▼
 /orders/                                Edge Function order-worker
                                         ├─ notify_admin  → LINE OA / webhook
                                         └─ track_shipment → API ขนส่ง (จุดต่อ ยังไม่มีตัวจริง)
```

## แต่ละส่วนอยู่ที่ไหน

| โดเมน / ชั้น | ไฟล์ | หน้าที่ |
|---|---|---|
| Ordering | `supabase/migrations/20261219150000_back_office.sql` (`place_order`, `order_transition_ok`, `admin_set_status`) | กฎธุรกิจของออเดอร์: ตรวจข้อมูล คิดราคาเอง กันซ้ำ ลำดับสถานะ |
| Inventory | ไฟล์เดียวกัน (`reserve_stock`, `release_stock`, `admin_set_stock`) | ตัดสต็อกตอนสั่ง คืนตอนยกเลิก ขายเกินไม่ได้ |
| Events | ไฟล์เดียวกัน (`emit_event`, `handlers_for`, `claim_jobs`, `finish_job`) | ประกาศเหตุการณ์ + คิวงานทำทีหลัง |
| Worker: domain | `supabase/functions/order-worker/domain/` | ข้อความแจ้งแอดมิน (ฟังก์ชันล้วน ทดสอบได้) |
| Worker: application | `supabase/functions/order-worker/app/process-jobs.ts` | หยิบงาน → ส่งให้ handler → บันทึกผล |
| Worker: adapters | `supabase/functions/order-worker/adapters/` | ต่อ Supabase, LINE, webhook (เปลี่ยนเจ้าได้โดยไม่แตะกฎธุรกิจ) |
| หน้าเว็บ | `src/lib/backend.ts` (เรียก RPC), `src/lib/orders-sync.ts` (รวมสถานะเข้าเครื่องลูกค้า), `src/lib/admin-auth.ts` | ไม่มีกฎธุรกิจในหน้าเว็บ หน้าเว็บแค่ส่งและแสดง |
| หน้าแอดมิน | `src/pages/admin/index.astro` | ออเดอร์ (กรอง ค้นหา ยืนยันยอด เปลี่ยนสถานะ เลขพัสดุ ชำระเงิน โน้ต) + สต็อก |

กฎธุรกิจที่ต้องถูกเสมออยู่ในฐานข้อมูล เพราะเป็นที่เดียวที่ทำแบบ "ทั้งหมดหรือไม่มีเลย" (transaction) ได้จริง: ออเดอร์ + ตัดสต็อก + เหตุการณ์ บันทึกพร้อมกันหรือไม่บันทึกเลย

## รับคนเยอะ ออเดอร์เยอะ ทำไมไม่ล่ม

1. **หน้าเว็บเป็นไฟล์นิ่งบน CDN ของ Vercel**: คนเข้าพร้อมกันมากแค่ไหนก็ไม่แตะฐานข้อมูล
2. **สั่งซื้อ = 1 คำสั่งสั้นๆ ที่ฐานข้อมูล** (`place_order`) แล้วตอบทันที งานช้า (แจ้ง LINE, ถามขนส่ง) เข้าคิวไปทำทีหลัง ลูกค้าไม่ต้องรอ
3. **Transactional outbox**: เหตุการณ์ + งานในคิว บันทึกใน transaction เดียวกับออเดอร์ ถ้า LINE ล่ม งานรอในคิวแล้วลองใหม่ (30 วิ → 1 → 2 → 4 นาที … สูงสุด 1 ชม. ครบ 8 ครั้ง = `dead` แอดมินเห็นป้ายแดง) ออเดอร์ไม่หาย
4. **กันซ้ำ (idempotency)**: หน้าเว็บสร้าง `idempotency_key` ต่อ 1 ออเดอร์ ลูกค้ากดซ้ำ เน็ตหลุดแล้วส่งใหม่ หรือกดพร้อมกันหลายครั้ง ได้ออเดอร์เดิม (ทดสอบยิงพร้อมกัน 15 ครั้ง ได้ 1 ออเดอร์ ตัดสต็อกครั้งเดียว)
5. **ขายเกินไม่ได้**: ตัดด้วย `update … where on_hand >= n` + `check (on_hand >= 0)` ฐานข้อมูลเรียงคิวให้เอง (ทดสอบสั่งพร้อมกัน 40 คน สต็อก 20 ได้ 20 ออเดอร์ เหลือ 0)
6. **worker หลายตัวไม่ชนกัน**: `for update skip locked` เพิ่มความถี่หรือจำนวน worker ได้เลย
7. **กันสแปม**: เบอร์เดียวไม่เกิน 3 ออเดอร์ / 10 นาที และทั้งร้านไม่เกิน `shop_settings.max_orders_per_minute` (เริ่ม 600)
8. **index ทุกคำค้นที่ใช้บ่อย** + แบ่งหน้าแอดมินแบบ keyset (เร็วเท่าเดิมแม้มีหลายแสนออเดอร์)

เมื่อโตจริง (หลักพันออเดอร์ต่อชั่วโมง) ค่อยพิจารณา: เปิด Supabase Pro + Point-in-time recovery, connection pooler, แยก worker ตามงาน, ย้ายคิวไป Supabase Queues (pgmq) ทั้งหมดนี้ไม่ต้องเขียนกฎธุรกิจใหม่

## สถานะออเดอร์

```
new (รอยืนยัน) → confirmed (ยืนยันแล้ว) → packing (กำลังแพ็ก) → shipped (ส่งแล้ว ต้องมีเลขพัสดุ) → delivered (ได้รับแล้ว)
      └──────────────┴──────────────────────┴──► cancelled (คืนสต็อกอัตโนมัติ)
```
confirmed → shipped ได้เลย (ข้ามแพ็ก) · หลังส่งแล้วแก้เลขพัสดุได้ · ยกเลิกหลังส่งของไม่ได้

## ลูกค้ายกเลิกเอง / ขอคืนเงิน

อยู่ใน `supabase/migrations/20261221030000_customer_cancel_refund.sql` + หน้า /orders/ (`src/components/orders/OrderHelp.astro`)

- **ยกเลิกเอง:** ได้เมื่อร้านยังไม่แพ็ก (สถานะ ใหม่ / ยืนยันแล้ว) ต้องเลือกเหตุผล ถ้าเหตุผลแก้ได้ (สั่งผิด แก้ที่อยู่ รอนาน) จะเสนอให้ทัก LINE ก่อน
  ถ้าจ่ายเงินแล้วต้องกรอกบัญชีรับเงินคืน (พร้อมเพย์ หรือ ธนาคาร) ระบบเปิดคำขอคืนเงินให้อัตโนมัติ · คืนสต็อกทันที · แจ้งแอดมิน
- **ขอคืนเงิน / แจ้งปัญหา:** ออเดอร์ที่ยกเลิกหลังจ่ายเงิน หรือได้รับสินค้าแล้วไม่เกิน `shop_settings.refund_days` วัน (ค่าเริ่มต้น 7) ขอได้ครั้งเดียวต่อออเดอร์
- **แอดมิน:** แท็บ "คำขอคืนเงิน" ใน /admin/ → อนุมัติ / โอนคืนแล้ว / ไม่อนุมัติ (ต้องใส่เหตุผล) ข้อความถึงลูกค้าขึ้นในหน้าติดตาม
  แอดมินยกเลิกออเดอร์ที่จ่ายแล้ว = เปิดคำขอคืนเงินให้เอง (กันลืมคืน)
- **PDPA:** เลขบัญชีลูกค้าเห็นเฉพาะแอดมิน และถูกลบทิ้งเมื่อคืนเงินแล้วหรือไม่อนุมัติ
- ระยะเวลาโอนคืนที่บอกลูกค้า: `shop.refundWithin` ใน `src/data/site.ts` (TODO: ร้านยืนยัน)

## เปิดใช้งาน (ทำตามลำดับ)

1. **รัน migration** ทุกไฟล์ใน `supabase/migrations/` ตามลำดับ (ครบชุด สร้างโปรเจกต์ใหม่จากศูนย์ได้: ตารางสินค้า → ข้อมูลสินค้า/ราคา → ออเดอร์ → หลังบ้าน)
   - โปรเจกต์ที่เชื่อม GitHub ไว้ใน Supabase จะรันให้เองเมื่อ merge เข้า main (ถ้าเปิด "Deploy to production" ไว้) หรือรันเองด้วย `supabase db push`
   - เปลี่ยนโปรเจกต์: แก้ `backend.url` และ `backend.key` (publishable key) ใน `src/data/site.ts` ให้ตรงกับโปรเจกต์ใหม่
2. **เพิ่มแอดมิน**: Supabase > Authentication > Users > Add user (อีเมล + รหัสผ่าน ติ๊ก Auto confirm) แล้วใน SQL Editor
   ```sql
   insert into public.admins (user_id, name)
   select id, 'ชื่อแอดมิน' from auth.users where email = 'อีเมลแอดมิน';
   ```
   และปิดการสมัครเอง: Authentication > Sign In / Providers > ปิด "Allow new users to sign up"
3. **ตั้งค่าร้าน**: Table editor > `shop_settings` (ค่าส่ง, ยอดส่งฟรี, ค่าเก็บปลายทาง) ให้ตรงกับ `shop` ใน `src/data/site.ts` · ตั้งสต็อกได้ที่ `/admin/` แท็บสต็อก (ว่าง = ไม่นับ)
4. **เปิดฝั่งเว็บ**: `shop.recordOrders = true` ใน `src/data/site.ts` แล้ว deploy
5. **แจ้งเตือนแอดมิน (ไม่บังคับ แต่ควรมี)**:
   - deploy Edge Function `order-worker` (`supabase functions deploy order-worker --no-verify-jwt`)
   - ตั้ง secrets: `WORKER_SECRET` (สุ่มยาวๆ), `LINE_CHANNEL_ACCESS_TOKEN` + `LINE_ADMIN_TO` (userId/groupId ของแอดมินใน LINE OA) หรือ `ADMIN_WEBHOOK_URL`, `ADMIN_URL`
   - รัน `supabase/drafts/order_worker_cron.sql` ใน SQL Editor
   - ⚠ LINE OA แพ็กเกจฟรีส่ง push ได้จำกัดต่อเดือน ถ้าออเดอร์เยอะใช้ webhook (Discord/Google Chat) แทนหรือคู่กัน
   - ยังไม่ตั้ง: งานแจ้งเตือนจะเป็น `skipped` ไม่ค้างคิว ระบบออเดอร์ทำงานปกติ

## ทดสอบ

```bash
# ฐานข้อมูล (Postgres ในเครื่อง ไม่แตะของจริง): กันซ้ำ สิทธิ์ ลำดับสถานะ สต็อก คิว
PGHOST=/tmp PGPORT=5432 PGUSER=postgres bash supabase/tests/run.sh
# worker (ไม่ต่อเน็ต)
node --test supabase/functions/order-worker/worker.test.ts
```

## ความปลอดภัย / PDPA

- หน้าเว็บใช้ publishable key อย่างเดียว อ่าน/แก้ตารางตรงไม่ได้ ทุกอย่างผ่านฟังก์ชันที่ตรวจสิทธิ์
- ลูกค้าดูสถานะได้เมื่อมี token (เครื่องที่สั่ง) หรือ เลขออเดอร์ + เบอร์ที่ใช้สั่ง ผลลัพธ์ไม่มีชื่อ เบอร์ ที่อยู่
- เครื่องลูกค้าเก็บแค่เลขออเดอร์ รายการสินค้า จังหวัด และ token ไม่เก็บชื่อ เบอร์ ที่อยู่
- ฟังก์ชันแอดมินตรวจ `admins` ทุกครั้ง ล็อกอินได้แต่ไม่อยู่ในตาราง = เรียกไม่ได้
- ข้อความแจ้งแอดมินใน LINE ไม่มีเบอร์โทร/ที่อยู่ (เปิดดูใน `/admin/`)
