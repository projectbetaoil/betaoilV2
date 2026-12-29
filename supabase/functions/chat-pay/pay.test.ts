// ทดสอบจ่ายบัตรโดยไม่ต่อเน็ต: node --test supabase/functions/chat-pay/pay.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, parseAsk, type Ask } from './pay.ts';
import { payGate, type Gate, type Rpc } from '../_shared/web-pay.ts';

const ask = (what: Ask['do']): Ask => ({ order_no: 'BO-24A7K9', token: '00000000-0000-4000-8000-000000000001', do: what });
const AT = '2026-12-28T10:00:00Z';
const REF = '100000000001', URL_ = 'https://pay.example/x';
/** ฐานข้อมูลจำลอง: คืนค่าตามชื่อฟังก์ชัน และจดลำดับที่ถูกเรียก */
const db = (r: Record<string, unknown>) => {
  const calls: string[] = [];
  const rpc: Rpc = async (fn) => { calls.push(fn); const v = r[fn]; if (v instanceof Error) throw v; return (Array.isArray(v) && fn === 'pay_view' ? v.shift() : v) as never; };
  return { rpc, calls };
};
const view = (state: string) => ({ order_no: 'BO-24A7K9', total: 1790, until: null, sent: state !== 'ready', state });
const gate = (start: unknown, check: unknown = { state: 'none' }): Gate & { asked: unknown[] } => { const asked: unknown[] = []; return { asked, start: async (n, a, d) => { asked.push(d === undefined ? [n, a] : [n, a, d]); return start as never; }, check: async (n) => { asked.push(n); return check as never; } }; };

test('card: the amount comes from the database, the link only after pay_opened says yes', async () => {
  const d = db({ pay_begin: { state: 'ok', amount: 1790 }, pay_opened: { ...view('waiting'), send: true } });
  const g = gate({ state: 'open', ref: REF, url: URL_ });
  assert.deepEqual(await answer(ask('card'), g, d.rpc), { ...view('waiting'), url: URL_ });
  assert.deepEqual(g.asked, [['BO-24A7K9', 1790]]);
  const no = db({ pay_begin: { state: 'ok', amount: 1790 }, pay_opened: { ...view('waiting'), send: false } });
  assert.deepEqual(await answer(ask('card'), g, no.rpc), { error: 'busy' });
});

test('card: cancelled, repriced or said-paid while the link was being made -> the state, never a url', async () => {
  for (const s of ['cancelled', 'again', 'paid', 'checking'])
    assert.deepEqual(await answer(ask('card'), gate({ state: 'open', ref: REF, url: URL_ }), db({ pay_begin: { state: 'ok', amount: 1790 }, pay_opened: { ...view(s), send: false } }).rpc), view(s));
});

test('none is written down with the time the ask was claimed; unknown is not', async () => {
  for (const [state, want] of [['none', ['pay_view', 'pay_claim', 'pay_none', 'pay_view']], ['unknown', ['pay_view', 'pay_claim', 'pay_view']]] as const) {
    const d = db({ pay_view: view('waiting'), pay_claim: { no: 'BO-24A7K9', at: AT }, pay_none: null });
    await answer(ask('status'), gate(null, { state }), d.rpc); assert.deepEqual(d.calls, want);
  }
});

test('status: said paid while the gateway was being asked -> the newer state is returned', async () => {
  const d = db({ pay_view: [view('waiting'), view('checking')], pay_claim: { no: 'BO-24A7K9', at: AT }, pay_none: null });
  assert.deepEqual(await answer(ask('status'), gate(null), d.rpc), view('checking'));
});

test('card: dead link, or one that can no longer be sent -> the state from the database; off and busy give no link', async () => {
  const dead = db({ pay_begin: { state: 'ok', amount: 1 }, pay_failed: null, pay_view: view('again') });
  assert.deepEqual(await answer(ask('card'), gate({ state: 'dead' }), dead.rpc), view('again'));
  assert.deepEqual(dead.calls, ['pay_begin', 'track_orders', 'pay_failed', 'pay_view']);
  for (const s of ['off', 'busy']) { const d = db({ pay_begin: { state: 'ok', amount: 1 } }); assert.deepEqual(await answer(ask('card'), gate({ state: s }), d.rpc), { error: s }); assert.deepEqual(d.calls, ['pay_begin', 'track_orders']); }
  const off = gate(null); assert.deepEqual(await answer(ask('card'), off, db({ pay_begin: { state: 'off' } }).rpc), { error: 'off' }); assert.equal(off.asked.length, 0);
  for (const s of ['again', 'unknown']) { const g = gate(null); assert.deepEqual(await answer(ask('card'), g, db({ pay_begin: { state: 'again' }, pay_view: view(s) }).rpc), view(s)); assert.equal(g.asked.length, 0); }
  assert.deepEqual(await answer(ask('card'), gate(null), db({ pay_begin: { state: 'paid' }, pay_view: view('paid') }).rpc), view('paid'));
  assert.deepEqual(await answer(ask('card'), null, db({}).rpc), { error: 'off' });
  assert.deepEqual(await answer(ask('card'), gate(null), db({ pay_begin: new Error('not_found') }).rpc), { error: 'not_found' });
});

test('not known is passed on as it is, never turned into a state with a pay button', async () => {
  const d = db({ pay_view: view('unknown'), pay_claim: { no: 'BO-24A7K9', at: AT } });
  assert.deepEqual(await answer(ask('status'), gate(null, { state: 'unknown' }), d.rpc), view('unknown'));
  assert.deepEqual(await answer(ask('status'), gate(null), db({ pay_view: view('unknown'), pay_claim: null }).rpc), view('unknown'));
  for (const state of ['none', 'unknown']) assert.deepEqual(await answer(ask('card'), gate({ state: 'paid' }, { state }), db({ pay_begin: { state: 'ok', amount: 1790 }, pay_unsure: null, pay_view: view('unknown') }).rpc), view('unknown'));
});

test('card: the gateway already has the money -> it is recorded', async () => {
  const d = db({ pay_begin: { state: 'ok', amount: 1790 }, pay_apply: 'paid', pay_view: view('paid') });
  assert.deepEqual(await answer(ask('card'), gate({ state: 'paid' }, { state: 'paid', ref: REF, amount: 1790 }), d.rpc), view('paid'));
  assert.deepEqual(d.calls, ['pay_begin', 'track_orders', 'pay_unsure', 'pay_apply', 'pay_view'], 'written down before the details are asked for');
});

test('status: asks only when due, also for expired and cancelled orders; money goes through pay_apply', async () => {
  for (const s of ['waiting', 'checking', 'again', 'cancelled']) {
    const d = db({ pay_view: [view(s), view('paid')], pay_claim: { no: 'BO-24A7K9', at: AT }, pay_apply: 'paid' });
    assert.equal((await answer(ask('status'), gate(null, { state: 'paid', ref: REF, amount: 1790 }), d.rpc) as { state: string }).state, 'paid');
    assert.deepEqual(d.calls, ['pay_view', 'pay_claim', 'pay_apply', 'pay_view']);
  }
  const early = db({ pay_view: view('waiting'), pay_claim: null }); const g = gate(null);
  assert.deepEqual(await answer(ask('status'), g, early.rpc), view('waiting')); assert.equal(g.asked.length, 0);
  for (const s of ['ready', 'paid', 'review', 'locked']) { const d = db({ pay_view: view(s) }); await answer(ask('status'), gate(null), d.rpc); assert.deepEqual(d.calls, ['pay_view']); }
  const none = db({ pay_said: null, pay_view: view('waiting'), pay_claim: { no: 'BO-24A7K9', at: AT } });
  assert.deepEqual(await answer(ask('said'), gate(null, { state: 'unknown' }), none.rpc), view('waiting'));
  assert.deepEqual(none.calls, ['pay_said', 'pay_view', 'pay_claim', 'pay_view'], 'not seen is never written down');
});

test('requests: only a full order number, a uuid and a known action', () => {
  assert.ok(parseAsk(ask('card')));
  for (const bad of [null, {}, { ...ask('card'), order_no: 'BO-1' }, { ...ask('card'), token: 'x' }, { ...ask('card'), do: 'refund' }, { ...ask('card'), order_no: ['BO-24A7K9'] }]) assert.equal(parseAsk(bad), null);
  assert.deepEqual(parseAsk({ ...ask('card'), amount: 1 }), ask('card'), 'an amount from the browser is dropped');
});

test('gate: bearer token, answers checked, failures become busy/off/unknown', async () => {
  const reqs: [string, RequestInit][] = [];
  const g = (status: number, body: unknown) => payGate('https://gate.example', 'tok', (async (u: string, i: RequestInit) => { reqs.push([u, i]); return new Response(JSON.stringify(body), { status }); }) as typeof fetch)!;
  assert.deepEqual(await g(200, { state: 'open', ref: REF, url: URL_ }).start('BO-24A7K9', 1790), { state: 'open', ref: REF, url: URL_ });
  assert.equal(reqs[0][0], 'https://gate.example/api/web-pay/start');
  assert.equal(new Headers(reqs[0][1].headers).get('authorization'), 'Bearer tok');
  assert.deepEqual(JSON.parse(String(reqs[0][1].body)), { order_no: 'BO-24A7K9', amount: 1790 });
  for (const [status, body, want] of [[200, { state: 'open', ref: REF, url: 'javascript:1' }, 'busy'], [200, { state: 'open', ref: '1', url: URL_ }, 'busy'], [500, {}, 'busy'], [429, {}, 'busy'], [409, {}, 'off'], [401, {}, 'off'], [503, {}, 'off'], [200, { state: 'dead' }, 'dead']] as const)
    assert.equal((await g(status, body).start('BO-24A7K9', 1)).state, want, `${status}`);
  for (const [status, body, want] of [[200, { state: 'none' }, 'none'], [500, {}, 'unknown'], [200, { state: 'paid', ref: REF }, 'unknown'], [200, { state: 'unissued', ref: REF, amount: 5.5 }, 'unissued']] as const)
    assert.equal((await g(status, body).check('BO-24A7K9')).state, want);
  assert.equal(payGate('', 'tok'), null); assert.equal(payGate('https://gate.example', ''), null);
  const down = payGate('https://gate.example', 'tok', (async () => { throw new Error('net'); }) as typeof fetch)!;
  assert.equal((await down.start('BO-24A7K9', 1)).state, 'busy'); assert.equal((await down.check('BO-24A7K9')).state, 'unknown');
});

test('status: paid by the worker before the ask was claimed -> read again, never the old order-again', async () => {
  const d = db({ pay_view: [view('again'), view('paid')], pay_claim: null });
  assert.deepEqual(await answer(ask('status'), gate(null), d.rpc), view('paid'));
});

test('card: last check not known -> asked again first; no link is requested or sent until the answer is no money', async () => {
  const begin = { state: 'ok', amount: 1790, unknown: true }, link = { state: 'open', ref: REF, url: URL_ }, claim = { no: 'BO-24A7K9', at: AT };
  const down = gate(link, { state: 'unknown' });
  assert.deepEqual(await answer(ask('card'), down, db({ pay_begin: begin, pay_claim: claim, pay_view: view('unknown') }).rpc), view('unknown'));
  assert.deepEqual(down.asked, ['BO-24A7K9'], 'only the check');
  assert.deepEqual(await answer(ask('card'), gate(link), db({ pay_begin: begin, pay_claim: null, pay_view: view('paid') }).rpc), view('paid'));
  assert.deepEqual(await answer(ask('card'), gate(link), db({ pay_begin: begin, pay_claim: claim, pay_none: null, pay_view: view('waiting'), pay_opened: { ...view('waiting'), send: true } }).rpc), { ...view('waiting'), url: URL_ });
  assert.deepEqual(await answer(ask('card'), gate(link), db({ pay_begin: { state: 'ok', amount: 1790 }, pay_opened: { ...view('unknown'), send: false } }).rpc), view('unknown'));
});

test('card: the gateway says paid -> the answer is only what the database says; not written down = an error, never a link', async () => {
  const d = db({ pay_begin: { state: 'ok', amount: 1790 }, pay_unsure: null, pay_view: view('waiting') });
  assert.deepEqual(await answer(ask('card'), gate({ state: 'paid' }, { state: 'unknown' }), d.rpc), view('waiting'), 'no state is made up here');
  const g = gate({ state: 'paid' }); await assert.rejects(answer(ask('card'), g, db({ pay_begin: { state: 'ok', amount: 1790 }, pay_unsure: new Error('down'), pay_view: view('waiting') }).rpc), /down/);
});

test('status: the database is told whether the gateway was asked by this request', async () => {
  for (const claim of [null, { no: 'BO-24A7K9', at: AT }]) {
    const seen: unknown[] = []; const rpc: Rpc = async (fn, a) => { if (fn === 'pay_view') { seen.push(a.p_asked); return view('again') as never; } return (fn === 'pay_claim' ? claim : null) as never; };
    await answer(ask('status'), gate(null), rpc); assert.equal(seen.at(-1), !!claim);
  }
});

const open = { state: 'open', ref: REF, url: URL_ }, items = [{ sku: 'beta-oil:4', label: 'เบต้าออยล์ 4 กล่อง', qty: 1 }];
const okDb = (track: unknown) => db({ pay_begin: { state: 'ok', amount: 1790 }, track_orders: track, pay_opened: { ...view('waiting'), send: true } });

test('card: the item list comes from the order in the database and goes along with the amount', async () => {
  const seen: unknown[] = []; const d = okDb([{ order_no: 'BO-24A7K9', items, province: 'x' }]); const g = gate(open);
  const spy: Rpc = (fn, args) => { if (fn === 'track_orders') seen.push(args); return d.rpc(fn, args); };
  assert.deepEqual(await answer({ ...ask('card'), detail: 'from the browser' } as Ask, g, spy), { ...view('waiting'), url: URL_ });
  assert.deepEqual(g.asked, [['BO-24A7K9', 1790, 'BetaOil x 4 กล่อง BO-24A7K9']]);
  assert.deepEqual(seen, [{ p: [{ no: 'BO-24A7K9', token: ask('card').token }] }]);
});

test('card: items that cannot be read -> no detail, and the link is given as before', async () => {
  for (const track of [new Error('down'), null, [], [{}], [{ order_no: 'BO-24A7K9', items: null }], [{ order_no: 'BO-ZZZZZZ', items }], [{ order_no: 'BO-24A7K9', items: [{ sku: 'x', label: 'y', qty: 1 }] }]]) {
    const g = gate(open); assert.deepEqual(await answer(ask('card'), g, okDb(track).rpc), { ...view('waiting'), url: URL_ }); assert.deepEqual(g.asked, [['BO-24A7K9', 1790]]);
  }
});

test('card: a database that never answers the item list does not hold the payment', { timeout: 5000 }, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const d = okDb(null), g = gate(open); let reached = () => {}; const at = new Promise<void>((z) => { reached = z; });
  const got = answer(ask('card'), g, ((fn: string, args: Record<string, unknown>) => { if (fn !== 'track_orders') return d.rpc(fn, args); reached(); return new Promise(() => {}); }) as Rpc);
  await at; t.mock.timers.tick(3000); assert.deepEqual(await got, { ...view('waiting'), url: URL_ }); assert.deepEqual(g.asked, [['BO-24A7K9', 1790]]);
});

test('gate: detail is one more field; without it, or with a service that does not know it, everything is as before', async () => {
  const bodies: unknown[] = [];
  const old = payGate('https://gate.example', 'tok', (async (_: string, i: RequestInit) => { const { order_no, amount, ...rest } = JSON.parse(String(i.body)); bodies.push({ order_no, amount, rest }); return Response.json(open); }) as typeof fetch)!;
  assert.deepEqual(await old.start('BO-24A7K9', 1790, 'BetaOil x 4 กล่อง BO-24A7K9'), open); assert.deepEqual(await old.start('BO-24A7K9', 1790), open);
  assert.deepEqual(bodies, [{ order_no: 'BO-24A7K9', amount: 1790, rest: { detail: 'BetaOil x 4 กล่อง BO-24A7K9' } }, { order_no: 'BO-24A7K9', amount: 1790, rest: {} }]);
});
