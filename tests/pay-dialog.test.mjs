// ทดสอบ popup จ่ายบัตรหลังสั่งซื้อ (PayDialog.astro) และกล่องจ่ายเงินเดิม (CardPay.astro) บน dist/ ด้วยเบราว์เซอร์จริง
// ฐานข้อมูล chat-pay และหน้าจ่ายเงินเป็นตัวจำลองทั้งหมด · คำขอนอกรายการที่จำลองไว้ = เทสต์ตก
// เซิร์ฟเวอร์ส่ง header ชุดเดียวกับเว็บจริง (vercel.json) เพราะ COOP ทำให้หน้าเราอ่านสถานะหน้าต่างของ Payso ไม่ได้
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
const { headers } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const HEADERS = Object.fromEntries(headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key, h.value]));
const NO = 'BO-24A7K9', NO2 = 'BO-35B8M2', TOKEN = '00000000-0000-4000-8000-000000000001';
const PAYSO = 'https://pay.example/';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, PC = { viewport: { width: 1440, height: 900 } };
const UA = {
  LINE: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0',
  Facebook: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.0;]',
  Instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 335.0.0.0',
};

let server, browser, base;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    try { const body = await readFile(file); res.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
const order = (id = NO, more = {}) => ({ id, at: Date.now(), items: [], total: 1790, totalText: '฿1,790', pay: 'card', province: 'กรุงเทพมหานคร', status: 'placed', token: TOKEN, ...more });

/** ร้านจำลอง: ออเดอร์เดียวมีลิงก์ได้ใบเดียว · s.hold(do) = ค้างคำตอบถัดไปของคำถามนั้นไว้จนเรียก release() · release('net') = เน็ตหลุดแทนคำตอบ */
async function shop(t, { device = PHONE, ua, init, initArg, state = 'ready', orders = [order()], use = browser } = {}) {
  const ctx = await use.newContext({ ...device, locale: 'th-TH', ...(ua && { userAgent: ua }) });
  ctx.setDefaultTimeout(6000);
  const s = { state, down: '', error: null, asks: [], links: 0, opened: 0, leaks: [], holds: [], placed: [] };
  s.count = (what) => s.asks.filter((x) => x === what).length;
  s.hold = (what) => { let go; const until = new Promise((z) => { go = z; }); let seen; const arrived = new Promise((z, no) => { const late = setTimeout(() => no(new Error(`nobody asked "${what}"`)), 8000); seen = () => { clearTimeout(late); z(); }; }); arrived.catch(() => {}); s.holds.push({ what, until, seen }); return { release: go, arrived }; };
  t.after(async () => { await ctx.close(); assert.deepEqual(s.leaks, [], 'no request may leave the fake shop'); });
  await ctx.route((u) => !u.href.startsWith(base), async (r) => {
    const url = r.request().url();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (url.startsWith(PAYSO)) { s.opened++; return r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<title>pay</title><p>หน้าจ่ายเงินจำลอง</p>' }); }
    if (url.startsWith('https://line.me/')) return r.fulfill({ contentType: 'text/html', body: '<title>line</title>' });
    if (url.endsWith('/rpc/checkout_config')) return json(r, { card_enabled: true });
    if (url.endsWith('/rpc/place_order')) {
      const { p } = JSON.parse(r.request().postData()); s.placed.push(p);
      return json(r, { order_no: p.order_no, token: TOKEN, status: 'new', payment_method: 'card', subtotal: 690, shipping_fee: 0, cod_fee: 0, discount: 0, total: 690, items: p.items.map((i) => ({ sku: i.sku, label: i.sku, qty: i.qty, unit_price: 690, line_total: 690 * i.qty })) });
    }
    if (url.includes('/rest/v1/')) return json(r, []);
    if (!url.endsWith('/functions/v1/chat-pay')) { s.leaks.push(url); return r.abort(); }
    const { do: what } = JSON.parse(r.request().postData()); s.asks.push(what);
    const answer = () => {
      if (s.error) return { error: s.error };
      const v = { total: 1790, until: null, sent: s.links > 0 };
      if (what === 'said') s.state = 'checking';
      if (what !== 'card' || !['ready', 'waiting'].includes(s.state)) return { ...v, state: s.state };
      s.links ||= 1; s.state = 'waiting';
      return { ...v, sent: true, state: 'waiting', url: `${PAYSO}link-${s.links}` };
    };
    const i = s.holds.findIndex((h) => h.what === what);
    if (i >= 0) { const [h] = s.holds.splice(i, 1); const a = answer(); h.seen(); const how = await h.until; return how === 'net' ? r.abort().catch(() => {}) : json(r, a).catch(() => {}); }
    if (s.down === 'net') return r.abort();
    if (s.down) return json(r, {}, 500);
    return json(r, answer());
  });
  await ctx.addInitScript((os) => {
    if (sessionStorage.getItem('seeded') || !location.origin.includes('127.0.0.1')) return;
    sessionStorage.setItem('seeded', '1'); localStorage.setItem('betaoil-orders-v1', JSON.stringify(os));
  }, orders);
  if (init) await ctx.addInitScript(init, initArg);
  const page = await ctx.newPage();
  return { s, ctx, page, ...parts(page) };
}
const parts = (page) => ({
  dlg: page.locator('[data-pd]'), h: page.locator('[data-pd-h]'), sub: page.locator('[data-pd-s]'), go: page.locator('[data-pd-go]'), said: page.locator('[data-pd-said]'),
  alt: page.locator('[data-pd-alt]'), line: page.locator('[data-pd-line]'), x: page.locator('[data-pd-x]'), done: page.locator('[data-pd-done]'),
  box: page.locator('[data-cpay]'), boxH: page.locator('[data-cpay-h]'), boxGo: page.locator('[data-cpay-go]'), boxAlt: page.locator('[data-cpay-alt]'),
});
const visit = (page, { id = NO, lang = '', pay = '&pay=1' } = {}) => page.goto(`${base}${lang}/orders/?id=${id}${pay}`);
const has = (loc, text) => loc.filter({ hasText: text }).waitFor();
const gone = (loc) => loc.waitFor({ state: 'hidden' });
const poll = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
// headless shell ไม่เก็บหน้าเดิมไว้ตอนย้อนกลับ (bfcache) จึงส่ง event ออกจากหน้าและกลับมาเอง · ของจริงทดสอบแยกในข้อ 7 ด้วย Chromium ตัวเต็ม
const leave = (page) => page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
const comeBack = (page) => page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
/** แตะแล้วรอหน้าต่างใหม่ที่ไปถึงหน้าจ่ายเงินจำลอง */
const pays = async (ctx, button) => { const [tab] = await Promise.all([ctx.waitForEvent('page'), button.click()]); await tab.waitForURL(`${PAYSO}**`); return tab; };
const spyOpen = (how) => {
  window.__open = []; const real = window.open.bind(window);
  window.open = (...a) => { window.__open.push(a); return how === 'null' ? null : how === 'self' ? window : real(...a); };
};

test('1. สั่งซื้อแล้ว pay=1 หายก่อน popup เปิด · รีเฟรชและย้อนกลับไม่เด้งซ้ำ', async (t) => {
  const { s, page, dlg, go, x } = await shop(t, { orders: [], init: () => {
    const real = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () { if (this.matches('[data-pd]')) sessionStorage.setItem('at-open', location.search); return real.call(this); };
  } });
  await page.goto(`${base}/checkout/`);
  await page.evaluate(() => localStorage.setItem('betaoil-cart-v2', JSON.stringify([{ sku: 'beta-oil:1', qty: 1 }])));
  await page.reload(); await page.locator('input[name=pay][value=card]:enabled').waitFor();
  await page.evaluate(() => {
    const f = document.querySelector('[data-co-form]');
    const set = (n, v) => { const el = f.elements.namedItem(n); if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === v)) el.add(new Option(v, v)); el.value = v; for (const e of ['input', 'change']) el.dispatchEvent(new Event(e, { bubbles: true })); };
    for (const [n, v] of Object.entries({ name: 'ทดสอบ ระบบ', phone: '0812345678', postcode: '10310', province: 'กรุงเทพมหานคร', district: 'ห้วยขวาง', subdistrict: 'ห้วยขวาง', address: '99/1 ถนนทดสอบ' })) set(n, v);
    for (const c of [f.elements.namedItem('pdpa'), f.querySelector('input[name=pay][value=card]')]) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }
    f.requestSubmit();
  });
  await page.waitForURL(/\/orders\/\?id=BO-/); await go.waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('at-open')), `?id=${s.placed[0].order_no}`);
  assert.equal(new URL(page.url()).searchParams.has('pay'), false);
  await x.click(); await gone(dlg);
  await page.reload(); await page.locator('[data-cpay-go]').waitFor(); assert.equal(await dlg.isVisible(), false, 'reload');
  await page.goto(`${base}/cart/`); await page.goBack(); await page.locator('[data-cpay-go]').waitFor(); assert.equal(await dlg.isVisible(), false, 'back');
  assert.equal(s.count('card'), 0, 'opening the popup never asks for a link');
});

test('1. ลบ pay=1 ไม่ได้ = ไม่เปิด popup แต่กล่องเดิมใช้ได้ · ลบแล้ว history.state เดิมยังอยู่', async (t) => {
  const a = await shop(t, { init: () => { history.replaceState = () => { throw new Error('blocked'); }; } });
  await visit(a.page); await a.boxGo.waitFor(); assert.equal(await a.dlg.isVisible(), false);
  await (await pays(a.ctx, a.boxGo)).close();
  const b = await shop(t, { init: () => { if (location.search.includes('pay=1')) history.replaceState({ keep: 7 }, ''); } });
  await visit(b.page); await b.go.waitFor(); assert.deepEqual(await b.page.evaluate(() => history.state), { keep: 7 });
});

test('2. หน้าจ่ายเงินคนละโดเมนภายใต้ COOP: ยังรอผล จนร้านตอบว่าจ่ายแล้วจึงขึ้นได้รับเงิน', async (t) => {
  for (const device of [PC, PHONE]) {
    const { s, ctx, page, h, go, done, dlg, sub } = await shop(t, { device, init: spyOpen });
    const res = await visit(page); assert.equal(res.headers()['cross-origin-opener-policy'], 'same-origin');
    await has(go, 'ไปหน้าชำระเงิน ฿1,790');
    const tab = await pays(ctx, go);
    const [[, target, features]] = await page.evaluate(() => window.__open);
    assert.equal(target, '_blank');
    if (device === PC) assert.match(features, /popup.*width=480.*height=760/); else assert.ok(!features, 'a plain new tab on phones');
    await has(h, 'รอผลการชำระเงิน'); await poll(page); await has(h, 'รอผลการชำระเงิน');
    await tab.close(); await poll(page); await page.waitForTimeout(300);
    await has(h, 'รอผลการชำระเงิน'); assert.match(await sub.textContent(), /ยังไม่รู้ผล.*อย่าจ่ายซ้ำ.*อย่าสั่งซ้ำ/);
    s.state = 'paid'; await poll(page); await has(h, 'ได้รับเงินแล้ว'); await has(dlg, NO); await has(sub, 'ร้านจะเตรียมสินค้าให้');
    assert.equal(await go.isVisible(), false); await has(done, 'ดูคำสั่งซื้อ'); await done.click(); await gone(dlg);
  }
});

test('3. เปิดหน้าต่างไม่ได้หรือได้หน้าต่างเดิม: ไปในหน้าเดิม ย้อนกลับแล้วถามผลใหม่', async (t) => {
  for (const how of ['null', 'self']) {
    const { s, page, go, dlg, boxH, boxGo } = await shop(t, { init: spyOpen, initArg: how });
    await visit(page); await go.waitFor(); await go.click(); await page.waitForURL(`${PAYSO}link-1`);
    const before = s.count('status'); await page.goBack(); await has(boxH, 'รอผลการชำระเงิน');
    assert.ok(s.count('status') > before, how); assert.equal(await dlg.isVisible(), false, 'does not pop up again'); assert.equal(await boxGo.isVisible(), true);
  }
});

test('3. ในแอป LINE / Facebook / Instagram ไม่เรียก window.open เลย', async (t) => {
  for (const [app, ua] of Object.entries(UA)) {
    const { ctx, page, go, sub, boxH } = await shop(t, { ua, init: spyOpen });
    await visit(page); await go.waitFor(); await has(sub, 'จ่ายเสร็จแล้วกดย้อนกลับมาหน้านี้');
    await page.evaluate(() => { const real = window.open; window.open = (...a) => { localStorage.setItem('opened', '1'); return real(...a); }; });
    await go.click(); await page.waitForURL(`${PAYSO}link-1`); assert.equal(ctx.pages().length, 1, app);
    await page.goBack(); await has(boxH, 'รอผลการชำระเงิน'); assert.equal(await page.evaluate(() => localStorage.getItem('opened')), null, app);
  }
});

test('4. popup เปิดไม่ได้หรือสคริปต์พัง: จ่ายที่กล่องเดิมได้จนจบ', async (t) => {
  const broken = {
    'no showModal': () => { delete HTMLDialogElement.prototype.showModal; },
    'showModal throws': () => { HTMLDialogElement.prototype.showModal = () => { throw new Error('x'); }; },
    'popup missing from the page': () => { new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.matches('[data-pd]')) n.remove(); }))).observe(document, { childList: true, subtree: true }); },
  };
  for (const [name, init] of Object.entries(broken)) {
    const { s, ctx, page, dlg, boxGo, boxH } = await shop(t, { init });
    await visit(page); await boxGo.waitFor(); assert.equal(await dlg.isVisible(), false, name);
    await (await pays(ctx, boxGo)).close(); await has(boxH, 'รอผลการชำระเงิน');
    s.state = 'paid'; await poll(page); await has(boxH, 'ได้รับเงินแล้ว');
  }
});

test('4. ไฟล์สคริปต์ของ popup โหลดไม่ขึ้น: กล่องเดิมเป็นคนละสคริปต์ จึงยังจ่ายได้', async (t) => {
  const { ctx, page, boxGo, dlg } = await shop(t);
  let cut = 0;
  await ctx.route(`${base}/**`, async (r) => {
    const res = await r.fetch(); const type = res.headers()['content-type'];
    if (/javascript/.test(type) && (await res.text()).includes('[data-pd]')) { cut++; return r.abort(); }
    if (!/html/.test(type)) return r.fulfill({ response: res });
    return r.fulfill({ response: res, body: (await res.text()).replace(/<script type="module">(?:(?!<\/script>)[\s\S])*\[data-pd\][\s\S]*?<\/script>/, () => { cut++; return ''; }) });
  });
  await visit(page); await boxGo.waitFor(); assert.equal(cut, 1, 'exactly one script holds the popup');
  assert.equal(await dlg.isVisible(), false); await (await pays(ctx, boxGo)).close();
});

test('4. เปิดแล้วพังก่อนรับสถานะ: บอกให้ปิดเมื่อเกิน 8 วินาที ปิดได้ และจ่ายที่กล่องเดิมได้', async (t) => {
  const { s, ctx, page, dlg, x, boxGo } = await shop(t, { init: () => {
    const add = window.addEventListener; window.addEventListener = function (n, ...a) { return n === 'cpay:state' ? undefined : add.call(this, n, ...a); };
    const every = window.setInterval; window.setInterval = (f, ms, ...a) => (ms === 1000 ? 0 : every(f, ms, ...a));
  } });
  const first = s.hold('status');
  await visit(page); await first.arrived; await has(dlg, 'กำลังเตรียมการชำระเงิน');
  const slow = page.locator('[data-pd-slow]'); assert.equal(await slow.isVisible(), false);
  first.release(); await slow.waitFor({ timeout: 10000 }); await has(slow, 'จ่ายที่กล่อง "ชำระเงิน"');
  await x.click(); await gone(dlg); await (await pays(ctx, boxGo)).close();
});

test('4. พลาด event แรก: popup ยังขึ้นสถานะถูก', async (t) => {
  const { page, go } = await shop(t, { init: () => { let n = 0; addEventListener('cpay:state', (e) => { if (e.target === window && document.querySelector('[data-cpay]').dataset.state && !n++) e.stopImmediatePropagation(); }); } });
  await visit(page); await has(go, 'ไปหน้าชำระเงิน');
});

test('5. ลิงก์สำรอง: มีเฉพาะตอนคำตอบล่าสุดคือรอผล และหายพร้อม href ทุกกรณี', async (t) => {
  const { s, ctx, page, go, alt, boxAlt } = await shop(t);
  const off = async (why) => { await gone(alt); assert.equal(await boxAlt.getAttribute('href'), null, why); };
  const on = async () => { s.state = 'waiting'; s.down = ''; await poll(page); await page.evaluate(() => dispatchEvent(new Event('online'))); await alt.waitFor(); assert.equal(await boxAlt.getAttribute('href'), `${PAYSO}link-1`); };
  await visit(page); await go.waitFor(); await off('ready');
  await (await pays(ctx, go)).close(); await on(); await has(alt, 'หน้าจ่ายเงินไม่ขึ้น? แตะที่นี่');
  for (const state of ['unknown', 'checking']) { s.state = state; await poll(page); await off(state); await on(); }
  for (const down of ['net', '500']) { s.down = down; await poll(page); await off(down); await on(); }
  await page.evaluate(() => dispatchEvent(new Event('offline'))); await off('offline'); await on();
  const back = s.hold('status'); await leave(page); await off('left'); await comeBack(page); await back.arrived; await off('back, before the answer');
  back.release(); await boxAlt.waitFor(); await boxAlt.click(); await page.waitForURL(`${PAYSO}link-1`); assert.equal(s.links, 1);
});

test('5. ลิงก์สำรอง: คำตอบเก่าเกิน 20 วินาทีแล้วหาย · เปลี่ยนออเดอร์แล้วหาย', async (t) => {
  const { s, ctx, page, go, alt, boxAlt, x } = await shop(t, { orders: [order(), order(NO2)] });
  await page.clock.install(); await visit(page); await go.waitFor(); await (await pays(ctx, go)).close(); await alt.waitFor();
  await poll(page); await alt.waitFor(); await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })); // หยุดถามผลเอง
  await page.clock.runFor(19000); await alt.waitFor();
  await page.clock.runFor(2000); await gone(alt); assert.equal(await boxAlt.getAttribute('href'), null);
  await page.evaluate(() => { delete document.visibilityState; }); await poll(page); await alt.waitFor(); await x.click();
  const next = s.hold('status');
  await page.evaluate((id) => { history.pushState(null, '', `/orders/?id=${id}`); dispatchEvent(new PopStateEvent('popstate')); }, NO2);
  await next.arrived; assert.equal(await boxAlt.getAttribute('href'), null); next.release();
});

/** ออเดอร์ที่ได้ลิงก์แล้ว รอผลอยู่ และลิงก์สำรองขึ้นแล้ว */
async function waiting(t, o) {
  const a = await shop(t, o); await visit(a.page); await a.go.waitFor(); await (await pays(a.ctx, a.go)).close(); await poll(a.page); await a.alt.waitFor();
  a.noLink = async (why) => { for (const e of [a.alt, a.boxAlt]) assert.equal(await e.isVisible(), false, why); assert.equal(await a.boxAlt.getAttribute('href'), null, why); };
  return a;
}

test('5. ลิงก์สำรอง: กลับจากแท็บหรือหน้าต่างจ่ายเงิน หายทันทีระหว่างถามผล ขึ้นใหม่เมื่อยังรอผล ไม่ขึ้นเมื่อจ่ายแล้ว', async (t) => {
  for (const [target, event] of [['document', 'visibilitychange'], ['window', 'focus']]) {
    const { s, page, alt, h, noLink } = await waiting(t);
    const back = () => page.evaluate(([w, e]) => window[w].dispatchEvent(new Event(e)), [target, event]);
    let held = s.hold('status'); await back(); await held.arrived; await noLink(event); held.release(); await alt.waitFor();
    s.state = 'paid'; held = s.hold('status'); await back(); await held.arrived; await noLink(event); held.release(); await has(h, 'ได้รับเงินแล้ว'); await noLink('paid');
  }
});

test('5. ลิงก์สำรอง: ใช้ไม่ได้ระหว่างแจ้งร้านว่าจ่ายแล้ว และระหว่างขอลิงก์', async (t) => {
  const { s, page, alt, go, said, h, noLink, ctx } = await waiting(t);
  let held = s.hold('card'); const opening = ctx.waitForEvent('page'); await go.click(); await held.arrived; await noLink('card'); held.release(); await (await opening).waitForURL(`${PAYSO}link-1`); await alt.waitFor();
  held = s.hold('said'); await said.click(); await held.arrived; await noLink('said'); held.release(); await has(h, 'ร้านกำลังเช็ก'); await noLink('checking'); assert.match(page.url(), /orders/);
});

test('5. ลิงก์สำรอง: error ของคำถามเก่าไม่ล้างลิงก์ของคำตอบที่ใหม่กว่า · ยังมีคำถามค้างอยู่ = ยังไม่ขึ้น', async (t) => {
  const { s, page, alt, h, noLink } = await waiting(t);
  const old = s.hold('status'); await poll(page); await old.arrived; await poll(page); await alt.waitFor();
  old.release('net'); await page.waitForTimeout(300); assert.equal(await alt.isVisible(), true); await has(h, 'รอผลการชำระเงิน');
  const one = s.hold('status'), two = s.hold('status'); await poll(page); await one.arrived; await poll(page); await two.arrived;
  one.release(); await page.waitForTimeout(300); await noLink('the newest question is still open'); two.release(); await alt.waitFor();
});

test('ออกจากหน้าออเดอร์ไปหน้ารวม: หยุดถามผล · กลับมาเปิดออเดอร์เดิมแล้วถามใหม่', async (t) => {
  for (const how of ['link', 'popstate']) {
    const a = await shop(t, { state: 'waiting' }); await a.page.clock.install(); await visit(a.page, { pay: '' }); await has(a.boxH, 'รอผลการชำระเงิน');
    if (how === 'link') await a.page.locator('[data-o-back]').click(); else await a.page.evaluate(() => { history.pushState(null, '', '/orders/'); dispatchEvent(new PopStateEvent('popstate')); });
    await a.page.locator('[data-o-list]').waitFor(); const n = a.s.asks.length;
    for (let i = 0; i < 4; i++) { await a.page.clock.runFor(16000); await poll(a.page); await a.page.waitForTimeout(50); }
    assert.equal(a.s.asks.length, n, how); assert.equal(await a.box.getAttribute('data-order'), null);
    await a.page.locator(`a[data-id="${NO}"]`).click(); await has(a.boxH, 'รอผลการชำระเงิน'); assert.ok(a.s.asks.length > n);
  }
});

test('เปลี่ยนออเดอร์ระหว่างขอลิงก์: คำขอเก่าไม่ล็อกปุ่มและไม่ขึ้นข้อความบนออเดอร์ใหม่', async (t) => {
  const { s, page, boxGo, box } = await shop(t, { ua: UA.LINE, orders: [order(), order(NO2)] });
  await visit(page, { pay: '' }); await boxGo.waitFor(); const old = s.hold('card'); await boxGo.click(); await old.arrived; s.state = 'ready';
  await page.evaluate((id) => { history.pushState(null, '', `/orders/?id=${id}`); dispatchEvent(new PopStateEvent('popstate')); }, NO2);
  await page.waitForFunction((id) => document.querySelector('[data-cpay]').dataset.order === id, NO2); assert.equal(await boxGo.isEnabled(), true);
  old.release('net'); await page.waitForTimeout(300); assert.equal(await page.locator('[data-cpay-m]').textContent(), ''); assert.equal(await box.getAttribute('data-state'), 'ready');
});

// กลับจากหน้าต่างเล็กบนคอม: หน้าออเดอร์ไม่เคยถูกซ่อน จึงมีแค่ blur แล้ว focus
const refocus = (page) => page.evaluate(() => { dispatchEvent(new Event('blur')); dispatchEvent(new Event('focus')); });
/** จดทุกครั้งที่ทางจ่ายเปิดให้กดได้ แม้แวบเดียว */
const watchPay = (page) => page.evaluate(() => {
  window.__payable = []; const box = document.querySelector('[data-cpay]');
  const look = () => {
    for (const a of document.querySelectorAll('[data-cpay-alt], [data-pd-alt]')) if (a.hasAttribute('href')) window.__payable.push('link');
    const go = box.querySelector('[data-cpay-go]'); if (!box.hidden && !go.hidden && !go.disabled) window.__payable.push('button');
  };
  new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true }); look();
});
const payable = (page) => page.evaluate(() => window.__payable);

test('5. กลับมาตอนกำลังถามผล: คำตอบที่ถามไว้ก่อนไม่เปิดทางจ่าย ถามใหม่ 1 ครั้งหลังคำตอบเก่ามาถึง แล้วค่อยตัดสิน', async (t) => {
  for (const after of ['paid', 'waiting']) {
    const { s, ctx, page, go, h, alt, boxGo } = await shop(t, { device: PC });
    await visit(page); await pays(ctx, go); await alt.waitFor();
    const old = s.hold('status'); await poll(page); await old.arrived; const n = s.count('status');
    s.state = after; await refocus(page); await refocus(page); await watchPay(page);
    const next = s.hold('status'); old.release(); await next.arrived; await page.waitForTimeout(200);
    assert.deepEqual(await payable(page), [], 'locked until the answer asked after the return');
    assert.equal(await boxGo.isDisabled(), true); assert.equal(s.count('status'), n + 1);
    next.release();
    if (after === 'paid') { await has(h, 'ได้รับเงินแล้ว'); await page.waitForTimeout(200); assert.deepEqual(await payable(page), []); }
    else { await alt.waitFor(); assert.equal(await boxGo.isEnabled(), true); }
    assert.equal(s.count('status'), n + 1, 'asked again once');
  }
});

test('5. กลับมาตอนกำลังถามผล แล้วคำถามเก่าเน็ตหลุด: ยังล็อก และถามใหม่ทันที', async (t) => {
  const { s, ctx, page, go, h, alt } = await shop(t, { device: PC });
  await visit(page); await pays(ctx, go); await alt.waitFor();
  const old = s.hold('status'); await poll(page); await old.arrived; s.state = 'paid'; await refocus(page); await watchPay(page);
  const at = Date.now(); old.release('net'); await has(h, 'ได้รับเงินแล้ว'); assert.ok(Date.now() - at < 2500, 'does not wait for the next round'); assert.deepEqual(await payable(page), []);
});

test('5. กลับมาระหว่างขอลิงก์: ลิงก์ยังเปิดในหน้าต่างที่รออยู่ แต่ทางจ่ายในหน้านี้ล็อกจนถามใหม่แล้ว', async (t) => {
  const { s, ctx, page, go, h } = await shop(t, { device: PC });
  await visit(page); await go.waitFor();
  const card = s.hold('card'); const opening = ctx.waitForEvent('page'); await go.click(); await card.arrived; await refocus(page); await watchPay(page);
  const next = s.hold('status'); card.release(); await (await opening).waitForURL(`${PAYSO}link-1`); await next.arrived; await page.waitForTimeout(200);
  assert.deepEqual(await payable(page), []); s.state = 'paid'; next.release();
  await page.locator('[data-cpay-go]:enabled').waitFor(); const last = s.hold('status'); await poll(page); await last.arrived; last.release(); await has(h, 'ได้รับเงินแล้ว');
});

/** แตะยืนยัน: วินาทีแรกหลังข้อความขึ้นปุ่มไม่รับแตะ */
const confirmTap = async (button) => { await button.page().waitForTimeout(1050); await button.click(); };
const REORDER = () => [order(NO, { items: [{ sku: 'beta-oil:4', name: 'x', qty: 1, lineTotal: 1790 }] })];
/** เปิดออเดอร์ที่ลิงก์หมดอายุ ตะกร้าว่าง และจดทุกครั้งที่หน้าถูกพาไปที่อื่น */
const expired = async (t) => {
  const v = await shop(t, { device: PC, state: 'again', orders: REORDER() }); await visit(v.page, { pay: '' }); await v.boxGo.filter({ hasText: 'สั่งใหม่' }).waitFor();
  const moves = []; v.page.on('framenavigated', (f) => { if (f === v.page.mainFrame()) moves.push(f.url()); });
  return { ...v, moves, m: v.page.locator('[data-cpay-m]'), stays: async (why) => { await v.page.waitForTimeout(300); assert.deepEqual(moves, [], why); } };
};

test('สั่งใหม่: กลับมาระหว่างถามผล คำตอบเก่าบอกลิงก์หมดอายุ แล้วคำถามใหม่ตอบ error: ไม่พาไปสั่งซ้ำ ลูกค้าต้องแตะเองหลังเช็กผ่าน', async (t) => {
  for (const error of ['not_found', 'busy', 'off']) {
    const { s, page, boxGo, m, stays } = await expired(t);
    const old = s.hold('status'); await boxGo.click(); await old.arrived; await refocus(page);
    s.error = error; const next = s.hold('status'); old.release(); await next.arrived; await stays('old answer'); next.release(); await stays(error);
    s.error = null; await page.locator('[data-cpay-go]:enabled').click(); await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); await stays('checked, not tapped'); await confirmTap(boxGo); await page.waitForURL('**/checkout/');
  }
});

test('สั่งใหม่: คำตอบที่ถามก่อนกลับมาไม่ตั้งสถานะใดๆ แม้บอกว่าหมดอายุ รอจ่าย หรือเน็ตหลุด', async (t) => {
  for (const was of ['ready', 'waiting', 'again', 'paid', 'net']) {
    const { s, page, box, boxGo, stays } = await expired(t); const at = () => box.getAttribute('data-state');
    s.state = was === 'net' ? 'again' : was; const old = s.hold('status'); await boxGo.click(); await old.arrived; await refocus(page);
    await page.evaluate(() => { window.__states = []; const b = document.querySelector('[data-cpay]'); new MutationObserver(() => window.__states.push(b.dataset.state)).observe(b, { attributes: true, attributeFilter: ['data-state'] }); });
    s.state = 'review'; const next = s.hold('status'); old.release(was === 'net' ? 'net' : undefined); await next.arrived; await page.waitForTimeout(150);
    assert.equal(await at(), 'again', was); assert.equal(await boxGo.isDisabled(), true); next.release(); await page.locator('[data-cpay][data-state=review]').waitFor();
    assert.equal((await page.evaluate(() => window.__states)).some((x) => !['again', 'review'].includes(x)), false, was); await stays(was);
  }
});

test('สั่งใหม่: ไม่มีคำตอบหรือเหตุการณ์ใดพาออกจากหน้าเอง · ออกไปแล้วกลับมาต้องเช็กใหม่ก่อนแตะไปต่อ', async (t) => {
  const { s, page, boxGo, m, stays } = await expired(t);
  await boxGo.click(); await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); await stays('confirmed');
  for (const act of [() => poll(page), () => refocus(page), () => page.evaluate(() => dispatchEvent(new Event('online'))), async () => { await leave(page); await comeBack(page); }]) { await act(); await stays('event'); }
  await boxGo.filter({ hasText: 'สั่งใหม่' }).waitFor(); let n = s.count('status'); await boxGo.click(); await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); assert.equal(s.count('status'), n + 1); await stays('asked first');
  await refocus(page); s.state = 'paid'; n = s.count('status'); await boxGo.click(); await page.locator('[data-cpay][data-state=paid]').waitFor(); assert.equal(s.count('status'), n + 1, 'a confirmation from before leaving is not used'); await stays('paid');
});

test('สั่งใหม่: คำตอบหมดอายุมาถึงตอนอยู่นอกหน้า ใช้ไปต่อไม่ได้ กลับมาแตะแล้วต้องถามใหม่', async (t) => {
  const show = (v) => `Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${v}' }); document.dispatchEvent(new Event('visibilitychange'));`;
  for (const [out, back] of [["dispatchEvent(new Event('blur'))", "dispatchEvent(new Event('focus'))"], [show('hidden'), show('visible')]]) {
    const { s, page, boxGo, m, stays } = await expired(t);
    const old = s.hold('status'); await boxGo.click(); await old.arrived; await page.evaluate(out); old.release();
    await page.locator('[data-cpay-go]:enabled').waitFor(); assert.equal(await m.textContent(), '', 'nothing to confirm yet');
    await page.evaluate(back); await stays('back'); const n = s.count('status'), next = s.hold('status');
    await boxGo.click(); await next.arrived; await stays('asks first'); next.release(); await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); assert.equal(s.count('status'), n + 1);
    await page.evaluate(out); assert.equal(await m.textContent(), '', 'leaving takes the confirmation back');
    await page.evaluate(back); await boxGo.click(); await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); await stays('asked again after leaving'); assert.equal(s.count('status'), n + 2);
    await confirmTap(boxGo); await page.waitForURL('**/checkout/');
  }
});

test('สั่งใหม่: ผลเช็กใช้ได้ 30 วินาทีนับจากตอนถาม · ปรับนาฬิกาเครื่องแล้วไม่เปลี่ยน', async (t) => {
  for (const [wait, clock, goes] of [[20000, 3600_000, true], [22000, -3600_000, false]]) {
    const { s, page, boxGo, m, stays } = await expired(t);
    await page.evaluate(() => { const real = performance.now.bind(performance), date = Date.now; window.__skew = window.__clock = 0; performance.now = () => real() + window.__skew; Date.now = () => date() + window.__skew + window.__clock; });
    const later = (ms) => page.evaluate((x) => { window.__skew += x; }, ms);
    const held = s.hold('status'); await boxGo.click(); await held.arrived; await later(9000); held.release(); await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ');
    await later(wait); await page.evaluate((x) => { window.__clock = x; }, clock); const n = s.count('status'); await boxGo.click();
    if (goes) { await page.waitForURL('**/checkout/'); assert.equal(s.count('status'), n); }
    else { await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); await stays('31 seconds after asking'); assert.equal(s.count('status'), n + 1); }
  }
});

test('สั่งใหม่: กดรัวห่าง 120 ms ตอนร้านตอบใน 300 ms ไม่ทะลุการยืนยัน · พ้น 1 วินาทีแล้วแตะไปต่อได้', async (t) => {
  for (const inPopup of [false, true]) {
    const { s, page, boxGo, go, m, stays, moves } = await expired(t); let button = boxGo;
    if (inPopup) { await visit(page); await go.filter({ hasText: 'สั่งใหม่' }).waitFor(); button = go; moves.length = 0; }
    const n = s.count('status'), held = s.hold('status'); held.arrived.then(() => setTimeout(held.release, 300));
    await button.evaluate((b) => new Promise((done) => { let k = 0; const tap = () => { b.click(); if (++k === 7) done(); else setTimeout(tap, 120); }; tap(); }));
    await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); await stays('rapid taps'); assert.equal(s.count('status'), n + 1, 'one question');
    await confirmTap(button); await page.waitForURL('**/checkout/');
  }
});

test('สั่งใหม่: เช็กเงินเกิน 10 วินาที ยกเลิกและบอกให้แตะอีกครั้ง ปุ่มยังอยู่ · คำตอบที่มาช้าไม่มีผล', async (t) => {
  const { s, page, box, boxGo, m, stays } = await expired(t);
  const late = s.hold('status'), at = Date.now(); await boxGo.click(); await late.arrived;
  await m.filter({ hasText: 'ตอนนี้เช็กยอดไม่ได้ ลองแตะอีกครั้ง' }).waitFor({ timeout: 13000 }); assert.ok(Date.now() - at > 9500, 'not before 10 seconds');
  assert.equal(await box.getAttribute('data-state'), 'again'); assert.equal(await boxGo.isEnabled(), true);
  late.release(); await stays('late answer'); assert.equal(await m.textContent(), 'ตอนนี้เช็กยอดไม่ได้ ลองแตะอีกครั้ง');
  const n = s.count('status'); await boxGo.click(); await has(m, 'อีกครั้งเพื่อไปหน้าสั่งซื้อ'); assert.equal(s.count('status'), n + 1); await stays('checked');
  await confirmTap(boxGo); await page.waitForURL('**/checkout/');
});

test('สั่งใหม่: ข้อความบอกว่าเช็กอะไรแล้วและจะไปไหน ทั้งไทยและอังกฤษ', async (t) => {
  const { page, boxGo, m } = await expired(t);
  await boxGo.click(); await has(m, 'เช็กแล้ว'); assert.equal(await m.textContent(), 'เช็กแล้ว ยังไม่พบยอดเงินของออเดอร์นี้ ถ้ายังไม่ได้จ่าย แตะสั่งใหม่อีกครั้งเพื่อไปหน้าสั่งซื้อ');
  await visit(page, { lang: '/en', pay: '' }); await boxGo.filter({ hasText: 'Order again' }).click(); await has(m, 'checked');
  assert.equal(await m.textContent(), 'We checked and have not found a payment for this order yet. If you have not paid, tap Order again once more to go to checkout.');
});

test('สั่งใหม่: ในโค้ดมีทางไปหน้าสั่งซื้อทางเดียว คือในตัวรับการแตะปุ่ม', async () => {
  const src = await readFile(new URL('../src/components/orders/CardPay.astro', import.meta.url), 'utf8');
  assert.equal(src.split("lp('/checkout/')").length - 1, 1); assert.equal(src.split('reorder()').length - 1, 1);
  const at = src.indexOf("go.addEventListener('click'"), click = src.slice(at, src.indexOf('\n    });', at)); assert.ok(at > 0 && click.includes('reorder()') && !click.split('reorder()')[0].includes('await'), 'straight from the tap, after no answer');
});

test('6. รีเฟรชก่อนลิงก์กลับมา: ปิดหน้าต่างที่ยังรออยู่ · หน้าต่างที่ไปหน้าจ่ายเงินแล้วไม่ถูกปิด', async (t) => {
  // สคริปต์ของหน้าเดิมถูกทำลายก่อนรู้ว่าคำขอถูกตัด: พึ่งให้คำขอที่พังมาปิดหน้าต่างไม่ได้
  const init = () => { const real = window.fetch.bind(window); window.fetch = (...a) => new Promise((ok) => { real(...a).then(ok, () => {}); }); };
  for (const device of [PC, PHONE]) {
    const { s, ctx, page, boxGo } = await shop(t, { device, init });
    await visit(page, { pay: '' }); await boxGo.waitFor();
    const held = s.hold('card'); const opening = ctx.waitForEvent('page'); await boxGo.click(); await held.arrived;
    const tab = await opening; const closed = tab.isClosed() || tab.waitForEvent('close', { timeout: 4000 });
    await page.reload(); await closed; held.release(); assert.equal(tab.isClosed(), true);
    const paying = await pays(ctx, boxGo); await page.reload(); await boxGo.waitFor(); await page.waitForTimeout(300);
    assert.equal(paying.isClosed(), false, 'the payment page stays open'); assert.match(paying.url(), /link-1/);
  }
});

test('6. รีเฟรชระหว่างขอลิงก์: ถามผลก่อนแล้วได้ใบเดิม · กดรัว 5 ครั้งขอครั้งเดียว', async (t) => {
  const { s, ctx, page, go, boxH, boxGo } = await shop(t);
  await visit(page); await go.waitFor();
  const held = s.hold('card'); await go.evaluate((b) => { for (let i = 0; i < 5; i++) b.click(); }); await held.arrived; await page.waitForTimeout(200);
  assert.equal(s.count('card'), 1); assert.equal(await go.isDisabled(), true);
  const asked = s.asks.length; await page.reload(); await has(boxH, 'รอผลการชำระเงิน'); held.release();
  assert.equal(s.asks[asked], 'status'); const [tab] = await Promise.all([ctx.waitForEvent('page', (p) => p !== page), boxGo.click()]);
  await tab.waitForURL(`${PAYSO}link-1`); assert.equal(s.links, 1);
});

test('6. สองแท็บแตะพร้อมกัน: ได้ใบเดียวกัน', async (t) => {
  const { s, ctx, page, go } = await shop(t); const other = await ctx.newPage(), two = parts(other);
  await visit(page); await visit(other); await go.waitFor(); await two.go.waitFor();
  await Promise.all([go, two.go].map((b) => b.evaluate((e) => e.click())));
  for (let i = 0; i < 40 && s.opened < 2; i++) await page.waitForTimeout(100);
  assert.equal(s.links, 1); assert.deepEqual(ctx.pages().map((p) => p.url()).filter((u) => u.startsWith(PAYSO)), [`${PAYSO}link-1`, `${PAYSO}link-1`]);
});

test('7. กลับมาหลังร้านยืนยันเงินแล้ว: ได้รับเงินแล้ว ไม่มีทางจ่ายหรือสั่งซ้ำ ทั้งหน้าเดิมค้างอยู่และโหลดใหม่', async (t) => {
  for (const keep of [true, false]) {
    const { s, page, go, boxH, box, boxGo, boxAlt } = await shop(t, { ua: UA.LINE, state: keep ? 'waiting' : 'ready' });
    await visit(page); await go.waitFor();
    if (keep) await leave(page); else { await go.click(); await page.waitForURL(`${PAYSO}link-1`); }
    s.state = 'paid'; const held = s.hold('status'); await (keep ? comeBack(page) : page.goBack()); await held.arrived;
    assert.equal(await boxAlt.isVisible(), false, 'before the answer'); assert.equal(await boxGo.isVisible(), false, 'before the answer');
    held.release(); await has(boxH, 'ได้รับเงินแล้ว');
    assert.equal(await box.locator('button:visible, a:visible').count(), 0); assert.equal(await boxAlt.getAttribute('href'), null);
  }
});

test('7. ย้อนกลับจริง (bfcache) จากหน้าจ่ายเงิน: popup ไม่เด้ง ซ่อนทางจ่ายจนได้คำตอบใหม่ แล้วขึ้นได้รับเงินแล้ว', async (t) => {
  const use = await chromium.launch({ channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache'] });
  t.after(() => use.close());
  const { s, page, go, dlg, boxH, boxGo, boxAlt } = await shop(t, { use, ua: UA.LINE });
  await visit(page); await go.waitFor(); await page.evaluate(() => { window.same = true; addEventListener('pageshow', (e) => { window.restored = e.persisted; }); });
  await go.click(); await page.waitForURL(`${PAYSO}link-1`);
  s.state = 'paid'; const held = s.hold('status'); await page.goBack({ waitUntil: 'commit' }); await held.arrived;
  assert.equal(await page.evaluate(() => window.same && window.restored), true, 'the same document came back');
  for (const e of [dlg, boxGo, boxAlt]) assert.equal(await e.isVisible(), false);
  held.release(); await has(boxH, 'ได้รับเงินแล้ว'); assert.equal(await boxGo.isVisible(), false);
});

test('8. คำตอบสถานะเก่าที่มาถึงหลังกลับมา ไม่ทับผลใหม่', async (t) => {
  const { s, page, boxH, box } = await shop(t, { state: 'waiting' });
  await visit(page, { pay: '' }); await has(boxH, 'รอผลการชำระเงิน');
  const old = s.hold('status'); await poll(page); await old.arrived;
  await leave(page); s.state = 'paid'; await comeBack(page); await has(boxH, 'ได้รับเงินแล้ว');
  old.release(); await page.waitForTimeout(300); await has(boxH, 'ได้รับเงินแล้ว'); assert.equal(await box.getAttribute('data-state'), 'paid');
});

test('8. ลิงก์ที่ขอก่อนออกจากหน้า: ไม่พาไป Payso และไม่ปลดล็อกปุ่มของคำขอใหม่', async (t) => {
  const { s, page, boxGo, boxH } = await shop(t, { ua: UA.LINE });
  await visit(page, { pay: '' }); await boxGo.waitFor();
  const old = s.hold('card'); await boxGo.click(); await old.arrived;
  await leave(page); await comeBack(page); await has(boxH, 'รอผลการชำระเงิน'); assert.equal(await boxGo.isDisabled(), false);
  const next = s.hold('card'); await boxGo.click(); await next.arrived;
  old.release(); await page.waitForTimeout(300);
  assert.match(page.url(), /\/orders\//); assert.equal(await boxGo.isDisabled(), true, 'the new request still holds the lock'); assert.equal(s.opened, 0);
  next.release(); await page.waitForURL(`${PAYSO}link-1`);
});

test('8. กลับมาทุกสถานะ: ซ่อนปุ่มจ่ายและถามใหม่ · สลับแท็บระหว่างขอลิงก์ ลิงก์ยังเปิด', async (t) => {
  const { s, ctx, page, boxGo, boxH } = await shop(t);
  await visit(page, { pay: '' }); await boxGo.waitFor();
  for (const state of ['ready', 'waiting', 'again', 'checking', 'paid', 'review']) {
    s.state = state; await leave(page); const held = s.hold('status'); await comeBack(page); await held.arrived;
    assert.equal(await boxGo.isVisible(), false, state); held.release();
    await page.waitForFunction((x) => document.querySelector('[data-cpay]').dataset.state === x, state);
  }
  s.state = 'ready'; await leave(page); await comeBack(page); await has(boxGo, 'ไปหน้าชำระเงิน');
  const held = s.hold('card'); const opening = ctx.waitForEvent('page'); await boxGo.click(); await held.arrived; await poll(page); held.release();
  await (await opening).waitForURL(`${PAYSO}link-1`); await has(boxH, 'รอผลการชำระเงิน');
});

test('9. ข้อมูลบนกล่องเดิมไม่ตรงกับที่ popup วาดไว้: ทุกปุ่มไม่สั่งอะไร ปิดให้เห็นกล่องเดิม', async (t) => {
  for (const [key, value] of [['order', NO2], ['state', 'paid']]) for (const b of ['go', 'said', 'alt', 'line']) {
    const all = await shop(t); const { s, ctx, page, dlg, go, box } = all;
    await visit(page); await go.waitFor(); await (await pays(ctx, go)).close(); await all.alt.waitFor();
    await poll(page); await all.alt.waitFor(); // เพิ่งถามผล รอบถัดไปอีก 5 วินาที: คำขอที่นับได้มาจากการแตะเท่านั้น
    const n = s.asks.length, opened = s.opened;
    await box.evaluate((e, [k, v]) => { e.dataset[k] = v; }, [key, value]);
    await all[b].click(); await gone(dlg); await page.waitForTimeout(150);
    assert.equal(s.asks.length, n, `${b} ${key}`); assert.equal(s.opened, opened); assert.equal(ctx.pages().length, 1); assert.equal(await box.isVisible(), true);
    assert.equal(await page.evaluate(() => document.activeElement?.matches('[data-cpay]')), true, 'focus goes to the box');
  }
});

test('10. เน็ตหลุด / 500 / ไม่รู้ผล: ไม่มีปุ่มจ่าย มีทางทักร้าน', async (t) => {
  for (const how of ['net', '500', 'unknown']) {
    const { s, page, h, sub, go, said, line } = await shop(t);
    if (how === 'unknown') s.state = how; else s.down = how;
    await visit(page); await has(h, 'กำลังเช็กผลการชำระเงิน'); await has(sub, 'อย่าจ่ายซ้ำ');
    assert.equal(await go.isVisible(), false, how); assert.equal(await said.isVisible(), false, how);
    assert.match(decodeURIComponent(await line.getAttribute('href')), new RegExp(NO));
  }
});

test('10. busy / off / not_found และออเดอร์ที่ไม่มีในเครื่อง: ไม่ค้างหน้าโหลด', async (t) => {
  const none = 'ตอนนี้จ่ายออนไลน์ไม่ได้ ทักร้านทาง LINE ได้เลย';
  for (const error of ['busy', 'off', 'not_found']) {
    const first = await shop(t); first.s.error = error; await visit(first.page); await has(first.dlg, none); await first.line.waitFor(); assert.equal(await first.go.isVisible(), false);
    const tap = await shop(t); await visit(tap.page); await tap.go.waitFor(); tap.s.error = error; await tap.go.click();
    if (error === 'busy') { await has(tap.dlg, 'กำลังสร้างลิงก์'); assert.equal(await tap.go.isEnabled(), true); }
    else { await has(tap.dlg, none); assert.equal(await tap.go.isVisible(), false); }
  }
  const lost = await shop(t, { orders: [] }); await visit(lost.page); await has(lost.dlg, none); await lost.line.waitFor();
});

test('10. ออเดอร์ที่ยกเลิกหรือล็อกแล้ว: popup ปิดเอง · ออเดอร์ที่ไม่ได้จ่ายบัตรไม่เปิด popup', async (t) => {
  for (const state of ['cancelled', 'locked']) {
    const { s, page, dlg, box } = await shop(t, { state }); const held = s.hold('status');
    await visit(page); await held.arrived; await dlg.waitFor(); held.release(); await gone(dlg); assert.equal(await box.isVisible(), false);
  }
  const { page, dlg } = await shop(t, { orders: [order(NO, { pay: 'promptpay' })] });
  await visit(page); await page.locator('[data-o-detail]').waitFor(); await page.waitForTimeout(300); assert.equal(await dlg.isVisible(), false);
});

test('10. หน้าจ่ายเงินเปิดครั้งที่สองไม่ได้: กลับมายังเห็นทางทักร้าน ไม่มีใบที่สอง', async (t) => {
  const { s, ctx, page, go, sub, line } = await shop(t);
  await visit(page); await go.waitFor(); await (await pays(ctx, go)).close();
  await ctx.route(`${PAYSO}**`, (r) => r.fulfill({ status: 410, contentType: 'text/html', body: 'gone' }));
  await has(go, 'เปิดหน้าชำระเงิน'); await (await pays(ctx, go)).close();
  await has(sub, 'อย่าสั่งซ้ำ ทักร้านให้ช่วย'); await line.waitFor(); assert.equal(s.links, 1);
  const [chat] = await Promise.all([ctx.waitForEvent('page'), line.click()]); await chat.waitForURL('https://line.me/**');
});

test('แจ้งร้านว่าจ่ายแล้ว และสั่งใหม่จาก popup ใช้ปุ่มจริงของกล่องเดิม', async (t) => {
  const a = await shop(t, { state: 'waiting' }); await visit(a.page); await a.said.click(); await has(a.h, 'ร้านกำลังเช็ก');
  assert.equal(await a.go.isVisible(), false); assert.equal(a.s.count('said'), 1);
  const b = await shop(t, { state: 'again', orders: [order(NO, { items: [{ sku: 'beta-oil:4', name: 'x', qty: 1, lineTotal: 1790 }] })] });
  await visit(b.page, { pay: '' }); await b.page.evaluate(() => localStorage.setItem('betaoil-cart-v2', JSON.stringify([{ sku: 'beta-oil:1', qty: 1 }]))); await visit(b.page);
  await b.go.filter({ hasText: 'สั่งใหม่' }).click(); await has(b.dlg, 'ในตะกร้ามีสินค้าอื่น'); await confirmTap(b.go); await b.page.waitForURL('**/checkout/');
});

test('11. 390 และ 1440 ทั้งไทยและอังกฤษ: ขนาดตัวอักษร ปุ่ม ตำแหน่ง และแตะพื้นหลังไม่ปิด', async (t) => {
  for (const device of [PHONE, PC]) for (const [lang, title, cta, wait] of [['', 'ชำระเงินออนไลน์', 'ไปหน้าชำระเงิน', 'รอผลการชำระเงิน'], ['/en', 'Pay online', 'Go to payment', 'Waiting for your payment']]) {
    const { s, page, dlg, h, go, said, line, x } = await shop(t, { device }); await visit(page, { lang }); await has(h, title); await has(go, cta);
    s.state = 'waiting'; await visit(page, { lang }); await has(h, wait);
    await page.waitForTimeout(300); const b = await dlg.boundingBox(), v = device.viewport;
    if (device === PC) { assert.equal(b.width, 520); assert.ok(Math.abs(b.y + b.height / 2 - v.height / 2) < 2, 'centred'); }
    else { assert.equal(b.width, 390); assert.ok(Math.abs(b.y + b.height - v.height) < 2, 'a bottom sheet'); }
    for (const btn of [go, said]) assert.ok((await btn.boundingBox()).height >= 52);
    for (const btn of [line, x]) assert.ok((await btn.boundingBox()).height >= 44);
    const small = await dlg.evaluate((d) => [...d.querySelectorAll('*')].filter((e) => e.getClientRects().length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.textContent));
    assert.deepEqual(small, []); assert.equal(await dlg.evaluate((d) => d.scrollWidth <= d.clientWidth), true);
    if (lang) assert.doesNotMatch(await dlg.innerText(), /[ก-ฺเ-๛]/);
    await page.mouse.click(5, 5); await page.waitForTimeout(100); assert.equal(await dlg.isVisible(), true, 'backdrop does not close');
  }
});

test('11. ใช้คีย์บอร์ดล้วน: Tab ถึงปุ่มจ่าย Enter เปิดหน้าจ่าย Esc ปิดแล้วโฟกัสกลับที่กล่องเดิม', async (t) => {
  const { ctx, page, go, dlg } = await shop(t, { device: PC }); await visit(page); await go.waitFor();
  const at = () => page.evaluate(() => document.activeElement?.closest('[data-pd]') && document.activeElement.hasAttribute('data-pd-go'));
  for (let i = 0; i < 6 && !(await at()); i++) await page.keyboard.press('Tab');
  assert.equal(await at(), true); const [tab] = await Promise.all([ctx.waitForEvent('page'), page.keyboard.press('Enter')]); await tab.waitForURL(`${PAYSO}link-1`); await tab.close();
  await page.bringToFront(); await page.keyboard.press('Escape'); await gone(dlg);
  await page.waitForFunction(() => document.activeElement?.matches('[data-cpay]'));
});

test('11. ปุ่มที่โฟกัสอยู่ถูกล็อกหรือหายไป: โฟกัสย้ายไปปุ่มที่ใช้ได้ใน popup และกลับมาปุ่มหลักเมื่อปลดล็อก', async (t) => {
  const { s, ctx, page, go, said } = await shop(t, { device: PC }); await visit(page); await go.waitFor();
  const on = (name) => page.waitForFunction((n) => { const e = document.activeElement; return e?.closest('[data-pd]') && e.hasAttribute(`data-pd-${n}`) && !e.disabled && e.getClientRects().length > 0; }, name);
  await go.focus(); let held = s.hold('card'); const opening = ctx.waitForEvent('page'); await page.keyboard.press('Enter'); await held.arrived; await on('x');
  held.release(); await (await opening).close(); await on('go');
  s.state = 'unknown'; await poll(page); await on('x'); s.state = 'waiting'; await poll(page); await on('go');
  await said.focus(); await poll(page); await page.waitForTimeout(200); await on('said');
  s.state = 'paid'; await poll(page); await on('done');
});
