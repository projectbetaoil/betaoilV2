// หมวดตามอาการบนหน้ารวมสินค้า (src/data/concerns.ts): กดการ์ดแล้วเห็นเฉพาะสินค้าในหมวดนั้น
// ใช้: npm run build && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { concerns } from '../src/data/concerns.ts';
import { activeProducts } from '../src/data/products.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };

let server, browser, base;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const shown = (page) => page.$$eval('[data-grid] > li:not([hidden]) a', (as) => as.map((a) => a.getAttribute('href').split('/').at(-2)).sort());

test('ทุกหมวดชี้ไปสินค้าที่ขายอยู่จริง', () => {
  const live = new Set(activeProducts.map((p) => p.slug));
  for (const c of concerns) for (const s of c.slugs) assert.ok(live.has(s), `${c.id}: ${s}`);
});

test('กดการ์ดหมวดแต่ละใบ เห็นสินค้าตรงตามรายการ และเปิดลิงก์เดิมได้หมวดเดิม', async (t) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'th-TH' });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(`${base}/products/`);
  assert.equal((await shown(page)).length, activeProducts.length);
  for (const c of concerns) {
    await page.locator(`[data-tile="${c.id}"]`).click();
    assert.deepEqual(await shown(page), [...c.slugs].sort(), c.id);
    assert.deepEqual(await page.locator('[data-note]:visible').allInnerTexts(), c.note ? [c.note] : [], c.id);
    assert.equal(new URL(page.url()).searchParams.get('cat'), c.id);
  }
  await page.goto(`${base}/products/?cat=sugar`);
  assert.deepEqual(await shown(page), [...concerns.find((c) => c.id === 'sugar').slugs].sort());
  await page.goto(`${base}/products/?cat=${encodeURIComponent('ผลิตภัณฑ์เสริมอาหาร')}`);
  assert.equal((await shown(page)).length, activeProducts.length);
});
