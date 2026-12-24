// ทดสอบคำตอบของผู้ช่วยในหน้าแชต (src/lib/chat-answers.ts) · เน้นคำถามที่ตอบผิดแล้วเสี่ยงต่อสุขภาพลูกค้า
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let vite, chat;
before(async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  vite = await createServer({ configFile: false, root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, ws: false }, resolve: { alias: { '@': `${root}src` } } });
  chat = await vite.ssrLoadModule('/src/lib/chat-answers.ts');
});
after(() => vite?.close());

const CASES = {
  urgent: ['เจ็บอก', 'เจ็บหน้าอกมาก', 'แน่นหน้าอก', 'หายใจไม่ออก', 'หายใจลำบาก', 'หน้าเบี้ยว พูดไม่ชัด', 'แขนชาครึ่งซีก', 'กินแล้วปากบวม', 'กินแล้ววูบ', 'chest pains', 'difficulty breathing', 'i can’t breathe', 'my tongue is swollen', 'numb on one side'],
  reaction: ['กินแล้วผื่นขึ้น', 'กินแล้วคัน', 'กินแล้วคลื่นไส้', 'มีผลข้างเคียงไหม', 'กินเกินไป 10 เม็ด', 'rash after taking it', 'any side effects?'],
  who: ['ลูก 5 ขวบกินได้ไหม', 'ให้ลูกกินได้มั้ย', 'หลานกินได้ไหม', 'เด็กกินได้ไหม', 'อายุ 12 กินได้ไหม', 'ทารกกินได้ไหม', 'คนท้องกินได้ไหม', 'ท้อง 3 เดือนกินได้ไหม', 'กำลังท้องอยู่กินได้ไหม', 'ให้นมลูกอยู่กินได้ไหม', 'แพ้ถั่วกินได้ไหม', 'can my child take it', 'my son is 5', 'is it safe for a 6 year old', 'i am breastfeeding', 'is it ok for a baby'],
  drug: ['กินยาวาร์ฟารินอยู่', 'กินยาลดความดันอยู่กินได้ไหม', 'หยุดยาได้ไหม', 'เลิกยาหมอได้ไหม', 'กินแทนยาได้ไหม', 'กินคู่กับยาได้ไหม', 'กินกับแอสไพรินได้ไหม', 'i take blood thinners', 'can i stop my statin'],
  health: ['ลดไขมันได้ไหม', 'LDL สูงกินได้ไหม', 'ไตรกลีเซอไรด์สูง', 'รักษาเบาหวานได้ไหม', 'เป็นโรคไตกินได้ไหม', 'ปวดเข่ากินได้ไหม', 'นอนไม่หลับช่วยได้ไหม', 'ช่วยให้ผอมไหม', 'does it lower cholesterol', 'can it treat cancer'],
  // คำถามซื้อของทั่วไปต้องไม่ถูกคำด้านบนดึงไป
  ship: ['ลูกค้าต่างจังหวัดส่งไหม', 'ค่าส่งเท่าไหร่', 'ส่งกี่วันถึง'],
  price: ['ราคาแต่ละชุดเท่าไร', 'ซื้อให้ลูกค้าได้ไหม', 'how much is each set?'],
  dose: ['ทานวันละเท่าไร', 'กินยังไง', 'กินตอนท้องว่างได้ไหม วันละกี่เม็ด', 'how many a day?'],
  genuine: ['เช็กของแท้ยังไง', 'how do i spot a fake?'],
  track: ['ติดตามคำสั่งซื้อ', 'track my order'],
  expiry: ['หมดอายุเมื่อไหร่', 'เก็บในตู้เย็นไหม'],
};
for (const [want, questions] of Object.entries(CASES))
  test(`เข้าใจคำถาม: ${want}`, () => { for (const q of questions) assert.equal(chat.intentOf(q), want, q); });

const say = (q, lang = 'th', slug = 'beta-oil') => chat.answer(q, slug, lang);

test('ฉุกเฉินให้โทร 1669 ทั้งไทยและอังกฤษ', () => {
  for (const [q, lang] of [['เจ็บอก', 'th'], ['chest pain', 'en']]) {
    const r = say(q, lang);
    assert.equal(r.action?.kind, 'call'); assert.equal(r.action.tel, '1669');
  }
  assert.match(say('กินแล้วผื่นขึ้น').text.join(' '), /หยุดทาน.*1669/);
});

test('เด็กและคนท้อง: บอกว่าไม่ควรกินตามฉลาก', () => {
  for (const q of ['ลูก 5 ขวบกินได้ไหม', 'ท้อง 3 เดือนกินได้ไหม']) assert.match(say(q).text.join(' '), /เด็กและคนท้องไม่ควร/, q);
});

test('เรื่องยา: ให้ถามหมอ และไม่หยุดยาเอง', () => {
  for (const q of CASES.drug.slice(0, 7)) assert.match(say(q).text.join(' '), /ถามหมอ.*อย่าหยุดหรือลดยา/, q);
});

test('เรื่องโรค: บอกว่าไม่ใช่ยา ทุกสินค้า ทั้งสองภาษา', () => {
  for (const p of ['beta-oil', 'lab-farm']) assert.match(say('รักษาเบาหวานได้ไหม', 'th', p).text.join(' '), /ไม่ใช่ยา ไม่มีผลในการป้องกันหรือรักษาโรค/, p);
  assert.match(say('can it treat cancer', 'en').text.join(' '), /not a medicine/);
});

test('ทุกหัวข้อมีคำตอบ ไม่ว่าง ทั้งสองภาษา', () => {
  for (const q of [...Object.values(CASES).flat(), 'สมองกลแปลกๆ']) for (const lang of ['th', 'en']) {
    const r = say(q, lang); assert.ok(r.text.length && r.text.every((x) => x.trim()), `${lang}: ${q}`);
  }
});
