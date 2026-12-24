// คำตอบของผู้ช่วยในหน้าแชต (src/lib/chat-panel.ts เป็นตัววาด)
// ตอนนี้ตอบจากข้อมูลที่มีบนเว็บอยู่แล้ว: คำถามที่พบบ่อย (data/faq.ts) สินค้า/ราคา (data/products.ts) ข้อมูลร้าน (data/site.ts)
// ทำงานในเครื่องลูกค้าทั้งหมด ไม่ส่งข้อความที่พิมพ์ไปที่ไหน
// เปลี่ยนไปใช้ AI หรือให้ทีมงานตอบ: แก้ที่ answer() ที่เดียว ให้คืนค่าเป็น Reply เหมือนเดิม หน้าแชตไม่ต้องแก้
//   ⚠ ถ้าจะส่งข้อความออกจากเครื่องลูกค้า ต้องแก้ /privacy/ และข้อความบนหน้าแรกของแชต (NOTE ใน chat-panel.ts) ก่อน
// ⚠ กฎ อย.: ห้ามตอบว่าสินค้าลด/บำรุง/ป้องกัน/รักษา ไม่รู้ให้บอกว่าไม่รู้แล้วส่งต่อทีมงาน ห้ามเดา
import { activeProducts, type ShopProduct } from '@/data/products';
import { faq as faqTh } from '@/data/faq';
import { faqFor, siteFor } from '@/i18n/data';
import { bahtFmt, type Lang } from '@/i18n';

export type Card =
  | { kind: 'packs'; slug: string }
  | { kind: 'products' }
  | { kind: 'facts'; rows: [string, string][] }
  | { kind: 'line'; q?: string }
  | { kind: 'call'; tel: string; label: string };
export type Link = { label: string; href: string; external?: boolean };
export type Reply = { text: string[]; card?: Card; links?: Link[]; chips?: string[]; /** สินค้าที่กำลังคุยถึง */ slug: string };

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
  const s = path.match(/\/products\/([^/]+)\//)?.[1];
  return activeProducts.some((p) => p.slug === s) ? s! : BETA;
};
export const productOf = (slug: string) => activeProducts.find((p) => p.slug === slug) ?? activeProducts[0];

// ลำดับสำคัญ: ข้อบนชนะ
const RULES: [string, RegExp][] = [
  ['urgent', /(เจ็บ|แน่น|จุก)(ที่)?หน้าอก|หายใจไม่(ออก|ทัน)|ปากเบี้ยว|พูดไม่ชัด|อ่อนแรง|หมดสติ|chest pain|can'?t breathe|stroke symptom/],
  ['human', /แอดมิน|เจ้าหน้าที่|พนักงาน|คุยกับ(คน|ทีม)|คนจริง|ไลน์|ติดต่อ|เบอร์โทร|\bline\b|human|\bstaff\b|\bagent\b|contact/],
  ['refund', /คืนเงิน|คืนสินค้า|คืนของ|ขอคืน|ยกเลิก|ชำรุด|เสียหาย|แตก|ของไม่ครบ|ผิดชุด|refund|return|cancel|damaged/],
  ['track', /ติดตาม|เลขพัสดุ|สถานะ|ออเดอร์|คำสั่งซื้อ|ของยังไม่|ถึงไหน|track|my order/],
  ['pay', /ปลายทาง|โอนเงิน|พร้อมเพย์|จ่ายเงิน|จ่ายยังไง|ชำระ|บัตรเครดิต|cash on|\bcod\b|\bpay/],
  ['who', /คนท้อง|ตั้งท้อง|มีครรภ์|ตั้งครรภ์|ให้นม|เด็ก|ใครไม่ควร|ใครห้าม|แพ้|pregnan|child|kids|allerg|who should/],
  ['drug', /(กิน|ทาน|ร่วมกับ|หมอ|แพทย์|มี|ใช้|หยุด|เลิก|ลด)(ให้)?ยา(?!ก|ว)|ยาประจำ|ยาละลาย|ยาความดัน|ยาเบาหวาน|วาร์ฟาริน|medicine|medication|warfarin|\bdrug/],
  ['health', /โรค|ไขมัน|คอเลส|ความดัน|เบาหวาน|หัวใจ|เส้นเลือด|หลอดเลือด|ไต(วาย|เสื่อม)|(บำรุง|เป็น)ไต|ตับ|มะเร็ง|รักษา|หายไหม|ช่วยอะไร|ช่วยเรื่อง|สรรพคุณ|เห็นผล|cholesterol|blood|disease|cure|diabet|heart|kidney|liver|benefit/],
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

/** เรื่องที่ลูกค้าถาม (ใช้ทดสอบด้วย) null = ไม่เข้าใจ */
export function intentOf(q: string): string | null {
  const s = q.toLowerCase().normalize('NFC').replace(/ํา/g, 'ำ').replace(nameRe, ' ');
  return RULES.find(([, re]) => re.test(s))?.[0] ?? (mentioned(q) ? 'about' : null);
}

const perBox = (p: ShopProduct) => p.packs.filter((k): k is typeof k & { price: number } => k.price != null).map((k) => ({ ...k, each: Math.round(k.price / k.boxes) }));

/** คำตอบ 1 ข้อ · slug = สินค้าที่กำลังคุยถึงก่อนหน้านี้ */
export function answer(q: string, slug: string, lang: Lang): Reply {
  const t = <T,>(th: T, en: T): T => (lang === 'en' ? en : th);
  const { store, fdaRecord, product, brand } = siteFor(lang);
  const p = productOf(mentioned(q) ?? slug);
  const beta = p.slug === BETA;
  // ข้อมูลสินค้าอื่นมีแค่ภาษาไทย: หน้าอังกฤษใช้ชื่ออังกฤษในวงเล็บ
  const name = lang === 'en' ? (p.name.match(/\(([^)]+)\)/)?.[1] ?? p.shortName) : p.shortName;
  const path = (s: string) => (lang === 'en' ? `/en${s}` : s);
  const more: Link = { label: t(`ดูหน้า ${name}`, `See ${name}`), href: beta ? path(p.url) : p.url };
  // คำตอบจาก FAQ: หาตำแหน่งจากคำถามไทย (ฉบับอังกฤษเรียงตำแหน่งเดียวกัน)
  const fromFaq = (start: string) => faqFor(lang).faq[faqTh.findIndex((f) => f.q.startsWith(start))]?.a ?? '';
  const C = {
    price: t('ราคาแต่ละชุด', 'Prices'), dose: t('ทานวันละเท่าไร', 'How many a day?'), genuine: t('เช็กของแท้ยังไง', 'How do I spot a fake?'),
    ship: t('ค่าส่งเท่าไร', 'Shipping fee'), pay: t('จ่ายปลายทางได้ไหม', 'Can I pay on delivery?'), ing: t('มีส่วนผสมอะไร', 'What is in it?'),
    who: t('ใครไม่ควรทาน', 'Who should not take it?'), track: t('ติดตามคำสั่งซื้อ', 'Track my order'), human: t('คุยกับทีมงาน', 'Talk to staff'),
  };
  const R = (text: string | string[], rest: Partial<Reply> = {}): Reply => ({ text: [text].flat().filter(Boolean), slug: p.slug, ...rest });
  // สินค้าที่ไม่ใช่ BetaOil และฉลากไม่ได้ให้ข้อมูลเรื่องนี้ไว้บนเว็บ
  const unknown = () => R(t(`เรื่องนี้ของ${name} ยังไม่มีข้อมูลบนเว็บค่ะ ถามทีมงานได้เลย`, `We do not have this on the website for ${name} yet. Our team can help.`), { card: { kind: 'line', q }, links: [more] });

  switch (intentOf(q)) {
    case 'urgent':
      return R(t('ถ้ามีอาการแบบนี้ตอนนี้ โทร 1669 ทันทีนะคะ อย่ารอคำตอบจากแชต', 'If this is happening now, call 1669 (Thai emergency medical service) right away. Do not wait for this chat.'), { card: { kind: 'call', tel: '1669', label: t('โทร 1669 เจ็บป่วยฉุกเฉิน', 'Call 1669, medical emergency') } });
    case 'human':
      return R(t('ได้ค่ะ กดปุ่มนี้เพื่อคุยกับทีมงานทาง LINE', 'Of course. Tap below to reach our team on LINE.'), { card: { kind: 'line' } });
    case 'refund':
      return R(t('ยกเลิกหรือขอคืนเงินได้จากหน้าคำสั่งซื้อค่ะ ถ้าของเสียหาย ไม่ครบ หรือไม่ตรงกับที่สั่ง ส่งเลขคำสั่งซื้อและรูปสินค้าให้ทีมงานทาง LINE', 'You can cancel or ask for a refund on the orders page. If an item is damaged, missing or wrong, send our team your order number and a photo on LINE.'), { links: [{ label: t('ไปหน้าคำสั่งซื้อ', 'Go to my orders'), href: path('/orders/') }], card: { kind: 'line' } });
    case 'track':
      return R(t('ดูสถานะและเลขพัสดุได้ที่หน้าคำสั่งซื้อค่ะ ใช้เลขที่ขึ้นต้นด้วย BO- กับเบอร์โทรที่ใช้สั่ง', 'See the status and tracking number on the orders page. You need your order number (starts with BO-) and the phone number you ordered with.'), { links: [{ label: t('ติดตามคำสั่งซื้อ', 'Track my order'), href: path('/orders/') }], chips: [C.human] });
    case 'pay':
      return R(t('จ่ายปลายทางได้ค่ะ หรือจะโอนเงิน/พร้อมเพย์ก็ได้ เลือกได้ในหน้าชำระเงิน', 'Yes, you can pay cash on delivery, or by bank transfer / PromptPay. Choose at checkout.'), { chips: [C.price, C.ship, C.track] });
    case 'who':
      return beta
        ? R([fromFaq('ใครไม่ควร'), t('ถ้าเคยแพ้อาหาร ดูส่วนผสมให้ครบก่อน แล้วถามหมอหรือเภสัชกรนะคะ', 'If you have a food allergy, check the full ingredient list first and ask a doctor or pharmacist.')], { links: [{ label: t('ดูส่วนผสมทั้งหมด', 'Full ingredient list'), href: path('/ingredients/') }], chips: [C.dose, C.ing] })
        : p.warnings?.length && lang === 'th' ? R(p.warnings, { links: [more], chips: [C.dose, C.ing] }) : unknown();
    case 'drug':
      return R(fromFaq('กิน BetaOil ร่วมกับยา'), { chips: [C.who, C.ing, C.human] });
    case 'health':
      return R(t(`${name} ไม่ใช่ยา ไม่มีผลในการป้องกันหรือรักษาโรคค่ะ ถ้ามีโรคประจำตัวหรือกังวลเรื่องผลตรวจ ควรถามหมอหรือเภสัชกรที่ดูแลอยู่`, `${name} is not a medicine and does not prevent or treat any disease. If you have a condition or are worried about a test result, ask your doctor or pharmacist.`), { links: [{ label: t('อ่านบทความความรู้', 'Articles (Thai)'), href: '/articles/' }], chips: [C.ing, C.who] });
    case 'ship':
      return R(t('ร้านจะแจ้งค่าส่งให้ยืนยันก่อนชำระเงินค่ะ ส่วนวันที่ของจะถึง บนเว็บยังไม่มีกำหนดแน่นอน ถามทีมงานได้เลย', 'The store confirms the shipping fee with you before you pay. There is no fixed delivery time on the website yet, so please ask our team.'), { card: { kind: 'line', q }, chips: [C.pay, C.track] });
    case 'genuine':
      return R(t(`ร้านนี้คือ ${store.legalName} ตัวแทนจำหน่ายของ HOPEFUL ค่ะ เอาเลขด้านล่างไปตรวจเองได้`, `This shop is ${store.legalName}, an authorized HOPEFUL dealer. You can check these numbers yourself.`), {
        card: { kind: 'facts', rows: [[t('รหัสตัวแทน', 'Dealer ID'), store.dealerId], [t('เลขทะเบียนบริษัท', 'Company reg. no.'), store.registrationNo], [t(`เลข อย. ${name}`, `${name} FDA no.`), beta ? fdaRecord.number : p.fdaNumber]] },
        links: [{ label: t('ตรวจรหัสกับ HOPEFUL', 'Check with HOPEFUL'), href: store.hopeful.agentUrl + store.dealerId, external: true }], chips: [C.price, C.pay] });
    case 'halal': return beta ? R(fromFaq('BetaOil มีเครื่องหมายฮาลาล'), { chips: [C.ing, C.price] }) : unknown();
    case 'expiry': return beta ? R([fromFaq('เก็บรักษา'), fromFaq('BetaOil มีอายุ')], { chips: [C.dose, C.price] }) : unknown();
    case 'made': return beta ? R(fromFaq('BetaOil ผลิตที่ไหน'), { chips: [C.genuine, C.ing] }) : unknown();
    case 'dose':
      if (beta) return R([product.dosage, t('ถ้ามีโรคประจำตัวหรือกินยาอยู่ ถามหมอหรือเภสัชกรก่อนนะคะ', 'If you have a medical condition or take medicine, ask a doctor or pharmacist first.')], { chips: [C.who, C.price, C.ing] });
      return p.dosage && lang === 'th' ? R([`${name}: ${p.dosage}`, 'ถ้ามีโรคประจำตัวหรือกินยาอยู่ ถามหมอหรือเภสัชกรก่อนนะคะ'], { links: [more], chips: [C.who, C.price, C.ing] }) : unknown();
    case 'price': {
      const ks = perBox(p), one = ks.find((k) => k.boxes === 1), best = ks.reduce((a, b) => (b.price / b.boxes < a.price / a.boxes ? b : a));
      const n = (x: number) => bahtFmt(x, lang);
      const u = p.unit;
      const text = one && best.boxes > 1
        ? t(`${name} ${one.boxes} ${u} ${n(one.price)} บาทค่ะ ถ้าคิดต่อ${u} ชุด ${best.boxes} ${u} ถูกที่สุด ตก${u}ละ ${n(best.each)} บาท`, `${name} is ${n(one.price)} baht for one. Per unit, the set of ${best.boxes} is cheapest at ${n(best.each)} baht each.`)
        : t(`ราคา${name}ค่ะ`, `${name} prices`);
      return R(text, { card: { kind: 'packs', slug: p.slug }, chips: [C.pay, C.ship, C.dose] });
    }
    case 'ingredients':
      if (beta) return R(fromFaq('ใน 1 แคปซูล'), { links: [{ label: t('ดูส่วนผสมทั้งหมด', 'Full ingredient list'), href: path('/ingredients/') }], chips: [C.who, C.dose] });
      return p.ingredients?.length && lang === 'th' ? R(`ส่วนประกอบสำคัญของ${name}ตามฉลากค่ะ`, { card: { kind: 'facts', rows: p.ingredients.map((x) => ['', x]) }, chips: [C.who, C.dose] }) : unknown();
    case 'account': return R(fromFaq('ต้องสมัครสมาชิก'), { chips: [C.price, C.pay] });
    case 'products': return R(t('ร้านมีสินค้าเหล่านี้ค่ะ กดดูรายละเอียดได้เลย', 'These are the products we sell. Tap one for details.'), { card: { kind: 'products' } });
    case 'award': return R(t('ดูรางวัล งานวิจัย และผลตรวจจากห้องแล็บได้ที่หน้านี้ค่ะ', 'See the awards, research and lab results on this page.'), { links: [{ label: t('รางวัลและงานวิจัย', 'Awards and research'), href: path('/certifications/') }], chips: [C.genuine, C.ing] });
    case 'what': case 'about':
      return beta ? R(fromFaq('BetaOil คืออะไร'), { links: [more], chips: [C.dose, C.price, C.genuine] })
        : R(t(`${name} ${p.points?.length ? `มี${p.points.join(' ')} ` : ''}${p.contents ? `บรรจุ ${p.contents} ` : ''}เลข อย. ${p.fdaNumber}`, `${name}, Thai FDA no. ${p.fdaNumber}. Details are in Thai on the product page.`), { links: [more], chips: [C.price, C.dose, C.ing] });
    case 'thanks': return R(t('ยินดีค่ะ มีอะไรถามเพิ่มได้ตลอดนะคะ', 'You are welcome. Ask me anything else any time.'));
    case 'hello': return R(t('สวัสดีค่ะ น้องนุชเองค่ะ อยากรู้เรื่องไหน พิมพ์ถามหรือกดเลือกได้เลย', 'Hello! Type a question or pick one below.'), { chips: [C.price, C.dose, C.genuine, C.pay] });
    default:
      return R(t(`ขอโทษค่ะ เรื่องนี้น้องนุชยังตอบไม่ได้ กดส่งคำถามนี้ให้ทีมงานทาง LINE ${brand.line.id} ได้เลย หรือเลือกเรื่องด้านล่าง`, `Sorry, I cannot answer that yet. You can send this question to our team on LINE ${brand.line.id}, or pick a topic below.`), { card: { kind: 'line', q }, chips: [C.price, C.dose, C.genuine, C.track] });
  }
}
