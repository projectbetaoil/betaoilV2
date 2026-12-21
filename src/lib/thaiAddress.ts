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

// ตัดคำนำหน้า เช่น "แขวงลุมพินี" "ตำบลสุเทพ" "อำเภอเมืองเชียงใหม่" "เขตปทุมวัน" "จังหวัดเชียงใหม่" "เทศบาลนครเชียงใหม่"
const PREFIX = /^(?:เทศบาล(?:นคร|เมือง|ตำบล)?|องค์การบริหารส่วนตำบล|อบต\.?|แขวง|ตำบล|ต\.|เขต|อำเภอ|อ\.|กิ่งอำเภอ|จังหวัด|จ\.)\s*/;
export const clean = (s: string) => {
  let v = s.trim();
  for (let i = 0; i < 2; i++) v = v.replace(PREFIX, '');
  return v.replace(/\s+/g, '');
};

const BKK = ['กรุงเทพมหานคร', 'กรุงเทพฯ', 'กรุงเทพ', 'Bangkok'];

/**
 * จับชื่อที่ได้จากแผนที่ (หลายชื่อ ไม่รู้ว่าชื่อไหนคือระดับไหน) ให้ตรงกับฐานข้อมูล
 * names = ชื่อทุกชิ้นของที่อยู่จากแผนที่ · small = เฉพาะชื่อระดับตำบลลงไป เรียงจากเล็กไปใหญ่ (ไม่ใส่ชื่ออำเภอ/จังหวัด กันไปตรงกับตำบลชื่อเดียวกับอำเภอ) · zip = รหัสไปรษณีย์ (ถ้ามี) · province = จังหวัด (ถ้ารู้)
 * คืนค่าเท่าที่จับได้: อาจได้แค่จังหวัด หรือจังหวัด+อำเภอ หรือครบถึงตำบล
 */
export const match = async (names: string[], zip?: string, provinceHint?: string | null, small?: string[]) => {
  const all = await load();
  const vals = names.map(clean).filter(Boolean);
  const has = (n: string) => vals.includes(clean(n));
  const provinces = [...new Set(all.map((p) => p.province))];
  let province = provinces.find((p) => has(p)) ?? (names.some((n) => BKK.includes(n.trim())) ? 'กรุงเทพมหานคร' : null) ?? provinceHint ?? null;
  if (!province && zip) province = all.find((p) => p.zips.includes(zip))?.province ?? null;
  if (!province) return null;
  const inProv = all.filter((p) => p.province === province);
  const districts = [...new Set(inProv.map((p) => p.district))];
  // "อำเภอเมือง" ในชื่อจากแผนที่บางทีมาแค่ "เมือง" + ชื่อจังหวัด ซึ่ง clean() ครอบคลุมแล้ว
  let district: string | null = districts.find((d) => has(d)) ?? null;
  const pool = district ? inProv.filter((p) => p.district === district) : inProv;
  // names เรียงจากระดับเล็กไปใหญ่: ชื่อแรกที่ตรงกับตำบลในพื้นที่นี้ชนะ
  // (แผนที่บางจุดให้ทั้ง "ตำบลสุเทพ" และชื่อเทศบาล "ฟ้าฮ่าม" ซึ่งก็เป็นชื่อตำบลเหมือนกัน)
  let sub: Place | null = null;
  for (const v of small ? small.map(clean).filter(Boolean) : vals) {
    let hits = pool.filter((p) => clean(p.subdistrict) === v);
    // ตำบลชื่อซ้ำกันหลายอำเภอ: ใช้รหัสไปรษณีย์ช่วยเลือก
    if (hits.length > 1 && zip) { const z = hits.filter((p) => p.zips.includes(zip)); if (z.length) hits = z; }
    if (hits.length === 1) { sub = hits[0]; break; }
  }
  if (sub && !district) district = sub.district;
  if (!district && zip) { const ds = [...new Set(inProv.filter((p) => p.zips.includes(zip)).map((p) => p.district))]; if (ds.length === 1) district = ds[0]; }
  const postcode = sub ? (zip && sub.zips.includes(zip) ? zip : sub.zips[0])
    : zip && inProv.some((p) => p.zips.includes(zip) && (!district || p.district === district)) ? zip : null;
  return { province, district, subdistrict: sub?.subdistrict ?? null, postcode };
};

/** ตำบลทั้งหมดในอำเภอนี้ (ให้ลูกค้าแตะเลือก เมื่อแผนที่รู้แค่อำเภอ) */
export const inDistrict = async (province: string, district: string) => (await load()).filter((p) => p.province === province && p.district === district);


