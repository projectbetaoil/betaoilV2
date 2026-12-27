// จุดแวะของ "เลือกดู" บนหน้าแรก (JourneyMenu = ปุ่มบนหัวเว็บ · JourneyPath = แถวภาพใต้ฉากเปิด) เรียงตามลำดับบนหน้าจริง
// at = id ที่อยู่ในส่วนนั้น (จะเป็นตัวส่วนเองหรือหัวข้อข้างในก็ได้ ปุ่มพาไปขอบบนของทั้งส่วน) · สลับลำดับส่วนใน index.astro แล้วต้องสลับที่นี่ด้วย
// pill = ชื่อสั้นบนปุ่มใต้ภาพ · img = ภาพวงกลมใน /images/design/journey/ ใส่เฉพาะ 6 จุดที่อยู่ในแถวภาพ · rowEn = อยู่ในแถวภาพเฉพาะหน้าอังกฤษ (แทนรีวิวที่ไม่มีในหน้านั้น) · th: true = ส่วนที่มีเฉพาะหน้าภาษาไทย
export interface Stop { at: string; label: [string, string]; short?: [string, string]; pill?: [string, string]; img?: string; th?: true; rowEn?: true }

export const stops: Stop[] = [
  { at: 'dealer', label: ['ตัวแทนและเลข อย.', 'Dealer and Thai FDA'], short: ['ตัวแทน', 'Dealer'] },
  { at: 'real', label: ['เช็กของแท้', 'Genuine check'], short: ['ของแท้', 'Genuine'], pill: ['เช็กของแท้', 'Genuine?'], img: 'real' },
  { at: 'order', label: ['ราคา', 'Prices'], img: 'price' },
  { at: 'reviews', label: ['รีวิวลูกค้า', 'Reviews'], short: ['รีวิว', 'Reviews'], pill: ['รีวิว', 'Reviews'], img: 'review', th: true },
  { at: 'story', label: ['ที่มาของเบต้าออยล์', 'The BetaOil story'], short: ['ที่มา', 'Story'] },
  { at: 'hall-h', label: ['เหรียญรางวัล', 'Awards'], short: ['รางวัล', 'Awards'], pill: ['รางวัล', 'Awards'], img: 'medal' },
  { at: 'nine-h', label: ['สารสกัด 9 ชนิด', '9 ingredients'], short: ['สารสกัด', 'Inside'], pill: ['สารสกัด', 'Ingredients'], img: 'oil' },
  { at: 'lb-h', label: ['ควรรู้ก่อนทาน', 'Before you take it'], short: ['ก่อนทาน', 'Usage'], pill: ['ก่อนทาน', 'Before use'], img: 'label', rowEn: true },
  { at: 'flow-h', label: ['เรื่องไขมัน', 'About lipids'], short: ['ไขมัน', 'Lipids'], pill: ['เรื่องไขมัน', 'Lipids'], img: 'flow' },
  { at: 'body', label: ['จุดต่างๆ ในร่างกาย', 'Around the body'], short: ['ร่างกาย', 'Body'], th: true },
  { at: 'htk-h', label: ['วิธีทาน', 'How to take'], short: ['วิธีทาน', 'How to'] },
  { at: 'faq', label: ['คำถามที่พบบ่อย', 'FAQ'], short: ['คำถาม', 'FAQ'] },
];
