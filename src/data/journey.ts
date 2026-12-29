// การ์ด "อยากดูเรื่องไหนก่อน?" บนหน้าแรก ใช้ทั้งใต้ฉากเปิดและในปุ่มเลือกดูบนหัวเว็บ (JourneyCards) เรียงตามลำดับบนหน้าจริง
// มีแค่ 6 เรื่องหลัก (เดิม 12 ลูกค้าบอกว่าเยอะเกินและไม่รู้ว่าแต่ละอันคืออะไร 29 ธ.ค. 2569)
// at = id ที่อยู่ในส่วนนั้น (จะเป็นตัวส่วนเองหรือหัวข้อข้างในก็ได้ ปุ่มพาไปขอบบนของทั้งส่วน) เปลี่ยนส่วนบนหน้าแล้ว tests/journey.test.mjs เช็กให้ว่าปลายทางยังอยู่
// name = ชื่อบนการ์ด (\n = ขึ้นบรรทัดใหม่) · img = /images/design/journey/card-<img>.webp · th / en: true = มีเฉพาะหน้าภาษานั้น
export interface Stop { at: string; name: [string, string]; img: string; th?: true; en?: true }

export const stops: Stop[] = [
  { at: 'real', name: ['เช็ก\nของแท้', 'Real or\nfake?'], img: 'real' },
  { at: 'order', name: ['ราคา', 'Prices'], img: 'price' },
  { at: 'reviews', name: ['รีวิว', 'Reviews'], img: 'review', th: true },
  { at: 'hall-h', name: ['รางวัล', 'Awards'], img: 'medal' },
  { at: 'nine-h', name: ['สารสกัด', 'What’s\ninside'], img: 'oil' },
  { at: 'lb-h', name: ['ก่อนทาน', 'Before\nuse'], img: 'label', en: true },
  { at: 'flow-h', name: ['เรื่อง\nไขมัน', 'Lipids'], img: 'flow' },
];
