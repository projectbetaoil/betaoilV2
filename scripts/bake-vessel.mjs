// ฉากเส้นเลือดหน้าแรกแบบคลิปอ้างอิง (27 ธ.ค. 2569) วาดด้วย bake-vessel.html แล้วเก็บเป็นภาพทีละเฟรม
// เฟรม 00–39 = เรื่องตามการเลื่อน (เลือดไหล → น้ำมันไหลเข้ามาจากซ้าย) · เฟรม 40–51 = เลือดไหลวนซ้ำหลังน้ำมันไหลผ่าน (ต่อกันได้ไม่สะดุด)
// ใช้: node scripts/bake-vessel.mjs → public/images/design/flow/v/00.webp … 51.webp
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url), out = new URL('public/images/design/flow/v/', root).pathname;
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  try { r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(readFileSync(new URL('.' + p, root))); }
  catch { r.statusCode = 404; r.end(); }
}).listen(0);
const W = 1024, H = 512, POUR = 40, LOOP = 12;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${srv.address().port}/scripts/bake-vessel.html?w=${W}&h=${H}`);
await page.waitForFunction(() => window.ready, null, { timeout: 120000 });
mkdirSync(out, { recursive: true });
const frames = [...Array(POUR)].map((_, i) => [i / (POUR - 1), 0]).concat([...Array(LOOP)].map((_, i) => [1, i / LOOP]));
let total = 0;
for (const [i, f] of frames.entries()) {
  const url = await page.evaluate(([t, l]) => window.frame(t, l, 'webp', .72), f);
  const buf = Buffer.from(url.split(',')[1], 'base64'); total += buf.length;
  writeFileSync(`${out}${String(i).padStart(2, '0')}.webp`, buf);
}
await b.close(); srv.close();
console.log(frames.length, 'frames', Math.round(total / 1024), 'KB');
