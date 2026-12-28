// ฐานข้อมูลที่อยู่ไทย (ตำบล/แขวง → อำเภอ/เขต → จังหวัด → รหัสไปรษณีย์) ใช้ในหน้าชำระเงิน
// ไฟล์ข้อมูล: public/data/th-address.json (~290 KB, gzip ~57 KB) โหลดตอนใช้ครั้งแรกเท่านั้น
// ที่มา: npm thai-address-database (ข้อมูลชุดเดียวกับ jquery.Thailand.js) รูปแบบไฟล์ [[จังหวัด,[[อำเภอ,[[ตำบล,"รหัส รหัส"]]]]]]
// ตัวช่วยเท่านั้น: ลูกค้าแก้ทุกช่องเองได้เสมอ

export type Place = { subdistrict: string; district: string; province: string; zips: string[] };
type Raw = [string, [string, [string, string][]][]][];

let rows: Place[] | null = null;
let loading: Promise<Place[]> | null = null;

export const load = () => {
  if (rows) return Promise.resolve(rows);
  loading ??= fetch('/data/th-address.json')
    .then((r) => { if (!r.ok) throw new Error(`http_${r.status}`); return r.json() as Promise<Raw>; })
    .then((raw) => {
      const out: Place[] = [];
      for (const [province, amphoes] of raw) for (const [district, tambons] of amphoes) for (const [subdistrict, z] of tambons) out.push({ subdistrict, district, province, zips: z.split(' ') });
      return (rows = out);
    })
    .catch((e) => { loading = null; throw e; });
  return loading;
};

/** ตำบลทั้งหมดที่ใช้รหัสไปรษณีย์นี้ */
export const byZip = async (zip: string) => (/^\d{5}$/.test(zip) ? (await load()).filter((p) => p.zips.includes(zip)) : []);
