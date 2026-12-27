// วาดเม็ดซอฟต์เจลละลาย (ภาพจำลอง) ของฉากเส้นเลือดหน้าแรก เก็บเป็นภาพเรียงเฟรม 4 คอลัมน์ × 7 แถว (เฟรมละ 640×400)
// เฟรม 0–19 = เม็ดนิ่มลง → รอยต่อปริ → น้ำมันไหลออก → เปลือกเจลยุบแล้วละลายหาย · เฟรม 20–27 = สายน้ำมันไหลวนซ้ำ (ต่อกันได้ไม่สะดุด)
// ใช้: node scripts/bake-gel-melt.mjs → public/images/design/flow/gel-melt.webp
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('..', import.meta.url), out = new URL('public/images/design/flow/', root).pathname;
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  try { r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(readFileSync(new URL('.' + p, root))); }
  catch { r.statusCode = 404; r.end(); }
}).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${srv.address().port}/scripts/bake-gel-melt.html?w=640&h=400`);
await page.waitForFunction(() => window.ready, null, { timeout: 90000 });
const frames = [...Array(20)].map((_, i) => [i / 19, 0]).concat([...Array(8)].map((_, i) => [1, i / 8]));
const W = 640, H = 400, cols = 4, parts = [];
for (const [i, f] of frames.entries()) {
  const url = await page.evaluate(([t, l]) => window.frame(t, l), f);
  parts.push({ input: Buffer.from(url.split(',')[1], 'base64'), left: (i % cols) * W, top: Math.floor(i / cols) * H });
}
await b.close(); srv.close();
mkdirSync(out, { recursive: true });
const sheet = sharp({ create: { width: W * cols, height: H * Math.ceil(frames.length / cols), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts);
console.log((await sheet.webp({ quality: 80, effort: 6 }).toFile(`${out}gel-melt.webp`)).size);
