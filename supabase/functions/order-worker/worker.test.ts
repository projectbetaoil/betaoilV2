// ทดสอบตัวทำงานคิวโดยไม่ต่อเน็ต: node --test supabase/functions/order-worker/worker.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processJobs, type JobStore } from './app/process-jobs.ts';
import { checkShipments } from './app/check-shipments.ts';
import { track17 } from './adapters/track17.ts';
import { larkNotifier } from './adapters/notifiers.ts';
import { adminMessage, retryKey } from './domain/messages.ts';
import type { Job, JobResult, Notifier } from './domain/types.ts';

const order = { order_no: 'BO-24A7K9', status: 'new', channel: 'line', lang: 'th', customer_name: 'สมชาย', phone: '0812345678', province: 'เชียงใหม่',
  payment_method: 'cod', payment_status: 'unpaid', promo_code: 'NEW10', total: 1790, carrier: null, tracking_no: null, note: null, items: [{ label: 'เบต้าออยล์ 4 กล่อง', qty: 1 }] };
const job = (id: number, handler: string, type: string, o: any = order): Job => ({ id, handler, attempts: 1, event: { id, type, payload: {}, at: '' }, order: o });
const memStore = (jobs: Job[]) => { const out = new Map<number, JobResult>(); const s: JobStore = { claim: async () => jobs.splice(0), finish: async (id, r) => { out.set(id, r); } }; return { s, out }; };
const fakeNotifier = (fail = false) => { const sent: [string, string][] = []; const n: Notifier = { name: 'fake', send: async (t, k) => { if (fail) throw new Error('down'); sent.push([t, k]); } }; return { n, sent }; };

test('order.placed message has order no, items, total, promo, link', () => {
  const m = adminMessage(job(1, 'notify_admin', 'order.placed'), 'https://x/admin/')!;
  assert.match(m, /BO-24A7K9/); assert.match(m, /4 กล่อง × 1/); assert.match(m, /฿1,790/); assert.match(m, /NEW10/); assert.match(m, /admin\/\?o=BO-24A7K9/);
  const full = adminMessage(job(1, 'notify_admin', 'order.placed', { ...order, note: 'ฝากไว้กับ รปภ.' }), 'https://x/admin/')!;
  for (const secret of ['0812345678', 'สมชาย', 'เชียงใหม่', 'รปภ.']) assert.equal(full.includes(secret), false, `no customer data in chat: ${secret}`);
  assert.match(full, /มีหมายเหตุจากลูกค้า/);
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
  const lark = (body: unknown) => larkNotifier('https://hook/secret-token', (async (_u: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response(JSON.stringify(body)); }) as typeof fetch);
  await lark({ code: 0, msg: 'success' }).send('hi', 'k');
  assert.deepEqual(sent[0], { msg_type: 'text', content: { text: 'hi' } });
  await assert.rejects(lark({ code: 19001, msg: 'token invalid' }).send('hi', 'k'), (e: Error) => /19001/.test(e.message) && !e.message.includes('secret-token'));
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
