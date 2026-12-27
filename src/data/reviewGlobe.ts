// ลูกโลกรีวิว (ต้นฉบับจากเว็บแยก betaoil-review-globe.vercel.app ย้ายมาอยู่ในเว็บเรา 17 ธ.ค. 2569)
// - รายชื่อ เรื่องเล่า พิกัด อยู่ที่ reviewGlobe.json (1 บรรทัด = 1 คน) รูปอยู่ที่ public/images/reviews/<id>.webp และ pin/<id>.webp
// - เพิ่มคน: เพิ่มบรรทัดใน json + วางรูป 2 ไฟล์ (รูปใหญ่กว้าง ≤ 760px, รูปหมุด 104×104) ชื่อตาม id
// - organs = จุดในหน้า 3D ที่ตรงกับอาการที่ลูกค้าคนนั้นเล่าเอง (id ใน src/data/body.ts) ไม่ใส่ = ไม่ขึ้นในหน้านั้น · ทุกคนในไฟล์นี้ใช้เบต้าออยล์
// - condition = โรคที่เจ้าตัวหรือครอบครัวพูดเองในรีวิวเท่านั้น ไม่ได้พูด = ไม่ใส่ (ห้ามเดาโรคจากอาการ) · tags = อาการที่เล่าไว้ ห้ามใส่ชื่อโรค
// - nophoto: true = ยังไม่มีรูปจริง (ใช้รูปตัวอักษร "รอรูป" ไปก่อน) จะเรียงไว้ท้าย
import cases from './reviewGlobe.json';

export interface ReviewCase {
  id: string; name: string; province: string; lng: number; lat: number;
  condition?: string; group?: string; age?: string; job?: string;
  headline?: string; before?: string; after?: string; quote?: string; tags?: string[];
  ar?: number; pos?: string; nophoto?: boolean; organs?: string[]; w?: number; h?: number;
}

/**
 * สวิตช์เนื้อหาเรื่องสุขภาพ
 * true  = โชว์ปุ่มกรองตามอาการ และเรื่องก่อน-หลังทานแบบเต็ม (ตามที่เจ้าของเว็บเลือก 17 ธ.ค. 2569)
 * false = โชว์แค่รูป ชื่อ จังหวัด อายุ และคำพูด ปุ่มกรองเปลี่ยนเป็นแยกตามภาค (ปลอดภัยกว่าตามกฎโฆษณา อย. ดู README ข้อ "กฎเนื้อหา")
 */
export const SHOW_HEALTH_STORIES = false; // ปิดไว้ก่อน (อนุมัติ 18 ธ.ค. 2569) จนกว่าเนื้อหาสุขภาพจะผ่านการตรวจตามกฎโฆษณา อย.

/**
 * ป้ายโรค/อาการบนรีวิวแต่ละคน (เจ้าของเว็บสั่งเปิด 27 ธ.ค. 2569) แยกจากสวิตช์ข้างบน: บอกว่าเจ้าตัวเป็นอะไร แต่ไม่ขึ้นเรื่องก่อน-หลังทานบนการ์ด
 * ⚠ ชื่อโรคข้างสินค้าเสี่ยงผิดกฎโฆษณา อย. ถ้าต้องปิด เปลี่ยนเป็น false ที่เดียว
 */
export const SHOW_CONDITIONS = true;
/** ข้อความบนป้าย: ชื่อโรคที่เจ้าตัวพูดเอง ถ้าไม่ได้พูดถึงโรคก็บอกเป็นอาการ · ไม่มีทั้งคู่ = ไม่มีป้าย */
export const conditionLabel = (c: ReviewCase) =>
  !SHOW_CONDITIONS ? '' : c.condition || (c.tags?.length ? `อาการ: ${c.tags.slice(0, 2).join(' ')}` : '');

export const reviewCases = cases as ReviewCase[];

// รีวิวที่ขึ้นในหน้า 3D: มีรูปจริงและมีคำพูดให้อ่าน · แยกตามอวัยวะที่ลูกค้าพูดถึง ไม่มีก็บอกว่ายังไม่มี ไม่เอาของอวัยวะอื่นมาใส่แทน
export const bodyReviews = reviewCases.filter((c) => !c.nophoto && (c.quote || (SHOW_HEALTH_STORIES && c.after)));
export const reviewsAt = (organ: string) => bodyReviews.filter((c) => c.organs?.includes(organ));

// ชื่อจังหวัดภาษาอังกฤษ ให้ตรงกับ name ใน public/data/globe-th.json (ใช้ระบายสีจังหวัดที่มีรีวิว)
export const provinceEn: Record<string, string> = {
  'นนทบุรี': 'Nonthaburi', 'ปทุมธานี': 'Pathum Thani', 'กรุงเทพฯ': 'Bangkok Metropolis', 'ระยอง': 'Rayong', 'กาญจนบุรี': 'Kanchanaburi',
  'ชลบุรี': 'Chon Buri', 'สุพรรณบุรี': 'Suphan Buri', 'นครราชสีมา': 'Nakhon Ratchasima', 'ขอนแก่น': 'Khon Kaen', 'นครสวรรค์': 'Nakhon Sawan',
  'สระบุรี': 'Saraburi', 'พระนครศรีอยุธยา': 'Phra Nakhon Si Ayutthaya', 'สุโขทัย': 'Sukhothai', 'เพชรบูรณ์': 'Phetchabun', 'ปราจีนบุรี': 'Prachin Buri',
  'สุราษฎร์ธานี': 'Surat Thani', 'ประจวบคีรีขันธ์': 'Prachuap Khiri Khan', 'ราชบุรี': 'Ratchaburi', 'ร้อยเอ็ด': 'Roi Et', 'สกลนคร': 'Sakon Nakhon',
  'กาฬสินธุ์': 'Kalasin', 'เชียงราย': 'Chiang Rai', 'แม่ฮ่องสอน': 'Mae Hong Son', 'เชียงใหม่': 'Chiang Mai', 'สงขลา': 'Songkhla', 'พิจิตร': 'Phichit',
  'อุบลราชธานี': 'Ubon Ratchathani', 'ภูเก็ต': 'Phuket', 'อุดรธานี': 'Udon Thani', 'พัทลุง': 'Phatthalung', 'ตรัง': 'Trang',
};

// ภาค (ใช้เป็นปุ่มกรองเมื่อปิดเรื่องสุขภาพ)
const regionOf: Record<string, string> = {
  'เชียงราย': 'ภาคเหนือ', 'แม่ฮ่องสอน': 'ภาคเหนือ', 'เชียงใหม่': 'ภาคเหนือ', 'สุโขทัย': 'ภาคเหนือ', 'พิจิตร': 'ภาคเหนือ', 'นครสวรรค์': 'ภาคเหนือ', 'เพชรบูรณ์': 'ภาคเหนือ',
  'นครราชสีมา': 'ภาคอีสาน', 'ขอนแก่น': 'ภาคอีสาน', 'ร้อยเอ็ด': 'ภาคอีสาน', 'สกลนคร': 'ภาคอีสาน', 'กาฬสินธุ์': 'ภาคอีสาน', 'อุบลราชธานี': 'ภาคอีสาน', 'อุดรธานี': 'ภาคอีสาน',
  'ระยอง': 'ภาคตะวันออก', 'ชลบุรี': 'ภาคตะวันออก', 'ปราจีนบุรี': 'ภาคตะวันออก',
  'สุราษฎร์ธานี': 'ภาคใต้', 'สงขลา': 'ภาคใต้', 'ภูเก็ต': 'ภาคใต้', 'พัทลุง': 'ภาคใต้', 'ตรัง': 'ภาคใต้',
};
export const regionName = (c: ReviewCase) => regionOf[c.province] || 'ภาคกลาง';
export const regionOrder = ['ภาคเหนือ', 'ภาคอีสาน', 'ภาคกลาง', 'ภาคตะวันออก', 'ภาคใต้'];
export const filterOf = (c: ReviewCase) => (SHOW_HEALTH_STORIES ? c.group || 'อื่นๆ' : regionName(c));

export const ALL = 'ทั้งหมด';

// หมวดโรค/อาการในรายชื่อ: จับคำจาก condition + tags ที่เจ้าตัวเล่าเอง (1 คนอยู่ได้หลายหมวด) ไม่เดาโรคจากอาการ
// เป็นสิ่งที่ลูกค้าเล่าว่าเป็น ไม่ใช่สรรพคุณของสินค้า ห้ามตั้งชื่อหมวดเป็นคำว่ารักษา/ลด/แก้
export const symptomGroups: { name: string; re: RegExp }[] = [
  { name: 'ไขมันสูง', re: /ไขมัน|คอเลสเตอรอล/ },
  { name: 'ความดัน', re: /ความดัน/ },
  { name: 'สโตรก เส้นเลือดสมอง', re: /สโตรก|เส้นเลือดสมอง/ },
  { name: 'เบาหวาน', re: /เบาหวาน/ },
  { name: 'หัวใจ ใจสั่น', re: /หัวใจ|ใจสั่น|ใจเต้น/ },
  { name: 'เวียนหัว หน้ามืด', re: /เวียน|บ้านหมุน|มึนหัว|มึนงง|มึนศีรษะ|หน้ามืด|วูบ|หัวทิ่ม/ },
  { name: 'ปวดหัว ปวดเมื่อย', re: /ปวด|ตึง/ },
  { name: 'มือเท้าชา ตะคริว', re: /ชา|ตะคริว/ },
  { name: 'อ่อนแรง เดินลำบาก', re: /แรง|เดิน|ลุกไม่|ลุกนั่งไม่|ขยับ|ยกมือ|ยกแขน|หลุดมือ|อัมพฤกษ์|ติดเตียง|ล้ม|ขาแข็ง/ },
  { name: 'พูดไม่ชัด ปากเบี้ยว', re: /พูด|ปากเบี้ยว|ลิ้นแข็ง|นึกคำ/ },
  { name: 'นอนไม่หลับ', re: /นอนไม่หลับ|หลับยาก|นอนสะดุ้ง/ },
  { name: 'เหนื่อยง่าย', re: /เหนื่อย|อ่อนเพลีย|หายใจไม่อิ่ม/ },
  { name: 'ขี้ลืม', re: /ขี้ลืม|ความจำ|จำคนไม่ได้/ },
];
/** คำที่เจ้าตัวเล่าซึ่งตรงกับหมวดนี้ (ว่าง = ไม่อยู่ในหมวด) */
export const symptomsIn = (c: ReviewCase, name: string) => {
  const g = SHOW_CONDITIONS && symptomGroups.find((x) => x.name === name);
  return g ? [...(c.condition?.split(' ') ?? []), ...(c.tags ?? [])].filter((t) => g.re.test(t)) : [];
};
export const reviewFilters = [ALL, ...new Set(reviewCases.map(filterOf))];

export const reviewNote =
  'เนื้อหาเป็นประสบการณ์ส่วนบุคคลตามคำบอกเล่าของผู้ให้สัมภาษณ์ ผลิตภัณฑ์เสริมอาหารไม่มีผลในการป้องกันหรือรักษาโรค ผู้ที่มีโรคประจำตัวควรปรึกษาแพทย์ และไม่ควรหยุดหรือปรับยาเอง';

// ส่วนหัวเหนือลูกโลก: จำนวนกล่องที่ขายไปแล้ว · เปลี่ยนตัวเลขที่ num ที่เดียว (เช่น '10 ล้าน')
// ⚠ ตัวเลขต้องมาจากยอดขายจริงของบริษัทและมีหลักฐานก่อนเปิดเว็บ (README หัวข้อกฎเนื้อหา) · ไฟล์ดีไซน์ 18 ธ.ค. 2569 ใช้ "2 ล้าน"
// ⚠ รูปรวมลูกค้า + พรีเซนเตอร์ (public/images/d/customers.*) ต้องมีหนังสือยินยอม/สิทธิ์ใช้รูปบนเว็บก่อนเปิดเว็บ
export const careHeadline = { lead: 'ขายไปแล้วกว่า', num: '10 ล้าน', tail: 'กล่องทั่วโลก', cta: 'รีวิวเคสจริงที่เราดูแล' };

// ระดับสีบนแผนที่: นับจำนวนรีวิวต่อจังหวัด (ไม่ใช่ยอดขาย) ยิ่งเยอะยิ่งเข้ม
// ใช้ทั้งแผนที่ (src/scenes/reviewGlobe.ts) และคำอธิบายสี (ReviewGlobe.astro) · min = จำนวนต่ำสุดของช่วง
export const noReviewColor = '#fff4b0'; // จังหวัดที่ยังไม่มีรีวิว: เหลืองอ่อนสุด (ทุกพื้นที่ในไทยเป็นสีเหลือง) แตะแล้วบอกว่ายังไม่มีรีวิว
export const reviewLevels = [
  { min: 1, label: '1', color: '#ffe552' },
  { min: 2, label: '2-3', color: '#ffcf0a' },
  { min: 4, label: '4-5', color: '#f8b000' },
  { min: 6, label: '6+', color: '#ea9300' },
];
/** จังหวัดที่มีรีวิวมากที่สุด เรียงจากมากไปน้อย */
export const topProvinces = [...reviewCases.reduce((m, c) => m.set(c.province, (m.get(c.province) ?? 0) + 1), new Map<string, number>())]
  .sort((a, b) => b[1] - a[1]).slice(0, 5);
export const levelOf = (n: number) => reviewLevels.findLast((l) => n >= l.min) ?? reviewLevels[0];

// ประเทศอื่นที่มีลูกค้า (เจ้าของเว็บแจ้งคร่าวๆ 27 ธ.ค. 2569) ยังไม่มีจำนวนหรือรีวิว จึงแสดงแค่ชื่อ ไม่มีตัวเลข และไม่นับรวมกับรีวิวในไทย
// สีเดียวกันทุกประเทศ และไม่ซ้ำกับสีระดับของจังหวัด เพราะไม่ได้บอกว่าเยอะหรือน้อย · รูปร่างประเทศ: public/data/globe-abroad.json (Natural Earth, name ตรงกับที่นี่)
export const abroadColor = '#f3e64a';
export const abroad = [
  { name: 'ฮ่องกง', lng: 114.17, lat: 22.32, zoom: 7.5 },
  { name: 'ไต้หวัน', lng: 121.0, lat: 23.8, zoom: 5 },
  { name: 'สิงคโปร์', lng: 103.82, lat: 1.35, zoom: 7.5 },
  { name: 'เกาหลี', lng: 127.8, lat: 36.4, zoom: 4.6 },
  { name: 'สวีเดน', lng: 16.5, lat: 62.5, zoom: 3.4 },
];
