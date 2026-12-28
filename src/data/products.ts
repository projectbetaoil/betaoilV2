// สินค้าทั้งหมดที่ร้านขาย (หน้ารวมสินค้า /products/ หน้าสินค้าแต่ละตัว ตะกร้า หน้าชำระเงิน อ่านจากที่นี่)
//
// เพิ่มสินค้าใหม่ = เพิ่ม 1 รายการใน products ด้านล่าง + เพิ่มสินค้า/ชุดราคาเดียวกันใน Supabase (products, product_packages)
//   ⚠ ราคาที่ใช้คิดเงินจริงอยู่ในฐานข้อมูล ถ้าแก้ราคา ต้องแก้ทั้ง 2 ที่ให้ตรงกัน (CI ตรวจด้วย npm run check:prices)
//   ⚠ กฎ อย.: tagline/description ห้ามอ้างว่ารักษา ป้องกัน หรือลดโรค/ไขมัน/น้ำตาล
//   status: 'active' = แสดงและขายได้ · 'draft' = ยังไม่แสดงบนเว็บ (เตรียมข้อมูลไว้ก่อน)
//   รูป: วางไฟล์ใน public/images/products/<slug>/ แล้วใส่ที่อยู่ใน image (การ์ดหน้ารวม) และ gallery (หน้าสินค้า)
//        packImages ใส่รูปของแต่ละชุดตามจำนวนกล่อง เช่น { 3: '/images/products/x/pack-3.webp' } ไม่ใส่ = ใช้ image
// BetaOil มีหน้าสินค้าของตัวเอง (src/pages/products/beta-oil.astro) พร้อมภาพเรนเดอร์และ 3D
// สินค้าอื่นใช้แม่แบบเดียวกัน (src/pages/products/[slug].astro)
import { product as beta } from './site.ts'; // นามสกุล .ts: ให้ scripts/check-prices.mjs (node) import ไฟล์นี้ได้ด้วย

export type Pack = {
  id: string;
  label: string;           // ชื่อชุด เช่น "ชุดทดลอง 4 กล่อง"
  boxes: number;           // จำนวนหน่วยในชุด (SKU = slug:boxes)
  price: number | null;    // null = ยังไม่เปิดขายชุดนี้
  compareAt: number | null; // ราคาเต็มตามฉลาก (ขีดฆ่า) ใส่เฉพาะชุดเล็กสุด
  badge?: string | null;   // ป้ายบนตัวเลือก เช่น 'ยอดนิยม' (ใส่เมื่อมีข้อมูลยอดขายจริง)
};

export type ShopProduct = {
  slug: string;
  name: string;            // ชื่อเต็มบนหน้าสินค้า
  shortName: string;       // ชื่อสั้นบนการ์ด ตะกร้า
  category: string;        // หมวด (ปุ่มกรองบนหน้ารวม)
  tagline: string;         // ข้อความสั้นใต้ชื่อ (ไม่อ้างสรรพคุณ)
  // จุดเด่นสั้น 2–3 ข้อ บนการ์ดและหน้าสินค้า: สรรพคุณย่อจากเอกสารเจ้าของงาน 25 ธ.ค. 2569 (ตัวเต็มใน src/data/benefits.ts)
  //   ห้ามเขียนสรรพคุณที่ไม่มีในเอกสาร · ได้ใบอนุญาตโฆษณา (ฆอ.) เมื่อไร เปลี่ยนเป็นข้อความที่อนุมัติได้ที่นี่ ตรงคำ
  points?: string[];
  fdaNumber: string;
  unit: string;            // หน่วยนับ เช่น 'กล่อง' 'ขวด' 'ซอง'
  contents: string;        // ในหนึ่งหน่วยมีอะไร เช่น '10 แคปซูล'
  dosage?: string;         // วิธีทานสั้นๆ
  description?: string;    // ย่อหน้าบนหน้าสินค้า (แม่แบบ)
  ingredients?: string[];
  warnings?: string[];
  // ข้อมูลขายบนหน้าสินค้า (แม่แบบ) · ที่มา: ฉลาก, hopefulwellness.co.th, ข่าวประชาสัมพันธ์ของโฮปฟูล (มติชน ข่าวสด ไทยรัฐ)
  //   ห้ามอ้างรักษา/ป้องกันโรค · อธิบายว่าส่วนประกอบคืออะไร ไม่ใช่ว่าช่วยรักษาอะไร
  highlights?: { title: string; text: string }[]; // จุดเด่น 3 ข้อ
  credentials?: string[];  // งานวิจัย รางวัล ที่มีแหล่งอ้างอิง
  forWhom?: string[];      // เหมาะกับใคร (ไลฟ์สไตล์ ไม่ใช่ผู้ป่วย)
  howTo?: string[];        // ขั้นตอนชง/ใช้ ตามลำดับ
  image: string;           // รูปการ์ด (พื้นโปร่งใสหรือพื้นขาว สี่เหลี่ยมจัตุรัส)
  gallery?: string[];      // รูปเพิ่มบนหน้าสินค้า
  packImages?: Record<number, string>;
  packs: Pack[];
  status: 'active' | 'draft';
  badge?: string | null;   // ป้ายบนการ์ดหน้ารวม เช่น 'ใหม่'
  featured?: boolean;      // ขึ้นแบนเนอร์ "สินค้าแนะนำ" บนหน้ารวม (ไม่มีตัวไหนตั้ง = ใช้ตัวแรก)
  heroImage?: string;      // รูปบนแบนเนอร์ (ไม่ใส่ = ใช้ image)
  tone?: string;           // สีฉากในสไลด์หน้าแรก (โทนเข้มจากสีกล่อง ตัวหนังสือขาวต้องอ่านออก contrast ≥ 4.5)
  url: string;
};

export const products: ShopProduct[] = [
  {
    slug: beta.slug,
    name: beta.name,
    shortName: beta.shortName,
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'ซอฟต์เจลน้ำมันพืช 3 ชนิด กับสารสกัดจากข้าว',
    points: ['ลดไขมันในเลือด (LDL)', 'ปรับสมดุลค่าความดัน', 'บรรเทาอาการปวดศีรษะ'],
    fdaNumber: beta.fdaNumber,
    unit: 'กล่อง',
    contents: '10 เม็ด',
    dosage: 'วันละ 1 เม็ด',
    image: '/images/products/beta-oil/box.webp', // หน้ากล่องแบบเดียวกับสินค้าอื่น (รูปเรนเดอร์ใช้บนแบนเนอร์)
    packs: beta.packs,
    status: 'active',
    badge: null,
    featured: true,
    heroImage: '/images/product/box-1-trim-800.webp',
    tone: '#7a5010',
    url: `/products/${beta.slug}/`,
  },
  // ---- สินค้าในเครือโฮปฟูล ----
  // ข้อมูล (ส่วนประกอบ เลข อย. ราคา ชุดกล่อง) จากเว็บทางการของโฮปฟูล hopefulwellness.co.th (ธ.ค. 2569)
  // วิธีทานของ beta-life, beta-cal, beta-liv, lab-farm จากเว็บตัวแทน thegogetters.co.th · ขนาดบรรจุอ่านจากกล่อง
  // tagline/description ใช้ถ้อยคำระดับเดียวกับที่ตัวแทนแสดงคู่เลข ฆอ. ยังไม่ได้เทียบกับเอกสารแนบท้าย ฆอ. ของจริง
  // ราคาในฐานข้อมูลอยู่ใน supabase/migrations/20261222024007_seed_hopeful_products.sql (ต้องตรงกัน)
  // beta-flow, abbie: ยังเป็น draft ไม่มีข้อมูลบนเว็บโฮปฟูล
  {
    slug: 'beta-life',
    name: 'เบต้าไลฟ์ (BETALIFE)',
    shortName: 'เบต้าไลฟ์',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'ใส่ใจสุขภาพไต ด้วยสารสกัดเห็ดหลินจือแดงจากงานวิจัย วว.',
    points: ['ช่วยบำรุงไต', 'ปกป้องไตจากการอักเสบ'],
    fdaNumber: '13-1-01566-5-0025',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 500 มก.',
    dosage: 'วันละ 1–2 แคปซูล หลังอาหารเช้า',
    description: 'เบต้าไลฟ์รวมส่วนประกอบสำคัญ 8 รายการไว้ในแคปซูลเดียว ใช้สารสกัดจากเห็ดหลินจือแดงที่โฮปฟูลต่อยอดจากงานวิจัยของสถาบันวิจัยวิทยาศาสตร์และเทคโนโลยีแห่งประเทศไทย (วว.) ร่วมกับผงไข่ขาว กรดอัลฟาไลโปอิก วิตามินอี วิตามินดี 3 บี 6 บี 12 และกรดโฟลิก เพื่อใส่ใจสุขภาพไตอย่างต่อเนื่องในทุกวัน',
    ingredients: [
      'ผงไข่ขาว 230 มก.',
      'สารสกัดเห็ดหลินจือ 50 มก.',
      'กรดอัลฟาไลโปอิก (99%) 40 มก.',
      'วิตามินอี (DL-alpha-tocopheryl acetate 50%) 20 มก.',
      'วิตามินดี 3 2 มก.',
      'วิตามินบี 6 1 มก.',
      'วิตามินบี 12 (0.1%) 1 มก.',
      'กรดโฟลิก 0.1 มก.',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
      'มีไข่และเห็ด ผู้ที่แพ้ไม่ควรรับประทาน',
      'ผู้มีโรคประจำตัว อยู่ระหว่างการรักษา หรือใช้ยาเป็นประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'นวัตกรรม RENERGY™', text: 'สูตรเฉพาะของโฮปฟูล ผสานสารสกัดเห็ดหลินจือแดงกับกรดอัลฟาไลโปอิก' },
      { title: 'ต่อยอดงานวิจัย วว.', text: 'สารสกัดจากเส้นใยเห็ดหลินจือแดง ใช้เทคโนโลยีที่ถ่ายทอดจากสถาบันวิจัยวิทยาศาสตร์และเทคโนโลยีแห่งประเทศไทย' },
      { title: '8 ส่วนประกอบในแคปซูลเดียว', text: 'ผงไข่ขาว 230 มก. วิตามินอี ดี 3 บี 6 บี 12 และกรดโฟลิก' },
    ],
    credentials: [
      'ผลงานสารสกัดเห็ดหลินจือแดงของ วว. ได้เหรียญทอง งาน International Exhibition of Inventions ครั้งที่ 50 กรุงเจนีวา สวิตเซอร์แลนด์',
      'ได้เหรียญทอง หมวดนวัตกรรมเพื่อสุขภาพ งาน Silicon Valley International Inventions Festival (SVIIF) สหรัฐอเมริกา',
    ],
    forWhom: ['ผู้ใหญ่ที่อยากเสริมโปรตีนไข่ขาวและวิตามินในแต่ละวัน', 'คนที่ชอบแบบแคปซูล ทานหลังอาหารเช้า พกง่าย'],
    image: '/images/products/beta-life/box.webp',
    packImages: { 4: '/images/products/beta-life/pack-4.webp', 8: '/images/products/beta-life/pack-8.webp', 15: '/images/products/beta-life/pack-15.webp', 24: '/images/products/beta-life/pack-24.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 690, compareAt: 1290 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 1790, compareAt: null },
      { id: '8', label: 'ชุด 8 กล่อง', boxes: 8, price: 3290, compareAt: null },
      { id: '15', label: 'ชุด 15 กล่อง', boxes: 15, price: 5690, compareAt: null },
      { id: '24', label: 'ชุด 24 กล่อง', boxes: 24, price: 8290, compareAt: null },
    ],
    status: 'active', tone: '#8a3b1f', url: '/products/beta-life/',
  },
  {
    slug: 'beta-cal-pro-plus',
    name: 'เบต้า แคล โปร พลัส (BETACAL PRO PLUS)',
    shortName: 'เบต้า แคล โปร พลัส',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'แคลเซียมหลายรูปแบบ วิตามินดี 3 และคอลลาเจนไทป์ทู',
    points: ['ลดการอักเสบของข้อกระดูก', 'เพิ่มน้ำเลี้ยงไขข้อ', 'ฟื้นฟูมวลกระดูก'],
    fdaNumber: '13-1-01566-5-0027',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 880 มก.',
    dosage: 'วันละ 2 แคปซูล ก่อนอาหารเช้า 30 นาที',
    description: 'เบต้า แคล โปร พลัส รวมแคลเซียมหลายรูปแบบ ทั้งแคลเซียมแอล-ทรีโอเนตและแคลเซียมจากเปลือกหอยมุก ร่วมกับคอลลาเจนไทป์ทู วิตามินดี 3 สารสกัดโรสฮิป ขมิ้นชัน และผงนมน้ำเหลือง',
    ingredients: [
      'แคลเซียมแอล-ทรีโอเนต (98%)',
      'แคลเซียมจากเปลือกหอยมุก',
      'คอลลาเจนไทป์ทู',
      'สารสกัดโรสฮิป',
      'สารสกัดขมิ้นชัน',
      'วิตามินดี 3',
      'ผงนมน้ำเหลือง (โคลอสตรุ้ม)',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
      'มีนมวัว ผู้ที่แพ้นมวัวไม่ควรรับประทาน',
      'ผู้มีโรคประจำตัวหรือใช้ยาเป็นประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'นวัตกรรม CALFUSION™', text: 'ผสานแคลเซียมแอล-ทรีโอเนตเข้ากับสารสกัดจากธรรมชาติ พัฒนาต่อจากสูตรเดิม BETA CAL' },
      { title: 'แคลเซียมหลายรูปแบบ', text: 'แคลเซียมแอล-ทรีโอเนตและแคลเซียมจากเปลือกหอยมุก คู่กับวิตามินดี 3' },
      { title: 'คอลลาเจนไทป์ทู', text: 'ร่วมกับผงนมน้ำเหลือง (โคลอสตรุม) สารสกัดโรสฮิป และขมิ้นชัน' },
    ],
    forWhom: ['คนที่ดื่มนมหรือกินอาหารแคลเซียมสูงได้น้อย', 'วัยทำงานและผู้สูงวัยที่ออกกำลังกายและเคลื่อนไหวเป็นประจำ'],
    image: '/images/products/beta-cal-pro-plus/box.webp',
    packImages: { 4: '/images/products/beta-cal-pro-plus/pack-4.webp', 8: '/images/products/beta-cal-pro-plus/pack-8.webp', 15: '/images/products/beta-cal-pro-plus/pack-15.webp', 24: '/images/products/beta-cal-pro-plus/pack-24.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 690, compareAt: 1290 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 1790, compareAt: null },
      { id: '8', label: 'ชุด 8 กล่อง', boxes: 8, price: 3290, compareAt: null },
      { id: '15', label: 'ชุด 15 กล่อง', boxes: 15, price: 5690, compareAt: null },
      { id: '24', label: 'ชุด 24 กล่อง', boxes: 24, price: 8290, compareAt: null },
    ],
    status: 'active', tone: '#1d349c', url: '/products/beta-cal-pro-plus/',
  },
  {
    slug: 'beta-liv-pro-plus',
    name: 'เบต้า ลีฟ โปร พลัส (BETALIV PRO PLUS)',
    shortName: 'เบต้า ลีฟ โปร พลัส',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'อาร์ติโชค นัตโตะจากญี่ปุ่น โกจิเบอร์รี และวิตามินรวม',
    points: ['ลดการเกิดไขมันพอกตับ', 'ลดอาการเมาค้าง', 'ช่วยตับกำจัดสารพิษ'],
    fdaNumber: '13-1-15859-5-1473',
    unit: 'กล่อง',
    contents: '',
    dosage: 'วันละ 1–2 เม็ด หลังอาหารเช้า',
    description: 'เบต้า ลีฟ โปร พลัส นำอาร์ติโชค นัตโตะ (ผงนำเข้าจากญี่ปุ่น) โกจิเบอร์รี และวิตามินรวมมาไว้ในสูตรเดียว ร่วมกับโคลีนไบทาร์เทรต สารสกัดขมิ้นชัน และผงนมน้ำเหลือง',
    ingredients: [
      'สารสกัดอาร์ติโชค',
      'สารสกัดนัตโตะ (ญี่ปุ่น)',
      'โกจิเบอร์รี',
      'โคลีนไบทาร์เทรต (98%)',
      'สารสกัดขมิ้นชัน',
      'วิตามินรวม',
      'ผงนมน้ำเหลือง (โคลอสตรุ้ม)',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็ก สตรีมีครรภ์ และสตรีให้นมบุตร ควรงดรับประทาน',
      'มีถั่วเหลือง (นัตโตะ) และโปรตีนนมวัว ผู้ที่แพ้ไม่ควรรับประทาน',
      'ผู้มีโรคประจำตัวหรือใช้ยาเป็นประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'สูตรใหม่ PRO PLUS', text: 'พัฒนาต่อจากสูตรเดิม BETA LIV ด้วยนวัตกรรม LIVOX™ และ LIVOTOX®' },
      { title: 'นัตโตะจากญี่ปุ่น', text: 'ผงถั่วเหลืองหมักนัตโตะ นำเข้าจากประเทศญี่ปุ่น' },
      { title: 'อาร์ติโชคและโกจิเบอร์รี', text: 'ร่วมกับวิตามินรวม โคลีนไบทาร์เทรต และขมิ้นชัน' },
    ],
    forWhom: ['วัยทำงานที่ใช้ชีวิตเร่งรีบ อยากเสริมสารอาหารจากพืช', 'คนที่ใส่ใจการกินและการพักผ่อนในทุกวัน'],
    image: '/images/products/beta-liv-pro-plus/box.webp',
    packImages: { 4: '/images/products/beta-liv-pro-plus/pack-4.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 690, compareAt: 1290 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 1790, compareAt: 5160 },
    ],
    status: 'active', tone: '#a01526', url: '/products/beta-liv-pro-plus/',
  },
  {
    slug: 'beta-herb',
    name: 'เบต้าเฮิร์บ (BETAHERB)',
    shortName: 'เบต้าเฮิร์บ',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'ส่วนประกอบ 14 รายการ นำโดยมะระขี้นก โสมอเมริกา และอาร์ติโชค',
    points: ['ช่วยลดระดับน้ำตาล', 'ยับยั้งการสร้างน้ำตาลใหม่', 'ปรับสมดุลการทำงานของร่างกาย'],
    fdaNumber: '10-1-15662-5-0011',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 1,000 มก.',
    dosage: 'วันละ 1–2 แคปซูล พร้อมอาหาร',
    description: 'เบต้าเฮิร์บรวมส่วนประกอบสำคัญ 14 รายการไว้ในแคปซูลเดียว ทั้งสารสกัดจากพืช มะระขี้นก โสมอเมริกา อาร์ติโชค เจียวกู่หลาน เห็ดหลินจือ น้ำมันปลา และแร่ธาตุ',
    ingredients: [
      'สารสกัดมะระขี้นก 150 มก.',
      'ผงน้ำมันปลา 100 มก.',
      'แมกนีเซียม 100 มก.',
      'สารสกัดโสมอเมริกา 100 มก.',
      'สารสกัดเห็ดหลินจือ 70 มก.',
      'สารสกัดอาร์ติโชค 70 มก.',
      'โพรโพลิส 60.5 มก.',
      'ไคโตซาน (80%) 60 มก.',
      'เบต้ากลูแคนจากยีสต์ (85%) 60 มก.',
      'สารสกัดเจียวกู่หลาน 45 มก.',
      'ซิงค์อะมิโนแอซิดคีเลต (20%) 30 มก.',
      'กรดอัลฟาไลโปอิก 24 มก.',
      'วิตามินอี 10 มก.',
      'โครเมียมพิโคลิเนต 0.5 มก.',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
      'มีปลา เห็ด และผลิตภัณฑ์จากผึ้ง ผู้ที่แพ้ไม่ควรรับประทาน',
      'ผู้ใช้ยาลดน้ำตาลหรือยาต้านการแข็งตัวของเลือด ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: '14 ส่วนประกอบในแคปซูลเดียว', text: 'สารสกัดจากพืช น้ำมันปลา และแร่ธาตุ แคปซูลละ 1,000 มก.' },
      { title: 'สมุนไพรเด่น 4 ชนิด', text: 'มะระขี้นก 150 มก. โสมอเมริกัน 100 มก. อาร์ติโชก 70 มก. และเห็ดหลินจือ 70 มก.' },
      { title: 'แร่ธาตุแบบคีเลต', text: 'แมกนีเซียม ซิงก์อะมิโนแอซิดคีเลต และโครเมียมพิโคลิเนต' },
    ],
    credentials: [
      'โฮปฟูลร่วมกับคณะสาธารณสุขศาสตร์ มหาวิทยาลัยมหิดล ทำโครงการวิจัยการบริโภคเบต้าเฮิร์บ ระยะเวลาประมาณ 10 เดือน (ไทยรัฐ ก.ย. 2567)',
    ],
    forWhom: ['ผู้ใหญ่ที่อยากได้สมุนไพรหลายชนิดในแคปซูลเดียว', 'คนที่ทานพร้อมมื้ออาหารได้สม่ำเสมอ'],
    image: '/images/products/beta-herb/box.webp',
    packImages: { 4: '/images/products/beta-herb/pack-4.webp', 8: '/images/products/beta-herb/pack-8.webp', 15: '/images/products/beta-herb/pack-15.webp', 24: '/images/products/beta-herb/pack-24.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 690, compareAt: 1290 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 1790, compareAt: null },
      { id: '8', label: 'ชุด 8 กล่อง', boxes: 8, price: 3290, compareAt: null },
      { id: '15', label: 'ชุด 15 กล่อง', boxes: 15, price: 5690, compareAt: null },
      { id: '24', label: 'ชุด 24 กล่อง', boxes: 24, price: 8290, compareAt: null },
    ],
    status: 'active', tone: '#5b2482', url: '/products/beta-herb/',
  },
  {
    slug: 'beta-x-plus',
    name: 'เบต้า เอ็กซ์ พลัส (BETA X PLUS)',
    shortName: 'เบต้า เอ็กซ์ พลัส',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'ดูแลระบบทางเดินหายใจ ด้วยส่วนประกอบสำคัญ 17 รายการ',
    points: ['เสริมภูมิคุ้มกัน', 'ช่วยให้ระบบหายใจโล่ง', 'บรรเทาอาการภูมิแพ้'],
    fdaNumber: '10-1-15662-5-0098',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 800 มก.',
    dosage: 'วันละ 2 แคปซูล หลังอาหารเช้า',
    description: 'เบต้า เอ็กซ์ พลัส รวมส่วนประกอบสำคัญ 17 รายการ ทั้งกรดอะมิโน แอล-ซิสเทอีน แอล-อาร์จินีน สารสกัดอะเซโรลาเชอร์รี ผงกระชาย ผงบรอกโคลี ขิง หม่อน และเบต้ากลูแคนจากยีสต์ เพื่อสนับสนุนสุขภาพทางเดินหายใจในทุกวันที่ต้องเจอมลภาวะรอบตัว',
    ingredients: [
      'แอล-ซิสเทอีน 100 มก.',
      'สารสกัดอะเซโรลาเชอร์รี 100 มก.',
      'แอล-อาร์จินีน 92.2 มก.',
      'ผงกระชาย 75 มก.',
      'เบต้ากลูแคนจากยีสต์ (80%) 50 มก.',
      'แอล-ออร์นิทีน 50 มก.',
      'ผงบรอกโคลี 50 มก.',
      'ไกลซีน 50 มก.',
      'สารสกัดขิง 50 มก.',
      'สารสกัดหม่อน 20.65 มก.',
      'สารสกัดเอลเดอร์เบอร์รี 20 มก.',
      'เบต้าแคโรทีน (10%) 10 มก.',
      'ซิงค์ 5.8 มก.',
      'กรดแพนโทเทนิก 3 มก.',
      'วิตามินซี 1.5 มก.',
      'วิตามินบี 6 1 มก.',
      'ไรโบฟลาวิน 0.85 มก.',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
      'ผู้ที่เป็นนิ่วในไตไม่ควรรับประทาน',
      'ผู้มีโรคประจำตัวหรือใช้ยาเป็นประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: '17 ส่วนประกอบในแคปซูลเดียว', text: 'สารสกัดจากพืช ผลไม้ กรดอะมิโน เบต้ากลูแคน และวิตามิน' },
      { title: 'เบต้ากลูแคน M-Gard®', text: 'เบต้ากลูแคนจากยีสต์ ความเข้มข้น 80% แคปซูลละ 50 มก.' },
      { title: 'กระชาย ขิง และผลไม้', text: 'ผงกระชาย สารสกัดขิง อะเซโรลาเชอร์รี เอลเดอร์เบอร์รี หม่อน และบรอกโคลี' },
    ],
    forWhom: ['คนที่อยากเสริมสารอาหารจากพืชผักผลไม้ในแต่ละวัน', 'ทานง่าย วันละครั้ง ครั้งละ 2 แคปซูล'],
    image: '/images/products/beta-x-plus/box.webp',
    packImages: { 4: '/images/products/beta-x-plus/pack-4.webp', 8: '/images/products/beta-x-plus/pack-8.webp', 15: '/images/products/beta-x-plus/pack-15.webp', 24: '/images/products/beta-x-plus/pack-24.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 690, compareAt: 1290 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 1790, compareAt: null },
      { id: '8', label: 'ชุด 8 กล่อง', boxes: 8, price: 3290, compareAt: null },
      { id: '15', label: 'ชุด 15 กล่อง', boxes: 15, price: 5690, compareAt: null },
      { id: '24', label: 'ชุด 24 กล่อง', boxes: 24, price: 8290, compareAt: null },
    ],
    status: 'active', tone: '#0a6c70', url: '/products/beta-x-plus/',
  },
  {
    slug: 'beta-flow',
    name: 'เบต้าโฟลว์ (BETA FLOW)',
    shortName: 'เบต้าโฟลว์',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: '10 แคปซูล × 500 มก.',
    fdaNumber: '',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 500 มก.',
    image: '/images/products/beta-flow/box.webp',
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: null, compareAt: null },
    ],
    status: 'draft', tone: '#0f62a8', url: '/products/beta-flow/',
  },
  {
    slug: 'memora',
    name: 'เม็มโมร่า (MEMORA)',
    shortName: 'เม็มโมร่า',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'ดูแลสมองและความจำ ด้วยสารสกัดเห็ดหัวลิง',
    points: ['บำรุงสมอง ช่วยด้านความจำ', 'ลดอาการเวียนศีรษะ บ้านหมุน', 'คลายเครียด ช่วยการนอนหลับ'],
    fdaNumber: '13-1-01566-5-0069',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 800 มก.',
    dosage: 'วันละ 1 แคปซูล หลังอาหารเช้า',
    description: 'เม็มโมร่าเป็นผลิตภัณฑ์เสริมอาหารเพื่อดูแลสมองและความจำ โดดเด่นด้วยสารสกัดเห็ดหัวลิง ร่วมกับสารสกัดพรมมิ ใบแปะก๊วย โคลีนไบทาร์เทรต และวิตามินบี 6',
    ingredients: [
      'สารสกัดเห็ดหัวลิง',
      'สารสกัดพรมมิ',
      'โคลีนไบทาร์เทรต',
      'สารสกัดใบแปะก๊วย',
      'วิตามินบี 6',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
      'มีเห็ด ผู้ที่แพ้ไม่ควรรับประทาน',
      'ผู้ใช้ยาต้านการแข็งตัวของเลือดหรือเตรียมผ่าตัด ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'เห็ดหัวลิง (Lion\'s Mane)', text: 'สารสกัดจากเห็ดหัวลิง ส่วนประกอบหลักของสูตร' },
      { title: 'พรมมิและใบแปะก๊วย', text: 'สมุนไพรสองชนิดที่คนไทยรู้จักกันดี รวมไว้ในแคปซูลเดียว' },
      { title: 'โคลีนและวิตามินบี 6', text: 'โคลีนไบทาร์เทรตคู่กับวิตามินบี 6 ทานแค่วันละแคปซูล' },
    ],
    forWhom: ['วัยทำงานและนักเรียนนักศึกษาที่ใช้ความคิดทั้งวัน', 'ผู้สูงวัยในบ้านที่อยากดูแลตัวเองผ่านอาหารและกิจวัตร'],
    image: '/images/products/memora/box.webp',
    packImages: { 4: '/images/products/memora/pack-4.webp', 8: '/images/products/memora/pack-8.webp', 15: '/images/products/memora/pack-15.webp', 24: '/images/products/memora/pack-24.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 690, compareAt: 1290 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 1790, compareAt: null },
      { id: '8', label: 'ชุด 8 กล่อง', boxes: 8, price: 3290, compareAt: null },
      { id: '15', label: 'ชุด 15 กล่อง', boxes: 15, price: 5690, compareAt: null },
      { id: '24', label: 'ชุด 24 กล่อง', boxes: 24, price: 8290, compareAt: null },
    ],
    status: 'active', tone: '#a8386b', url: '/products/memora/',
  },
  {
    slug: 'beta-care',
    name: 'เบต้า แคร์ (BETA CARE)',
    shortName: 'เบต้า แคร์',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'ดูแลสุขภาพผิวจากภายใน ด้วยขมิ้นชันและโปรไบโอติก 5 สายพันธุ์',
    points: ['ยับยั้งการอักเสบของร่างกาย', 'ต้านอนุมูลอิสระ', 'ดูแลผิวจากภายใน'],
    fdaNumber: '13-1-01566-5-0066',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 510 มก.',
    dosage: 'วันละ 1 แคปซูล',
    description: 'เบต้า แคร์ผสานสารสกัดขมิ้นชัน พรีไบโอติก (อินูลิน) โปรไบโอติก 5 สายพันธุ์ และวิตามินไว้ในแคปซูลเดียว เพื่อดูแลสมดุลลำไส้ ภูมิคุ้มกัน และสุขภาพผิวจากภายในอย่างต่อเนื่องทุกวัน',
    ingredients: [
      'เลซิทินจากถั่วเหลือง 100 มก.',
      'สารสกัดขมิ้นชัน 50 มก.',
      'อินูลิน (88%) 50 มก.',
      'วิตามินอี 20 มก.',
      'Bifidobacterium bifidum 16.7 มก.',
      'Lactobacillus acidophilus 10 มก.',
      'Bifidobacterium longum 5 มก.',
      'Bifidobacterium lactis 3.4 มก.',
      'Lactobacillus rhamnosus 3.4 มก.',
      'วิตามินดี 3 3 มก.',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
      'ผู้มีภาวะท่อน้ำดีอุดตันไม่ควรรับประทาน',
      'มีถั่วเหลือง ผู้ที่แพ้ไม่ควรรับประทาน',
      'ผู้ใช้ยาต้านการแข็งตัวของเลือดหรือยาประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'Curcumin PHYTOSOME®', text: 'เคอร์คูมินจากขมิ้นชันที่จับกับฟอสโฟลิพิด เทคโนโลยีที่พัฒนามาเพื่อการนำส่งสาร' },
      { title: 'โปรไบโอติก 5 สายพันธุ์', text: 'บิฟิโดแบคทีเรียมและแลคโตบาซิลลัส คู่กับพรีไบโอติกอินูลิน' },
      { title: 'วิตามินดี 3 และอี', text: 'ครบในแคปซูลเดียว ทานวันละ 1 แคปซูล' },
    ],
    forWhom: ['คนที่อยากได้ขมิ้นชัน โปรไบโอติก และวิตามินในเม็ดเดียว', 'คนที่อยากดูแลผิวจากภายในควบคู่กับการทาครีม'],
    image: '/images/products/beta-care/box.webp',
    packImages: { 4: '/images/products/beta-care/pack-4.webp', 8: '/images/products/beta-care/pack-8.webp', 15: '/images/products/beta-care/pack-15.webp', 25: '/images/products/beta-care/pack-25.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 890, compareAt: 1590 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 2490, compareAt: null },
      { id: '8', label: 'ชุด 8 กล่อง', boxes: 8, price: 4590, compareAt: null },
      { id: '15', label: 'ชุด 15 กล่อง', boxes: 15, price: 7890, compareAt: null },
      { id: '25', label: 'ชุด 25 กล่อง', boxes: 25, price: 12990, compareAt: null },
    ],
    status: 'active', tone: '#2a6591', url: '/products/beta-care/',
  },
  {
    slug: 'beta-care-cream',
    name: 'เบต้า แคร์ ครีม (BETA CARE CREAM)',
    shortName: 'เบต้า แคร์ ครีม',
    category: 'ผลิตภัณฑ์บำรุงผิว',
    tagline: 'ครีมทาผิวกาย มียูเรีย กลีเซอรีน และเซราไมด์',
    points: ['เติมความชุ่มชื้นให้ผิว', 'ลดอาการคัน แดง ระคายเคือง', 'ฟื้นฟูเกราะป้องกันผิว'],
    fdaNumber: '10-1-6900018816',
    unit: 'หลอด',
    contents: '80 กรัม',
    description: 'เบต้า แคร์ ครีมมาในหลอดบีบ 80 กรัม ใช้ทาผิวกาย มียูเรีย ไนอาซินาไมด์ กลีเซอรีน น้ำมันมะกอก และเซราไมด์ (เลขที่ใบรับจดแจ้งเครื่องสำอาง)',
    ingredients: [
      'Water',
      'Urea',
      'Niacinamide',
      'Glycerin',
      'Cetyl Alcohol',
      'Olea Europaea Fruit Oil',
      'Stearic Acid',
      'ส่วนประกอบอื่นตามฉลาก',
    ],
    warnings: [
      'ใช้ภายนอกเท่านั้น',
      'ห้ามใช้ในเด็กอายุต่ำกว่า 3 ปี',
      'หลีกเลี่ยงดวงตาและบริเวณที่เป็นแผลเปิด',
      'หากมีอาการระคายเคือง ให้หยุดใช้และปรึกษาแพทย์',
    ],
    highlights: [
      { title: 'Liquid Crystal Technology', text: 'เทคโนโลยีเนื้อครีมที่ช่วยกักเก็บความชุ่มชื้นให้ผิว' },
      { title: 'Organic Aloe Vera 200X', text: 'ว่านหางจระเข้ออร์แกนิกเข้มข้น ร่วมกับเบต้ากลูแคน' },
      { title: 'เซราไมด์และยูเรีย', text: 'เซราไมด์คอมเพล็กซ์ ยูเรีย ไนอาซินาไมด์ และกลีเซอรีน' },
    ],
    forWhom: ['ผิวกายแห้ง ตึง หรือลอกเป็นขุย', 'คนที่อยากทาบำรุงผิวหลังอาบน้ำทุกวัน'],
    howTo: ['อาบน้ำแล้วซับผิวให้หมาด', 'บีบครีมทาบริเวณผิวกาย เช่น แขนและขา', 'ทาซ้ำได้วันละ 2–3 ครั้ง หรือเมื่อรู้สึกผิวแห้ง'],
    image: '/images/products/beta-care-cream/box.webp',
    packImages: { 2: '/images/products/beta-care-cream/pack-2.webp', 4: '/images/products/beta-care-cream/pack-4.webp', 8: '/images/products/beta-care-cream/pack-8.webp', 15: '/images/products/beta-care-cream/pack-15.webp', 24: '/images/products/beta-care-cream/pack-24.webp' },
    packs: [
      { id: '1', label: '1 หลอด', boxes: 1, price: 690, compareAt: 1290 },
      { id: '2', label: 'ชุด 2 หลอด', boxes: 2, price: 1090, compareAt: null },
      { id: '4', label: 'ชุด 4 หลอด', boxes: 4, price: 1790, compareAt: null },
      { id: '8', label: 'ชุด 8 หลอด', boxes: 8, price: 3290, compareAt: null },
      { id: '15', label: 'ชุด 15 หลอด', boxes: 15, price: 5690, compareAt: null },
      { id: '24', label: 'ชุด 24 หลอด', boxes: 24, price: 8290, compareAt: null },
    ],
    status: 'active', tone: '#1c6f84', url: '/products/beta-care-cream/',
  },
  {
    slug: 'beta-life-balance',
    name: 'เบต้า ไลฟ์ บาลานซ์ (BETA LIFE BALANCE)',
    shortName: 'เบต้า ไลฟ์ บาลานซ์',
    category: 'เครื่องดื่มชนิดผง',
    tagline: 'ผงชงดื่ม โปรตีนไข่ขาว เห็ดหลินจือแดง และใยอาหารอินูลิน',
    points: ['ช่วยบำรุงร่างกาย', 'เสริมโภชนาการผู้มีข้อจำกัดด้านไต'],
    fdaNumber: '13-1-01566-5-0068',
    unit: 'กล่อง',
    contents: '10 ซอง × 76 กรัม',
    dosage: 'วันละ 1–2 ซอง ชงกับน้ำประมาณ 124 มล.',
    description: 'เบต้า ไลฟ์ บาลานซ์เป็นผงชงดื่ม มีโปรตีนไข่ขาว สารสกัดเห็ดหลินจือแดง ใยอาหารอินูลิน น้ำมัน MCT และวิตามินแร่ธาตุ 27 ชนิด กล่องละ 10 ซอง ซองละ 76 กรัม',
    ingredients: [
      'โปรตีนไข่ขาว',
      'มอลโตเดกซ์ตริน',
      'ไอโซมอลทูโลส',
      'น้ำมัน MCT',
      'อินูลิน',
      'สารสกัดเห็ดหลินจือแดง',
      'แอลฟาคีโตแอนะล็อก',
      'วิตามินและแร่ธาตุ 27 ชนิด',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'มีไข่ขาวและเห็ด ผู้ที่แพ้ไม่ควรรับประทาน',
      'ผู้มีโรคประจำตัวหรือใช้ยาเป็นประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'โปรตีนไข่ขาวและน้ำมัน MCT', text: 'ให้พลังงานและโปรตีนในซองเดียว ซองละ 76 กรัม' },
      { title: 'เห็ดหลินจือแดง', text: 'ร่วมกับแอลฟา-คีโตแอนะล็อก และใยอาหารอินูลิน' },
      { title: 'วิตามินและแร่ธาตุ 27 ชนิด', text: 'ครบในหนึ่งแก้ว ชงง่ายใน 2–3 นาที' },
    ],
    forWhom: ['วันที่กินมื้อหลักได้น้อย อยากเสริมพลังงานและโปรตีน', 'ผู้สูงวัยหรือคนในบ้านที่ชอบแบบชงดื่มมากกว่าแคปซูล'],
    howTo: ['ฉีกผง 1 ซองใส่แก้ว', 'เติมน้ำประมาณ 124 มล.', 'คนให้เข้ากัน 2–3 นาที แล้วดื่มทันที', 'ดื่มวันละ 1–2 ครั้ง ระหว่างมื้อหรือหลังมื้อที่กินได้น้อย'],
    image: '/images/products/beta-life-balance/box.webp',
    packImages: { 2: '/images/products/beta-life-balance/pack-2.webp', 3: '/images/products/beta-life-balance/pack-3.webp', 6: '/images/products/beta-life-balance/pack-6.webp', 9: '/images/products/beta-life-balance/pack-9.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 1490, compareAt: null },
      { id: '2', label: 'ชุด 2 กล่อง', boxes: 2, price: 2490, compareAt: null },
      { id: '3', label: 'ชุด 3 กล่อง', boxes: 3, price: 3490, compareAt: null },
      { id: '6', label: 'ชุด 6 กล่อง', boxes: 6, price: 6490, compareAt: null },
      { id: '9', label: 'ชุด 9 กล่อง', boxes: 9, price: 8990, compareAt: null },
    ],
    status: 'active', tone: '#74402a', url: '/products/beta-life-balance/',
  },
  {
    slug: 'abbie',
    name: 'แอ๊บบี้ (ABBIE)',
    shortName: 'แอ๊บบี้',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: '10 แคปซูล',
    fdaNumber: '',
    unit: 'กล่อง',
    contents: '10 แคปซูล',
    image: '/images/products/abbie/box.webp',
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: null, compareAt: null },
    ],
    status: 'draft', tone: '#8a5a00', url: '/products/abbie/',
  },
  {
    slug: 'lab-farm',
    name: 'แล็บ ฟาร์ม (LAB FARM)',
    shortName: 'แล็บ ฟาร์ม',
    category: 'ผลิตภัณฑ์เสริมอาหาร',
    tagline: 'เบต้ากลูแคนจากยีสต์ ร่วมกับสารสกัดซีบัคธอร์น',
    points: ['ช่วยกระตุ้นภูมิคุ้มกัน', 'เพิ่มเม็ดเลือดขาวชนิด NK Cell'],
    fdaNumber: '73-1-02663-5-0191',
    unit: 'กล่อง',
    contents: '10 แคปซูล × 650 มก.',
    dosage: 'วันละ 1 แคปซูล หลังอาหารเช้า',
    description: 'แล็บ ฟาร์มคัดสรรเบต้ากลูแคนจากยีสต์และสารสำคัญจากธรรมชาติ ทั้งแกมมาออริซานอลจากน้ำมันรำข้าว สารสกัดซีบัคธอร์น และเควอซิทิน เพื่อสนับสนุนกลไกการปกป้องตามธรรมชาติของร่างกาย',
    ingredients: [
      'เบต้ากลูแคนจากยีสต์ (80%) 200 มก.',
      'สารสกัดซีบัคธอร์น 50 มก.',
      'แกมมาออริซานอล',
      'เควอซิทิน',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
      'ผู้ใช้ยาต้านการแข็งตัวของเลือดหรือยาประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'Immuneo Plus™', text: 'เบต้า 1,3/1,6 กลูแคน (M-Gard®) 200 มก. คู่กับสารสกัดซีบัคธอร์น 50 มก.' },
      { title: 'แกมมาโอรีซานอลและโสมเกาหลี', text: 'ร่วมกับมะตูม ขิง พริกไทยดำ และใบแปะก๊วย' },
      { title: 'มาคิเบอร์รีและเควอซิทิน', text: 'พร้อมวิตามินดี 3 วิตามินบีรวม ไบโอติน และกรดโฟลิก' },
    ],
    credentials: [
      'ได้เหรียญทอง (Gold Medal) งาน EUROINVENT 2024 ประเทศโรมาเนีย',
    ],
    forWhom: ['คนที่อยากได้เบต้ากลูแคนและสารสกัดจากธรรมชาติในเม็ดเดียว', 'ทานง่าย วันละ 1 แคปซูลหลังอาหารเช้า'],
    image: '/images/products/lab-farm/box.webp',
    packImages: { 4: '/images/products/lab-farm/pack-4.webp', 8: '/images/products/lab-farm/pack-8.webp', 15: '/images/products/lab-farm/pack-15.webp', 25: '/images/products/lab-farm/pack-25.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 890, compareAt: 990 },
      { id: '4', label: 'ชุด 4 กล่อง', boxes: 4, price: 2490, compareAt: null },
      { id: '8', label: 'ชุด 8 กล่อง', boxes: 8, price: 4590, compareAt: null },
      { id: '15', label: 'ชุด 15 กล่อง', boxes: 15, price: 7890, compareAt: null },
      { id: '25', label: 'ชุด 25 กล่อง', boxes: 25, price: 12990, compareAt: null },
    ],
    status: 'active', tone: '#2f6350', url: '/products/lab-farm/',
  },
  {
    slug: 'lab-balance',
    name: 'แล็บ บาลานซ์ (LAB BALANCE)',
    shortName: 'แล็บ บาลานซ์',
    category: 'เครื่องดื่มชนิดผง',
    tagline: 'ผงชงดื่ม โปรตีนไข่ขาว น้ำมันปลา และใยอาหาร',
    points: ['เสริมพลังงานและโปรตีน', 'เสริมวิตามินและแร่ธาตุ', 'ลดความเสี่ยงภาวะขาดสารอาหาร'],
    fdaNumber: '13-1-01566-6-0016',
    unit: 'กล่อง',
    contents: '10 ซอง × 60 กรัม',
    dosage: 'วันละ 1–2 ซอง ชงกับน้ำประมาณ 250 มล.',
    description: 'แล็บ บาลานซ์เป็นผงชงดื่ม มีโปรตีนไข่ขาว น้ำมันปลา สารสกัดเห็ดกระด้าง น้ำมันรำข้าว น้ำมัน MCT ใยอาหาร 2 ชนิด กรดอะมิโน และวิตามินแร่ธาตุ 27 ชนิด กล่องละ 10 ซอง ซองละ 60 กรัม',
    ingredients: [
      'โปรตีนไข่ขาว',
      'น้ำมันปลา',
      'สารสกัดเห็ดกระด้าง',
      'น้ำมันรำข้าว',
      'น้ำมัน MCT',
      'ใยอาหาร (โพลีเดกซ์โทรสและอินูลิน)',
      'แอล-อาร์จินีน แอล-กลูตามีน แอล-คาร์นิทีน',
      'วิตามินและแร่ธาตุ 27 ชนิด',
    ],
    warnings: [
      'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
      'ไม่มีผลในการป้องกันหรือรักษาโรค',
      'มีไข่ ปลา และเห็ด ผู้ที่แพ้ไม่ควรรับประทาน',
      'ผู้มีโรคประจำตัวหรือใช้ยาเป็นประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    ],
    highlights: [
      { title: 'เห็ดกระด้างจากงานวิจัย วว.', text: 'สารสกัดเห็ดกระด้าง พัฒนาร่วมกับสถาบันวิจัยวิทยาศาสตร์และเทคโนโลยีแห่งประเทศไทย' },
      { title: 'โปรตีนไข่ขาวและน้ำมันดี 3 ชนิด', text: 'น้ำมันปลา น้ำมันรำข้าว และน้ำมัน MCT ในซองเดียว' },
      { title: 'กรดอะมิโนและวิตามินแร่ธาตุ 27 ชนิด', text: 'แอล-อาร์จินีน แอล-กลูตามีน แอล-คาร์นิทีน พร้อมแร่ธาตุแบบคีเลต' },
    ],
    forWhom: ['วันที่กินมื้อหลักได้น้อย อยากเสริมพลังงานและโปรตีน', 'คนที่ชอบแบบชงดื่ม ซองละ 60 กรัม'],
    howTo: ['ฉีกผง 1 ซองใส่แก้ว', 'เติมน้ำประมาณ 250 มล.', 'คนให้เข้ากัน 2–3 นาที แล้วดื่มทันที', 'ดื่มวันละ 1–2 ครั้ง ระหว่างมื้อหรือหลังมื้อที่กินได้น้อย'],
    image: '/images/products/lab-balance/box.webp',
    packImages: { 2: '/images/products/lab-balance/pack-2.webp', 3: '/images/products/lab-balance/pack-3.webp', 6: '/images/products/lab-balance/pack-6.webp', 9: '/images/products/lab-balance/pack-9.webp' },
    packs: [
      { id: '1', label: '1 กล่อง', boxes: 1, price: 1490, compareAt: null },
      { id: '2', label: 'ชุด 2 กล่อง', boxes: 2, price: 2490, compareAt: null },
      { id: '3', label: 'ชุด 3 กล่อง', boxes: 3, price: 3490, compareAt: null },
      { id: '6', label: 'ชุด 6 กล่อง', boxes: 6, price: 6490, compareAt: null },
      { id: '9', label: 'ชุด 9 กล่อง', boxes: 9, price: 8990, compareAt: null },
    ],
    status: 'active', tone: '#1f5449', url: '/products/lab-balance/',
  },
  // ตัวอย่างการเพิ่มสินค้า (ลบ // หน้าแต่ละบรรทัดแล้วแก้ข้อมูล):
  // {
  //   slug: 'product-b', name: 'ชื่อสินค้าเต็ม', shortName: 'ชื่อสั้น', category: 'ผลิตภัณฑ์เสริมอาหาร',
  //   tagline: 'ข้อความสั้น 1 บรรทัด', fdaNumber: 'xx-x-xxxxx-x-xxxx', unit: 'กล่อง', contents: '30 แคปซูล',
  //   dosage: 'วันละ 1 แคปซูล', description: '...', ingredients: ['...'], warnings: ['...'],
  //   image: '/images/products/product-b/front.webp', gallery: ['/images/products/product-b/back.webp'],
  //   packs: [{ id: '1', label: '1 กล่อง', boxes: 1, price: 590, compareAt: 790 }, { id: '3', label: 'ชุด 3 กล่อง', boxes: 3, price: 1590, compareAt: null }],
  //   status: 'draft', badge: 'ใหม่', url: '/products/product-b/',
  // },
];

export const activeProducts = products.filter((p) => p.status === 'active' && p.packs.some((k) => k.price != null));
export const findProduct = (slug: string) => products.find((p) => p.slug === slug);
// เมนู "เลือกสินค้า": พาไปหน้ารวมสินค้าเสมอ แล้วเลือกสินค้าเข้าหน้าของแต่ละตัว
export const shopHref = '/products/';

// ราคาเริ่มต้น / ส่วนลดสูงสุด (ใช้บนการ์ดหน้ารวม)
export function priceSummary(p: ShopProduct) {
  const priced = p.packs.filter((k) => k.price != null) as (Pack & { price: number })[];
  const one = priced.find((k) => k.boxes === 1);
  const from = Math.min(...priced.map((k) => k.price));
  const perUnitMin = Math.min(...priced.map((k) => k.price / k.boxes));
  const compare = one?.compareAt ?? null;
  const maxOff = one ? Math.round((1 - perUnitMin / (compare ?? one.price)) * 100) : 0;
  return { from, compare: priced.length && one && from === one.price && compare != null && compare > from ? compare : null, count: priced.length, maxOff };
}
