// แยกที่อยู่ที่ลูกค้าวางมาทั้งก้อน (จาก LINE หรือโน้ต) เป็น ชื่อ เบอร์ บ้านเลขที่ ตำบล อำเภอ จังหวัด รหัสไปรษณีย์
// หลัก: คืนเฉพาะส่วนที่มั่นใจ ส่วนที่ไม่แน่ใจเหลือไว้ในช่องบ้านเลขที่ ไม่ทิ้งข้อความของลูกค้า · ลูกค้าแก้ทุกช่องเองได้
import type { Place } from './thaiAddress';

export type Parsed = { name?: string; phone?: string; address: string; subdistrict?: string; district?: string; province?: string; postcode?: string };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SUB = '(?:ตำบล|แขวง|ต\\.)', DIST = '(?:อำเภอ|เขต|อ\\.)', PROV = '(?:จังหวัด|จ\\.)';
// ชื่อที่ไม่มีคำนำหน้า ต้องเป็นคำเดี่ยว: ก่อนหน้าเป็นช่องว่าง ตามด้วยช่องว่าง ตัวเลข หรือคำนำหน้าของส่วนถัดไป
const END = `(?=$|[\\s\\d]|${SUB}|${DIST}|${PROV}|กทม|กรุงเทพ)`;
const BKK = 'กรุงเทพมหานคร';
// คำที่บอกว่าเป็นที่อยู่ ไม่ใช่ชื่อคน
const PLACE_WORD = /บ้าน|หมู่|ม\.|ซอย|ซ\.|ถนน|ถ\.|อาคาร|ตึก|ชั้น|ห้อง|คอนโด|หอพัก|อพาร์ท|แมนชั่น|ตลาด|โรงเรียน|โรงพยาบาล|วัด|ตำบล|แขวง|ต\.|อำเภอ|เขต|อ\.|จังหวัด|จ\.|ที่อยู่/;

// ห้ามใช้ lookbehind (?<…) ในไฟล์นี้: Safari ก่อน 16.4 ไม่รู้จัก หน้าชำระเงินทั้งหน้าจะไม่ทำงาน
const ROAD = /(?:ถนน|ถ\.|ซอย|ซ\.|หมู่บ้าน|ตลาด)\s*$/;

type Hit = { at: number; end: number; score: number };
/** หาชื่อสถานที่ในข้อความ: มีคำนำหน้า = 3 คะแนน คำเดี่ยว = 2 · ไม่นับชื่อที่เป็นถนนหรือซอย · ใช้ตัวท้ายสุด เพราะที่อยู่ไทยลงท้ายด้วยตำบล อำเภอ จังหวัด */
const find = (text: string, names: string[], prefix: string, bareNames = names): Hit | null => {
  let best: Hit | null = null;
  const scan = (re: RegExp, score: number) => { for (const m of text.matchAll(re)) { const lead = m[1].length; if (score === 2 && ROAD.test(text.slice(0, m.index))) continue; if (!best || score >= best.score) best = { at: m.index + lead, end: m.index + m[0].length, score }; } };
  const alt = (a: string[]) => a.map(esc).join('|');
  if (bareNames.length) scan(new RegExp(`(^|\\s)(?:${alt(bareNames)})${END}`, 'g'), 2);
  scan(new RegExp(`(^|)${prefix}\\s*(?:${alt(names)})${END}`, 'g'), 3);
  return best;
};
const provNames = (p: string) => (p === BKK ? [BKK, 'กรุงเทพฯ', 'กรุงเทพ', 'กทม.', 'กทม'] : p === 'พระนครศรีอยุธยา' ? [p, 'อยุธยา'] : [p]);
/** "อ.เมือง" = "เมืองเชียงใหม่" ในฐานข้อมูล (ต้องมีคำนำหน้า) */
const distNames = (p: Place) => (p.district.startsWith('เมือง') ? [p.district, 'เมือง'] : [p.district]);

const tidy = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').replace(/^[\s,:;.\-–]+|[\s,:;\-–]+$/g, '');

/** คืน null ถ้าไม่ใช่ที่อยู่เต็ม (เช่น ลูกค้าพิมพ์แค่บ้านเลขที่) จะได้ไม่ไปยุ่งกับช่องที่พิมพ์อยู่ */
export function parseAddress(raw: string, places: Place[]): Parsed | null {
  let text = ` ${raw} `.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/,/g, ' ');
  const cut = (at: number, end: number) => { text = `${text.slice(0, at)} ${text.slice(end)}`; };

  let phone: string | undefined;
  const tel = /(^|[^\d/])(?:(?:เบอร์มือถือ|เบอร์โทรศัพท์|เบอร์โทร|เบอร์|โทรศัพท์|โทร|มือถือ|tel|phone)\s*[.:]*\s*)?(?:\+?66[\s-]*|0)([689](?:[\s-]*\d){8})(?![\d/])/i.exec(text);
  if (tel) { phone = `0${tel[2].replace(/\D/g, '')}`; cut(tel.index + tel[1].length, tel.index + tel[0].length); }

  // รหัสไปรษณีย์: ตัวเลข 5 หลักตัวท้ายสุดที่มีอยู่จริง
  let postcode: string | undefined, near: Place[] = [];
  for (const m of [...text.matchAll(/(^|[^\d/])(?:รหัสไปรษณีย์\s*[.:]*\s*|ปณ\.?\s*)?([1-9]\d{4})(?![\d/])/g)].reverse()) {
    near = places.filter((p) => p.zips.includes(m[2]));
    if (near.length) { postcode = m[2]; cut(m.index + m[1].length, m.index + m[0].length); break; }
  }

  // ตำบล/อำเภอ/จังหวัด: เลือกที่ชื่อตรงมากที่สุด · รหัสไปรษณีย์ผิดแต่ชื่อถูกครบ ให้เชื่อชื่อ
  const memo = new Map<string, Hit | null>();
  const look = (kind: string, names: string[], prefix: string, bare?: string[]) => {
    const k = kind + names[0];
    if (!memo.has(k)) memo.set(k, names.some((n) => text.includes(n)) ? find(text, names, prefix, bare) : null);
    return memo.get(k)!;
  };
  const rate = (list: Place[]) => {
    let top = 0, win: { p: Place; s: Hit | null; d: Hit | null; v: Hit | null }[] = [];
    for (const p of list) {
      const s = look('s', [p.subdistrict], SUB), d = look('d', distNames(p), DIST, [p.district]), v = look('v', provNames(p.province), PROV);
      // ชื่อเดียวกันนับครั้งเดียว: "เขตห้วยขวาง" คำเดียวไม่ใช่ทั้งแขวงและเขต
      const sOk = s && !(d && s.at < d.end && d.at < s.end) ? s : null;
      const n = (sOk ? 10 + sOk.score : 0) + (d ? 10 + d.score : 0) + (v ? 5 : 0);
      if (n > top) { top = n; win = [{ p, s: sOk, d, v }]; } else if (n && n === top) win.push({ p, s: sOk, d, v });
    }
    return { top, win };
  };
  let r = rate(near);
  if (!r.win.some((w) => w.s && w.d)) {
    const all = rate(places);
    const sure = all.win.length === 1 && all.win[0].s && all.win[0].d && all.win[0].v;
    if (!postcode || sure) { r = all; if (sure && postcode && !all.win[0].p.zips.includes(postcode)) postcode = undefined; }
  }

  const out: Parsed = { address: '' };
  const same = <K extends 'subdistrict' | 'district' | 'province'>(k: K, list: Place[]) => (list.length && list.every((p) => p[k] === list[0][k]) ? list[0][k] : undefined);
  const spans: Hit[] = [];
  const won = r.win.map((w) => w.p);
  if (r.win.length) {
    const w = r.win[0];
    out.province = w.v || w.d ? same('province', won) : undefined;
    if (w.v) spans.push(w.v);
    if (out.province && w.d) { out.district = same('district', won); if (out.district) spans.push(w.d); }
    if (out.district && w.s) { out.subdistrict = same('subdistrict', won); if (out.subdistrict) spans.push(w.s); }
    if (!postcode && out.subdistrict && w.p.zips.length === 1) postcode = w.p.zips[0];
  }
  if (!out.province) out.province = same('province', near);

  // เป็นที่อยู่เต็มเมื่อรู้พื้นที่จริง: มีรหัสไปรษณีย์ หรือรู้ถึงอำเภอ
  if (!postcode && !out.district) return null;
  for (const s of spans.sort((a, b) => b.at - a.at)) cut(s.at, s.end);
  text = text.replace(/ประเทศไทย|(?:^|\s)thailand(?=\s|$)/gi, ' ');

  // ชื่อผู้รับ: ข้อความก่อนตัวเลขตัวแรก ที่ไม่มีคำบอกที่อยู่
  const label = /(?:ที่อยู่สำหรับจัดส่ง|ที่อยู่จัดส่ง|ที่อยู่)\s*[.:]*\s*/;
  const lead = /^\s*(?:ชื่อ-นามสกุล|ชื่อ-สกุล|ชื่อผู้รับ|ชื่อ|ผู้รับ|ส่งที่|ส่งถึง|จัดส่งที่)\s*[.:]*\s*/;
  text = text.replace(lead, '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  let head = lines.length > 1 && !/\d/.test(lines[0]) ? lines[0] : (/^[^\d\n]*/.exec(text.trimStart())?.[0] ?? '');
  const lab = label.exec(head); if (lab) head = head.slice(0, lab.index);
  const kw = PLACE_WORD.exec(head);
  // "สมชาย ใจดี หมู่บ้านสุขใจ 99/1": ตัดชื่อก่อนคำบอกที่อยู่ เฉพาะเมื่อคำนั้นขึ้นต้นคำใหม่
  if (kw) head = kw.index > 0 && /\s/.test(head[kw.index - 1]) ? head.slice(0, kw.index) : '';
  const name = tidy(head);
  if (name.length >= 2 && name.length <= 60 && name.split(/\s+/).length <= 5 && !/^(?:เลขที่|เลข)/.test(name)) {
    out.name = name;
    text = text.trimStart().slice(head.length);
  }
  out.address = tidy(text.replace(lead, '').replace(new RegExp(`^\\s*${label.source}`), '').replace(/^\s*(?:บ้านเลขที่|เลขที่)\s*[.:]*\s*(?=\d)/, '')).replace(/\n/g, ' ');
  if (phone) out.phone = phone;
  if (postcode) out.postcode = postcode;
  return out;
}
