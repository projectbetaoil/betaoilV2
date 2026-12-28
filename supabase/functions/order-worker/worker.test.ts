// ทดสอบตัวทำงานคิวโดยไม่ต่อเน็ต: node --test supabase/functions/order-worker/worker.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processJobs, type JobStore } from './app/process-jobs.ts';
import { checkShipments } from './app/check-shipments.ts';
import { checkPayments } from './app/check-payments.ts';
import { track17 } from './adapters/track17.ts';
import { larkNotifier } from './adapters/notifiers.ts';
import { adminMessage, retryKey } from './domain/messages.ts';
import type { Job, JobResult, Notifier, PayNow } from './domain/types.ts';

const order = { order_no: 'BO-24A7K9', status: 'new', channel: 'line', lang: 'th', customer_name: 'สมชาย', phone: '0812345678', province: 'กรุงเทพมหานคร',
  address_line: '76/4 ถนนรามคำแหง', subdistrict: 'มีนบุรี', district: 'มีนบุรี', postcode: '10510', created_at: '2026-12-27T17:30:00Z', slip_path: null,
  payment_method: 'cod', payment_status: 'unpaid', promo_code: null, total: 1790, carrier: null, tracking_no: null, note: null, items: [{ label: 'เบต้าออยล์ 4 กล่อง', qty: 1 }] };
const job = (id: number, handler: string, type: string, o: any = order): Job => ({ id, handler, attempts: 1, event: { id, type, payload: {}, at: '' }, order: o });
const memStore = (jobs: Job[]) => { const out = new Map<number, JobResult>(); const s: JobStore = { claim: async () => jobs.splice(0), finish: async (id, r) => { out.set(id, r); }, slipUrl: async (p) => `https://files/${p}`, payNow: async () => ({ status: 'new', payment_status: 'unpaid', refund_status: null, state: null, reason: null }) }; return { s, out }; };
const fakeNotifier = (fail = false) => { const sent: [string, string, string?][] = []; const n: Notifier = { name: 'fake', send: async (t, k, img) => { if (fail) throw new Error('down'); sent.push([t, k, img]); } }; return { n, sent }; };

const msg = (o: object, type = 'order.placed') => adminMessage(job(1, 'notify_admin', type, { ...order, ...o }), 'https://x/admin/')!;
test('new order follows the shop pattern (Thai date, Buddhist year)', () => {
  const want = (pay: string) => ['28/12/69', 'BO-24A7K9', '', 'สมชาย', '76/4 ถนนรามคำแหง เขตมีนบุรี แขวงมีนบุรี กรุงเทพมหานคร 10510', '081-234-5678', '', 'สินค้า : เบต้าออยล์ 4 กล่อง', 'ราคา : 1790 บาท', pay].join('\n');
  assert.equal(msg({}), want('ชำระแบบเก็บเงินปลายทาง'));
  assert.equal(msg({ payment_method: 'card' }), want('ชำระแบบจ่ายออนไลน์ (Payso)'));
  assert.equal(msg({ payment_method: 'promptpay' }), want('ชำระแบบโอน\n\n(รอหลักฐานโอน)'));
  assert.equal(msg({ payment_method: 'promptpay' }, 'payment.slip_uploaded'), want('ชำระแบบโอน\n\n(แนบหลักฐานโอนแล้ว)'));
});
test('new order: other provinces, several items, note and promo; customer text cannot tag the group', () => {
  const m = msg({ province: 'เชียงใหม่', district: 'อำเภอสันทราย', subdistrict: 'หนองหาร', postcode: '50290', customer_name: '<at user_id="all">ทุกคน</at>\nBO-ปลอม', phone: '021234567',
    promo_code: 'NEW10', note: 'ฝากไว้กับ รปภ.', items: [{ label: 'A 1 กล่อง', qty: 2 }, { label: 'B 2 กล่อง', qty: 1 }] });
  assert.match(m, /อำเภอสันทราย ตำบลหนองหาร จังหวัดเชียงใหม่ 50290/); assert.match(m, /02-123-4567/);
  assert.match(m, /สินค้า :\n- A 1 กล่อง × 2\n- B 2 กล่อง\n/); assert.match(m, /NEW10/); assert.match(m, /หมายเหตุ : ฝากไว้กับ รปภ\./);
  assert.equal(/[<>]/.test(m), false); assert.equal(/\nBO-ปลอม/.test(m), false);
});
test('slip alert carries the uploaded image; other alerts do not', async () => {
  const slip = job(8, 'notify_admin', 'payment.slip_uploaded', { ...order, payment_method: 'promptpay' }); slip.event.payload = { path: 'tok/a.jpg' };
  const { s } = memStore([slip, job(9, 'notify_admin', 'order.placed')]);
  const f = fakeNotifier();
  await processJobs({ store: s, notifiers: [f.n], courier: null, adminUrl: '' });
  assert.deepEqual(f.sent.map((x) => x[2]), ['https://files/tok/a.jpg', undefined]);
});

test('notify_admin sends once per job with a stable retry key', async () => {
  const { s, out } = memStore([job(7, 'notify_admin', 'order.placed')]);
  const f = fakeNotifier();
  const r = await processJobs({ store: s, notifiers: [f.n], courier: null, adminUrl: 'https://x/admin/' });
  assert.deepEqual(r, { claimed: 1, done: 1, skipped: 0, retry: 0 });
  assert.equal(f.sent[0][1], retryKey(7)); assert.equal(retryKey(7), '00000000-0000-4000-8000-000000000007');
  assert.equal(out.get(7)!.result, 'done');
});

test('all notifiers down -> retry; none configured -> skipped; unknown handler -> skipped', async () => {
  const a = memStore([job(1, 'notify_admin', 'order.placed')]);
  assert.equal((await processJobs({ store: a.s, notifiers: [fakeNotifier(true).n], courier: null, adminUrl: '' })).retry, 1);
  const b = memStore([job(2, 'notify_admin', 'order.placed'), job(3, 'nope', 'x')]);
  const r = await processJobs({ store: b.s, notifiers: [], courier: null, adminUrl: '' });
  assert.equal(r.skipped, 2);
});

test('track_shipment without a courier API is skipped, not retried forever', async () => {
  const m = memStore([job(4, 'track_shipment', 'order.shipped', { ...order, carrier: 'Flash Express', tracking_no: 'TH1' })]);
  assert.equal((await processJobs({ store: m.s, notifiers: [], courier: null, adminUrl: '' })).skipped, 1);
});

test('customer cancel + refund request messages', () => {
  const c = job(2, 'notify_admin', 'order.cancelled'); c.event.payload = { by: 'customer', reason: 'เปลี่ยนใจ ไม่ต้องการแล้ว', refund: true };
  const m = adminMessage(c, 'https://x/admin/')!;
  assert.match(m, /ลูกค้ายกเลิกเอง BO-24A7K9/); assert.match(m, /ต้องคืนเงิน/); assert.match(m, /admin\/\?o=BO-24A7K9/);
  const r = job(3, 'notify_admin', 'refund.requested'); r.event.payload = { reason: 'สินค้าเสียหาย', detail: 'กล่องบุบ' };
  const m2 = adminMessage(r, 'https://x/admin/')!;
  assert.match(m2, /ขอคืนเงิน BO-24A7K9/); assert.match(m2, /สินค้าเสียหาย/); assert.equal(m2.includes('กล่องบุบ'), false, 'free text stays in admin');
});

test('Lark: sends a text message; HTTP 200 with an error code is a failure and never leaks the webhook', async () => {
  const sent: unknown[] = [];
  const lark = (body: unknown) => larkNotifier('https://hook/secret-token', undefined, (async (_u: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response(JSON.stringify(body)); }) as typeof fetch);
  await lark({ code: 0, msg: 'success' }).send('hi', 'k');
  assert.deepEqual(sent[0], { msg_type: 'text', content: { text: 'hi' } });
  await assert.rejects(lark({ code: 19001, msg: 'token invalid' }).send('hi', 'k'), (e: Error) => /19001/.test(e.message) && !e.message.includes('secret-token'));
});

test('Lark slip: image in the message when the app works, a link when it does not', async () => {
  const run = async (app: { id: string; secret: string } | undefined, uploadCode = 0) => {
    let sent: any;
    const f = (async (u: string, init?: RequestInit) => {
      if (u === 'https://files/a.jpg') return new Response(new Blob(['x']));
      if (u.endsWith('/tenant_access_token/internal')) return Response.json({ code: 0, tenant_access_token: 't' });
      if (u.endsWith('/im/v1/images')) return Response.json({ code: uploadCode, data: { image_key: 'img_1' } });
      sent = JSON.parse(String(init!.body)); return Response.json({ code: 0 });
    }) as typeof fetch;
    await larkNotifier('https://open.larksuite.com/hook/x', app, f).send('ออเดอร์', 'k', 'https://files/a.jpg');
    assert.equal(sent.msg_type, 'post');
    assert.deepEqual(sent.content.post.en_us.content[0], [{ tag: 'text', text: 'ออเดอร์' }]);
    return sent.content.post.en_us.content[1][0];
  };
  const app = { id: 'a', secret: 's' }, link = { tag: 'a', text: 'เปิดดูรูปสลิป', href: 'https://files/a.jpg' };
  assert.deepEqual(await run(app), { tag: 'img', image_key: 'img_1' });
  assert.deepEqual(await run(undefined), link);
  assert.deepEqual(await run(app, 99), link);
});

const reply = (data: unknown) => new Response(JSON.stringify({ code: 0, data }));
test('17TRACK: maps statuses, registers unknown numbers, sends only the number', async () => {
  const calls: { path: string; body: any[] }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const path = url.split('/').pop()!; calls.push({ path, body: JSON.parse(String(init.body)) });
    return path === 'register' ? reply({ accepted: [], rejected: [] }) : reply({
      accepted: [
        { number: 'A', track_info: { latest_status: { status: 'Delivered' }, latest_event: { time_utc: '2026-12-22T03:00:00Z' } } },
        { number: 'B', track_info: { latest_status: { status: 'NotFound' }, latest_event: null } },
      ],
      rejected: [{ number: 'C', error: { code: -18019902, message: 'not registered' } }],
    });
  }) as typeof fetch;
  const list = ['A', 'B', 'C'].map((n) => ({ order_no: `BO-${n}`, carrier: 'Flash Express', tracking_no: n }));
  const saved: unknown[] = [];
  const r = await checkShipments({ claimShipments: async () => list, courierUpdate: async (no, u) => { saved.push([no, u.status, u.at]); return true; } }, track17('k', { 'Flash Express': 5 }, f));
  assert.deepEqual(r, { checked: 3, changed: 1 });
  assert.deepEqual(saved, [['BO-A', 'delivered', '2026-12-22T03:00:00Z']]);
  assert.deepEqual(calls[1], { path: 'register', body: [{ number: 'C', carrier: 5 }] });
});

test('no courier API: shipments are left alone', async () => {
  assert.deepEqual(await checkShipments({ claimShipments: async () => { throw new Error('should not claim'); }, courierUpdate: async () => true }, null), { checked: 0, changed: 0 });
});

const web = { ...order, channel: 'web', payment_method: 'card' };
const P = { status: 'new', payment_status: 'unpaid', refund_status: null, state: 'open', reason: null };
const PAID = { ...P, payment_status: 'paid', state: 'paid' };
const REV = { ...PAID, state: 'review', reason: 'amount', received: 1700 };
const say = (type: string, pay: PayNow | null, payload = {}) => { const j = job(1, 'notify_admin', type, web); j.event.payload = payload; return adminMessage(j, 'https://x/admin/', pay); };

test('web card order: the text follows the latest state', () => {
  assert.match(say('order.placed', { ...P, state: null })!, /ชำระแบบจ่ายออนไลน์ \(Payso\)\n\n\(รอชำระผ่าน Payso อย่าเพิ่งแพ็ก\)$/);
  assert.match(say('order.placed', PAID)!, /\(ชำระผ่าน Payso แล้ว\)$/); assert.match(say('order.placed', REV)!, /ห้ามแพ็ก\)$/); assert.match(say('order.placed', { ...P, status: 'cancelled' })!, /ยกเลิกแล้ว ห้ามแพ็ก\)$/);
  assert.match(say('payment.paid', PAID)!, /\n\n\(ชำระผ่าน Payso แล้ว\)$/);
  assert.match(say('payment.paid', PAID, { other_no: 'BO-CCCCC2', other_method: 'cod', other_status: 'new' })!, /BO-CCCCC2 \(ชำระแบบเก็บเงินปลายทาง · รอยืนยัน\) เช็กกับลูกค้าก่อนแพ็ก/);
  const r = say('payment.review', REV, { reason: 'amount', amount: 999, expected: 1790 })!;
  assert.match(r, /฿1,700 · ยอดลิงก์ ฿1,790[\s\S]*ห้ามแพ็กหรือส่ง: ยกเลิกออเดอร์แล้วคืนเงินใน Payso[\s\S]*\?o=BO-24A7K9/);
  assert.match(say('payment.review', { ...REV, status: 'cancelled' }, { reason: 'amount' })!, /คืนเงินใน Payso แล้วกด/); assert.match(say('payment.review', { ...REV, status: 'shipped' }, { reason: 'amount' })!, /ส่งของไปแล้ว/);
  const slow = say('payment.slow', P, { amount: 999, said: true, ref: '100000000001' })!;
  assert.match(slow, /ลูกค้าแจ้งว่าจ่ายแล้ว[\s\S]*QR[\s\S]*ระบบจะไม่ยกเลิกให้/); assert.match(say('payment.slow', P, { amount: 1790, said: false })!, /ครบ 49 ชม\. แล้ว แต่ระบบไม่พบเงิน/);
  assert.equal(/สมชาย|0812345678|รามคำแหง/.test(r + slow), false, 'no customer details');
});

test('web card order: a queued money message that is no longer true is not sent', async () => {
  for (const pay of [P, REV, { ...PAID, status: 'cancelled' }, { ...PAID, payment_status: 'refunded' }, null]) assert.equal(say('payment.paid', pay), null);
  for (const pay of [P, PAID, { ...REV, reason: 'conflict' }, { ...REV, payment_status: 'refunded' }]) assert.equal(say('payment.review', pay, { reason: 'amount' }), null);
  for (const pay of [PAID, REV, { ...P, status: 'cancelled' }, { ...P, status: 'packing' }]) assert.equal(say('payment.slow', pay, { amount: 1 }), null);
  assert.equal(say('refund.requested', { ...PAID, refund_status: 'refunded' }), null); assert.ok(say('refund.requested', { ...PAID, refund_status: 'requested' }));
  assert.match(say('order.cancelled', PAID, { refund: true })!, /ต้องคืนเงิน/); assert.doesNotMatch(say('order.cancelled', { ...PAID, payment_status: 'refunded' }, { refund: true })!, /ต้องคืนเงิน/);
  const { s, out } = memStore([job(1, 'notify_admin', 'payment.slow', web), job(2, 'notify_admin', 'order.placed')]); const asked: string[] = []; const f = fakeNotifier();
  s.payNow = async (no) => { asked.push(no); return { ...P, status: 'cancelled' }; };
  await processJobs({ store: s, notifiers: [f.n], courier: null, adminUrl: '' });
  assert.equal(out.get(1)!.result, 'skipped'); assert.equal(f.sent.length, 1); assert.deepEqual(asked, ['BO-24A7K9'], 'read at the moment of sending, web card orders only');
});

test('payments: takes one due row at a time, stops starting after 10 seconds, one failure does not stop the rest, sweeps until done', async () => {
  let t = 0; let sweeps = 2; const applied: unknown[] = []; const due = ['BO-AAAAA2', 'BO-AAAAA3', 'BO-AAAAA4', 'BO-AAAAA5'];
  const rpc = (async (fn: string, a: unknown) => { if (fn === 'pay_claim') { const no = due.shift(); return no ? { no, at: '2026-12-28T10:00:00Z' } : null; } if (fn === 'pay_sweep') return sweeps-- > 0; applied.push(a); if (applied.length === 1) throw new Error('pay_conflict'); return 'paid'; }) as never;
  const gate = (ms: number) => ({ start: async () => ({ state: 'busy' as const }), check: async () => { t += ms; return { state: 'paid' as const, ref: '100000000001', amount: 1 }; } });
  assert.deepEqual(await checkPayments(gate(4000), rpc, () => t), { asked: 3, money: 2, failed: 1, swept: 2 });
  assert.deepEqual(due, ['BO-AAAAA5'], 'a row that was not asked was not claimed');
  assert.equal((await checkPayments(gate(0), rpc, () => t))!.asked, 1, 'stops when nothing is due');
  assert.equal(await checkPayments(null, (async () => { throw new Error('must not be called'); }) as never), null, 'not configured: nothing is asked or cancelled');
});

test('refund amount is what Payso confirmed, never the order total; not known = check in Payso first', () => {
  const now = (received: number | null): PayNow => ({ status: 'cancelled', payment_status: 'paid', refund_status: 'requested', state: 'review', reason: 'cancelled', received });
  const say = (type: string, payload: Record<string, unknown>, pay: PayNow | null, card = true) => { const j = job(90, 'notify_admin', type); j.event.payload = payload; Object.assign(j.order!, { channel: 'web', payment_method: card ? 'card' : 'promptpay', total: 1790 }); return adminMessage(j, 'https://x/admin/', pay)!; };
  for (const [type, payload] of [['order.cancelled', { by: 'admin', refund: true }], ['refund.requested', { reason: 'x' }]] as const) {
    assert.match(say(type, payload, now(1700)), /Payso รับจริง ฿1,700/); assert.match(say(type, payload, now(null)), /เช็กยอดใน Payso ก่อนคืน/);
    for (const r of [1700, null]) assert.doesNotMatch(say(type, payload, now(r)), /1,790/);
    assert.match(say(type, payload, null, false), /฿1,790/);
  }
  const late = say('payment.review', { reason: 'cancelled', amount: 1790, expected: 1790 }, now(1790));
  assert.match(late, /เงินเข้าหลังยกเลิก ต้องคืนเงิน/); assert.doesNotMatch(late, /ไม่ตรง/);
});

// เหตุผลทุกแบบ x ข้อความทุกแบบ: ยอดมาจาก pay_received() เท่านั้น (999 = ยอดใน event, 1,790 = ยอดออเดอร์)
const REASONS = ['amount', 'total', 'cancelled', 'unissued', 'ref', 'ref_used', 'conflict', 'merchant', 'something_new'];
test('every review reason x every money message: the amount is the confirmed one or none at all', () => {
  const o2 = { ...web, total: 1790 };
  const text = (type: string, pay: PayNow, payload: Record<string, unknown>) => { const j = job(1, 'notify_admin', type, o2); j.event.payload = payload; return adminMessage(j, 'https://x/admin/', pay)!; };
  for (const reason of REASONS) for (const received of ['amount', 'total', 'cancelled', 'unissued'].includes(reason) ? [1700] : [null]) for (const status of ['confirmed', 'shipped', 'cancelled']) {
    const pay = { status, payment_status: 'paid', refund_status: 'requested', state: 'review', reason, received };
    const all = [text('payment.review', pay, { reason, amount: 999, expected: 1790 }), ...(status === 'cancelled' ? [text('order.cancelled', pay, { by: 'admin', refund: true, amount: 999 }), text('refund.requested', pay, { reason: 'x', amount: 999 })] : [])];
    all.forEach((m, i) => {
      const at = `${reason} ${status} ${i}: ${m}`;
      assert.doesNotMatch(m, /999/, at); assert.equal(/฿1,700/.test(m), received != null, at); assert.doesNotMatch(m.replace('ยอดลิงก์ ฿1,790', ''), /1,790/, at);
      if (reason === 'merchant') { assert.match(m, /เงินไม่ได้เข้าร้านเรา เช็กกับ Payso/, at); assert.doesNotMatch(m, /ต้องคืนเงิน|คืนเงินใน|โอนคืน/, at); }
      else if (reason === 'ref_used') { assert.match(m, /เลข Payso นี้เป็นของออเดอร์อื่น ห้ามคืนเงินจากเลขนี้ ค้นด้วยเลขอ้างอิงของออเดอร์นี้ใน Payso/, at); assert.doesNotMatch(m, /ต้องคืนเงิน|โอนคืน/, at); }
      else if (received == null && status !== 'shipped') assert.match(m, /เช็กยอดใน Payso ก่อนคืน/, at);
    });
  }
  assert.doesNotMatch(text('payment.slow', { status: 'new', payment_status: 'unpaid', refund_status: null, state: 'open', reason: null }, { amount: 999 }), /999/);
});
