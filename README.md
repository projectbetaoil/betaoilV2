# เว็บ BetaOil V2

> V2 เหมือนเว็บเดิม (repo `projectbetaoil-com`) ทุกหน้า ต่างกันแค่ฉากเปิดตัวหน้าแรก: `src/components/home/OpeningScene.astro` กับ `src/scenes/opening/`
> ใช้ฐานข้อมูลสินค้าและคำสั่งซื้อชุดเดียวกับเว็บเดิม สั่งซื้อทดสอบในนี้จะเข้าระบบจริง

เว็บตัวแทนจำหน่าย BetaOil เขียนด้วย **Astro + TypeScript**
ทุกหน้าถูกแปลงเป็น HTML ล้วนตอน build จึงโหลดเร็วบนมือถือ และ Google/AI อ่านเนื้อหาได้ครบ

## เริ่มใช้งาน (ครั้งแรก)

1. ติดตั้ง [Node.js](https://nodejs.org) เวอร์ชัน LTS (22 ขึ้นไป ดู .nvmrc) · ค่าตั้งที่ใช้ได้อยู่ใน .env.example (ไม่ใส่ก็รันได้)
2. ติดตั้ง [VS Code](https://code.visualstudio.com) แล้วเปิดโฟลเดอร์ `D:\betaoil` (VS Code จะชวนติดตั้งส่วนเสริม Astro ให้กด Install)
3. เปิด Terminal ใน VS Code (เมนู Terminal > New Terminal) แล้วพิมพ์

```bash
npm install      # ติดตั้งครั้งแรกครั้งเดียว
npm run dev      # เปิดเว็บทดลองที่ http://localhost:4321 แก้ไฟล์แล้วหน้าเว็บเปลี่ยนทันที
npm run build    # สร้างเว็บจริงไว้ในโฟลเดอร์ dist/ เอาไปขึ้นโฮสติ้ง
npm run check    # ตรวจ type ทั้งโปรเจกต์ (astro check) ต้องได้ 0 errors
npm run check:scenes  # ตรวจ type ในไฟล์ฉาก 3D ที่เป็น JavaScript (src/scenes/**/*.js)
npm run lint     # ESLint หาจุดที่มักเป็นบั๊ก
npm run check:links   # หาลิงก์ภายในเว็บที่พาไปหน้า 404 (รันหลัง build)
npm run check:prices  # เทียบราคาใน src/data/site.ts กับราคาจริงในฐานข้อมูล
npm run test:e2e # ทดสอบคำตอบในแชต และการสั่งซื้อในเบราว์เซอร์จริงกับ dist/ (ฐานข้อมูลจำลอง · ครั้งแรกรัน npx playwright install chromium)
npm run test:db  # รัน migration + ชุดทดสอบ SQL บน Postgres ในเครื่อง (ดู supabase/tests/run.sh)
```

## ลองเปิดบนมือถือ

1. ให้คอมกับมือถือต่อ Wi-Fi วงเดียวกัน
2. รัน `npm run dev` บนคอม ใน Terminal จะมีบรรทัด `Network  http://192.168.x.x:4321/`
3. พิมพ์ที่อยู่นั้นในเบราว์เซอร์มือถือ (Chrome/Safari)
4. ถ้า Windows ถามเรื่อง Firewall ให้กด Allow (เครือข่าย Private) ถ้าเปิดไม่ขึ้น ให้ตั้ง Wi-Fi บนคอมเป็น Private network

ดูหลายขนาดจอบนคอม: กด F12 ใน Chrome แล้วกดไอคอนมือถือ (Ctrl+Shift+M) เลือกรุ่นเครื่องด้านบน

## ขนาดจอที่รองรับ
- มือถือเล็ก < 375px · มือถือ 375–719px · แท็บเล็ต 720–1023px · คอม ≥ 1024px
- หน้าแรก: มือถือเรียงเป็นคอลัมน์เดียวตามดีไซน์ แท็บเล็ต/คอม บางส่วนแบ่งเป็น 2 คอลัมน์ ชุดกล่องเป็น 4 คอลัมน์
- CSS ของแต่ละขนาดอยู่ใน `@media` ท้ายไฟล์ของแต่ละส่วน ตัวหนังสือที่วางบนรูปใช้หน่วย `cqw` จึงย่อ-ขยายตามรูปเอง

## โครงสร้างโฟลเดอร์

```
src/
├─ pages/                 หน้าเว็บ 1 ไฟล์ = 1 URL (เช่น pages/faq.astro = /faq/)
│  ├─ index.astro         หน้าแรก: รายการส่วนต่างๆ เรียงจากบนลงล่าง
├─ lab/                   หน้าทดสอบสำหรับทีม เปิดได้ตอน npm run dev เท่านั้น ไม่ขึ้นเว็บจริง: /lab/design/ /lab/hero/ /lab/3d/
├─ components/            ชิ้นส่วนที่ประกอบเป็นหน้า (.astro)
│  ├─ home/               ส่วนต่างๆ ของหน้าแรก 1 ไฟล์ = 1 ส่วน (เรียงตามลำดับใน pages/index.astro)
│  │   OpeningScene (ฉากเปิดตัว V2) · GenuineSteps (+ FakeAlert ประกาศและหลักฐานของปลอม) · StoryTour (+ Laurel) · IngredientWheel · BloodFlow · Marquee
│  │   JourneyPath (อยากดูเรื่องไหนก่อน การ์ด 6 ใบ) · JourneyArt (ตัวแบบ) · JourneyCard (ตัวการ์ด) · JourneyMenu (ปุ่มเลือกดูบนหัวเว็บ รายการที่ src/data/journey.ts)
│  │   ProductFacts · ReviewGlobe · Shop · DealerTrust (ก่อนสั่งกับเรา: บริษัท บัตรตัวแทน อย.) · RealSitePopup (ป๊อปอัปยืนยันเว็บจริง) · Articles · Faq
│  │   Hero · UnboxScene (ฉากเปิดตัวของเว็บเดิม ใช้ในหน้าทดสอบ) · BodyMap · ProductSlider (สไลด์สินค้าทั้งหมด) · Oils (ใช้ในหน้าทดสอบ /lab/hero/)
│  ├─ articles/           ArticleCard (การ์ดบทความ) · ConsultBox (กล่องติดต่อท้ายบทความ)
│  ├─ layout/             โครงหน้า: Page (หน้าเนื้อหาทั่วไป) · Breadcrumbs · ChatSlot (ปุ่มแชต)
│  ├─ ui/                 ชิ้นเล็กใช้ซ้ำ: Pic (รูป avif/webp) · Disclaimer (คำเตือนผลิตภัณฑ์)
│  ├─ product/            Product3D (โมเดล 3D หมุนได้)
│  └─ seo/                JsonLd (ข้อมูลโครงสร้างให้ Google/AI)
├─ scenes/                โค้ดวาดภาพเคลื่อนไหว (Three.js / แผนที่) โหลดทีหลังเมื่อเลื่อนใกล้ถึงเท่านั้น
│                         heroBox · capsuleBurst (ฉากแกะกล่อง) · bloodScene · bloodFlat · bloodPlaque (ฉากเส้นเลือด)
│                         oilBox (ฉากน้ำมัน /lab/hero/) · reviewGlobe (ลูกโลกรีวิว)
├─ layouts/Base.astro     หัวเว็บ เมนู ท้ายเว็บ meta/SEO ที่ทุกหน้าใช้ร่วมกัน
├─ data/                  ข้อมูลทั้งหมด แก้ที่นี่ที่เดียว ทุกหน้าเปลี่ยนตาม
│  ├─ site.ts             ชื่อร้าน ราคา เลข อย. ช่องทางติดต่อ เมนู
│  ├─ ingredients.ts      ส่วนผสมต่อเม็ด
│  ├─ faq.ts              คำถามที่พบบ่อย
│  ├─ home.ts             ภาพหลัก/วิดีโอเปิดหน้า ภาพร่างกาย
│  ├─ authors.ts          ผู้เขียน/ผู้ตรวจบทความ
│  ├─ models.ts           รายการโมเดล 3D
│  ├─ design.ts           ข้อความของฉากจากทีมดีไซน์
│  └─ reviewGlobe.ts/.json  รายชื่อและเรื่องเล่าบนลูกโลกรีวิว
├─ content/articles/      บทความ (ไฟล์ .md)
├─ lib/                   ตัวช่วยใช้ร่วม: chat.ts (ปุ่มแชตทุกจุด) · chat-panel.ts (หน้าแชต) · chat-answers.ts (คำตอบของผู้ช่วย) · cart.ts (ตะกร้าในเครื่องลูกค้า) · articles.ts (บทความ) · motion.ts (โหลด GSAP) · ahead.ts (หน้าแรก: โหลดภาพของส่วนถัดไปก่อนเลื่อนถึง) · backend.ts (เรียกฐานข้อมูล) · checkout.ts (สคริปต์หน้าชำระเงิน) · admin/ (หน้าแอดมิน)
│                         inline-scripts.mjs (สคริปต์ฝังหน้า + hash ให้ CSP)
└─ styles/                global.css (สไตล์ทั้งเว็บ) · tokens.css (สร้างอัตโนมัติจาก design/tokens.json)
public/                   รูป โลโก้ โมเดล 3D (ไฟล์ในนี้เข้าถึงได้ตรงๆ เช่น /images/d/hero.webp)
│  └─ images/design/      รูปจากทีมดีไซน์ แยกหมวด unbox · oils · ingredients · genuine · story · flow (สร้างด้วย npm run design-assets)
design-reference/         ไฟล์ต้นแบบของทีมดีไซน์ (ห้ามแก้ ไม่ขึ้นเว็บ) ดู design-reference/README.md
scripts/                  สคริปต์ช่วยงาน (ตัดรูปจากดีไซน์ บีบโมเดล 3D สร้าง tokens.css) รันผ่าน npm run …
docs/                     เอกสารส่งต่องานดีไซน์ · previews/ ภาพหน้าจอตัวอย่าง
```

import ทุกที่ใช้ `@/` แทน `src/` เช่น `import Pic from '@/components/ui/Pic.astro'` ย้ายไฟล์แล้วไม่ต้องนับ `../../`

## แก้อะไร ที่ไหน

| อยากแก้ | ไปที่ |
|---|---|
| ราคา โปร ชุดกล่อง เลข อย. ชื่อร้าน เบอร์/LINE | `src/data/site.ts` (ราคาที่ใช้คิดเงินจริงอยู่ใน Supabase > `product_packages` ต้องแก้ให้ตรงกัน) |
| ค่าส่ง เปิด/ปิดระบบสั่งซื้อ | `shop` ท้ายไฟล์ `src/data/site.ts` |
| ระบบหลังบ้าน (บันทึกออเดอร์ สถานะ เลขพัสดุ สต็อก หน้า `/admin/`) | `docs/BACK-OFFICE.md` · เปิดด้วย `shop.recordOrders` |
| เพิ่มสินค้าใหม่ให้ใส่ตะกร้าได้ | `src/data/catalog.ts` (SKU = slug:จำนวนกล่อง) + เพิ่มใน Supabase `products`/`product_packages` |
| โค้ดส่วนลด | ช่องกรอกอยู่ที่ `src/components/cart/PromoField.astro` ตรรกะที่ `src/lib/promo.ts` (ห้ามใส่รายการโค้ดในหน้าเว็บ) · ร้านตรวจโค้ดและหักส่วนลดให้ทาง LINE · ระบบหลังบ้าน (โค้ดตามวัน %/บาท/ส่งฟรี ยอดขั้นต่ำ เฉพาะสินค้า จำกัดจำนวนครั้ง) ร่างไว้ที่ `supabase/drafts/promotions.sql` |
| ภาพสินค้าหน้าสินค้า | `public/images/product/` สร้างใหม่ด้วย `node scripts/product-shots/render.cjs` แล้ว `python3 scripts/product-shots/export.py` และ `python3 scripts/product-shots/compose.py` (ภาพแกลเลอรีที่วางคู่ส่วนผสม `*-hero-*`) |
| ภาพส่วนวิธีรับประทาน | `public/images/product/howto-scene-*` เรนเดอร์ด้วย Blender: `pip install bpy pillow` แล้ว `python scripts/product-shots/howto_scene.py out.png` ตามด้วย `python3 scripts/product-shots/howto_export.py out.png` |
| ไอคอน (เพิ่ม/เปลี่ยน) | ใส่ชื่อไอคอน Lucide ใน `scripts/build-icons.mjs` แล้วรัน `npm run icons` ใช้ในหน้าด้วย `<Icon name="..." />` (เลือกดูได้ที่ lucide.dev หรือ 21st.dev/community/icons ตระกูล Lucide, license ISC) |
| รายการที่ชอบ (กดหัวใจ) | หน้า `src/pages/favorites.astro` · ที่เก็บ `src/lib/favs.ts` (ในเครื่องลูกค้า) · ล็อกอินแล้วเก็บในบัญชีด้วย `src/lib/favs-sync.ts` + ตาราง `customer_favorites` · แถบแจ้งและตัวเลขบนหัวเว็บ `src/components/layout/FavToast.astro` |
| หน้าตาตะกร้า / หน้าชำระเงิน | `src/components/cart/CartDrawer.astro` (ลิ้นชักตะกร้า) · `src/pages/cart.astro` · `src/pages/checkout.astro` |
| ข้อความในส่วนใดส่วนหนึ่งของหน้าแรก | `src/components/home/<ชื่อส่วน>.astro` (ข้อความฉากจากทีมดีไซน์อยู่ที่ `src/data/design.ts`) |
| สลับลำดับ / ซ่อน / เพิ่มส่วนในหน้าแรก | `src/pages/index.astro` |
| สีหลัก ฟอนต์ ขนาด | `design/tokens.json` (แล้วรัน `npm run tokens`) หรือ `src/styles/global.css` |
| เมนูบน/ลิงก์ท้ายเว็บ | `nav`, `footerLinks` ใน `src/data/site.ts` |
| คำถามที่พบบ่อย | `src/data/faq.ts` |
| เพิ่มบทความ | สร้างไฟล์ `.md` ใหม่ใน `src/content/articles/` (ต้องมี author, reviewer, published, answer, sources ไม่งั้น build ไม่ผ่าน) |
| เปลี่ยนรูป | วางไฟล์ใหม่ทับชื่อเดิมใน `public/images/d/` (ทั้ง .avif และ .webp และ @3x) |
| รูปจากทีมดีไซน์ (ฉากเลื่อนจอ) | วางไฟล์ใหม่ทับใน `design-reference/scroll-prototype/` แล้วรัน `npm run design-assets` |
| ข้อความในฉากจากทีมดีไซน์ | `src/data/design.ts` |
| ลูกโลกรีวิว (รายชื่อ เรื่องเล่า รูป สวิตช์ซ่อนเรื่องโรค และสวิตช์ป้ายโรค/อาการ `SHOW_CONDITIONS`) | `src/data/reviewGlobe.json` + `src/data/reviewGlobe.ts` · รูปใน `public/images/reviews/` |

**เพิ่มส่วนใหม่ในหน้าแรก**: สร้างไฟล์ `src/components/home/ชื่อใหม่.astro` แล้วเพิ่ม `import` กับ `<ชื่อใหม่ />` ใน `src/pages/index.astro`
หน้าตาไฟล์ `.astro` คือ ส่วนบนระหว่าง `---` เป็นโค้ด TypeScript ตรงกลางเป็น HTML ส่วนล่าง `<style>` เป็น CSS ที่มีผลเฉพาะไฟล์นั้น

## ทำไมใช้ Astro ไม่ใช่ React ล้วน

- React ล้วน (แบบ SPA) ต้องส่ง JavaScript ราว 50–150 KB ให้มือถือโหลดและรันก่อนหน้าจะขึ้น ทำให้ช้ากว่าและ Google/AI อ่านเนื้อหายากกว่า
- Astro สร้างเป็น HTML ไว้ล่วงหน้า ส่ง JS แค่ราว 3 KB (ตะกร้า) ส่วน 3D โหลดเมื่อเลื่อนไปถึงเท่านั้น
- ถ้าวันหลังต้องทำส่วนที่โต้ตอบเยอะ (เช่น ระบบสมาชิก หน้าชำระเงิน) ใช้ React ได้เฉพาะชิ้นนั้นใน Astro (`npx astro add react`) หน้าอื่นยังเร็วเหมือนเดิม

## 3D
- `src/components/product/Product3D.astro`: ภาพนิ่งก่อน → โหลด model-viewer เมื่อเลื่อนถึง → เฟดเป็น 3D
- เครื่องประหยัดดาต้า / เน็ต 2G-3G / RAM ≤ 2 GB: ค้างภาพนิ่ง มีปุ่มให้กดโหลดเอง
- บีบไฟล์โมเดลใหม่ก่อนใช้: `npx @gltf-transform/cli optimize bottle.glb public/models/bottle.glb --texture-compress webp`
- ฉาก "น้ำมันก่อตัวเป็นกล่อง" (หน้าแรก): `src/scenes/oilBox.ts` ใช้ Three.js ล้วน วาดกล่องจาก `public/models/betaoil-box.glb` และน้ำมันด้วย shader
  - โหลดเมื่อผู้ใช้เลื่อนเข้าฉากแล้ว และเฉพาะเครื่องที่มี WebGL2 + RAM ≥ 4 GB ที่เหลือใช้กล่อง CSS ใน `Oils.astro` (หน้าตาใกล้กัน)
  - ได้โมเดลจากทีมดีไซน์: บีบด้วย `npm run model -- <ไฟล์.glb> betaoil-box` แล้ววางทับไฟล์เดิม ขนาดกล่องโค้ดอ่านจากโมเดลเอง ไม่ต้องแก้โค้ด
  - Three.js ใช้เวอร์ชัน 0.183 ให้ตรงกับ model-viewer (ใช้ไฟล์ร่วมกัน ไม่โหลดซ้ำ)

## วิดีโอเปิดหน้าแรก (แกะกล่อง → บีบเม็ด → น้ำมันไหล)

ตอนนี้หน้าแรกยังใช้รูปแบนเนอร์เดิม ช่องวิดีโอพร้อมแล้ว ลองดูตัวอย่างได้ที่ `/lab/hero/` (ใช้วิดีโอ DEMO ชั่วคราว)

**วิธีทำงาน:** โชว์ภาพแรกของวิดีโอ (poster) ทันทีเพื่อให้หน้าโหลดเร็ว แล้วค่อยโหลดวิดีโอเบื้องหลัง วิดีโอเล่นตามการเลื่อนจอ (เลื่อนลง = เดินหน้า, เลื่อนขึ้น = ถอยหลัง) จบแล้วจางเป็นสีครีมต่อเข้าฉาก "3 น้ำมันพืช" มีปุ่ม "ข้าม" มือถือที่เน็ตช้า/โหมดประหยัดเน็ต/ปิดภาพเคลื่อนไหว จะเห็นแค่ภาพนิ่ง

**ไฟล์ที่ต้องส่งมา**
- ไฟล์ต้นฉบับคุณภาพสูงสุด (MP4/MOV) ไม่ต้องบีบอัดเอง
- แนวนอน 16:9 1920×1080 สำหรับคอม และแนวตั้ง 9:16 1080×1920 สำหรับมือถือ (ถ้ามีแค่แนวนอน ให้วางของสำคัญไว้กลางเฟรม เพราะจะครอปเป็นแนวตั้ง)
- 25 หรือ 30 fps, ยาว 8–12 วินาที, ไม่ต้องมีเสียง
- บอกเวลา (วินาที) ของแต่ละช่วง: เปิดกล่อง / ดึงแผง / แกะเม็ด / บีบเม็ด / น้ำมันไหล ฯลฯ
- เฟรมสุดท้ายควรเป็นน้ำมันไหลบนพื้นสีครีม `#fff8e6` จะได้ต่อกับฉากถัดไปเนียน
- ห้ามมีข้อความโฆษณาเกินจริงในวิดีโอ (ดูกฎ อย. ด้านล่าง)

**พอได้ไฟล์แล้ว (ฝั่งเราทำให้):** แปลงเป็น WebM (VP9) + MP4 (H.264) แบบ keyframe ถี่ (`-g 6`) ให้เลื่อนลื่น ไฟล์ละไม่เกิน ~2–3MB วางใน `public/videos/` ตั้งชื่อ `xxx-d.*`, `xxx-m.*`, `xxx-d-poster.{avif,webp}`, `xxx-m-poster.{avif,webp}` แล้วตั้งค่า `unbox.video` ใน `src/data/home.ts` (ดูตัวอย่าง `heroVideoDemo`) ใส่ `stepAt` เป็นวินาทีของแต่ละช่วง เสร็จ

## Skills สำหรับ Claude Code (`.claude/skills/`)

เปิด Claude Code ในโฟลเดอร์นี้แล้ว skill จะถูกโหลดเองเมื่อเรื่องที่ทำตรงกัน หรือสั่งตรงๆ ได้ด้วย `/ชื่อskill`

| Skill | ใช้เมื่อ | ตรงกับเว็บนี้แค่ไหน |
|---|---|---|
| astro-best-practices | เขียน/รีวิวโค้ด Astro | ตรงที่สุด (เว็บนี้เป็น Astro) |
| gsap-core, gsap-timeline, gsap-scrolltrigger, gsap-performance | ทำแอนิเมชันด้วย GSAP | ใช้อยู่: ฉาก "3 น้ำมันพืช" และวิดีโอเปิดหน้า (`src/lib/motion.ts`) |
| gsap-react, vercel-react-best-practices | โค้ด React / Next.js | น้อย เว็บนี้เป็น Astro |
| threejs-fundamentals, threejs-shaders, threejs-animation, threejs-performance, threejs-asset-pipeline | ทำฉาก 3D / ย่อไฟล์ .glb | ใช้ได้ถ้าจะทำน้ำมัน/กล่องแบบ WebGL จริง |
| threejs-react-three-fiber | 3D ผ่าน React | น้อย เว็บนี้เป็น Astro |
| playwright | เปิดเว็บด้วยเบราว์เซอร์อัตโนมัติ ถ่ายภาพจอ | ใช้ได้ (ต้องมี Node.js, Windows ใช้ผ่าน Git Bash) |
| design-qa | เทียบหน้าเว็บกับภาพดีไซน์ | ใช้ได้ |

ที่มา: incluud/astro-agent-skills, emiliodominguez/threejs-skills, greensock/gsap-skills, vercel-labs/agent-skills, openai/plugins, openai/skills (ลิขสิทธิ์ตามไฟล์ LICENSE ในแต่ละโฟลเดอร์)

## กฎข้อมูลซ้ำ (เจ้าของขอ 29 ธ.ค. 2569)
- ข้อมูลเรื่องเดียวกันบอกลูกค้าแค่ 1-2 จุดต่อหน้า (ไม่นับแถบซื้อ เมนู และท้ายเว็บที่มีทุกหน้า) ก่อนเพิ่มข้อความใหม่ ดูก่อนว่ามีบอกอยู่แล้วหรือยัง
- เจ้าของขอเก็บไว้ทั้งที่ซ้ำ (29 ธ.ค. 2569): เลข อย. ใน ProductFacts · แผงแชตลูกค้าใน FakeAlert · ลิงก์คลิปวิธีเช็กใน GenuineSteps · RealSitePopup · บรรทัดตัวแทนจำหน่ายท้ายเว็บ
- ห้ามตัด: คำเตือนบังคับของ อย. (หน้าแรกอยู่ใน ProductFacts หน้าอื่นอยู่ใน Disclaimer) และขั้นตอนที่ต้องใช้ตอนจ่ายเงิน

## กฎเนื้อหา (อย. 2569) อ่านก่อนแก้ข้อความ
- หน้าสินค้า หน้าแรก title meta alt และ schema **ห้าม** มีคำว่า ลดไขมัน / คอเลสเตอรอล / ความดัน / บำรุงหัวใจ / ป้องกันโรค / รักษา
- ปริมาณที่ทานต้องตรงฉลาก ("วันละ 1 แคปซูล")
- บทความความรู้เขียนเรื่องไขมันในเลือดได้ แต่ห้ามโยงว่าสินค้าช่วย และไม่วางปุ่มซื้อในบทความ
- ตัวเลขยอดขาย รูปลูกค้า รีวิว ต้องมีหลักฐาน/หนังสือยินยอมก่อนเปิดเว็บ
- รายละเอียดเพิ่มเติมจากดีไซน์ดูที่ `docs/DESIGN-HANDOFF.md`

## แผนผัง URL
/ · /products/ · /products/beta-oil/ · /ingredients/ · /ingredients/{slug}/ · /articles/ · /articles/{slug}/ · /authors/{id}/ ·
/reviews/ · /faq/ · /about/ · /certifications/ · /editorial-policy/ · /contact/ · /shipping/ · /returns/ · /privacy/ ·
/cart/ (noindex) · /favorites/ (noindex) · /checkout/ (noindex) · /lab/3d/ (noindex หน้าทดสอบ)

## ยังไม่ได้ทำ
- ตะกร้า/ชำระเงินจริง: ต้องเลือกระบบชำระเงิน + โฮสติ้ง แล้วเพิ่ม adapter และตั้ง `prerender = false` ให้หน้า cart/checkout
- ข้อมูลที่เขียนว่า "รอข้อมูล" ใน `src/data/site.ts` ต้องเติมก่อนเปิดเว็บ
