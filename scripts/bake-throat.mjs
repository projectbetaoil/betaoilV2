// วาดภาพหลอดอาหาร (ภาพจำลอง) ของฉาก "กลืนเบต้าออยล์" หน้าแรก เก็บเป็นภาพนิ่ง เว็บจริงจึงไม่ต้องโหลด 3D ในฉากนี้
// ใช้: node scripts/bake-throat.mjs → public/images/design/swallow/throat-{840,1440}.{avif,webp}
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('..', import.meta.url), out = new URL('public/images/design/swallow/', root).pathname;
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  try { r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(readFileSync(new URL('.' + p, root))); }
  catch { r.statusCode = 404; r.end(); }
}).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${srv.address().port}/scripts/bake-throat.html?pu=360`);
await page.waitForFunction(() => window.done, null, { timeout: 90000 });
const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
await b.close(); srv.close();

// ขอบทุกด้านจางเป็นใส ต่อกับพื้นครีมของฉากได้ไม่มีขอบตัด
const W = 1440, H = 2520;
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
<linearGradient id="v" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".09" stop-color="#fff"/><stop offset=".84" stop-color="#fff"/><stop offset=".99" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="h"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".2" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="m"><rect width="${W}" height="${H}" fill="url(#v)"/></mask></defs><rect width="${W}" height="${H}" fill="url(#h)" mask="url(#m)"/></svg>`);
const png = await sharp(Buffer.from(url.split(',')[1], 'base64')).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
mkdirSync(out, { recursive: true });
for (const w of [840, 1440]) {
  const im = sharp(png).resize(w);
  console.log(w, (await im.clone().avif({ quality: 52 }).toFile(`${out}throat-${w}.avif`)).size, (await im.clone().webp({ quality: 80 }).toFile(`${out}throat-${w}.webp`)).size);
}
