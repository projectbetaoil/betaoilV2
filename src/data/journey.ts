// การ์ด "อยากดูเรื่องไหนก่อน?" บนหน้าแรก ใช้ทั้งใต้ฉากเปิดและในปุ่มเลือกดูบนหัวเว็บ (JourneyCard) เรียงตามลำดับบนหน้าจริง
// มีแค่ 6 เรื่องหลัก (เดิม 12 ลูกค้าบอกว่าเยอะเกินและไม่รู้ว่าแต่ละอันคืออะไร 29 ธ.ค. 2569)
// at = id ที่อยู่ในส่วนนั้น (จะเป็นตัวส่วนเองหรือหัวข้อข้างในก็ได้ ปุ่มพาไปขอบบนของทั้งส่วน) เปลี่ยนส่วนบนหน้าแล้ว tests/journey.test.mjs เช็กให้ว่าปลายทางยังอยู่
// name = ชื่อ (ไทยอยู่ในภาพการ์ดของพี่เคแล้ว ใช้บอกโปรแกรมอ่านจอและปุ่มบนหัวเว็บ · อังกฤษเป็นตัวหนังสือบนการ์ด \n = ขึ้นบรรทัดใหม่) · sub = คำอธิบายสั้นในปุ่มเลือกดู · img = การ์ดใบไหน ดู JourneyCard และภาพเล็ก pic-<img> ในปุ่มเลือกดู · th / en: true = มีเฉพาะหน้าภาษานั้น
export interface Stop { at: string; name: [string, string]; sub: [string, string]; img: 'real' | 'price' | 'review' | 'medal' | 'oil' | 'label' | 'take'; th?: true; en?: true }

export const stops: Stop[] = [
  { at: 'real', name: ['เช็กของแท้', 'Real or\nfake?'], img: 'real', sub: ['ตรวจว่าร้านนี้เป็นตัวแทนจริง', 'See that this shop is a real dealer'] },
  { at: 'order', name: ['ราคา', 'Prices'], img: 'price', sub: ['ดูราคาและสั่งซื้อ', 'See prices and order'] },
  { at: 'reviews', name: ['รีวิว', 'Reviews'], img: 'review', sub: ['เสียงจากลูกค้าจริง', 'From real customers'], th: true },
  { at: 'hall-h', name: ['รางวัล', 'Awards'], img: 'medal', sub: ['4 เหรียญจากเวทีนานาชาติ', '4 medals from international fairs'] },
  { at: 'nine-h', name: ['สารสกัด', 'What’s\ninside'], img: 'oil', sub: ['ข้างในมีอะไรบ้าง', 'The extracts in each capsule'] },
  { at: 'lb-h', name: ['ก่อนทาน', 'Before\nuse'], img: 'label', sub: ['อ่านก่อนเริ่มทาน', 'Read this before you start'], en: true },
  { at: 'take', name: ['วิธีทาน', 'How to\ntake it'], img: 'take', sub: ['วันละ 1 เม็ด ก่อนนอนทุกวัน', '1 capsule a day, before bed'], th: true },
  { at: 'htk-h', name: ['วิธีทาน', 'How to\ntake it'], img: 'take', sub: ['วันละ 1 เม็ด ก่อนนอนทุกวัน', '1 capsule a day, before bed'], en: true },
];
