// วาดเฟรมของฉาก "วิธีทาน → หลอดเลือด" (OilJourney) เก็บเป็นไฟล์ภาพล่วงหน้า
// ทำไม: ต้นฉบับ (source-v65.js) คำนวณทุกพิกเซลด้วย JS ทุกครั้งที่เลื่อน เฟรมละ 50-190 ms บนคอม หน้าเว็บจึงกระตุก
//   ภาพขึ้นกับตำแหน่งเลื่อนอย่างเดียว จึงวาดไว้ก่อนได้ หน้าเว็บแค่หยิบเฟรมมาแสดง
// ใช้: node scripts/journey/bake.mjs   (ราว 5 นาที · แก้ภาพให้แก้ source-v65.js แล้วรันใหม่)
// ผล: public/animations/journey/*.bin = [uint32 จำนวนเฟรม][uint32 ขนาดของแต่ละเฟรม...][ไฟล์ภาพ avif เรียงกัน] (little endian)
import { chromium } from 'playwright';
import sharp from 'sharp';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const here = new URL('.', import.meta.url), out = new URL('../../public/animations/journey/', here);
const only = process.argv[2]?.split(',');

// ⚠ ช่วงเวลา (t) และจำนวนเฟรมต้องตรงกับ SETS ใน src/lib/oilJourney.ts
const range = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const SETS = {
  hand: { times: range(0, 1, 21), q: 58 },                               // มือยกแคปซูล: lift 0-1
  film: { times: range(5.5, 11.099, 92), q: 42 }, // เม็ด → หยดน้ำมัน (หยุดก่อน 11.1 เพราะหลังจากนั้นต้นฉบับย้ายหยดน้ำมันไปวาดในชุด blood)
  'blood-wide': { times: range(11.1, 20, 104), q: 42, view: [1650, 600, 1] },
  'blood-tall': { times: range(11.1, 20, 104), q: 42, view: [390, 630, 2] },
};

const src = (await readFile(new URL('source-v65.js', here), 'utf8')).replace(
  'const reset=()=>',
  `window.bake={
    hand(lift){move(lift);return arm.toDataURL('image/png')},
    film(t){c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,1280,720);frame(t);const o=cv(880,720);o.getContext('2d').drawImage(c.canvas,0,0);return o.toDataURL('image/png')},
    view(t){render(t)}
  };
const reset=()=>`,
).replace('function render(){', 'function render(fixed){').replace('macro=S(5.8,7.01,t)', 'macro=1') // ตัดฉากลำคอออก (เจ้าของงานสั่ง 29 ธ.ค. 2569) เม็ดเริ่มบนพื้นหลังของฉากน้ำมันเลย
  .replace("t=track-1.6*S(1.43,3.94,track);", "t=typeof fixed==='number'?fixed:track-1.6*S(1.43,3.94,track);");
if (!src.includes('window.bake') || !src.includes('function render(fixed)') || !src.includes('typeof fixed') || !src.includes('macro=1')) throw new Error('ต่อเข้ากับ source-v65.js ไม่ได้ โค้ดต้นฉบับเปลี่ยน');

const browser = await chromium.launch();
await mkdir(out, { recursive: true });
for (const [name, { times, q, view = [1280, 720, 1] }] of Object.entries(SETS)) {
  if (only && !only.includes(name)) continue;
  const [width, height, deviceScaleFactor] = view;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.route('http://bake.local/**', (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><style>body{margin:0}[data-oil-view]{position:absolute;inset:0;container-type:size}</style><section data-journey-v65><div><div data-oil-view></div></div></section>' });
    return r.fulfill({ path: new URL('../../public' + p, here).pathname });
  });
  await page.goto('http://bake.local/');
  await page.addScriptTag({ content: src });
  await page.waitForFunction(() => window.bake);
  await page.evaluate(() => {
    const s = new CSSStyleSheet();
    s.replaceSync('.scene-content,#bloodText,#hint,nav,#meter{display:none!important}');
    const root = document.querySelector('[data-oil-view]').shadowRoot;
    root.adoptedStyleSheets = [s];
  });
  const files = [];
  for (const t of times) {
    let png;
    if (name.startsWith('blood')) {
      await page.evaluate((t) => { window.bake.view(t); }, t);
      png = await page.screenshot();
    } else {
      const url = await page.evaluate(([k, t]) => window.bake[k](t), [name, t]);
      png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    }
    files.push(await sharp(png).flatten({ background: '#fff9ed' }).avif({ quality: q, effort: 5, chromaSubsampling: name === 'hand' ? '4:4:4' : '4:2:0' }).toBuffer());
  }
  const head = new Uint32Array([files.length, ...files.map((f) => f.length)]);
  await writeFile(new URL(name + '.bin', out), Buffer.concat([Buffer.from(head.buffer), ...files]));
  console.log(name, files.length, 'เฟรม', Math.round(files.reduce((a, f) => a + f.length, 0) / 1024), 'KB');
  await page.close();
}
await browser.close();
