// ปุ่มแชต "ปรึกษาผู้เชี่ยวชาญ" ต้องเปิดแชตในเว็บเสมอ ไม่พาไป LINE เอง (src/lib/chat.ts)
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

const PANEL = /\/_astro\/chat-panel\.[^/]+\.js$/;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1280, height: 800 } };

/** gone = ไฟล์แชตหายไปกี่ครั้งแรก (จำลองหน้าที่เปิดค้างไว้ตอนเว็บขึ้นเวอร์ชันใหม่) */
async function open(t, path, { size = PHONE, gone = 0, init } = {}) {
  const ctx = await browser.newContext({ ...size, locale: 'th-TH' });
  t.after(() => ctx.close());
  const seen = { away: [], panel: 0, loads: 0 };
  await ctx.route((u) => !u.href.startsWith(base), (r) => { if (r.request().isNavigationRequest()) seen.away.push(r.request().url()); return r.abort(); });
  await ctx.route(PANEL, (r) => (++seen.panel <= gone ? r.fulfill({ status: 404, body: '' }) : r.continue()));
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('load', () => seen.loads++);
  await page.goto(base + path);
  return { page, seen };
}
const press = (page) => page.evaluate(() => document.querySelector('.chat-btn').click());
const shown = (page) => page.waitForSelector('.chat-panel[open]', { timeout: 8000 });

for (const [name, size] of [['มือถือ', PHONE], ['คอม', DESK]])
  test(`กดแล้วเปิดแชตในหน้าเดิม: ${name}`, async (t) => {
    const { page, seen } = await open(t, '/products/', { size });
    await press(page); await shown(page);
    assert.equal(page.url(), `${base}/products/`);
    assert.deepEqual([seen.loads, seen.away], [1, []]);
  });

test('เปิดหน้าค้างไว้: แชตโหลดเก็บไว้เองหลังหน้านิ่ง', async (t) => {
  const { page, seen } = await open(t, '/products/');
  await page.waitForResponse(PANEL, { timeout: 15_000 });
  assert.equal(seen.panel, 1);
});

test('ไฟล์แชตเวอร์ชันเก่าหายไป: โหลดหน้าใหม่แล้วเปิดแชตต่อพร้อมคำถามเดิม ไม่ไป LINE', async (t) => {
  const { page, seen } = await open(t, '/products/', { gone: 1 });
  await page.evaluate(() => document.querySelector('[data-chat-card] [data-q]').click());
  await shown(page);
  assert.equal(await page.textContent('.cp-me'), 'ทานยังไงดี');
  assert.deepEqual([seen.loads, seen.away], [2, []]);
});

test('โหลดแชตไม่ได้เลย: บอกในหน้าเดิม ไม่วนโหลด ไม่ไป LINE', async (t) => {
  const { page, seen } = await open(t, '/products/', { gone: Infinity });
  await press(page);
  await page.waitForSelector('.chat-fail', { timeout: 8000 });
  await page.waitForTimeout(500);
  assert.equal(page.url(), `${base}/products/`);
  assert.deepEqual([seen.loads, seen.away], [2, []]);
});

test('iPhone รุ่นเก่าที่ไม่มี <dialog>: เปิดและปิดแชตได้', async (t) => {
  const { page, seen } = await open(t, '/products/', { init: () => { for (const k of ['show', 'showModal', 'close', 'open']) delete HTMLDialogElement.prototype[k]; } });
  await press(page); await shown(page);
  await page.click('.cp-back');
  assert.equal(await page.$('.chat-panel[open]'), null);
  assert.deepEqual(seen.away, []);
});

test('ลูกค้ารู้เสมอว่าคุยกับแชตบอต รวมถึงตอนเปิดแชตเดิมกลับมา', async (t) => {
  const { page } = await open(t, '/products/');
  await press(page); await shown(page);
  assert.match(await page.textContent('.cp-log'), /แชตบอต/);
  await page.click('[data-ask]');
  await page.reload();
  await press(page); await shown(page);
  assert.match(await page.textContent('.cp-log'), /แชตบอต/);
  assert.equal(await page.locator('.cp-me').count(), 1);
});
