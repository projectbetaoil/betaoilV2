// แชตที่ AI ตอบ (src/lib/chat-nuch.ts, chat-cards.ts, chat-panel.ts) กับปลายทางปลอม ไม่ต่อเน็ตและไม่สั่งซื้อจริง
// ใช้: npm run build && npm run test:e2e
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { parseRequest } from '../supabase/functions/chat-nuch/contract.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
const SHOTS = process.env.SHOTS; // โฟลเดอร์เก็บภาพ (ไม่ตั้ง = ไม่ถ่าย)

let server, browser, base;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    try {
      let body = await readFile(file);
      // เว็บจริงเป็น nuch: เปลี่ยนค่าในหน้าเพื่อทดสอบโหมดอื่น
      if (file.endsWith('.html')) {
        const html = body.toString();
        if (html.includes('chat-cfg')) assert.ok(html.includes('"brain":"nuch"'), 'เว็บจริงต้องเป็น nuch');
        body = html.replace('"brain":"nuch"', `"brain":"${/brain=(\w+)/.exec(req.headers.cookie ?? '')?.[1] ?? 'nuch'}"`);
      }
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 } };
const say = (text, rest = {}) => ({ kind: 'reply', text: [text], card: null, replies: [], go: null, ...rest });
const single = (slug, boxes) => ({ card: { layout: 'single', item: { slug, boxes } } });
const compare = (...items) => ({ card: { layout: 'compare', items: items.map(([slug, boxes]) => ({ slug, boxes })) } });
const PENDING = { kind: 'pending' }, no = (reason) => ({ kind: 'fallback', reason });
const HANG = Symbol('hang');

/** answer(body, n) = คำตอบของคำถามครั้งที่ n (เริ่ม 1): object = 200, ตัวเลข = รหัสสถานะ, HANG = ค้างไว้ · told = ผลของ shown · slowLock = เบราว์เซอร์ให้ล็อกของแชตช้ากี่มิลลิวินาที (เวลาจริง เฉพาะแท็บแรก) */
async function open(t, { path = '/products/', size = PHONE, mode = 'trial', code = 'secret-code', answer = () => say('ตอบแล้ว'), told = () => ({ ok: true }), cart: had = null, use = browser, locale = 'th-TH', slowLock = 0 } = {}) {
  const ctx = await use.newContext({ ...size, locale });
  t.after(() => ctx.close());
  await ctx.addCookies([{ name: 'brain', value: mode, url: base }]);
  if (had) await ctx.addInitScript((v) => { localStorage.getItem('betaoil-cart-v2') ?? localStorage.setItem('betaoil-cart-v2', v); }, JSON.stringify(had));
  const net = { asks: [], shown: [], other: [], held: [], hung: 0 };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const send = (r, v) => r.fulfill(typeof v === 'number' ? { status: v, headers: cors, json: { error: 'x' } } : { status: 200, headers: cors, json: v }).catch(() => {});
  await ctx.route((u) => !u.href.startsWith(base), async (r) => {
    const q = r.request();
    if (!q.url().endsWith('/functions/v1/chat-nuch')) { net.other.push(q.url()); return r.abort(); }
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const parsed = parseRequest(q.postData());
    assert.ok(parsed, 'รูปแบบที่ Edge Function ไม่รับ');
    if (parsed.kind === 'shown') { net.shown.push(parsed.body); return send(r, await told(parsed.body, net.shown.length)); }
    net.asks.push(parsed.body);
    const v = await answer(parsed.body, net.asks.length);
    if (v === HANG) { net.hung++; net.held.push((late) => { net.hung--; return send(r, late); }); } else await send(r, v);
  });
  if (slowLock) await ctx.addInitScript((ms) => {
    if (opener) return;
    const later = setTimeout.bind(window), request = navigator.locks.request.bind(navigator.locks); // ตัวจริง ก่อนใช้นาฬิกาปลอม
    navigator.locks.request = (name, ...rest) => { void request(name, () => new Promise((free) => { later(free, ms); })); return request(name, ...rest); };
  }, slowLock);
  // นับคำถามที่ยังอ่านคำตอบไม่จบ ให้ pass() รอได้ (ไม่นับการบอกผล shown บางข้อตั้งใจให้ค้าง)
  await ctx.addInitScript(() => {
    const real = window.fetch; window.openAsks = 0;
    window.fetch = async (url, init) => {
      if (!String(url).endsWith('/functions/v1/chat-nuch') || JSON.parse(init?.body ?? '{}').shown) return real(url, init);
      window.openAsks++;
      try {
        const res = await real(url, init), text = res.text.bind(res);
        res.text = () => text().finally(() => { window.openAsks--; });
        return res;
      } catch (e) { window.openAsks--; throw e; }
    };
  });
  const page = await ctx.newPage();
  nets.set(page, net);
  await page.clock.install();
  await page.goto(base + path + (code ? `#nuch=${code}` : ''));
  await show(page);
  return { page, net };
}
const show = async (page) => { await page.evaluate(() => document.querySelector('.chat-btn').click()); await page.waitForSelector('.chat-panel[open]'); };
const enter = async (page, q) => { await page.fill('#cp-in', q); await page.press('#cp-in', 'Enter'); };
/** ล็อกของแชต: held = ถืออยู่ pending = รอคิว */
const locks = (page) => page.evaluate(async () => { const { held, pending } = await navigator.locks.query(); return { held: held.map((l) => l.name), pending: pending.map((l) => l.name) }; });
/** ส่ง 1 ข้อความ ยังไม่รอให้ระบบรวมข้อความ · รอจนแท็บถือล็อกของแชต: เบราว์เซอร์ให้ล็อกตามเวลาจริง ต้องได้ก่อนเดินนาฬิกาปลอม */
const type = async (page, q) => {
  await enter(page, q);
  const chat = await page.evaluate(() => JSON.parse(sessionStorage.getItem('betaoil-nuch-v1'))?.chat);
  if (chat) await until(async () => (await locks(page)).held.includes(`betaoil-nuch:${chat}`), 'แท็บถือล็อกของแชต'); // โหมดที่ AI ปิดอยู่ไม่มีรหัสแชต
};
/** ส่งแล้วเงียบครบ 3 วินาที = ข้อความถูกส่งไปถาม */
const ask = async (page, q) => { await type(page, q); await page.clock.runFor(3000); };
/** ลำดับที่ลูกค้าเห็นในแชต ไม่รวมคำทักทาย: ข้อความลูกค้าขึ้นต้นด้วย > · จุด 3 จุด = ... */
const lines = (page) => page.evaluate(() => [...document.querySelectorAll('.cp-log > .cp-me, .cp-log > .cp-bot')].slice(1).map((e) => (e.matches('.cp-me') ? `>${e.textContent}` : e.querySelector('.cp-wait') ? '...' : e.querySelector('.cp-say').textContent)));
const tick = () => new Promise((r) => setTimeout(r, 60));
const text = (page) => page.textContent('.cp-log');
const until = async (fn, what) => { for (let i = 0; i < 200; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 25)); } assert.fail(`ไม่เกิดขึ้น: ${what}`); };
/** เดินนาฬิกาของหน้าทีละวินาที รอให้คำขอที่ไม่ได้ตั้งใจให้ค้างได้คำตอบก่อนเดินต่อ
 *  เดิมรอตายตัว 15 ms: เครื่องที่ช้ากว่านั้น นาฬิกาปลอมวิ่งเลยเวลาหมดอายุของคำขอไปก่อน ข้อทดสอบจึงไม่ผ่านเป็นบางครั้ง */
const nets = new WeakMap();
const pass = async (page, sec) => {
  for (let i = 0; i < sec; i++) {
    await page.clock.runFor(1000); await new Promise((r) => setTimeout(r, 15));
    for (let k = 0; k < 200 && (await page.evaluate(() => window.openAsks ?? 0)) > (nets.get(page)?.hung ?? 0); k++) await new Promise((r) => setTimeout(r, 10));
  }
};
const cart = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('betaoil-cart-v2') || '[]'));
const shot = async (page, name) => { if (SHOTS) { await page.screenshot({ path: join(SHOTS, `${name}.png`), animations: 'disabled' }); } };
/** ทำสำเนาแท็บ: เบราว์เซอร์คัดลอก sessionStorage ไปด้วย */
const copyTab = async (page) => { const [tab] = await Promise.all([page.context().waitForEvent('page'), page.evaluate(() => { window.open(location.href); })]); await tab.waitForLoadState(); return tab; };
const notice = (page) => page.textContent('.cp-ai');
const Q = 'ราคาแต่ละชุดเท่าไร', CANNED = /ราคาตามนี้ค่ะ/;

describe('แชตที่ AI ตอบ', { concurrency: 4 }, () => {
for (const [name, mode, code] of [['canned แม้มีรหัส', 'canned', 'secret-code'], ['trial แต่ไม่มีรหัส', 'trial', '']])
  test(`ลูกค้าทั่วไปได้แชตเดิม ไม่ส่งข้อความออก: ${name}`, async (t) => {
    const { page, net } = await open(t, { mode, code });
    assert.match(await text(page), /ไม่ถูกส่งไปที่ร้าน/);
    assert.equal(await page.isVisible('.cp-ai'), false);
    await ask(page, Q);
    await page.clock.runFor(500);
    await until(async () => CANNED.test(await text(page)), 'คำตอบของเว็บ');
    assert.equal(await page.isVisible('[data-copy-id]'), false);
    assert.deepEqual([net.asks, net.shown, net.other.filter((u) => u.includes('/functions/'))], [[], [], []]);
  });

test('หน้านโยบายพูดตรงกับโหมดแชตที่เปิดอยู่ ทั้งไทยและอังกฤษ', async () => {
  const brain = /"brain":"(\w+)"/.exec(await readFile(join(DIST, 'index.html'), 'utf8'))[1];
  for (const [file, stays, trial, ai] of [
    ['privacy/index.html', 'ข้อความที่พิมพ์อยู่ในเครื่องของคุณ', 'ลิงก์ทดลอง', 'Anthropic'],
    ['en/privacy/index.html', 'What you type stays on your device', 'trial link', 'Anthropic'],
  ]) {
    const html = await readFile(join(DIST, file), 'utf8');
    assert.deepEqual([stays, trial, ai].map((x) => html.includes(x)), [brain !== 'nuch', brain === 'trial', brain !== 'canned'], `${file} ${brain}`);
  }
});

test('ไม่มีลิงก์ทดลอง: ทุกคำตอบเหมือนโหมด canned ทุกตัวอักษร และไม่มีคำขอออกนอกเว็บ', async (t) => {
  const asks = [Q, 'สั่งซื้อยังไง', 'ส่งกี่วันถึง', 'กินยาความดันอยู่ กินได้ไหม', 'เจ็บหน้าอก หายใจไม่ออก', 'อยากคุยกับคน', 'พรุ่งนี้ฝนตกไหม'];
  const talk = async (mode) => {
    const { page, net } = await open(t, { mode, code: '' });
    for (const [i, q] of asks.entries()) {
      await ask(page, q);
      await page.clock.runFor(1000);
      await until(async () => await page.locator('.cp-say').count() > i && (await text(page)).includes(q), q);
    }
    assert.deepEqual([net.asks, net.shown, net.other], [[], [], []], mode);
    assert.equal(await page.isVisible('.cp-ai'), false);
    return page.innerHTML('.cp-log');
  };
  assert.equal(await talk('trial'), await talk('canned'));
});

for (const [name, size] of [['390', PHONE], ['1440', DESK]])
  test(`เปิดให้ทุกคน: ไม่มีลิงก์ก็ได้ AI ตอบ และเห็นว่าใช้ AI ก่อนพิมพ์ (${name})`, async (t) => {
    const { page, net } = await open(t, { mode: 'nuch', code: '', size, answer: (b) => (b.text === Q ? no('off') : say('แนะนำตัวนี้ค่ะ', single('beta-oil', 4))) });
    assert.match(await notice(page), /ใช้ AI และทีมงานเปิดอ่านแชตนี้ได้/);
    assert.doesNotMatch(await text(page), /ไม่ถูกส่งไปที่ร้าน/);
    await ask(page, 'ขอลองก่อน');
    await page.waitForSelector('.cp-card');
    assert.equal(net.asks[0].trial, undefined);
    await page.waitForTimeout(500);
    await shot(page, `live-${name}`);
    await until(() => net.shown.length === 1, 'shown');
    await ask(page, Q); // ร้านกดปิด: ได้คำตอบของเว็บ ไม่พูดถึงลิงก์ทดลอง
    await until(async () => CANNED.test(await text(page)), 'คำตอบของเว็บ');
    assert.doesNotMatch(await text(page), /ลิงก์ทดลอง/);
  });

test('ลิงก์ทดลอง: รหัสหายจากที่อยู่ก่อนสคริปต์อื่น และส่งไปกับคำถาม', async (t) => {
  const html = await readFile(join(DIST, 'index.html'), 'utf8');
  assert.match(html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)[1], /#nuch=/, 'ต้องเป็นสคริปต์แรกของหน้า');
  const { page, net } = await open(t, { path: '/products/memora/' });
  assert.equal(page.url(), `${base}/products/memora/`);
  assert.match(await notice(page), /ใช้ AI และทีมงานเปิดอ่านแชตนี้ได้/);
  await ask(page, 'สวัสดี');
  await until(async () => /ตอบแล้ว/.test(await text(page)), 'คำตอบ');
  const { trial, page: slug, lang, text: q, again } = net.asks[0];
  assert.deepEqual([trial, slug, lang, q, again], ['secret-code', 'memora', 'th', 'สวัสดี', undefined]);
  await until(() => net.shown.length === 1, 'shown');
  assert.deepEqual([net.shown[0].turn, net.shown[0].shown, net.shown[0].chat, net.shown[0].key], [net.asks[0].turn, 'reply', net.asks[0].chat, net.asks[0].key]);
  assert.match(net.asks[0].key, /^[0-9a-f]{64}$/);
  await ask(page, 'อีกข้อ');
  await until(() => net.asks.length === 2, 'คำถามที่ 2');
  assert.equal(net.asks[1].chat, net.asks[0].chat);
  assert.notEqual(net.asks[1].turn, net.asks[0].turn);
});

for (const [name, size] of [['390', PHONE], ['1440', DESK]])
  test(`การ์ดเดียว: ราคาจากเว็บ ใส่ตะกร้าได้ครั้งเดียว รีเฟรชแล้วยังล็อก (${name})`, async (t) => {
    const { page, net } = await open(t, { size, answer: () => say('แนะนำตัวนี้ค่ะ', single('beta-oil', 4)) });
    await ask(page, 'ขอลองก่อน');
    await page.waitForSelector('.cp-card');
    assert.deepEqual(await page.locator('.cp-set:visible').allTextContents(), ['1 กล่อง10 วัน690 บาท', '4 กล่อง40 วัน1,790 บาท', '8 กล่อง80 วัน3,290 บาท']);
    assert.equal(await page.inputValue('.cp-card input:checked'), 'beta-oil:4');
    await shot(page, `single-1-before-${name}`);
    await page.click('.cp-more');
    assert.equal(await page.locator('.cp-set:visible').count(), 5);
    await shot(page, `single-2-larger-${name}`);
    await page.check('.cp-card input[value="beta-oil:8"]');
    await page.evaluate(() => { const b = document.querySelector('.cp-go'); b.click(); b.click(); });
    assert.deepEqual(await cart(page), [{ sku: 'beta-oil:8', qty: 1 }]);
    assert.match(await page.textContent('.cp-added'), /BetaOil 8 กล่อง 3,290 บาท ในตะกร้าแล้ว/);
    await shot(page, `single-3-added-${name}`);
    await page.reload(); await show(page);
    assert.equal(await page.isDisabled('.cp-go'), true);
    assert.equal(await page.inputValue('.cp-card input:checked'), 'beta-oil:8');
    assert.equal(await page.getAttribute('.cp-edit', 'href'), '/cart/');
    assert.deepEqual([(await cart(page)).length, net.asks.length], [1, 1]);
    assert.ok(await page.evaluate(() => { const l = document.querySelector('.cp-log'); return l.scrollWidth <= l.clientWidth; }), 'ล้นแนวนอน');
  });

for (const [name, size] of [['390', PHONE], ['1440', DESK]])
  test(`การ์ดเทียบ: ต้องเลือกก่อน ถามเพิ่มส่งในนามลูกค้า (${name})`, async (t) => {
    const { page, net } = await open(t, { size, answer: (_, n) => (n === 1 ? say('3 ตัวนี้ค่ะ', compare(['beta-oil', 4], ['memora', 4], ['beta-care', 4])) : say('ได้ค่ะ')) });
    await ask(page, 'เทียบให้หน่อย');
    await page.waitForSelector('.cp-list');
    assert.equal(await page.isDisabled('.cp-go'), true);
    assert.equal(await page.textContent('.cp-go'), 'แตะเลือก 1 อย่าง');
    await shot(page, `compare-1-before-${name}`);
    await page.check('.cp-list input[value="memora:4"]');
    assert.equal(await page.isDisabled('.cp-go'), false);
    await shot(page, `compare-2-chosen-${name}`);
    await page.click('.cp-ask');
    await until(() => net.asks.length === 2, 'ถามเพิ่ม');
    assert.match(net.asks[1].text, /^ขอถามเพิ่มเรื่อง .+ 4 กล่อง$/);
  });

test('ชุดที่เว็บไม่ขาย: ไม่วาดการ์ด · เทียบเหลือ 1 ตัวเป็นการ์ดเดียว', async (t) => {
  const { page } = await open(t, { answer: (_, n) => (n === 1 ? say('ก', single('beta-oil', 7)) : say('ข', compare(['nope', 4], ['beta-liv-pro-plus', 4]))) });
  await ask(page, 'หนึ่ง');
  await until(async () => (await page.locator('.cp-say').allTextContents()).includes('ก'), 'ข้อความ');
  assert.equal(await page.locator('.cp-card').count(), 0);
  await ask(page, 'สอง');
  await page.waitForSelector('.cp-card:not(.cp-list)');
  assert.equal(await page.locator('.cp-set').count(), 2);
  assert.equal(await page.locator('.cp-set .cp-sub').count(), 0, 'ข้อมูลไม่ครบ ไม่บอกจำนวนวัน');
});

test('ยังคิดอยู่: ถามซ้ำด้วย again ทุก 3 วินาที ข้อความที่พิมพ์ค้างไว้ยังอยู่', async (t) => {
  const { page, net } = await open(t, { answer: (_, n) => (n === 1 ? 504 : n < 4 ? PENDING : say('มาแล้ว')) });
  await ask(page, 'รอหน่อย');
  await until(() => net.asks.length === 1, 'คำถามแรก');
  await page.fill('#cp-in', 'พิมพ์รอ');
  assert.equal(await page.isDisabled('.cp-send'), false);
  await pass(page, 7);
  assert.match(await text(page), /กำลังหาคำตอบให้ค่ะ/);
  await shot(page, 'waiting-390');
  await pass(page, 4);
  await until(async () => /มาแล้ว/.test(await text(page)), 'คำตอบ');
  assert.deepEqual(net.asks.map((a) => a.again), [undefined, true, true, true]);
  assert.equal(new Set(net.asks.map((a) => a.turn)).size, 1);
  assert.equal(await page.inputValue('#cp-in'), 'พิมพ์รอ');
  assert.equal(await page.isDisabled('.cp-send'), false);
});

test('ครบ 40 วินาที: คำตอบสำรองเป็นที่สุด คำตอบที่มาช้าไม่ขึ้น ไม่ถามซ้ำ รวมหลังรีเฟรช', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, Q);
  await until(() => net.asks.length === 1, 'คำถาม');
  await pass(page, 34);
  assert.doesNotMatch(await text(page), CANNED);
  await pass(page, 9);
  await until(async () => CANNED.test(await text(page)), 'คำตอบสำรอง');
  await until(() => net.shown.length === 1, 'shown');
  assert.equal(net.shown[0].shown, 'fallback');
  for (const late of net.held) await late(say('มาช้า'));
  await pass(page, 10);
  await page.reload(); await show(page);
  await pass(page, 10);
  assert.doesNotMatch(await text(page), /มาช้า/);
  assert.match(await text(page), CANNED);
  assert.deepEqual([net.asks.map((a) => a.again), net.shown.length], [[undefined, true], 1]);
});

test('504 ตลอด: หยุดถามเมื่อครบ 40 วินาที · shown ไม่ถึงเก็บไว้ส่งใหม่ แต่ไม่ถามคำถามเดิมอีก', async (t) => {
  const { page, net } = await open(t, { answer: () => 504, told: (_, n) => (n === 1 ? 504 : { ok: true }) });
  await ask(page, Q);
  await pass(page, 42);
  await until(async () => CANNED.test(await text(page)), 'คำตอบสำรอง');
  const asked = net.asks.length;
  assert.ok(asked >= 10 && asked <= 15, `ถาม ${asked} ครั้ง`);
  await until(() => net.shown.length === 1, 'shown ครั้งแรก');
  await page.reload(); await show(page);
  await until(() => net.shown.length === 2, 'shown ส่งใหม่');
  await pass(page, 10);
  assert.deepEqual([net.asks.length, net.shown.length, net.shown[1].shown], [asked, 2, 'fallback']);
  await page.reload(); await show(page); await pass(page, 5);
  assert.equal(net.shown.length, 2, 'ส่งถึงแล้วไม่ส่งอีก');
});

test('รีเฟรชหรือเปลี่ยนหน้าระหว่างรอ: ถามผลรอบเดิม ข้อมูลเดิมทุกช่อง', async (t) => {
  const { page, net } = await open(t, { path: '/products/memora/', answer: (b) => (b.again ? say('ผลเดิม') : HANG) });
  await ask(page, 'ถามค้างไว้');
  await until(() => net.asks.length === 1, 'คำถาม');
  await page.goto(`${base}/products/`); await show(page);
  await until(async () => /ผลเดิม/.test(await text(page)), 'คำตอบ');
  const [first, second] = net.asks;
  assert.deepEqual(second, { ...first, again: true });
  assert.equal(net.asks.length, 2);
});

test('เปิดกลับมาหลังเกิน 40 วินาที: ถามผล 1 ครั้งแล้วจบ', async (t) => {
  const { page, net } = await open(t, { answer: (b) => (b.again ? PENDING : HANG) });
  await ask(page, Q);
  await until(() => net.asks.length === 1, 'คำถาม');
  await page.evaluate(() => { const k = 'betaoil-chat-v1', v = JSON.parse(sessionStorage.getItem(k)); v[0].ask.at -= 60_000; sessionStorage.setItem(k, JSON.stringify(v)); });
  await page.reload(); await show(page);
  await until(async () => CANNED.test(await text(page)), 'คำตอบสำรอง');
  await pass(page, 10);
  assert.deepEqual(net.asks.map((a) => a.again), [undefined, true]);
});

test('ปุ่มย้อนกลับคืนหน้าเดิมจากหน่วยความจำ: ใช้ผลที่หน้าอื่นจดไว้ ไม่ถามซ้ำ', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, 'ค้าง');
  await until(() => net.asks.length === 1, 'คำถาม');
  await page.evaluate(() => {
    const k = 'betaoil-chat-v1', v = JSON.parse(sessionStorage.getItem(k));
    v[0].said = { by: 'web', reply: { text: ['สำรองจากหน้าอื่น'], slug: 'beta-oil' } }; sessionStorage.setItem(k, JSON.stringify(v));
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await net.held[0](say('มาช้า'));
  await page.waitForTimeout(100); // นาฬิกาปลอมเดินเร็วกว่าการขอล็อกจริง
  await pass(page, 45);
  assert.match(await text(page), /สำรองจากหน้าอื่น/);
  assert.doesNotMatch(await text(page), /มาช้า/);
  assert.equal(net.asks.length, 1);
});

test('แต่ละเหตุผลที่ AI ไม่ตอบ', async (t) => {
  const { page, net } = await open(t, { answer: (b) => ({ ป่วย: no('urgent'), เงียบ: no('quiet'), พัก: no('held') })[b.text] ?? (b.text === 'ห้าม' ? 403 : b.text === 'ชน' ? 409 : b.text === 'ผิดรูป' ? { kind: 'reply' } : no('off')) });
  const turn = async (q) => { const n = net.shown.length; await ask(page, q); await until(() => net.shown.length === n + 1, q); return page.evaluate(() => { const all = [...document.querySelector('.cp-log').children]; return all.slice(all.findLastIndex((e) => e.matches('.cp-me')) + 1).map((e) => e.innerHTML).join(''); }); };
  assert.match(await turn('ป่วย'), /tel:1669/);
  assert.equal(await turn('เงียบ'), '');
  assert.match(await turn('พัก'), /line\.me/);
  assert.match(await turn(Q), CANNED);
  for (const q of ['ห้าม', 'ชน', 'ผิดรูป']) assert.match(await turn(q), /ยังตอบไม่ได้/, q);
  assert.equal(net.asks.length, 7, 'ไม่ถามซ้ำ');
  assert.ok(net.shown.every((s) => s.shown === 'fallback'));
});

test('อาการฉุกเฉินที่เว็บรู้จัก: ขึ้นปุ่มโทรทันที ไม่รอ AI', async (t) => {
  const { page, net } = await open(t);
  await ask(page, 'เจ็บหน้าอกมาก');
  await page.clock.runFor(500);
  await page.waitForSelector('.cp-call[href="tel:1669"]');
  assert.equal(net.asks.length, 0);
});

test('ปุ่มไปต่อ: ตะกร้าว่างไปเลือกสินค้า ทีมงานไป LINE · HTML ในคำตอบเป็นแค่ข้อความ', async (t) => {
  const { page } = await open(t, { path: '/products/memora/', answer: (_, n) => say('<img src=x onerror=alert(1)>', { go: n === 1 ? 'cart' : 'line' }) });
  await ask(page, 'ซื้อ');
  assert.equal(await page.getAttribute('.cp-say .cp-link', 'href'), '/products/');
  await ask(page, 'คน');
  await page.waitForSelector('.cp-say .cp-line');
  assert.equal(await page.locator('.cp-say img').count(), 0);
});

test('เริ่มแชตใหม่: ทิ้งรอบเก่า ได้รหัสและ key ใหม่ · คัดลอกรหัสเต็ม 36 ตัว', async (t) => {
  const { page, net } = await open(t, { answer: (_, n) => (n === 1 ? HANG : say('รอบใหม่')) });
  await ask(page, 'รอบเก่า');
  await until(() => net.asks.length === 1, 'คำถาม');
  await page.click('.cp-head [aria-label="เมนู"]'); await shot(page, 'menu-390'); await page.click('[data-copy-id]');
  assert.equal(await page.textContent('.cp-id span'), net.asks[0].chat);
  await page.click('.cp-head [aria-label="เมนู"]'); await page.click('[data-reset]');
  await net.held[0](say('ของรอบเก่า'));
  await ask(page, 'ใหม่');
  await until(async () => /รอบใหม่/.test(await text(page)), 'คำตอบใหม่');
  assert.doesNotMatch(await text(page), /ของรอบเก่า/);
  assert.notEqual(net.asks[1].chat, net.asks[0].chat);
  assert.notEqual(net.asks[1].key, net.asks[0].key);
});

test('ปิดแชตระหว่างรอ: ยังไม่นับว่าเห็น จนกว่าจะเปิดกลับมา', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, 'ปิดก่อน');
  await until(() => net.asks.length === 1, 'คำถาม');
  await page.click('.cp-back');
  await net.held[0](say('ตอบตอนปิด'));
  await until(async () => /ตอบตอนปิด/.test(await text(page)), 'คำตอบ');
  assert.equal(net.shown.length, 0);
  await show(page);
  await until(() => net.shown.length === 1, 'shown');
  assert.equal(net.shown[0].shown, 'reply');
});

test('จอ 320: ราคายาวสุดไม่ล้นกรอบ', async (t) => {
  const { page } = await open(t, { size: { viewport: { width: 320, height: 640 } }, answer: () => say('ค่ะ', single('beta-care', 25)) });
  await ask(page, 'ชุดใหญ่');
  await page.waitForSelector('.cp-card');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cp-log, .cp-card, .cp-set, .cp-go, .cp-ask')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className)), []);
});

test('หน้าอังกฤษ: การ์ดไม่มีภาษาไทย', async (t) => {
  const { page, net } = await open(t, { path: '/en/', answer: (_, n) => say('Here you go', n === 1 ? single('memora', 15) : compare(['beta-oil', 1], ['beta-care-cream', 2])) });
  await ask(page, 'hi');
  await page.waitForSelector('.cp-card');
  assert.equal(await page.locator('.cp-set:visible').count(), 5, 'แนะนำชุดใหญ่ ต้องกางให้เห็น');
  await shot(page, 'english-390');
  await ask(page, 'compare');
  await page.waitForSelector('.cp-list');
  for (const c of await page.locator('.cp-card').allTextContents()) assert.doesNotMatch(c, /[\u0E00-\u0E7F]/, c);
  assert.equal(net.asks[0].lang, 'en');
});

test('504 ช่วงท้าย: ถามผลครั้งสุดท้ายเมื่อครบเวลา ก่อนใช้คำตอบสำรอง', async (t) => {
  const { page, net } = await open(t, { answer: (b) => (b.again ? say('มาทันพอดี') : HANG) });
  await ask(page, Q);
  await until(() => net.asks.length === 1, 'คำถาม');
  await pass(page, 38);
  await net.held[0](504);
  await pass(page, 4);
  await until(async () => /มาทันพอดี/.test(await text(page)), 'คำตอบจริง');
  assert.deepEqual(net.asks.map((a) => a.again), [undefined, true]);
});

test('ถามครั้งสุดท้ายแล้วค้าง: ได้คำตอบสำรองภายใน 43 วินาที', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, Q);
  await until(() => net.asks.length === 1, 'คำถาม');
  await pass(page, 43);
  assert.match(await text(page), CANNED);
  assert.equal(net.asks.length, 2);
});

test('ย้อนกลับจริง (bfcache) หลังเริ่มแชตใหม่ที่หน้าอื่น: ส่งและคัดลอกรหัสของแชตใหม่', async (t) => {
  // headless shell ไม่มี bfcache และ Playwright ปิดไว้ ต้องเปิด Chromium ตัวเต็ม
  const use = await chromium.launch({ channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache'] });
  t.after(() => use.close());
  const { page, net } = await open(t, { use });
  await page.evaluate(() => { window.sameDocument = true; addEventListener('pageshow', (e) => { window.restored = e.persisted; }); });
  await ask(page, 'แชตเก่า');
  await until(() => net.shown.length === 1, 'คำตอบแรก');
  await page.goto(`${base}/products/memora/`); await show(page);
  assert.match(await text(page), /แชตเก่า/, 'เปลี่ยนหน้าในแท็บเดิมไม่ใช่สำเนา');
  await page.click('.cp-head [aria-label="เมนู"]'); await page.click('[data-reset]');
  await ask(page, 'แชตใหม่');
  await until(() => net.shown.length === 2, 'คำตอบที่ 2');
  await page.goBack({ waitUntil: 'commit' });
  await until(() => page.evaluate(() => window.sameDocument && window.restored), 'หน้าเดิมจากหน่วยความจำ');
  await until(async () => /แชตใหม่/.test(await text(page)), 'ประวัติของแชตใหม่');
  await ask(page, 'หลังย้อน');
  await until(() => net.asks.length === 3, 'คำถามที่ 3');
  const [first, second, third] = net.asks;
  assert.notEqual(second.chat, first.chat);
  assert.deepEqual([third.chat, third.key], [second.chat, second.key]);
  await page.click('.cp-head [aria-label="เมนู"]'); await page.click('[data-copy-id]');
  assert.equal(await page.textContent('.cp-id span'), second.chat);
});

test('ทำสำเนาแท็บระหว่างรอ: แท็บสำเนาเริ่มแชตของตัวเอง ไม่ถามผลของแท็บเดิม', async (t) => {
  const { page, net } = await open(t, { answer: (b) => (b.text === 'ค้าง' ? HANG : say('ของแท็บสำเนา')) });
  await ask(page, 'ค้าง');
  await until(() => net.asks.length === 1, 'คำถาม');
  const tab = await copyTab(page); await show(tab);
  await tab.waitForSelector('.cp-topics');
  assert.doesNotMatch(await text(tab), /ค้าง/);
  assert.match(await notice(tab), /ใช้ AI/);
  await ask(tab, 'ถามใหม่');
  await until(async () => /ของแท็บสำเนา/.test(await text(tab)), 'คำตอบ');
  assert.equal(net.asks.length, 2);
  assert.notEqual(net.asks[1].chat, net.asks[0].chat);
  await net.held[0](say('ของแท็บเดิม'));
  await until(async () => /ของแท็บเดิม/.test(await text(page)), 'แท็บเดิมยังได้คำตอบ');
  // แต่ละแท็บรีเฟรชแล้วยังเป็นแชตของตัวเอง
  for (const [p, mine] of [[page, /ของแท็บเดิม/], [tab, /ของแท็บสำเนา/]]) { await p.reload(); await show(p); await until(async () => mine.test(await text(p)), 'แชตเดิมหลังรีเฟรช'); }
});

test('ทำสำเนาแท็บที่มีการ์ดยังไม่เลือก: แท็บสำเนาไม่มีการ์ดให้กดซ้ำ', async (t) => {
  const { page } = await open(t, { answer: () => say('แนะนำตัวนี้ค่ะ', single('beta-oil', 4)) });
  await ask(page, 'ขอลอง');
  await page.waitForSelector('.cp-card');
  const tab = await copyTab(page); await show(tab);
  await tab.waitForSelector('.cp-topics');
  assert.equal(await tab.locator('.cp-card').count(), 0);
  await page.click('.cp-go');
  assert.deepEqual(await cart(tab), [{ sku: 'beta-oil:4', qty: 1 }]);
});

test('ล็อกของแชตใหม่มาช้ากว่า 1 วินาที: แท็บเดิมยังรอจนได้ แท็บสำเนาจึงเริ่มแชตของตัวเอง', async (t) => {
  const { page } = await open(t, { slowLock: 1500 });
  await enter(page, 'ขอลอง');
  await page.clock.runFor(3000);
  await new Promise((r) => setTimeout(r, 1800));
  const tab = await copyTab(page); await show(tab);
  assert.equal(await tab.locator('.cp-me').count(), 0, 'แท็บสำเนาไม่มีประวัติของแท็บเดิม');
  assert.equal((await locks(page)).held.length, 1);
});

for (const [name, leave] of [
  ['เริ่มแชตใหม่', async (page) => { await page.click('.cp-head [aria-label="เมนู"]'); await page.click('[data-reset]'); }],
  ['ออกจากหน้า', (page) => page.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); })],
])
  test(`${name}ระหว่างล็อกยังไม่มา: เลิกขอล็อก ไม่ได้ถือทีหลัง`, async (t) => {
    const { page } = await open(t, { slowLock: 2500 });
    await enter(page, 'ขอลอง');
    assert.equal((await locks(page)).pending.length, 1, 'กำลังรอล็อก');
    await leave(page);
    await until(async () => (await locks(page)).pending.length === 0, 'เลิกขอ');
    await until(async () => (await locks(page)).held.length === 0, 'ไม่มีใครถือ');
  });

test('รหัสทดลองมาหลังหน้าเปิดแล้ว: ข้อความว่าใช้ AI ขึ้นก่อนส่งข้อความแรก', async (t) => {
  const { page, net } = await open(t, { code: '' });
  assert.match(await text(page), /ไม่ถูกส่งไปที่ร้าน/);
  await page.evaluate(() => { window.sameDocument = true; location.hash = '#nuch=secret-code'; });
  await until(() => page.evaluate(() => !window.sameDocument && document.readyState === 'complete').catch(() => false), 'โหลดหน้าใหม่');
  assert.equal(page.url(), `${base}/products/`);
  await show(page);
  assert.match(await notice(page), /ใช้ AI/);
  assert.doesNotMatch(await text(page), /ไม่ถูกส่งไปที่ร้าน/);
  await ask(page, 'หวัดดี');
  await until(() => net.asks.length === 1, 'คำถาม');
});

test('ข้อความบนจอกับทางที่ส่งต้องตรงกัน แม้รหัสเข้ามาในแท็บระหว่างแชตเปิดอยู่', async (t) => {
  const { page, net } = await open(t, { code: '' });
  await page.evaluate(() => sessionStorage.setItem('betaoil-nuch-trial', 'secret-code'));
  await ask(page, Q);
  await page.clock.runFor(500);
  await until(async () => CANNED.test(await text(page)), 'คำตอบของเว็บ');
  assert.equal(net.asks.length, 0, 'หน้าจอยังบอกว่าข้อความอยู่ในเครื่อง');
});

test('ตะกร้ามีชุดนี้ครบ 20 แล้ว: บอกว่าใส่เพิ่มไม่ได้ ไม่ขึ้นว่าเลือกแล้ว', async (t) => {
  const { page } = await open(t, { cart: [{ sku: 'beta-oil:4', qty: 20 }], answer: () => say('ค่ะ', single('beta-oil', 4)) });
  await ask(page, 'ขออีก');
  await page.click('.cp-go');
  await until(async () => /ใส่เพิ่มไม่ได้/.test(await text(page)), 'บอกว่าเต็ม');
  assert.doesNotMatch(await text(page), /เลือกแล้ว|ในตะกร้าแล้ว/);
  assert.equal(await page.textContent('.cp-go'), 'ตะกร้าเต็มแล้ว');
  assert.deepEqual(await cart(page), [{ sku: 'beta-oil:4', qty: 20 }]);
  await page.check('.cp-card input[value="beta-oil:1"]'); await page.click('.cp-go');
  assert.deepEqual((await cart(page))[1], { sku: 'beta-oil:1', qty: 1 }, 'ชุดอื่นยังใส่ได้');
});

test('การ์ดที่ขึ้นว่าเต็ม: ลบของแล้วกดได้อีก · ตะกร้าเปลี่ยนแต่ยังเต็ม = ยังบอกว่าเต็ม', async (t) => {
  const had = ['beta-oil:1', 'beta-oil:8', 'beta-oil:15', 'beta-oil:24', 'memora:1', 'memora:4', 'beta-care:1', 'beta-care:4', 'beta-life:1', 'beta-life:4'].map((sku) => ({ sku, qty: 2 }));
  const { page } = await open(t, { size: DESK, cart: had, answer: () => say('ค่ะ', single('beta-oil', 4)) });
  await ask(page, 'ขอลอง');
  await page.click('.cp-go');
  await until(async () => /ใส่เพิ่มไม่ได้/.test(await text(page)), 'บอกว่าเต็ม');
  await page.evaluate(() => dispatchEvent(new CustomEvent('cart:open')));
  await page.evaluate(() => document.querySelector('.cl [data-act=dec]').click());
  assert.equal(await page.isDisabled('.cp-go'), true, 'ยังครบ 10 รายการ');
  await page.evaluate(() => document.querySelector('.cl [data-act=del]').click());
  await page.clock.runFor(300);
  await until(async () => !(await page.isDisabled('.cp-go')), 'กดได้อีก');
  assert.equal(await page.textContent('.cp-go'), 'เลือกชุดนี้');
  assert.doesNotMatch(await text(page), /ใส่เพิ่มไม่ได้/);
  await page.evaluate(() => document.querySelector('.cp-go').click());
  assert.deepEqual((await cart(page)).at(-1), { sku: 'beta-oil:4', qty: 1 });
});

test('แถบ AI ไม่เกิน 2 บรรทัด ทั้งไทยและอังกฤษ จอ 320 360 375', async (t) => {
  for (const width of [320, 360, 375]) for (const path of ['/products/', '/en/']) {
    const { page } = await open(t, { path, size: { ...PHONE, viewport: { width, height: 740 } } });
    const lines = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.cp-ai')); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
    assert.ok(lines <= 2, `${width} ${path}: ${lines} บรรทัด`);
    if (path === '/en/') await shot(page, `ai-notice-en-${width}`);
  }
});

test('แนวนอนเตี้ยมาก (แป้นพิมพ์เปิด): แถบ AI เลื่อนไปกับแชต ปิดแป้นพิมพ์แล้วกลับมาอยู่ใต้หัว', async (t) => {
  const { page, net } = await open(t, { size: { ...PHONE, viewport: { width: 844, height: 390 } } });
  const kbd = (h) => page.evaluate((v) => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => v }); visualViewport.dispatchEvent(new Event('resize')); }, h);
  const seat = () => page.evaluate(() => { const l = document.querySelector('.cp-log'); return { inside: l.contains(document.querySelector('.cp-ai')), room: l.clientHeight, n: document.querySelectorAll('.cp-ai').length }; });
  assert.equal((await seat()).inside, false);
  await kbd(190);
  let s = await seat();
  assert.ok(s.inside && s.room >= 70, JSON.stringify(s));
  assert.equal(await page.evaluate(() => document.querySelector('.cp-log').scrollTop), 0, 'ยังไม่พิมพ์: เห็นแถบ AI ก่อน');
  await shot(page, 'ai-notice-landscape-kbd');
  await ask(page, 'หนึ่ง'); await until(() => net.shown.length === 1, 'คำตอบ');
  await page.evaluate(() => document.querySelector('[data-reset]').click());
  assert.deepEqual([(await seat()).inside, (await seat()).n], [true, 1], 'เริ่มแชตใหม่แล้วแถบยังอยู่');
  await kbd(390);
  s = await seat();
  assert.deepEqual([s.inside, s.n], [false, 1]);
});

for (const [name, size] of [['390', PHONE], ['1440', DESK]]) for (const [kind, card] of [['single', single('beta-oil', 4)], ['compare', compare(['beta-oil', 4], ['memora', 4], ['beta-care', 4])]])
  test(`แตะเลือกชุดที่จุดเดิม 2 ครั้ง: การ์ดไม่ขยับ ยังอยู่ในแชต (${kind} ${name})`, async (t) => {
    const { page } = await open(t, { size, answer: () => say('แนะนำค่ะ', card) });
    const tap = (x, y) => (size === PHONE ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    for (const gap of [80, 250, 500]) {
      await ask(page, `ขอดู ${gap}`);
      await until(async () => await page.locator('.cp-card').count() === [80, 250, 500].indexOf(gap) + 1, 'การ์ด');
      const last = page.locator('.cp-card').last(), go = last.locator('.cp-go');
      await page.waitForTimeout(700); // เลื่อนจอจบก่อน
      if (kind === 'compare') await last.locator('input').first().check();
      await go.scrollIntoViewIfNeeded(); await page.waitForTimeout(100);
      if (gap === 80) await shot(page, `tap-${kind}-1-before-${name}`);
      const before = await last.boundingBox(), b = await go.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      const path = page.url();
      await tap(x, y); await page.waitForTimeout(gap); await tap(x, y); await page.waitForTimeout(300);
      assert.equal(page.url(), path);
      assert.deepEqual(await last.boundingBox(), before);
      assert.equal(await go.isDisabled(), true);
      const link = await page.locator('.cp-edit').last().boundingBox(), log = await page.locator('.cp-log').boundingBox();
      assert.ok(link.y >= b.y + b.height, 'ลิงก์อยู่ใต้ปุ่ม');
      if (size === PHONE) assert.ok(link.y + link.height <= log.y + log.height, 'เห็นลิงก์โดยไม่ต้องเลื่อน');
      if (gap === 80) await shot(page, `tap-${kind}-2-after-${name}`);
    }
    assert.equal((await cart(page)).reduce((n, l) => n + l.qty, 0), 3);
  });

test('หน้าอังกฤษ ตะกร้าว่าง: ปุ่มไปหน้าสินค้าภาษาอังกฤษ', async (t) => {
  const { page } = await open(t, { path: '/en/', answer: () => say('ok', { go: 'cart' }) });
  await ask(page, 'buy');
  assert.equal(await page.getAttribute('.cp-say .cp-link', 'href'), '/en/products/');
});

for (const [name, size] of [['390', PHONE], ['1440', DESK]]) {
  test(`ลิงก์ทดลองยังใช้ไม่ได้: บอกให้ติดต่อทีมงาน รวมหลังรีเฟรช (${name})`, async (t) => {
    const { page } = await open(t, { size, answer: () => no('off') });
    await ask(page, Q);
    await until(async () => /ตอนนี้ลิงก์ทดลองยังใช้ไม่ได้ ติดต่อทีมงาน/.test(await text(page)), 'บอกว่าลิงก์ใช้ไม่ได้');
    assert.match(await text(page), CANNED);
    await page.waitForTimeout(500);
    await shot(page, `bad-link-${name}`);
    await page.reload(); await show(page);
    assert.match(await text(page), /ลิงก์ทดลองยังใช้ไม่ได้/);
  });
  test(`ข้อความว่าใช้ AI อยู่ใต้หัวแชตตลอด ไม่เกิน 2 บรรทัด (${name})`, async (t) => {
    for (const path of ['/products/', '/en/']) {
      const { page, net } = await open(t, { path, size, answer: () => say('ยาว\n'.repeat(40)) });
      for (let i = 1; i <= 3; i++) { await ask(page, `ข้อ ${i}`); await until(() => net.shown.length === i, 'คำตอบ'); }
      await page.waitForTimeout(500);
      const at = () => page.evaluate(() => { const e = document.querySelector('.cp-ai'), b = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e); return { gap: b.top - document.querySelector('.cp-head').getBoundingClientRect().bottom, lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, top: document.querySelector('.cp-log').scrollTop }; });
      const end = await at();
      assert.ok(end.top > 100, 'ต้องเลื่อนลงมาแล้ว');
      assert.equal(Math.round(end.gap), 0);
      assert.ok(end.lines <= 2, `${end.lines} บรรทัด`);
      if (path === '/products/') await shot(page, `ai-notice-${name}`);
    }
  });
}

test('เน็ตหลุดหรือรหัสถูก แต่ AI ไม่ตอบ: ไม่บอกว่าลิงก์เสีย', async (t) => {
  const { page, net } = await open(t, { answer: (b) => (b.text === 'หนึ่ง' ? no('cap') : 403) });
  for (const q of ['หนึ่ง', 'สอง']) { const n = net.shown.length; await ask(page, q); await until(() => net.shown.length === n + 1, q); }
  assert.doesNotMatch(await text(page), /ลิงก์ทดลอง/);
});

// ---------- พิมพ์ติดกันหลายข้อความ ----------
for (const [name, size] of [['390', PHONE], ['1440', DESK]])
  test(`หลายข้อความ: ขึ้นจอทันที ส่งรวมครั้งเดียวหลังเงียบ 3 วินาที จุดรอมีอันเดียว (${name})`, async (t) => {
    const { page, net } = await open(t, { size, answer: () => HANG });
    for (const q of ['สวัสดีค่ะ', 'มีแบบ 4 กล่องไหม', 'ส่งกี่วันถึง']) { await type(page, q); await page.clock.runFor(1000); }
    assert.deepEqual(await lines(page), ['>สวัสดีค่ะ', '>มีแบบ 4 กล่องไหม', '>ส่งกี่วันถึง', '...']);
    assert.equal(net.asks.length, 0, 'ยังไม่เงียบครบ 3 วินาที');
    await page.clock.runFor(2000);
    await until(() => net.asks.length === 1, 'ส่งรวม');
    assert.equal(net.asks[0].text, 'สวัสดีค่ะ\nมีแบบ 4 กล่องไหม\nส่งกี่วันถึง');
    await page.fill('#cp-in', 'ขอเก็บปลายทาง');
    assert.equal(await page.isDisabled('.cp-send'), false, 'ส่งเพิ่มระหว่างรอได้');
    await page.click('.cp-send');
    assert.equal(await page.inputValue('#cp-in'), '');
    assert.deepEqual((await lines(page)).slice(-2), ['>ขอเก็บปลายทาง', '...']);
    await page.waitForTimeout(500);
    await shot(page, `many-1-waiting-${name}`);
    await net.held[0](say('มีค่ะ ชุด 4 กล่อง ส่งฟรีนะคะ'));
    await until(() => net.asks.length === 2 || page.clock.runFor(500).then(() => false), 'รอบถัดไป');
    await net.held[1](say('เก็บปลายทางได้ค่ะ'));
    await until(async () => !(await lines(page)).includes('...'), 'คำตอบที่ 2');
    await page.waitForTimeout(500);
    await shot(page, `many-2-answered-${name}`);
  });

test('ยังพิมพ์อยู่: รอต่อ แต่ไม่เกิน 10 วินาทีนับจากข้อความแรก · ลบที่พิมพ์แล้วรอเงียบ 3 วินาที', async (t) => {
  const { page, net } = await open(t, { answer: () => say('ค่ะ') });
  await type(page, 'หนึ่ง');
  await page.fill('#cp-in', 'กำลังพิม');
  await pass(page, 8);
  assert.equal(net.asks.length, 0, 'ยังพิมพ์อยู่');
  await pass(page, 2);
  await until(() => net.asks.length === 1, 'ครบ 10 วินาที');
  assert.equal(net.asks[0].text, 'หนึ่ง');
  assert.equal(await page.inputValue('#cp-in'), 'กำลังพิม', 'ที่พิมพ์ค้างไว้ยังอยู่');
  await until(() => net.shown.length === 1, 'คำตอบ');
  await page.press('#cp-in', 'Enter');
  await page.fill('#cp-in', 'ไม่เอาแล้ว'); await pass(page, 4);
  await page.fill('#cp-in', ''); await page.clock.runFor(2000); await tick();
  assert.equal(net.asks.length, 1);
  await page.clock.runFor(1000);
  await until(() => net.asks.length === 2, 'เงียบครบ 3 วินาที');
  assert.equal(net.asks[1].text, 'กำลังพิม');
});

test('ส่งเพิ่มระหว่างรอ: คำตอบเดิมขึ้นก่อน ที่ค้างรวมเป็นรอบถัดไป ส่งทีละรอบ', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, 'หนึ่ง');
  await until(() => net.asks.length === 1, 'รอบแรก');
  await type(page, 'สอง'); await type(page, 'สาม');
  await pass(page, 12);
  assert.equal(new Set(net.asks.map((a) => a.turn)).size, 1, 'รอบแรกยังไม่จบ ห้ามส่งรอบใหม่');
  assert.deepEqual(await lines(page), ['>หนึ่ง', '>สอง', '>สาม', '...']);
  assert.equal(await page.locator('.cp-slow').count(), 1);
  await page.evaluate(() => { document.querySelector('.cp-slow').dataset.same = '1'; });
  await type(page, 'สี่'); await tick();
  assert.equal(await page.getAttribute('.cp-slow', 'data-same'), '1', 'ข้อความใหม่ไม่ทำให้ประกาศซ้ำว่ากำลังหาคำตอบ');
  await net.held[0](say('ตอบหนึ่ง'));
  await until(() => net.asks.some((a) => a.text === 'สอง\nสาม\nสี่'), 'รอบถัดไป');
  assert.deepEqual(await lines(page), ['>หนึ่ง', 'ตอบหนึ่ง', '>สอง', '>สาม', '>สี่', '...']);
  await net.held.at(-1)(say('ตอบสองสาม'));
  await until(async () => (await lines(page)).join('|') === '>หนึ่ง|ตอบหนึ่ง|>สอง|>สาม|>สี่|ตอบสองสาม', 'คำตอบครบ');
  await until(() => net.shown.length === 2, 'บอกว่าเห็นทั้งสองรอบ');
  await pass(page, 5);
  assert.equal(new Set(net.asks.map((a) => a.turn)).size, 2);
});

test('รวมเกิน 300 ตัวอักษร: แบ่งที่ขอบข้อความ คำของลูกค้าอยู่ครบ', async (t) => {
  const { page, net } = await open(t, { answer: () => say('ค่ะ') });
  const all = ['ก'.repeat(150), 'ข'.repeat(149), 'ค'.repeat(200), 'ง'.repeat(100), '😀'.repeat(140)];
  for (const q of all) await type(page, q);
  await until(() => net.asks.length === 3 || page.clock.runFor(1000).then(() => false), 'ครบทุกรอบ');
  assert.deepEqual(net.asks.map((a) => a.text), [`${all[0]}\n${all[1]}`, all[2], `${all[3]}\n${all[4]}`]);
  assert.equal(await page.locator('.cp-me').count(), 5);
});

test('ฉุกเฉินระหว่างรอ: ขึ้นปุ่มโทรทันที ข้อความอื่นยังถูกส่ง และปุ่มโทรยังอยู่ในจอ', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, 'หนึ่ง');
  await until(() => net.asks.length === 1, 'รอบแรก');
  await type(page, 'สอง'); await type(page, 'เจ็บหน้าอกมาก');
  assert.equal(await page.isVisible('.cp-call[href="tel:1669"]'), true);
  assert.equal(await page.locator('.cp-wait').count(), 1);
  await net.held[0](say('ยาวมาก\n'.repeat(40)));
  await until(() => net.asks.length === 2, 'ข้อความที่ค้าง');
  assert.equal(net.asks[1].text, 'สอง');
  await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => { const b = document.querySelector('.cp-call').getBoundingClientRect(), l = document.querySelector('.cp-log').getBoundingClientRect(); return b.top >= l.top && b.bottom <= l.bottom + 1; }), 'ปุ่มโทรหลุดจอ');
});

const CALL = '.cp-call[href="tel:1669"]';
// ต่อฟองแล้วเข้าเงื่อนไข: การ์ดโทรขึ้นเพิ่ม ข้อความยังถูกส่งและได้คำตอบตามปกติ (อาจต่อผิดความหมาย เช่น หมด+สติ๊กเกอร์)
for (const [name, path, parts] of [['ต่อติด', '/products/', ['หายใจ', 'ไม่ออก']], ['สามฟอง', '/products/', ['เจ็บ', 'หน้า', 'อก']], ['เว้นวรรค', '/en/', ['I cannot', 'breathe']], ['ต่อผิดความหมาย', '/products/', ['เอาทั้งหมด', 'สติ๊กเกอร์แถมไหม']]])
  test(`ฉุกเฉินแยกฟอง: ขึ้นปุ่มโทรทันทีครั้งเดียว และข้อความยังได้คำตอบ (${name})`, async (t) => {
    const { page, net } = await open(t, { path, answer: () => say('ตอบแล้ว') });
    for (const q of parts.slice(0, -1)) await type(page, q);
    assert.equal(await page.locator(CALL).count(), 0);
    await type(page, parts.at(-1));
    assert.equal(await page.locator(CALL).count(), 1);
    await type(page, 'ok');
    const seen = await lines(page);
    const card = seen[parts.length];
    assert.match(card, /1669/);
    assert.deepEqual(seen, [...parts.map((q) => `>${q}`), card, '>ok', '...'], 'การ์ดไม่ใช่คำตอบ: ยังรออยู่');
    assert.equal(net.asks.length, 0);
    await page.clock.runFor(3000);
    await until(() => net.shown.length === 1, 'คำตอบ');
    assert.deepEqual(net.asks.map((a) => a.text), [[...parts, 'ok'].join('\n')]);
    const done = [...seen.slice(0, -1), 'ตอบแล้ว'];
    assert.deepEqual(await lines(page), done);
    await page.reload(); await show(page); await pass(page, 5);
    assert.deepEqual(await lines(page), done, 'หลังรีเฟรช');
    assert.equal(net.asks.length, 1);
  });

for (const parts of [['หายใจ', 'ไม่ออก'], ['เอาทั้งหมด', 'สติ๊กเกอร์แถมไหม']])
  test(`ฉุกเฉินแยกฟอง: รีเฟรชก่อนส่ง การ์ดยังอยู่ และได้คำตอบครั้งเดียวใต้การ์ด (${parts[0]})`, async (t) => {
    const { page, net } = await open(t, { answer: () => say('ตอบแล้ว') });
    for (const q of parts) await type(page, q);
    await page.reload(); await show(page);
    assert.equal(await page.locator(CALL).count(), 1);
    await until(() => net.shown.length === 1 || page.clock.runFor(500).then(() => false), 'คำตอบ');
    await pass(page, 5);
    assert.deepEqual(net.asks.map((a) => a.text), [parts.join('\n')]);
    const seen = await lines(page);
    assert.match(seen[2], /1669/);
    assert.deepEqual(seen, [...parts.map((q) => `>${q}`), seen[2], 'ตอบแล้ว']);
  });

test('ฉุกเฉินแยกฟอง: ฟองแรกส่งไปแล้วและยังรอคำตอบ ก็ขึ้นปุ่มโทรทันที ครั้งเดียวต่อช่วงที่ค้าง', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, 'หายใจ');
  await until(() => net.asks.length === 1, 'รอบแรก');
  for (const q of ['ไม่ออก', 'หายใจ', 'ไม่ออก']) await type(page, q);
  assert.equal(await page.locator(CALL).count(), 1);
  await net.held[0](say('ตอบหนึ่ง'));
  await until(() => net.asks.length === 2 || page.clock.runFor(500).then(() => false), 'รอบถัดไป');
  assert.equal(net.asks[1].text, 'ไม่ออก\nหายใจ\nไม่ออก');
  const seen = await lines(page);
  assert.deepEqual([seen[0], seen[1], seen[2], ...seen.slice(4)], ['>หายใจ', 'ตอบหนึ่ง', '>ไม่ออก', '>หายใจ', '>ไม่ออก', '...']);
  assert.match(seen[3], /1669/);
  await net.held[1](say('ตอบสอง'));
  await until(() => net.shown.length === 2, 'จบช่วงที่ค้าง');
  await type(page, 'หายใจ'); await type(page, 'ไม่ออก');
  assert.equal(await page.locator(CALL).count(), 2, 'ช่วงใหม่ขึ้นได้อีก');
});

test('ฉุกเฉินแยกฟอง: คำตอบยาวมาทีหลัง ปุ่มโทรยังอยู่ในจอ', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  const inView = async (what) => {
    await page.waitForTimeout(500);
    assert.ok(await page.evaluate((c) => { const b = document.querySelector(c).getBoundingClientRect(), l = document.querySelector('.cp-log').getBoundingClientRect(); return b.top >= l.top && b.bottom <= l.bottom + 1; }, CALL), what);
  };
  await ask(page, 'หนึ่ง');
  await until(() => net.asks.length === 1, 'รอบแรก');
  for (const q of ['หายใจ', 'ไม่ออก', 'ช่วยด้วย']) await type(page, q);
  await net.held[0](say('ยาวมาก\n'.repeat(40)));
  await until(() => net.asks.length === 2 || page.clock.runFor(500).then(() => false), 'รอบถัดไป');
  await inView('คำตอบรอบก่อน');
  await net.held[1](say('ยาวมาก\n'.repeat(40)));
  await until(() => net.shown.length === 2, 'คำตอบรอบนี้');
  await inView('คำตอบรอบนี้');
});

/** รอบแรกตอบแล้ว แต่คำขอที่บอกว่าลูกค้าเห็นคำตอบยังค้าง · free() = ให้คำขอนั้นเสร็จ */
async function slowTell(t) {
  let free;
  const gate = new Promise((r) => { free = r; });
  const { page, net } = await open(t, { answer: () => say('ค่ะ'), told: (_, n) => (n === 1 ? gate.then(() => ({ ok: true })) : { ok: true }) });
  await ask(page, 'หนึ่ง');
  await until(() => net.shown.length === 1, 'กำลังบอกว่าเห็นแล้ว');
  return { page, net, free };
}

test('บอกผลรอบก่อนช้า: พิมพ์ต่อระหว่างนั้น ยังรอเงียบ 3 วินาทีก่อนส่ง', async (t) => {
  const { page, net, free } = await slowTell(t);
  await ask(page, 'สอง');
  await type(page, 'สาม'); await page.fill('#cp-in', 'สี่');
  free(); await tick(); await tick();
  assert.equal(net.asks.length, 1, 'ยังพิมพ์อยู่');
  await page.press('#cp-in', 'Enter');
  await page.clock.runFor(2000); await tick();
  assert.equal(net.asks.length, 1, 'ยังไม่เงียบครบ 3 วินาที');
  await page.clock.runFor(1000);
  await until(() => net.asks.length === 2, 'เงียบครบ');
  assert.equal(net.asks[1].text, 'สอง\nสาม\nสี่');
});

test('บอกผลรอบก่อนช้า: ยังพิมพ์ค้าง ส่งเมื่อครบ 10 วินาทีนับจากข้อความแรก ไม่รอผลซ้ำอีกรอบ', async (t) => {
  const { page, net } = await slowTell(t);
  await ask(page, 'สอง');
  await page.fill('#cp-in', 'พิมพ์ค้าง');
  await pass(page, 6); await tick();
  assert.equal(net.asks.length, 1, 'ยังพิมพ์อยู่');
  await pass(page, 1);
  await until(() => net.asks.length === 2, 'ครบ 10 วินาที');
  assert.equal(net.asks[1].text, 'สอง');
});

test('บอกผลรอบก่อนช้า: เข้าเงื่อนไขฉุกเฉินระหว่างนั้น ขึ้นปุ่มโทรและยังส่งรวมครั้งเดียว', async (t) => {
  const { page, net, free } = await slowTell(t);
  await ask(page, 'หายใจ');
  await type(page, 'ไม่ออก');
  assert.equal(await page.locator(CALL).count(), 1);
  free(); await tick(); await pass(page, 5);
  await until(() => net.shown.length === 2, 'คำตอบ');
  assert.deepEqual(net.asks.map((a) => a.text), ['หนึ่ง', 'หายใจ\nไม่ออก']);
});

test('มือถือ: แตะปุ่มส่งแล้วโฟกัสยังอยู่ในช่องพิมพ์ พิมพ์ข้อความถัดไปได้ทันที', async (t) => {
  const { page } = await open(t, { answer: () => HANG });
  await page.tap('#cp-in');
  await page.keyboard.type('one');
  await page.evaluate(() => { window.blurs = 0; document.querySelector('#cp-in').addEventListener('blur', () => { window.blurs++; }); });
  await page.tap('.cp-send');
  await page.keyboard.type('two');
  assert.deepEqual([await page.inputValue('#cp-in'), await page.evaluate(() => window.blurs)], ['two', 0], 'หลุดโฟกัสแม้ครู่เดียวแป้นพิมพ์ก็ปิด');
  await page.tap('.cp-send');
  assert.deepEqual(await lines(page), ['>one', '>two', '...']);
});

test('ใช้คีย์บอร์ดกดปุ่มส่ง: ส่งได้ และโฟกัสยังอยู่ในแชต', async (t) => {
  const { page } = await open(t, { size: DESK, answer: () => HANG });
  await page.fill('#cp-in', 'หนึ่ง');
  await page.focus('.cp-send');
  await page.keyboard.press('Enter');
  assert.deepEqual(await lines(page), ['>หนึ่ง', '...']);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'cp-log');
});

test('คำถามสำเร็จรูปและปุ่มถามเพิ่มในการ์ด: ส่งทันที ไม่รอ 3 วินาที', async (t) => {
  const { page, net } = await open(t, { answer: (_, n) => (n === 1 ? say('ก', compare(['beta-oil', 4], ['memora', 4])) : say('ข')) });
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.click('[data-ask]');
  await until(() => net.asks.length === 1, 'คำถามสำเร็จรูป');
  await page.waitForSelector('.cp-list');
  await page.click('.cp-ask');
  await until(() => net.asks.length === 2, 'ถามเพิ่มจากการ์ด');
});

test('รีเฟรชหรือเปลี่ยนหน้าก่อนข้อความถูกส่ง: ส่งต่อเมื่อเปิดแชตกลับมา ครั้งเดียว', async (t) => {
  const { page, net } = await open(t, { path: '/products/memora/', answer: () => say('ค่ะ') });
  await type(page, 'หนึ่ง'); await type(page, 'สอง');
  await page.goto(`${base}/products/`);
  await pass(page, 4);
  assert.equal(net.asks.length, 0);
  await show(page);
  await until(() => net.shown.length === 1, 'คำตอบ');
  assert.deepEqual([net.asks[0].text, net.asks[0].page, net.asks[0].again], ['หนึ่ง\nสอง', 'memora', undefined]);
  await page.reload(); await show(page); await pass(page, 5);
  assert.equal(net.asks.length, 1);
  assert.deepEqual(await lines(page), ['>หนึ่ง', '>สอง', 'ค่ะ']);
});

test('รีเฟรชระหว่างรอและมีข้อความค้าง: ถามผลรอบเดิมก่อน แล้วส่งที่ค้าง', async (t) => {
  const { page, net } = await open(t, { answer: (b) => (b.again ? say('ผลเดิม') : b.text === 'หนึ่ง' ? HANG : say('ผลใหม่')) });
  await ask(page, 'หนึ่ง');
  await until(() => net.asks.length === 1, 'รอบแรก');
  await type(page, 'สอง'); await type(page, 'สาม');
  await page.reload(); await show(page);
  await until(() => net.shown.length === 2 || page.clock.runFor(500).then(() => false), 'คำตอบครบ');
  assert.deepEqual(net.asks.map((a) => [a.text, a.again]), [['หนึ่ง', undefined], ['หนึ่ง', true], ['สอง\nสาม', undefined]]);
  assert.deepEqual(await lines(page), ['>หนึ่ง', 'ผลเดิม', '>สอง', '>สาม', 'ผลใหม่']);
});

test('ปิดแชตก่อนข้อความถูกส่ง: ส่งครั้งเดียว เปิดกลับมาเห็นคำตอบ', async (t) => {
  const { page, net } = await open(t, { answer: () => say('ค่ะ') });
  await type(page, 'หนึ่ง'); await type(page, 'สอง');
  await page.click('.cp-back');
  await pass(page, 5);
  await show(page);
  await until(() => net.shown.length === 1, 'เห็นคำตอบ');
  await pass(page, 5);
  assert.deepEqual(net.asks.map((a) => a.text), ['หนึ่ง\nสอง']);
  assert.deepEqual(await lines(page), ['>หนึ่ง', '>สอง', 'ค่ะ']);
});

test('ทำสำเนาแท็บตอนข้อความยังไม่ถูกส่ง: แท็บเดิมส่งแท็บเดียว', async (t) => {
  const { page, net } = await open(t, { answer: () => say('ค่ะ') });
  await type(page, 'หนึ่ง');
  await page.fill('#cp-in', 'พิมพ์ค้าง'); // ยังไม่ส่งจนกว่าจะเปิดแท็บสำเนาเสร็จ
  const tab = await copyTab(page); await show(tab);
  await tab.waitForSelector('.cp-topics');
  await page.bringToFront(); await pass(page, 10); await pass(tab, 5);
  await until(() => net.asks.length === 1, 'แท็บเดิมส่ง');
  assert.equal(await tab.locator('.cp-me').count(), 0);
});

test('เริ่มแชตใหม่ระหว่างรอ: ข้อความที่ยังไม่ส่งถูกทิ้งด้วย', async (t) => {
  const { page, net } = await open(t, { answer: () => HANG });
  await ask(page, 'หนึ่ง');
  await until(() => net.asks.length === 1, 'รอบแรก');
  await type(page, 'สอง');
  await page.click('.cp-head [aria-label="เมนู"]'); await page.click('[data-reset]');
  await net.held[0](say('ของเก่า'));
  await pass(page, 12);
  assert.equal(net.asks.length, 1);
  assert.deepEqual(await lines(page), []);
  await type(page, 'ใหม่'); await page.click('.cp-head [aria-label="เมนู"]'); await page.click('[data-reset]');
  await pass(page, 12);
  assert.equal(net.asks.length, 1, 'ทิ้งก่อนส่ง');
});

test('AI ไม่ตอบ: คำตอบของเว็บครบทุกข้อที่ถามรวมกัน', async (t) => {
  const { page, net } = await open(t, { mode: 'nuch', code: '', answer: () => no('off') });
  await type(page, 'คือว่า'); await type(page, Q); await ask(page, 'จ่ายปลายทางได้ไหม');
  await until(() => net.shown.length === 1, 'คำตอบ');
  const last = (await lines(page)).at(-1);
  assert.match(last, CANNED); assert.match(last, /จ่ายปลายทางได้ค่ะ/); assert.doesNotMatch(last, /ยังตอบไม่ได้/);
});

test('หลายข้อความในหน้าอังกฤษ: จุดรออ่านออกเสียงได้เป็นอังกฤษ ไม่ประกาศซ้ำทุกข้อความ', async (t) => {
  const { page } = await open(t, { path: '/en/', answer: () => HANG });
  await page.evaluate(() => { window.said = []; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => window.said.push(n.textContent)))).observe(document.querySelector('.cp-log'), { childList: true }); });
  for (const q of ['hi', 'how much', 'is it free shipping']) await type(page, q);
  assert.equal(await page.getAttribute('.cp-log', 'aria-live'), 'polite');
  assert.deepEqual((await page.evaluate(() => window.said)).sort(), ['Replying', 'hi', 'how much', 'is it free shipping'].sort());
});

test('AI ปิดอยู่: ทุกข้อความได้คำตอบของตัวเอง ไม่รวม ไม่รอ 3 วินาที', async (t) => {
  const { page, net } = await open(t, { mode: 'canned', code: '' });
  await type(page, Q); await type(page, 'จ่ายปลายทางได้ไหม');
  await page.clock.runFor(500);
  await until(async () => !(await lines(page)).includes('...'), 'คำตอบ');
  const seen = await lines(page);
  assert.equal(seen.length, 4);
  assert.match(seen[1], CANNED); assert.match(seen[3], /จ่ายปลายทางได้ค่ะ/);
  assert.equal(net.asks.length, 0);
});
});
