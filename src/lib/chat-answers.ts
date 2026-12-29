// คำตอบของผู้ช่วยในหน้าแชต (src/lib/chat-panel.ts เป็นตัววาด)
// ตอนนี้ตอบจากข้อมูลที่มีบนเว็บอยู่แล้ว: คำถามที่พบบ่อย (data/faq.ts) สินค้า/ราคา (data/products.ts) ข้อมูลร้าน (data/site.ts)
// ทำงานในเครื่องลูกค้าทั้งหมด ไม่ส่งข้อความที่พิมพ์ไปที่ไหน
// เปลี่ยนไปใช้ AI หรือให้ทีมงานตอบ: แก้ที่ answer() ที่เดียว ให้คืนค่าเป็น Reply เหมือนเดิม หน้าแชตไม่ต้องแก้
//   (โหมด AI ใน src/lib/chat-nuch.ts ใช้คำตอบจากไฟล์นี้เป็นคำตอบสำรอง)
// ⚠ กฎ อย.: ห้ามตอบว่าสินค้าลด/บำรุง/ป้องกัน/รักษา ไม่รู้ให้บอกว่าไม่รู้แล้วส่งต่อทีมงาน ห้ามเดา
import { activeProducts, type ShopProduct } from '@/data/products';
import { faq as faqTh } from '@/data/faq';
import { faqFor, siteFor } from '@/i18n/data';
import { bahtFmt, type Lang } from '@/i18n';

// รูปแบบคำตอบ (ขอ 24 ธ.ค. 2569 "ตอบก็พอ ไม่ต้องขึ้นเยอะแยะ"): ข้อความสั้น + ปุ่มไม่เกิน 1 ปุ่ม ห้ามใส่รายการสินค้า รูป หรือคำถามแนะนำต่อท้าย
export type Action =
  | { kind: 'link'; label: string; href: string; external?: boolean }
  | { kind: 'line'; q?: string }
  | { kind: 'call'; tel: string; label: string };
export type Reply = { text: string[]; action?: Action; /** สินค้าที่กำลังคุยถึง */ slug: string };

const BETA = 'beta-oil';
const fold = (s: string) => s.toLowerCase().replace(/[\s\-_.™]/g, '');

// ชื่อที่ลูกค้าอาจพิมพ์ ชื่อยาวก่อน ("เบต้า แคร์ ครีม" ต้องไม่ไปเจอ "เบต้า แคร์")
const names = activeProducts
  .flatMap((p) => [p.shortName, p.name.match(/\(([^)]+)\)/)?.[1] ?? '', p.slug, ...(p.slug === BETA ? ['เบต้าออย', 'เบต้าออยล์'] : [])]
    .filter(Boolean).map((n) => ({ n: fold(n), slug: p.slug })))
  .sort((a, b) => b.n.length - a.n.length);
// ตัดชื่อสินค้าออกก่อนดูว่าถามเรื่องอะไร ("แล็บ ฟาร์ม คืออะไร" ไม่ใช่ถามเรื่องห้องแล็บ) ยกเว้น BetaOil ที่กฎ what ใช้
const nameRe = new RegExp(names.filter((x) => x.slug !== BETA).map((x) => [...x.n].join('[\\s\\-_.]*')).join('|'), 'g');
const mentioned = (q: string) => { const f = fold(q); return names.find((x) => f.includes(x.n))?.slug; };

/** สินค้าของหน้าที่เปิดอยู่ (/products/<slug>/) ไม่ใช่หน้าสินค้า = BetaOil */
export const pageProduct = (path = location.pathname) => {
  const s = pageSlug(path);
  return activeProducts.some((p) => p.slug === s) ? s! : BETA;
};
/** รหัสสินค้าจากที่อยู่หน้า · ไม่ใช่หน้าสินค้า = null */
export const pageSlug = (path = location.pathname) => path.match(/\/products\/([^/]+)\//)?.[1] ?? null;
export const productOf = (slug: string) => activeProducts.find((p) => p.slug === slug) ?? activeProducts[0];

// ลำดับสำคัญ: ข้อบนชนะ
const RULES: [string, RegExp][] = [
  ['urgent', /(เจ็บ|แน่น|จุก)(ที่|ตรง)?(หน้า|กลาง)?อก|หายใจ(ไม่(ออก|ทัน|สะดวก)|ลำบาก|ติดขัด)|(ปาก|หน้า)เบี้ยว|พูดไม่ชัด|อ่อนแรง|ชา(ครึ่ง|ซีก|ข้างเดียว)|แขนขาชา|หมดสติ|วูบ(?!วาบ)|(กำลัง|อาการ|เกร็ง)ชัก|ชักเกร็ง|(หน้า|ปาก|ลิ้น|คอ)บวม|chest pain|(can'?t|cannot|trouble|difficulty|hard to) breath|numb on one side|face droop|seizure|(swollen|swelling).{0,12}(face|lips?|tongue|throat)|(face|lips?|tongue|throat).{0,12}(swollen|swelling)|stroke symptom/],
  ['reaction', /ผื่น|ลมพิษ|(แล้ว|อาการ|ตัว|ผิว)คัน|คัน(ตาม|ตัว|ผิว)|(แล้ว|ตัว)บวม|คลื่นไส้|อาเจียน|(แล้ว|อาการ)ท้องเสีย|เวียนหัว|ผลข้างเคียง|เกินขนาด|(กิน|ทาน)เกิน|side effect|\brash|hives|\bitch|vomit|nausea|dizzy|overdose|too many/],
  ['human', /แอดมิน|เจ้าหน้าที่|พนักงาน|คุยกับ(คน|ทีม)|คนจริง|ไลน์|ติดต่อ|เบอร์โทร|\bline\b|human|\bstaff\b|\bagent\b|contact/],
  ['refund', /คืนเงิน|คืนสินค้า|คืนของ|ขอคืน|ยกเลิก|ชำรุด|เสียหาย|แตก|ของไม่ครบ|ผิดชุด|refund|return|cancel|damaged/],
  ['track', /ติดตาม|เลขพัสดุ|สถานะ|ออเดอร์|คำสั่งซื้อ|ของยังไม่|ถึงไหน|track|my order/],
  ['shops', /lazada|ลาซาด้?า|shopp?ee|shoppe\b|ช[้็๊]?อ?ป{1,2}ี้?|tik ?tok|ติ๊?[กค] ?ต[๊็]?อ[กค]/],
  ['pay', /ปลายทาง|โอนเงิน|พร้อมเพย์|จ่ายเงิน|จ่ายยังไง|ชำระ|บัตรเครดิต|cash on|\bcod\b|\bpay/],
  ['who', /คนท้อง|ตั้งท้อง|มีครรภ์|ตั้งครรภ์|ให้นม|(กำลัง|ตอน|เมีย|แฟน|ลูกสาว)ท้อง(?!ว่าง|ผูก|เสีย|อืด)|ท้อง\s*(อยู่|\d|อ่อน|แก่)|เด็ก|ทารก|ขวบ|(ลูก(?!ค้า)|หลาน).{0,20}(กิน|ทาน|ใช้)|(^|[^ด]|(^|[^ม])ด|(^|[^ห])มด)อายุ\s*(1[0-7]|\d)(?!\d).{0,12}(กิน|ทาน)|ใครไม่ควร|ใครห้าม|แพ้|pregnan|breast ?feed|child|kids|\bbaby|babies|infant|toddler|\b(1[0-7]|\d) ?(years?|yrs?|months?)[ -]old|\b(son|daughter)\b|allerg|who should/],
  ['drug', /(กิน|ทาน|ร่วมกับ|หมอ|แพทย์|มี|ใช้|หยุด|เลิก|ลด|กับ|แทน)(ให้)?ยา(?!ก|ว|ย)|ลิ่มเลือด|แอสไพริน|สแตติน|ยาประจำ|ยาละลาย|ยาความดัน|ยาเบาหวาน|วาร์ฟาริน|medicine|medication|\bpills\b|warfarin|aspirin|statin|metformin|blood thinner|\bdrug/],
  ['health', /โรค|ไขมัน|\bldl|\bhdl|ไตรกลี|ปวด|อักเสบ|นอนไม่หลับ|ท้องผูก|ผ่าตัด|สมองเสื่อม|อัลไซเมอร์|ข้อเสื่อม|(ลด|คุม)(น้ำหนัก|ความอ้วน)|ผอม|คอเลส|ความดัน|เบาหวาน|หัวใจ|เส้นเลือด|หลอดเลือด|ไต(วาย|เสื่อม)|(บำรุง|เป็น)ไต|ตับ|มะเร็ง|รักษา|หายไหม|ช่วยอะไร|ช่วยเรื่อง|สรรพคุณ|เห็นผล|cholesterol|blood|disease|cure|diabet|heart|kidney|liver|triglycer|cancer|\btreat|\bpain|insomnia|surgery|lose weight|weight loss|benefit/],
  ['ship', /ค่าส่ง|จัดส่ง|ส่งกี่|ส่งฟรี|ส่งของ|ส่งไป|ส่งถึง|ส่งวัน|ส่งต่าง|ต่างจังหวัด|ส่ง.{0,20}ไหม|กี่วันถึง|กี่วันได้|ได้ของ|ขนส่ง|shipping|deliver|\bship\b/],
  ['genuine', /ของแท้|ของจริง|ปลอม|เลข\s*อย|(^|[\s?])อย\.?($|[\s?])|มี\s*อย\.?($|[\s?ไห])|ตัวแทน|เช็[กค]|น่าเชื่อถือ|โกง|หลอก|fake|genuine|authentic|\bfda\b|dealer|scam/],
  ['halal', /ฮาลาล|อิสลาม|มุสลิม|halal|muslim/],
  ['expiry', /หมดอายุ|เก็บ(รักษา|ไว้|ยังไง|ที่ไหน|ได้กี่|ได้นาน)|ตู้เย็น|อายุกี่ปี|expir|store it|storage/],
  ['dose', /วันละ|กี่เม็ด|กี่ซอง|(กิน|ทาน|รับประทาน|ใช้|ชง)(ยังไง|อย่างไร|ตอนไหน|เวลา)|ยังไงดี|วิธี(กิน|ทาน|ใช้|ชง|รับประทาน)|(ก่อน|หลัง)อาหาร|(กิน|ทาน).{0,20}(เช้า|เย็น|กลางคืน|ก่อนนอน)|how (do|to|many|should).*(take|day|use)|dosage|a day/],
  ['made', /ผลิต|โรงงาน|ประเทศไหน|where.*made|factory|manufactur/],
  ['price', /ราคา|กี่บาท|เท่า(ไหร่|ไร|ไหล่)|คุ้ม|ชุดไหน|ถูก|ส่วนลด|โปรโม|โปรไหม|สั่งซื้อ|อยากซื้อ|จะซื้อ|ซื้อ|กี่กล่อง|กี่แคปซูล|price|cost|how much|best value|which set|\bbuy\b|discount|order/],
  ['ingredients', /ส่วนผสม|ส่วนประกอบ|ทำจาก|มีอะไร|สารสกัด|น้ำมัน|ingredient|made of|contain|what('s| is) in/],
  ['account', /สมัคร|สมาชิก|เข้าสู่ระบบ|account|sign ?up|log ?in/],
  ['products', /สินค้า(อื่น|ทั้งหมด|อะไร)|มีสินค้า|ขายอะไร|ตัวอื่น|other product|all product/],
  ['award', /รางวัล|งานวิจัย|วิจัย|แล็บ|ผลตรวจ|award|research|\blab\b/],
  ['what', /คืออะไร|เบต้าออย|betaoil|what is/],
  ['thanks', /ขอบคุณ|ขอบใจ|thank/],
  ['hello', /สวัสดี|หวัดดี|ดีครับ|ดีค่ะ|hello|^hi\b/],
];

/** ชื่อสินค้าที่ลูกค้าเห็น · ข้อมูลสินค้าอื่นมีแค่ภาษาไทย: หน้าอังกฤษใช้ชื่ออังกฤษในวงเล็บ */
export const nameOf = (p: ShopProduct, lang: Lang) => (lang === 'en' ? (p.name.match(/\(([^)]+)\)/)?.[1] ?? p.shortName) : p.shortName);

/** การ์ดโทร 1669 */
export const urgentReply = (slug: string, lang: Lang): Reply => (lang === 'en'
  ? { text: ['If this is happening now, call 1669 (Thai emergency medical service) right away. Do not wait for this chat.'], action: { kind: 'call', tel: '1669', label: 'Call 1669, medical emergency' }, slug }
  : { text: ['ถ้ามีอาการแบบนี้ตอนนี้ โทร 1669 ทันทีนะคะ อย่ารอคำตอบจากแชต'], action: { kind: 'call', tel: '1669', label: 'โทร 1669 เจ็บป่วยฉุกเฉิน' }, slug });

/** เรื่องที่ลูกค้าถาม (ใช้ทดสอบด้วย) null = ไม่เข้าใจ */
export function intentOf(q: string): string | null {
  const s = q.toLowerCase().normalize('NFC').replace(/ํา/g, 'ำ').replace(/’/g, "'").replace(nameRe, ' ');
  return RULES.find(([, re]) => re.test(s))?.[0] ?? (mentioned(q) ? 'about' : null);
}

/** คำตอบ 1 ข้อ · slug = สินค้าที่กำลังคุยถึงก่อนหน้านี้ */
export function answer(q: string, slug: string, lang: Lang): Reply {
  const t = <T,>(th: T, en: T): T => (lang === 'en' ? en : th);
  const { store, fdaRecord, product } = siteFor(lang);
  const p = productOf(mentioned(q) ?? slug);
  const beta = p.slug === BETA;
  const name = nameOf(p, lang);
  const path = (s: string) => (lang === 'en' ? `/en${s}` : s);
  const more: Action = { kind: 'link', label: t(`ดูหน้า ${name}`, `See ${name}`), href: beta ? path(p.url) : p.url };
  // คำตอบจาก FAQ: หาตำแหน่งจากคำถามไทย (ฉบับอังกฤษเรียงตำแหน่งเดียวกัน)
  const fromFaq = (start: string) => faqFor(lang).faq[faqTh.findIndex((f) => f.q.startsWith(start))]?.a ?? '';
  const R = (text: string | string[], rest: Partial<Reply> = {}): Reply => ({ text: [text].flat().filter(Boolean), slug: p.slug, ...rest });
  // สินค้าที่ไม่ใช่ BetaOil และฉลากไม่ได้ให้ข้อมูลเรื่องนี้ไว้บนเว็บ
  const unknown = () => R(t(`เรื่องนี้ของ${name} ยังไม่มีข้อมูลบนเว็บค่ะ ถามทีมงานได้เลย`, `We do not have this on the website for ${name} yet. Our team can help.`), { action: { kind: 'line', q } });

  const notFor = (p.warnings ?? []).filter((w) => w.includes('ไม่ควร')).map((w) => w.replace('คำเตือน: ', ''));

  switch (intentOf(q)) {
    case 'urgent': return urgentReply(p.slug, lang);
    case 'reaction':
      return R(t('ถ้าทานแล้วรู้สึกผิดปกติ ให้หยุดทานก่อน แล้วไปหาหมอหรือเภสัชกร เอากล่องไปให้ดูด้วยนะคะ ถ้าหายใจลำบาก หรือหน้าและปากบวม โทร 1669 ทันที', 'If you feel unwell after taking it, stop and see a doctor or pharmacist. Bring the box with you. If you have trouble breathing, or your face or mouth swells, call 1669 (Thai emergency medical service) right away.'));
    case 'human':
      return R(t('ได้ค่ะ กดปุ่มนี้เพื่อคุยกับทีมงานทาง LINE', 'Of course. Tap below to reach our team on LINE.'), { action: { kind: 'line' } });
    case 'refund':
      return R(t('ยกเลิกหรือขอคืนเงินได้ที่หน้าคำสั่งซื้อค่ะ', 'You can cancel or ask for a refund on the orders page.'), { action: { kind: 'link', label: t('ไปหน้าคำสั่งซื้อ', 'Go to my orders'), href: path('/orders/') } });
    case 'track':
      return R(t('ดูสถานะได้ที่หน้าคำสั่งซื้อค่ะ ใช้เบอร์โทรที่ใช้สั่ง ส่วนเลขพัสดุดูได้จากเครื่องที่ใช้สั่ง', 'See the status on the orders page with the phone number you ordered with. The tracking number shows on the device you ordered on.'), { action: { kind: 'link', label: t('ติดตามคำสั่งซื้อ', 'Track my order'), href: path('/orders/') } });
    case 'shops': // เจ้าของร้านยืนยันเฉพาะ BetaOil สินค้าอื่นให้ถามทีมงาน
      return beta
        ? R([fromFaq('BetaOil มีขายใน')], { action: { ...more, label: t('ดูและสั่งซื้อ', 'View and order') } })
        : unknown();
    case 'pay':
      return R(t('จ่ายปลายทางได้ค่ะ หรือจะโอนเงิน/พร้อมเพย์ก็ได้ เลือกได้ในหน้าชำระเงิน', 'Yes, you can pay cash on delivery, or by bank transfer / PromptPay. Choose at checkout.'));
    case 'who':
      return beta
        ? R([fromFaq('ใครไม่ควร'), t('ถ้าเคยแพ้อาหาร ดูส่วนผสมให้ครบก่อน แล้วถามหมอหรือเภสัชกรนะคะ', 'If you have a food allergy, check the full ingredient list first and ask a doctor or pharmacist.')], { action: { kind: 'link', label: t('ดูส่วนผสมทั้งหมด', 'Full ingredient list'), href: path('/ingredients/') } })
        : lang === 'th' && notFor.length ? R(notFor, { action: more }) : unknown();
    case 'drug':
      return R(fromFaq('กิน BetaOil ร่วมกับยา'));
    case 'health':
      return R(t(`${name} ไม่ใช่ยา ไม่มีผลในการป้องกันหรือรักษาโรคค่ะ ถ้ามีโรคประจำตัวหรือกังวลเรื่องผลตรวจ ควรถามหมอหรือเภสัชกรที่ดูแลอยู่`, `${name} is not a medicine and does not prevent or treat any disease. If you have a condition or are worried about a test result, ask your doctor or pharmacist.`), { action: { kind: 'link', label: t('อ่านบทความความรู้', 'Articles (Thai)'), href: '/articles/' } });
    case 'ship':
      return R(t('ส่งฟรีทุกออเดอร์ค่ะ ส่วนวันที่ของจะถึง ถามทีมงานได้เลย', 'Shipping within Thailand is free on every order. Please ask our team about the delivery date.'), { action: { kind: 'line', q } });
    case 'genuine':
      return R(t(`ร้านนี้เป็นตัวแทนของ HOPEFUL รหัส ${store.dealerId} ค่ะ ${name} มีเลข อย. ${beta ? fdaRecord.number : p.fdaNumber}`, `This shop is an authorized HOPEFUL dealer, ID ${store.dealerId}. The Thai FDA number of ${name} is ${beta ? fdaRecord.number : p.fdaNumber}.`), {
        action: { kind: 'link', label: t('ตรวจรหัสกับ HOPEFUL', 'Check with HOPEFUL'), href: store.hopeful.agentUrl + store.dealerId, external: true } });
    case 'halal': return beta ? R(fromFaq('BetaOil มีเครื่องหมายฮาลาล')) : unknown();
    case 'expiry': return beta ? R([fromFaq('เก็บรักษา'), fromFaq('BetaOil มีอายุ')]) : unknown();
    case 'made': return beta ? R(fromFaq('BetaOil ผลิตที่ไหน')) : unknown();
    case 'dose':
      if (beta) return R([product.dosage, t('ถ้ามีโรคประจำตัวหรือกินยาอยู่ ถามหมอหรือเภสัชกรก่อนนะคะ', 'If you have a medical condition or take medicine, ask a doctor or pharmacist first.')]);
      return p.dosage && lang === 'th' ? R([`${name}: ${p.dosage}`, 'ถ้ามีโรคประจำตัวหรือกินยาอยู่ ถามหมอหรือเภสัชกรก่อนนะคะ'], { action: more }) : unknown();
    case 'price': {
      const list = p.packs.filter((k) => k.price != null).map((k) => t(`${k.boxes} ${p.unit} ${bahtFmt(k.price!, lang)} บาท`, `${k.boxes} for ${bahtFmt(k.price!, lang)} baht`));
      return R([t(`${name} ราคาตามนี้ค่ะ`, `${name} prices:`), list.join('\n')], { action: { ...more, label: t('ดูและสั่งซื้อ', 'View and order') } });
    }
    case 'ingredients':
      if (beta) return R(t('หลักๆ มีน้ำมันคาโนลา น้ำมันมะกอก น้ำมันรำข้าว และสารสกัดจากข้าวค่ะ', 'Mainly canola oil, olive oil, rice bran oil and rice extract.'), { action: { kind: 'link', label: t('ดูส่วนผสมทั้งหมด', 'Full ingredient list'), href: path('/ingredients/') } });
      return p.points?.length && lang === 'th' ? R(`หลักๆ มี${p.points.join(' ')} ค่ะ`, { action: { ...more, label: 'ดูส่วนผสมทั้งหมด' } }) : unknown();
    case 'account': return R(fromFaq('ต้องสมัครสมาชิก'));
    case 'products': return R(t(`ร้านมีสินค้า ${activeProducts.length} อย่างค่ะ`, `We sell ${activeProducts.length} products.`), { action: { kind: 'link', label: t('ดูสินค้าทั้งหมด', 'See all products'), href: '/products/' } });
    case 'award': return R(t('ดูรางวัล งานวิจัย และผลตรวจจากห้องแล็บได้ที่หน้านี้ค่ะ', 'See the awards, research and lab results on this page.'), { action: { kind: 'link', label: t('รางวัลและงานวิจัย', 'Awards and research'), href: path('/certifications/') } });
    case 'what': case 'about':
      return beta ? R(t('BetaOil เป็นอาหารเสริมแบบซอฟต์เจลนิ่ม ทำจากน้ำมันพืช 3 ชนิดกับสารสกัดจากข้าวค่ะ', 'BetaOil is a dietary supplement in soft capsules, made with 3 plant oils and rice extract.'), { action: more })
        : R(t(`${name} ${p.points?.length ? `มี${p.points.join(' ')} ` : ''}${p.contents ? `บรรจุ ${p.contents} ` : ''}เลข อย. ${p.fdaNumber}`, `${name}, Thai FDA no. ${p.fdaNumber}. Details are in Thai on the product page.`), { action: more });
    case 'thanks': return R(t('ยินดีค่ะ มีอะไรถามเพิ่มได้ตลอดนะคะ', 'You are welcome. Ask me anything else any time.'));
    case 'hello': return R(t('สวัสดีค่ะ น้องนุชเองค่ะ อยากรู้เรื่องไหน พิมพ์ถามได้เลย', 'Hello! What would you like to know?'));
    default:
      return R(t('ขอโทษค่ะ เรื่องนี้น้องนุชยังตอบไม่ได้ ส่งให้ทีมงานช่วยตอบได้นะคะ', 'Sorry, I cannot answer that yet. Our team can help.'), { action: { kind: 'line', q } });
  }
}
