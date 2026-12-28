// วาดน้ำมันเบต้าออยล์ไหลเข้ามาจากซ้าย (ภาพจำลอง) ของฉากเส้นเลือดหน้าแรก เก็บเป็นภาพเรียงเฟรม 4 คอลัมน์ × 11 แถว (เฟรมละ 720×360)
// เฟรม 0–27 = หัวน้ำมันไหลจากขอบซ้ายไปถึงขอบขวา · เฟรม 28–43 = สายน้ำมันไหลวนซ้ำ (ต่อกันได้ไม่สะดุด)
// ใช้: node scripts/bake-oil-pour.mjs → public/images/design/flow/oil-pour.webp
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
const W = 720, H = 360, cols = 4;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${srv.address().port}/scripts/bake-oil-pour.html?w=${W}&h=${H}`);
await page.waitForFunction(() => window.ready, null, { timeout: 90000 });
const frames = [...Array(28)].map((_, i) => [(i + 1) / 28, 0]).concat([...Array(16)].map((_, i) => [1, i / 16]));
const parts = [];
for (const [i, f] of frames.entries()) {
  const url = await page.evaluate(([t, l]) => window.frame(t, l), f);
  parts.push({ input: Buffer.from(url.split(',')[1], 'base64'), left: (i % cols) * W, top: Math.floor(i / cols) * H });
}
await b.close(); srv.close();
mkdirSync(out, { recursive: true });
const sheet = sharp({ create: { width: W * cols, height: H * Math.ceil(frames.length / cols), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts);
console.log((await sheet.webp({ quality: 80, effort: 6 }).toFile(`${out}oil-pour.webp`)).size);
