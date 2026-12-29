// ปุ่ม "ดูใบรับรองและผลตรวจ" บนหน้าแรก → หัวข้อมาตรฐานใน /certifications/ → ปุ่มกลับพามาตรงที่เดิม
// ใช้: npm run build && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };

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

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1280, height: 800 } };
async function open(t, path, options) {
  const ctx = await browser.newContext({ ...options, locale: 'th-TH' });
  t.after(() => ctx.close());
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(base + path);
  return page;
}
const btnTop = (page) => page.evaluate(() => document.querySelector('.lb-more a').getBoundingClientRect().top);

for (const [name, home, options, label] of [['มือถือ', '/', PHONE, 'กลับ'], ['คอม', '/', DESKTOP, 'กลับหน้าแรก'], ['อังกฤษ', '/en/', PHONE, 'Back']]) {
  test(`${name}: ไปหัวข้อมาตรฐาน สลับหัวข้อ แล้วกดกลับครั้งเดียวมาที่ปุ่มเดิม`, async (t) => {
    const page = await open(t, `${home}?q=low`, options);
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => scrollTo({ top: scrollY + document.querySelector('.lb-more a').getBoundingClientRect().top - 400, behavior: 'instant' }));
      await page.waitForTimeout(250);
    }
    const y = await btnTop(page);
    assert.ok(Math.abs(y - 400) < 60, `ปุ่มอยู่ที่ ${y}`);
    await page.locator('.lb-more a').click();
    await page.waitForURL('**/certifications/#standards');
    await page.waitForFunction(() => { const r = document.getElementById('standards').getBoundingClientRect(); return r.top > 0 && r.top < innerHeight / 2; });
    await page.locator('[data-tab="lab"]').click();
    await page.waitForURL('**/certifications/#lab');
    assert.equal((await page.locator('.cp-back').innerText()).trim(), label);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await page.locator('.cp-back').click();
    await page.waitForURL(`${base}${home}?q=low`);
    await page.waitForTimeout(1200);
    const now = await btnTop(page);
    assert.ok(Math.abs(now - y) < 60, `เดิม ${y} กลับมาที่ ${now}`);
  });
}

test('เปิดหน้ารางวัลตรงๆ: ไม่มีปุ่มกลับ', async (t) => {
  const page = await open(t, '/certifications/', PHONE);
  await page.waitForSelector('.cp.ready');
  assert.equal(await page.locator('.cp-back').isVisible(), false);
});
