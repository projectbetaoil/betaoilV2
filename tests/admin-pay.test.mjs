// หลังบ้าน: ออเดอร์จ่ายออนไลน์ที่เงินยังไม่เข้าครบต้องไม่มีปุ่มแพ็กหรือส่ง · ไม่ต่อเน็ต ฐานข้อมูลจำลอง
// ใช้: npm run build && npm run test:e2e
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const REF = '100000000001';
let server, browser, base;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`; browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const order = { id: 1, order_no: 'BO-24A7K9', status: 'confirmed', channel: 'web', payment_method: 'card', payment_status: 'unpaid', customer_name: 'ลูกค้า สมมติ', phone: '0812345678', address_line: '1', subdistrict: 'กก', district: 'ขข', province: 'คค', postcode: '10310',
  total: 1790, subtotal: 1790, shipping_fee: 0, cod_fee: 0, discount: 0, lang: 'th', created_at: '2026-12-28T10:00:00Z', sets: 1, items: [], events: [], next: ['packing', 'shipped', 'cancelled'] };
const card = { state: 'open', ref: REF, amount: 1790, got_ref: null, got_amount: null, shop_by: null, sent_at: 'x', conflict: null, reason: null, said_paid_at: 'x', slow_sent_at: null };

async function openAdmin(t) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH' }); t.after(() => ctx.close());
  let o = order, pay = card;
  await ctx.addInitScript(() => {
    localStorage.setItem('betaoil-session', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: 9999999999999, email: 'a@example.com', user_id: 'u' }));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => { window.copied = s; } } });
  });
  await ctx.route((u) => !u.href.startsWith(base), (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const answers = { is_admin: true, admin_list_orders: { orders: [o], counts: {} }, admin_get_order: o, admin_payment: pay };
    return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(answers[r.request().url().split('/rpc/')[1]] ?? null) });
  });
  const page = await ctx.newPage(); const box = page.locator('[data-detail]');
  const show = async (row, p) => { o = { ...order, ...row }; pay = p; await page.goto(`${base}/admin/?o=${o.order_no}`); await box.locator('.pay').waitFor(); };
  const packable = async () => [await box.getByRole('button', { name: 'เริ่มแพ็ก' }).count(), await box.locator('form.ship').count()];
  const heads = () => box.locator('section > h3').allTextContents();

  return { page, box, show, packable, heads };
}

test('ปุ่มแพ็กและส่งมีเฉพาะตอนเงินเข้าครบ · กล่องการชำระเงินอยู่ใต้แถบปุ่มเมื่อยังมีเรื่องต้องทำ · คัดลอกเลข Payso ได้', async (t) => {
  const { page, box, show, packable, heads } = await openAdmin(t);
  await show({}, card);
  assert.deepEqual(await packable(), [0, 0]);
  await box.locator('.acts').getByText('แพ็กได้เมื่อเงินเข้าครบ', { exact: true }).waitFor();
  assert.equal((await heads())[0], 'การชำระเงิน');
  assert.equal(await box.locator('.payinfo p').count(), 3, 'what to do, amount, ref: one line each');
  await box.getByRole('button', { name: 'คัดลอกเลข' }).click(); assert.equal(await page.evaluate(() => window.copied), REF);
  assert.equal(await box.locator('form.cancel').count(), 1, 'can still be cancelled');

  await show({}, null); assert.deepEqual(await packable(), [0, 0]);

  await show({ payment_status: 'paid' }, { ...card, state: 'review', reason: 'amount', got_ref: REF, got_amount: 1700 });
  assert.deepEqual(await packable(), [0, 0]); await box.locator('.acts').getByText('แพ็กไม่ได้ เงินไม่ตรง', { exact: true }).waitFor(); assert.equal((await heads())[0], 'การชำระเงิน');
  await show({ payment_status: 'paid', status: 'packing', next: ['shipped', 'cancelled'] }, { ...card, state: 'review', reason: 'amount' });
  assert.deepEqual(await packable(), [0, 0]); await box.locator('.acts').getByText('ส่งไม่ได้ เงินไม่ตรง', { exact: true }).waitFor();

  await show({ payment_status: 'paid' }, { ...card, state: 'paid', got_ref: REF, got_amount: 1790 });
  assert.deepEqual(await packable(), [1, 1]); assert.equal((await heads())[0], 'ลูกค้า');
  for (const row of [{ payment_method: 'promptpay' }, { payment_method: 'cod' }, { channel: 'line' }]) { await show(row, null); assert.deepEqual(await packable(), [1, 1]); assert.equal((await heads())[0], 'ลูกค้า'); }
});

test('เงินไม่ตรง: รายการไม่ขึ้นว่าชำระแล้ว · ยอดคืนเงินคือยอดที่ Payso รับจริง ไม่รู้ = ให้เช็กก่อน · เงินเข้าหลังยกเลิกบอกตามนั้น', async (t) => {
  const { page, box, show } = await openAdmin(t);
  const bad = { ...card, state: 'review', reason: 'amount', got_ref: REF, got_amount: 1700, received: 1700 };
  const back = { payment_status: 'paid', status: 'cancelled', next: [], refund_status: 'requested', refund_reason: 'cancelled' };
  const chips = () => page.locator('[data-list] .row .r3 span').allTextContents();
  const refund = () => box.locator('.refund').innerText();

  await show({ payment_status: 'paid', pay_state: 'review', pay_reason: 'amount' }, bad); assert.deepEqual(await chips(), ['เงินไม่ตรง']);
  await show({ payment_status: 'paid', pay_state: 'paid' }, { ...card, state: 'paid' }); assert.deepEqual(await chips(), ['ชำระแล้ว']);
  await show({ payment_status: 'paid', payment_method: 'promptpay' }, null); assert.deepEqual(await chips(), ['ชำระแล้ว']);

  await show(back, bad); assert.match(await refund(), /ยอด ฿1,700/); assert.doesNotMatch(await refund(), /1,790/);
  await show(back, { ...card, state: 'paid', shop_by: 'a', received: null }); assert.match(await refund(), /เช็กยอดใน Payso ก่อนคืน/); assert.doesNotMatch(await refund(), /฿/);
  await show({ ...back, payment_method: 'promptpay', refund_account: 'x' }, null); assert.match(await refund(), /ยอด ฿1,790/);

  await show({ ...back, pay_state: 'review', pay_reason: 'cancelled' }, { ...bad, reason: 'cancelled', got_amount: 1790, received: 1790 });
  assert.match(await box.locator('.pay').innerText(), /เงินเข้าหลังยกเลิก ต้องคืนเงิน/); assert.doesNotMatch(await box.locator('.pay').innerText(), /ไม่ตรง/); assert.equal((await chips())[0], 'เงินเข้าหลังยกเลิก ต้องคืนเงิน');
});
