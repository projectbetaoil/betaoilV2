// ข้อมูลกลางของแบรนด์: แก้ที่นี่ที่เดียว แล้วทุกหน้า + schema จะตรงกัน
// ค่าที่ขึ้นต้นด้วย "รอ" หรือ TODO = ยังไม่ได้ยืนยัน ต้องได้จากทีมก่อนเปิดเว็บจริง

// โดเมนหลักของเว็บ ใช้ทำ canonical, sitemap, og:image, hreflang และ schema ทุกหน้า
// ลำดับที่ใช้: 1) PUBLIC_SITE_URL ถ้าตั้งไว้ (ใส่เมื่อมีโดเมนของตัวเอง เช่น https://www.example.com)
//              2) โดเมน production ที่ Vercel แจ้งตอน build (VERCEL_PROJECT_PRODUCTION_URL: ถ้าผูกโดเมนเองใน Vercel จะได้โดเมนนั้นอัตโนมัติ)
//              3) ที่อยู่ Vercel ปัจจุบัน
// เดิมเขียนตายตัวเป็น www.betaoil.com ซึ่งยังไม่ได้ผูกกับโปรเจกต์ ทำให้ทุกหน้าบอก Google ว่าตัวจริงอยู่ที่อื่น
// ค่า env อ่านได้เฉพาะตอน build (ฝั่งเบราว์เซอร์ไม่มี process จึงใช้ค่าสุดท้าย แต่ไม่มีสคริปต์ฝั่งเบราว์เซอร์ใช้ SITE_URL)
const env = typeof process !== 'undefined' && process.env ? process.env : {} as Record<string, string | undefined>;
const vercelProd = env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '';
export const SITE_URL = (env.PUBLIC_SITE_URL || vercelProd || 'https://projectbetaoil-com.vercel.app').replace(/\/+$/, '');

export const brand = {
  name: 'BetaOil',
  nameTh: 'เบต้าออยล์',
  tagline: 'ซอฟต์เจลน้ำมันพืช 3 ชนิด กับสารสกัดจากข้าว',
  // เว็บนี้เป็นเว็บตัวแทนจำหน่าย ไม่ใช่เว็บเจ้าของแบรนด์: ข้อมูลสินค้า (ส่วนผสม เลข อย.) เป็นของสินค้าจริง ส่วน store คือร้านเรา
  logo: '/brand/logo.svg',
  // TODO: ข้อมูลบริษัทผู้จำหน่าย (เรา) (ชื่อจดทะเบียน เลขนิติบุคคล ที่อยู่ เบอร์)
  company: {
    legalName: 'บริษัท รีไลฟ์ โซลูชั่นส์ จำกัด',
    taxId: 'รอข้อมูล',
    address: 'รอข้อมูล: ที่อยู่บริษัท',
    phone: 'รอข้อมูล',
    email: 'รอข้อมูล',
  },
  // LINE ของร้าน: name = ชื่อที่ลูกค้าเห็น (ร้านกำลังซื้อไอดีนี้ 28 ธ.ค. 2569 ก่อนซื้อเสร็จค้นใน LINE ยังไม่เจอ) · id = ไอดีเดิมที่ใช้ได้อยู่ ใช้ในลิงก์พร้อมข้อความ · url = ลิงก์ของร้าน · ปุ่มทุกปุ่มใช้ id/url ไม่ใช้ name
  line: { name: '@betaoil.com', id: '@083jives', url: 'https://lin.ee/n5xzbK8' },
  sameAs: [] as string[], // TODO: Facebook, LINE OA
};

// ร้านของเรา (ผู้ขาย) ใช้เป็น Organization ใน schema และเป็น seller ของ Offer
export const store = {
  name: 'Relife Solution',
  role: 'ตัวแทนจำหน่ายผลิตภัณฑ์ BetaOil',
  legalName: 'บริษัท รีไลฟ์ โซลูชั่นส์ จำกัด',
  dealerId: 'VIP0083',
  // เลขทะเบียนนิติบุคคลตามทะเบียนตัวแทนของโฮปฟูล (hopeful.co.th/verify-agent/VIP0083 ตรวจ 23 ธ.ค. 2569)
  registrationNo: '0105563170054',
  logo: '/images/d/relife-logo.webp',
  // ลิงก์ตรวจรหัสตัวแทนบนเว็บผู้จัดจำหน่าย (ปุ่ม "ตรวจรหัสกับโฮปฟูล" ในดีไซน์) TODO: ขอลิงก์จริง
  dealerCheckUrl: null as string | null,
  // คลิปยืนยันตัวแทน ช่อง HOPEFUL RELIFE (การ์ดคลิปข้างบัตรตัวแทนบนหน้าแรก) ใช้ลิงก์แบบ https://youtu.be/<รหัส> · เปลี่ยนคลิปต้องเปลี่ยนภาพปก public/images/d/dealer-clip ด้วย
  dealerVideoUrl: 'https://youtu.be/IIztghqkgW4',
  // ทะเบียนตัวแทนของโฮปฟูล (เจ้าของแบรนด์): ช่องเช็กบนหน้าแรกมีปุ่มเปิดหน้าทะเบียนตามรหัส/ลิงก์ที่ลูกค้าพิมพ์
  // (โฮปฟูลไม่มี API สาธารณะ จึงยังดึงผลมาแสดงในเว็บเราไม่ได้ ถ้าได้ API ค่อยเปลี่ยนเป็นดึงสด)
  hopeful: { agentUrl: 'https://hopeful.co.th/verify-agent/', pageUrl: 'https://hopeful.co.th/verify-page?q=' },
  // ช่องทางทางการของร้านเรา ใช้ตรวจ "ลิงก์เพจที่กำลังคุยอยู่" ในช่องเช็กตัวแทน (match = ลิงก์/ไอดีที่นับว่าตรง ไม่สนตัวพิมพ์ https:// www.)
  // TODO: ใส่ Facebook ของร้านเมื่อได้ลิงก์จริง
  channels: [
    { kind: 'website', label: 'เว็บไซต์', name: new URL(SITE_URL).host, url: SITE_URL, match: [new URL(SITE_URL).host] },
    { kind: 'line', label: 'LINE OA', name: brand.line.name, url: brand.line.url, match: [brand.line.name, brand.line.id, brand.line.url, `line.me/R/ti/p/${brand.line.id}`] },
  ] as { kind: string; label: string; name: string; url: string; match: string[] }[],
  // แพลตฟอร์มที่ BetaOil ไม่มีจำหน่าย (เจ้าของร้านยืนยัน 27 ธ.ค. 2569) ใช้ในการ์ด "ซื้อของแท้" คำถามที่พบบ่อย แชต และ llms.txt
  // ต่อท้ายด้วย "หากพบ คือของปลอม 100%" (เจ้าของร้านสั่ง 27 ธ.ค. 2569) · ถ้าวันหนึ่งเปิดร้านบนแพลตฟอร์มไหน ให้ลบชื่อออกจากที่นี่
  notSoldOn: ['Lazada', 'Shopee', 'TikTok'],
  // ชื่อผู้ถือบัตร/หนังสือแต่งตั้ง: ในดีไซน์ชื่อไม่ตรงกับรูปบัตรเดิม รอยืนยัน
  appointment: { year: '2569', period: '1 มกราคม – 31 ธันวาคม 2569', holder: null as string | null, letterNo: null as string | null, letterImg: 'dealer-letter-2569' }, // letterImg: รูปจาก npm run dealer-letter (ได้หนังสือปีใหม่ ดูวิธีใน scripts/dealer-letter.mjs)
  // ประกาศจากผู้จัดจำหน่ายว่าเราเป็นตัวแทนที่ถูกต้อง (มีรูปบุคคลและเบอร์โทร: รอเจ้าของอนุมัติก่อนขึ้นรูป)
  dealerProof: 'มีประกาศยืนยันจากผู้จัดจำหน่ายว่า บริษัท รีไลฟ์ โซลูชั่นส์ จำกัด เป็นตัวแทนจำหน่ายที่ถูกต้อง',
};

// รางวัล: ตรวจจากใบรางวัลต้นฉบับใน Google Drive (18 ธ.ค. 2569) รายละเอียดเต็ม + รูปเหรียญ: src/data/awards.ts
// ห้ามเขียนว่ารางวัลนี้ทำให้สินค้าลดความดัน/ลดไขมัน: บอกแค่ชื่อรางวัลและเวที
export const awards = [
  { name: 'เหรียญทอง', event: 'All American DAVINCI International Innovation and Invention Expo (สหรัฐอเมริกา)', detail: 'รางวัลด้านนวัตกรรม สำหรับผลงานวิจัยของ วว. และโฮปฟูล', year: '2023' as string | null },
  { name: 'เหรียญเงิน', event: 'Geneva International Exhibition of Inventions (สวิตเซอร์แลนด์)', detail: 'รางวัลด้านนวัตกรรม สำหรับงานวิจัยเปปไทด์จากรำข้าว ซึ่งเป็นวัตถุดิบในสูตร', year: '2023' as string | null },
  { name: 'รางวัลพิเศษ', event: 'Association of Polish Inventors and Rationalizers (มอบในงานที่เจนีวา)', detail: 'รางวัลพิเศษด้านนวัตกรรม', year: '2023' as string | null },
  { name: 'เหรียญเงิน', event: 'Silicon Valley International Invention Festival (สหรัฐอเมริกา)', detail: 'รางวัลด้านนวัตกรรม มอบให้บริษัท โฮปฟูล จำกัด', year: '2025' as string | null },
];

// ผลตรวจจากห้องแล็บรัฐ (รายงานฉบับเต็มห้ามทำสำเนาโดยไม่ได้รับอนุญาต จึงสรุปเป็นข้อความ ไม่ขึ้นรูปสแกน)
export const labReport = {
  lab: 'สำนักคุณภาพและความปลอดภัยอาหาร กรมวิทยาศาสตร์การแพทย์',
  accreditation: 'ห้องแล็บได้มาตรฐาน ISO/IEC 17025:2017',
  reportNo: 'R68050700196',
  lot: 'BT0039-02',
  issued: '7 พฤษภาคม 2568',
  results: [
    { item: 'ตะกั่ว', plain: 'โลหะหนัก', result: 'ไม่พบ' },
    { item: 'แคดเมียม', plain: 'โลหะหนัก', result: 'ไม่พบ' },
    { item: 'สารหนู (ทั้งหมด)', plain: 'โลหะหนัก', result: 'ไม่พบ' },
    { item: 'ปรอท (ทั้งหมด)', plain: 'โลหะหนัก', result: 'น้อยกว่า 0.009 มก./กก. (ต่ำกว่าค่าที่เครื่องวัดได้)' },
    { item: 'อี. โคไล (E. coli)', plain: 'เชื้อแบคทีเรีย', result: 'น้อยกว่า 3 MPN/กรัม' },
    { item: 'ซาลโมเนลลา (Salmonella)', plain: 'เชื้อแบคทีเรีย', result: 'ไม่พบ' },
    { item: 'สแตฟิโลค็อกคัส ออเรียส (S. aureus)', plain: 'เชื้อแบคทีเรีย', result: 'ไม่พบ' },
    { item: 'คลอสตริเดียม (Clostridium)', plain: 'เชื้อแบคทีเรีย', result: 'ไม่พบ' },
  ],
};

// ลิงก์ตรวจเลข อย. ด้วยตัวเอง (ปุ่ม "เช็คผ่านเว็บไซต์ด้วยตัวเอง") TODO: ยืนยันลิงก์หน้าค้นหาของ อย.
export const fdaCheckUrl = null as string | null;

// ผลค้นเลข อย. จากหน้าตรวจเลขผลิตภัณฑ์ของ อย. (oryor.com/check-product-serial) คัดลอกตามที่ระบบ อย. แสดง
// รูปหน้าจอผลค้น: public/images/design/fda/oryor-result.* (ไม่รวมแถวที่อยู่/เบอร์โทรผู้ผลิต)
// ตรวจซ้ำเป็นระยะ แล้วแก้ checkedAt + ถ่ายรูปใหม่ ถ้าสถานะเปลี่ยนต้องแก้ทันที
export const fdaRecord = {
  number: '13-1-01566-5-0001',
  status: 'สถานะผลิตภัณฑ์ (คงอยู่) · สถานะสถานที่ (คงอยู่)',
  statusShort: 'คงอยู่',
  type: 'อาหาร (สบ.5/สบ.7)',
  nameTh: 'ผลิตภัณฑ์เสริมอาหาร เบต้า ออยล์',
  nameEn: 'Beta Oil Dietary Supplement Product',
  licensee: 'บริษัท โอดี อินโนวาคอสเม็กซ์ จำกัด',
  checkedAt: '16 ธันวาคม 2569',
  source: 'oryor.com (สำนักงานคณะกรรมการอาหารและยา)',
};

export const product = {
  slug: 'beta-oil',
  name: 'BetaOil ผลิตภัณฑ์เสริมอาหาร เบต้าออยล์',
  shortName: 'BetaOil',
  fdaNumber: '13-1-01566-5-0001',
  adLicense: 'รอข้อมูล: เลขที่ใบอนุญาตโฆษณา (ฆอ.)',
  packSize: '10 แคปซูล x 800 มก. (น้ำหนักสุทธิ 8 กรัม)',
  dosage: 'รับประทานวันละ 1 แคปซูล ดื่มน้ำตามมากๆ',
  storage: 'เก็บในที่แห้ง หลีกเลี่ยงแสงแดดและความชื้น อายุการเก็บ 2 ปีนับจากวันผลิต ที่อุณหภูมิ 25 องศาเซลเซียส',
  // ข้อความย่อของ dosage / storage / warnings ข้อสุดท้าย ใช้ในส่วน "ควรรู้ก่อนรับประทาน" หน้าแรก (ความหมายต้องครบเท่าข้อความเต็ม แก้แล้วแก้คู่กัน)
  // คำเตือนตามประกาศ อย. 3 ข้อแรกใน warnings ไม่มีฉบับย่อ ต้องแสดงเต็มคำ
  brief: {
    day: 'วันละ', count: '1', unit: 'เม็ด',
    water: 'ดื่มน้ำตามมากๆ',
    shelf: '2 ปี', shelfNote: ['เก็บได้', 'นับจากวันผลิต'],
    temp: '25°C', tempNote: 'อุณหภูมิที่เก็บ',
    dry: ['เก็บในที่แห้ง', 'เลี่ยงแดดและความชื้น'],
    advice: 'มีโรคประจำตัวหรือใช้ยาประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน',
    adviceNote: 'คำแนะนำของร้าน ไม่ได้อยู่บนฉลาก',
  },
  gtin13: '8859504697351',
  origin: 'ผลิตในประเทศไทย',
  manufacturer: { name: 'บริษัท โอดี อินโนวาคอสเม็กซ์ จำกัด', en: 'OD INNOVACOSMEX CO., LTD.', address: '11/7 หมู่ที่ 5 ตำบลบึงชำอ้อ อำเภอหนองเสือ จังหวัดปทุมธานี 12170' },
  certifications: [
    { name: 'ฮาลาล', detail: 'กอท.ฮล. 10 5880 001 05 67' },
    { name: 'ISO 9001:2015', detail: 'โรงงานผู้ผลิต' },
    { name: 'HACCP', detail: 'โรงงานผู้ผลิต' },
    { name: 'GHP', detail: 'โรงงานผู้ผลิต' },
  ],
  // ตัวเลือกแพ็ก ใช้ทั้งหน้า ตะกร้า และ Offer schema
  // ⚠ ราคาที่ใช้คิดเงินจริงอยู่ในฐานข้อมูล (Supabase > product_packages) ถ้าแก้ราคา ต้องแก้ทั้ง 2 ที่ให้ตรงกัน
  //   ตรวจได้ด้วย npm run check:prices (CI ตรวจให้ทุก PR ถ้าไม่ตรง PR จะไม่ผ่าน)
  //   (ถ้าไม่ตรง หน้าชำระเงินจะใช้ราคาจากฐานข้อมูลและแจ้งลูกค้า)
  // ราคาปกติตามฉลาก 1,290 (compareAt) จากไฟล์ดีไซน์
  // badge = ป้ายบนปุ่มชุด เช่น 'ยอดนิยม' (ใส่เมื่อมีข้อมูลยอดขายจริงรองรับ) null = ระบบใส่ "คุ้มที่สุด" ให้ชุดที่ราคาต่อกล่องต่ำสุดเอง
  // 'ขายดีสุด' ที่ชุด 4 กล่อง: ร้านยืนยันว่าเป็นชุดที่ขายดีที่สุด (ธ.ค. 2569) แสดงทั้งหน้าสินค้าและหน้าแรก · ภาษาอังกฤษแปลใน src/i18n/data.ts
  // sold = ยอดขายจริงของชุดนั้น (ในดีไซน์เป็นตัวอย่าง 7,818 ทุกชุด จึงยังไม่แสดง)
  packs: [
    { id: '1', label: 'ชุดทดลอง 1 กล่อง', boxes: 1, price: 690 as number | null, compareAt: 1290 as number | null, sold: null as number | null, image: null as string | null, badge: null as string | null },
    { id: '4', label: 'ชุดทดลอง 4 กล่อง', boxes: 4, price: 1790 as number | null, compareAt: null as number | null, sold: null as number | null, image: 'pack4' as string | null, badge: 'ขายดีสุด' as string | null },
    { id: '8', label: 'ชุดทดลอง 8 กล่อง', boxes: 8, price: 3290 as number | null, compareAt: null as number | null, sold: null as number | null, image: 'pack8' as string | null, badge: null as string | null },
    { id: '15', label: 'ชุดทดลอง 15 กล่อง', boxes: 15, price: 5690 as number | null, compareAt: null as number | null, sold: null as number | null, image: 'pack15' as string | null, badge: null as string | null },
    { id: '24', label: 'ชุดทดลอง 24 กล่อง', boxes: 24, price: 8290 as number | null, compareAt: null as number | null, sold: null as number | null, image: 'pack24' as string | null, badge: null as string | null },
  ],
  // ข้อความบังคับตามประกาศ อย. สำหรับผลิตภัณฑ์เสริมอาหาร
  warnings: [
    'ควรกินอาหารหลากหลาย ครบ 5 หมู่ ในสัดส่วนที่เหมาะสมเป็นประจำ',
    'ไม่มีผลในการป้องกันหรือรักษาโรค',
    'คำเตือน: เด็กและสตรีมีครรภ์ไม่ควรรับประทาน',
    'ผู้มีโรคประจำตัวหรือใช้ยาเป็นประจำ ควรปรึกษาแพทย์หรือเภสัชกรก่อนรับประทาน (คำแนะนำเพิ่มเติมของร้าน ไม่ได้อยู่บนฉลาก)',
  ],
};

export const nav = [
  { href: '/products/beta-oil/', label: 'เลือกสินค้า' },
  { href: '/body/3d/', label: 'สำรวจร่างกาย 3D' }, // ขอ 23 ธ.ค. 2569: ลูกค้าเลื่อนไม่ถึงส่วนร่างกายบนหน้าแรก (ไม่มีหน้าภาษาอังกฤษ จึงไม่ได้ใส่ในเมนู EN)
  { href: '/articles/', label: 'บทความ' },
  { href: '/reviews/', label: 'เสียงจากลูกค้า' },
  { href: '/certifications/', label: 'รางวัลและงานวิจัย' },
  { href: '/faq/', label: 'ช่วยเหลือ' },
  { href: '/about/', label: 'เกี่ยวกับเรา' },
];

// ท้ายเว็บ: ลิงก์แบ่งเป็นกลุ่มมีหัวข้อ (มือถือพับเป็นหัวข้อแตะเปิด คอมกางเป็นคอลัมน์)
export const footerGroups = [
  { title: 'ช่วยเหลือ', links: [
    { href: '/orders/', label: 'ติดตามคำสั่งซื้อ' },
    { href: '/faq/', label: 'คำถามที่พบบ่อย' },
    { href: '/shipping/', label: 'การจัดส่ง' },
    { href: '/returns/', label: 'การคืนสินค้า' },
    { href: '/contact/', label: 'ติดต่อเรา' },
  ] },
  { title: 'เกี่ยวกับร้าน', links: [
    { href: '/about/', label: 'ตรวจสอบตัวแทน' },
    { href: '/certifications/', label: 'รางวัล งานวิจัย และมาตรฐาน' },
    { href: '/ingredients/', label: 'ส่วนผสม' },
    { href: '/editorial-policy/', label: 'นโยบายบรรณาธิการ' },
    { href: '/privacy/', label: 'ความเป็นส่วนตัว (PDPA)' },
  ] },
];

// แชตบอตของทีม (ใส่ค่าเมื่อได้โค้ดฝังจากทีมแชตบอต)
// load: 'click' = โหลดเมื่อกดปุ่ม (เร็วที่สุด) | 'interaction' = โหลดหลังผู้ใช้เริ่มเลื่อน/แตะ และเครื่องว่าง
// ⚠ ความปลอดภัย: ต้องเพิ่มโดเมนของสคริปต์แชตใน security.csp ของ astro.config.mjs (script-src/connect-src/frame-src) ไม่งั้นเบราว์เซอร์จะบล็อก
// ⚠ บอตต้องไม่ตอบว่าสินค้ารักษา/ป้องกันโรค (กฎโฆษณา อย.) ให้ทีมแชตบอตตั้งกติกานี้ไว้
// จุดเข้าแชตบนเว็บ (ทุกจุดเรียก openChat ใน src/lib/chat.ts ตัวเดียวกัน):
//   1) ปุ่มลอยมุมขวาล่าง (ChatSlot) ไอคอน + ชื่อ ตอนเลื่อนลงอ่านหลบออกจากจอ หยุดเลื่อนแล้วกลับมา
//   2) การ์ดทักทายเด้งครั้งเดียวต่อการเข้าเว็บ (หลัง greetAfter วินาที หรือเลื่อนลงไป 1 ใน 3 ของหน้า) มีปุ่มคำถามสำเร็จรูป chips
//      หุบเองหลัง 6 วินาที หรือทันทีที่ลูกค้าเลื่อนอ่านต่อ เหลือจุดแดงบนปุ่ม · กดปิดแล้วไม่เด้งอีก 3 วัน
//   3) ปุ่มซ้ายของแถบซื้อล่างจอ: มีบอตแล้ว = "ถามผู้ช่วย" (แทนปุ่มทัก LINE) · ตอนแถบซื้อโผล่ ปุ่มลอยหลบไป จะได้มีจุดแชตจุดเดียว ไม่รก
//   4) ช่องพิมพ์ถามใต้คำถามที่พบบ่อย (ChatAsk) พิมพ์แล้วส่งเข้าแชตเลย
// mode: 'web'    = หน้าแชตของเว็บเอง (src/lib/chat-panel.ts) ตอบจากข้อมูลบนเว็บ คำตอบอยู่ที่ src/lib/chat-answers.ts
//       'widget' = วิดเจ็ตของทีมแชตบอต (ใส่ scriptUrl ด้านล่าง)
//       'line'   = ทุกจุดพาไป LINE และใส่คำถามที่ลูกค้าเลือก/พิมพ์ไว้ในช่องข้อความให้ (ลูกค้ากดส่งเอง)
export const chat = {
  mode: 'web' as 'web' | 'widget' | 'line',
  // ใครตอบในแชต (mode 'web'):
  // 'canned' = คำตอบจากข้อมูลบนเว็บ (src/lib/chat-answers.ts) ไม่ส่งข้อความออกจากเครื่องลูกค้า
  // 'trial'  = คนที่เปิดลิงก์ทดลอง /#nuch=<รหัส> ได้ AI ตอบ (src/lib/chat-nuch.ts) คนอื่นเหมือน 'canned'
  // 'nuch'   = AI ตอบทุกคน · ⚠ ต้องแก้ /privacy/ ให้ตรงก่อน
  brain: 'canned' as 'canned' | 'trial' | 'nuch',
  // ปิดถาวร: เนื้อหาแชตไม่ถูกส่งเข้ากลุ่มแชตของทีมงานแล้ว ไม่มีโค้ดส่ง ค่านี้เหลือไว้ให้ /privacy/ เลือกข้อความ ห้ามเปลี่ยนเป็น true
  notify: false,
  // ปุ่มถ่ายรูป อัดเสียง แนบไฟล์ในหน้าแชต: ปิดไว้จนกว่าจะมีผู้รับจริง (deliver ใน src/lib/chat-media.ts)
  // ลองดูในเครื่อง: PUBLIC_CHAT_MEDIA=1 npm run dev
  // ก่อนเปิดจริงต้องแก้ microphone=() เป็น microphone=(self) ใน vercel.json และ public/_headers ด้วย ไม่อย่างนั้นอัดเสียงไม่ได้
  media: env.PUBLIC_CHAT_MEDIA === '1',
  scriptUrl: null as string | null, // เช่น 'https://widget.example.com/embed.js'
  attrs: {} as Record<string, string>, // data-* ที่โค้ดฝังต้องการ เช่น { 'data-bot-id': 'xxx' }
  load: 'click' as 'click' | 'interaction',
  // ⚠ หน้าต่างแชตของบอตต้องมีปุ่ม "คุยกับแอดมินทาง LINE" (ลิงก์ brand.line.url) ให้ลูกค้าที่อยากคุยกับคนจริง
  // ฟังก์ชันของวิดเจ็ตที่เปิดหน้าต่างแชต (ชื่อเต็มบน window เช่น 'BetaChat.open') รับคำถามแรกเป็นข้อความ (อาจว่าง)
  // ใส่แล้ว: ปุ่มของเว็บเราเป็นตัวเปิดแชตตลอด ให้ทีมแชตบอตปิดปุ่มลอยของวิดเจ็ตเอง (ไม่ให้มีสองปุ่ม)
  // ไม่ใส่ (null): กดครั้งแรกโหลดวิดเจ็ต แล้วปุ่มของเว็บหายไป ใช้ปุ่มของวิดเจ็ตแทน (คำถามสำเร็จรูปส่งต่อไม่ได้)
  // ทุกครั้งที่เปิดแชต เว็บยิงอีเวนต์ 'betaoil:chat-open' (detail: { question }) ที่ window ด้วย ทีมแชตบอตจะดักฟังแทนก็ได้
  openFn: null as string | null,
  name: 'น้องนุช ผู้ช่วยด้านสุขภาพ', // ชื่อผู้ช่วยบนการ์ดทักทาย
  // ป้ายบนปุ่มแชตทุกจุด (ร้านขอ 28 ธ.ค. 2569) · ผู้ตอบเป็นระบบอัตโนมัติ: ชื่อและคำทักทายในแชตห้ามเขียนว่าเป็นผู้เชี่ยวชาญ/คนจริง และ greet ต้องบอกว่าเป็นแชตบอตเสมอ
  label: 'ปรึกษาผู้เชี่ยวชาญ',
  labelLines: ['ปรึกษา', 'ผู้เชี่ยวชาญ'], // ปุ่มลอยแบ่ง 2 บรรทัด ไม่กว้างบังเนื้อหา
  barLabel: 'ปรึกษาผู้เชี่ยวชาญ', // ปุ่มซ้ายของแถบซื้อ (ใช้เมื่อมีบอตแล้ว)
  status: 'ออนไลน์', // ข้างจุดเขียวใต้ชื่อผู้ช่วย (เมื่อมีบอต)
  greet: 'สวัสดีค่ะ นุชเป็นแชตบอตผู้ช่วยด้านสุขภาพของเบต้าออยล์ ต้องการปรึกษาเรื่องไหน สามารถสอบถามได้เลยค่ะ',
  // ยังไม่มีบอต (พาไป LINE)
  statusLine: 'ทีมงานตอบทาง LINE',
  greetLine: 'สวัสดีค่ะ สงสัยเรื่อง BetaOil ทักถามทีมงานทาง LINE ได้เลยค่ะ',
  // คำถามสำเร็จรูป: ห้ามเป็นเรื่องรักษา/ป้องกันโรค (กฎ อย.)
  chips: ['ทานยังไงดี', 'ชุดไหนคุ้มที่สุด', 'เช็กของแท้ยังไง', 'จ่ายปลายทางได้ไหม'],
  // ลิงก์ไปคุยกับคนจริงทาง LINE (ใต้คำถามสำเร็จรูปบนการ์ดทักทาย เมื่อมีบอต) · แถบซื้อไม่มีปุ่ม LINE แล้ว ให้ทีมแชตบอตใส่ปุ่มนี้ในหน้าต่างแชตด้วย
  lineHandoff: 'คุยกับแอดมินทาง LINE',
  greetAfter: 0, // วินาที · 0 = ไม่มีการ์ดเด้งและไม่มีจุดแดง (ขอ 24 ธ.ค. 2569: ไม่เกะกะ เน้นผู้สูงอายุ)
  askTitle: 'ไม่เจอคำตอบที่หา?',
  askHint: 'พิมพ์คำถามของคุณ',
  askPlaceholder: 'เช่น ทานวันละกี่เม็ด',
  askSend: 'ถาม',
};

// ระบบสั่งซื้อ
// ค่าทั้งหมดในนี้เปิดเผยได้ (อยู่ในหน้าเว็บ) ห้ามใส่ secret key ของ Supabase หรือ payment gateway ที่นี่เด็ดขาด
export const shop = {
  // ระบบรับชำระเงิน/บันทึกออเดอร์ (backend) ยังไม่เปิด: ระหว่างนี้ปุ่มยืนยันจะส่งสรุปออเดอร์เข้า LINE ร้าน
  // ตารางออเดอร์เตรียมไว้แล้วใน Supabase (supabase/migrations/20261217080000_orders.sql)
  ordersLive: false,
  // ระบบหลังบ้าน (Supabase): true = ตอนลูกค้ากด "ส่งคำสั่งซื้อทาง LINE" บันทึกออเดอร์ลงฐานข้อมูลด้วย
  // แล้วหน้า /orders/ ดึงสถานะจริง + เลขพัสดุที่แอดมินอัปเดตใน /admin/ (ดู docs/BACK-OFFICE.md)
  // เปิดแล้ว 21 ธ.ค. 2026 (ฐานข้อมูล projectbetaoil สิงคโปร์) ปิด = กลับไปส่ง LINE อย่างเดียว
  recordOrders: true,
  // ค่าส่ง: 0 = ส่งฟรีทุกออเดอร์ (ร้านยืนยัน 28 ธ.ค. 2026) · null = ยังไม่กำหนด หน้าเว็บจะเขียนว่า "ร้านแจ้งยืนยัน"
  // ถ้าเปลี่ยนเป็นเก็บค่าส่ง ต้องแก้ข้อความ "ส่งฟรี" ใน shipping.astro, ProductHero, ProductMore, chat-answers และ checkout.ts ด้วย
  // ⚠ เมื่อเปิดระบบออเดอร์ ค่าที่ใช้คิดเงินจริงอยู่ใน Supabase > shop_settings ต้องตรงกัน
  shippingFee: 0 as number | null,
  freeShippingMin: null as number | null,
  codFee: 0,
  // เวอร์ชันนโยบายความเป็นส่วนตัวที่ลูกค้ากดยอมรับ (เปลี่ยนทุกครั้งที่แก้หน้า /privacy/)
  pdpaVersion: '2026-12-28.5',
  maxQty: 20,
  // ยกเลิก/คืนเงิน (หน้า /orders/): ระยะเวลาโอนคืนที่บอกลูกค้า TODO: ร้านยืนยันระยะเวลาจริง
  // วันที่ขอคืนได้หลังได้รับสินค้า ตั้งใน Supabase > shop_settings.refund_days (ค่าเริ่มต้น 7 วัน)
  refundWithin: { th: '3–5 วันทำการ', en: '3–5 business days' },
};

// ฐานข้อมูล Supabase ที่หน้าเว็บเรียกได้ (publishable key เปิดเผยได้ ตั้งใจให้อยู่ในหน้าเว็บ)
// ⚠ ห้ามใส่ secret key / service_role ที่นี่เด็ดขาด สิทธิ์ทั้งหมดคุมด้วยฟังก์ชันในฐานข้อมูล (RLS + security definer)
export const backend = {
  url: 'https://gviaeyfdulbofovvotux.supabase.co', // โปรเจกต์ projectbetaoil (สิงคโปร์)
  key: 'sb_publishable_9aRzaHZIu65mGVaHCEj4hQ_82XIDZyg',
};
