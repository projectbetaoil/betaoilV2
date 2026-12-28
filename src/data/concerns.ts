// หมวดสินค้าตามอาการ (การ์ดใต้แบนเนอร์และปุ่มกรองบนหน้า /products/) ตามรายการที่เจ้าของงานส่งมา 28 ธ.ค. 2569
// แก้ชื่อหมวด = แก้ name/nameEn · ย้ายสินค้า = แก้ slugs (ตรงกับ slug ใน products.ts) สินค้าหนึ่งตัวอยู่ได้หลายหมวด
// note = ข้อควรระวังของหมวด แสดงเหนือสินค้าเมื่อเลือกหมวดนั้น
// id อยู่ในลิงก์ (?cat=kidney) แก้ชื่อหมวดได้โดยลิงก์เดิมไม่เสีย จึงไม่ควรเปลี่ยน id
// ⚠ กฎ อย.: ห้ามใช้ชื่อโรคเป็นชื่อหมวด อาจถือเป็นการอ้างว่ารักษาโรค ใช้คำว่า "ดูแล" แทน (เจ้าของงานเลือกแบบนี้ 28 ธ.ค. 2569)
export interface Concern { id: string; name: string; nameEn: string; slugs: string[]; note?: string; noteEn?: string }

export const concerns: Concern[] = [
  { id: 'heart', name: 'ลดไขมัน ปรับความดัน', nameEn: 'Cholesterol and blood pressure', slugs: ['beta-oil', 'beta-liv-pro-plus'] },
  { id: 'bone', name: 'กระดูก และไขข้อ', nameEn: 'Bones and joints', slugs: ['beta-cal-pro-plus'] },
  { id: 'skin', name: 'ดูแลผิว', nameEn: 'Skin care', slugs: ['beta-care', 'beta-care-cream'] },
  { id: 'brain', name: 'ดูแลสมอง ความจำ', nameEn: 'Brain and memory', slugs: ['memora'] },
  // มีโปรตีน ผู้ป่วยไตที่ยังไม่ฟอกไตมักต้องจำกัดโปรตีน: beta-life-balance ต้องอยู่คู่กับ note เสมอ
  { id: 'kidney', name: 'ดูแลไต', nameEn: 'Kidney care', slugs: ['beta-life', 'beta-life-balance'],
    note: 'ผู้ป่วยไตควรปรึกษาแพทย์หรือนักกำหนดอาหารก่อนใช้ โดยเฉพาะผลิตภัณฑ์ที่มีโปรตีน', noteEn: 'If you have kidney disease, ask your doctor or dietitian before use, especially for products with protein.' },
  { id: 'immunity', name: 'ดูแลภูมิคุ้มกัน', nameEn: 'Immunity', slugs: ['lab-farm', 'lab-balance'] },
  { id: 'liver', name: 'ดูแลตับ', nameEn: 'Liver care', slugs: ['beta-liv-pro-plus'] },
  { id: 'sugar', name: 'ดูแลระดับน้ำตาล', nameEn: 'Blood sugar care', slugs: ['beta-herb', 'beta-life', 'beta-oil'] },
  { id: 'lungs', name: 'ดูแลปอด ทางเดินหายใจ', nameEn: 'Lungs and airways', slugs: ['beta-x-plus'] },
];
