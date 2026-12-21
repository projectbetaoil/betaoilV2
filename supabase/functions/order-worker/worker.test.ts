// ทดสอบตัวทำงานคิวโดยไม่ต่อเน็ต: node --test supabase/functions/order-worker/worker.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processJobs, type JobStore } from './app/process-jobs.ts';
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
  assert.equal(m.includes('0812345678'), false, 'no phone in chat message');
});

test('notify_admin sends once per job with a stable retry key', async () => {
  const { s, out } = memStore([job(7, 'notify_admin', 'order.placed')]);
  const f = fakeNotifier();
  const r = await processJobs({ store: s, notifiers: [f.n], couriers: [], adminUrl: 'https://x/admin/' });
  assert.deepEqual(r, { claimed: 1, done: 1, skipped: 0, retry: 0 });
  assert.equal(f.sent[0][1], retryKey(7)); assert.equal(retryKey(7), '00000000-0000-4000-8000-000000000007');
  assert.equal(out.get(7)!.result, 'done');
});

test('all notifiers down -> retry; none configured -> skipped; unknown handler -> skipped', async () => {
  const a = memStore([job(1, 'notify_admin', 'order.placed')]);
  assert.equal((await processJobs({ store: a.s, notifiers: [fakeNotifier(true).n], couriers: [], adminUrl: '' })).retry, 1);
  const b = memStore([job(2, 'notify_admin', 'order.placed'), job(3, 'nope', 'x')]);
  const r = await processJobs({ store: b.s, notifiers: [], couriers: [], adminUrl: '' });
  assert.equal(r.skipped, 2);
});

test('track_shipment without a courier API is skipped, not retried forever', async () => {
  const m = memStore([job(4, 'track_shipment', 'order.shipped', { ...order, carrier: 'Flash Express', tracking_no: 'TH1' })]);
  assert.equal((await processJobs({ store: m.s, notifiers: [], couriers: [], adminUrl: '' })).skipped, 1);
});

test('customer cancel + refund request messages', () => {
  const c = job(2, 'notify_admin', 'order.cancelled'); c.event.payload = { by: 'customer', reason: 'เปลี่ยนใจ ไม่ต้องการแล้ว', refund: true };
  const m = adminMessage(c, 'https://x/admin/')!;
  assert.match(m, /ลูกค้ายกเลิกเอง BO-24A7K9/); assert.match(m, /ต้องคืนเงิน/); assert.match(m, /admin\/\?o=BO-24A7K9/);
  const r = job(3, 'notify_admin', 'refund.requested'); r.event.payload = { reason: 'สินค้าเสียหาย', detail: 'กล่องบุบ' };
  const m2 = adminMessage(r, 'https://x/admin/')!;
  assert.match(m2, /ขอคืนเงิน BO-24A7K9/); assert.match(m2, /สินค้าเสียหาย/); assert.match(m2, /กล่องบุบ/);
});
