// รัน: node --test supabase/functions/chat-nuch/chat-nuch.test.ts (ไม่ต่อเน็ต: ฐานข้อมูลและปลายทางเป็นเซิร์ฟเวอร์ปลอมในเครื่อง)
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { products } from '../../../src/data/products.ts';
import { catalogOf, DOSES } from './catalog.ts';
import { type Config, createHandler } from './handle.ts';

const TOKEN = 'token-of-the-test', SERVICE = 'service-of-the-test';
const CHAT = '11111111-1111-4111-8111-111111111111', TURN = '22222222-2222-4222-8222-222222222222', KEY = 'k'.repeat(43);
const TEXT = 'ข้อความลับของลูกค้า';
const turn = { chat: CHAT, key: KEY, turn: TURN, text: TEXT, page: 'beta-oil', lang: 'th' };
const shown = { chat: CHAT, key: KEY, turn: TURN, shown: 'reply' };
const REPLY = { kind: 'reply', text: ['สวัสดีค่ะ'], card: { layout: 'single', item: { slug: 'beta-oil', boxes: 4 } }, replies: [], go: 'cart' };
const PACKAGES = [{ sku: 'beta-oil:1', price: 690, compare_at_price: 1290 }, { sku: 'beta-oil:4', price: 1790 }, { sku: 'beta-life:4', price: 1790 }, { sku: 'beta-liv-pro-plus:1', price: 690 }];

type Reply = { status?: number; body?: unknown; raw?: string; headers?: Record<string, string>; wait?: number; drop?: boolean };
type Seen = { path: string; headers: IncomingHttpHeaders; body: Record<string, unknown> };
let nuch: (body: Record<string, unknown>) => Reply;
let db: (fn: string, body: Record<string, unknown>) => Reply;
let asked: Seen[] = [], hits: string[] = [], reads = 0, logs: string[] = [], clock = 0;

const servers: Server[] = [];
async function serve(answer: (s: Seen) => Reply): Promise<string> {
  const server = createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8').on('data', (c) => { raw += c; }).on('end', () => {
      const r = answer({ path: req.url ?? '', headers: req.headers, body: JSON.parse(raw) });
      if (r.drop) return void req.socket.destroy();
      setTimeout(() => res.writeHead(r.status ?? 200, r.headers).end(r.raw ?? JSON.stringify(r.body)), r.wait ?? 0);
    });
  });
  servers.push(server);
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
const nuchUrl = `${await serve((s) => { asked.push(s); return nuch(s.body); })}/ask`;
const supabaseUrl = await serve((s) => {
  const fn = s.path.replace('/rest/v1/rpc/', '');
  if (fn === 'chat_hit') hits.push(String(s.body.p_key));
  if (fn === 'checkout_config') reads++;
  return db(fn, s.body);
});
after(() => { for (const s of servers) { s.closeAllConnections(); s.close(); } });

beforeEach(() => {
  asked = []; hits = []; reads = 0; logs = []; clock = Date.parse('2026-12-28T10:00:00Z');
  nuch = (b) => ({ body: 'shown' in b ? { ok: true } : REPLY });
  db = (fn) => ({ body: fn === 'chat_hit' ? true : { packages: PACKAGES } });
});

const make = (over: Partial<Config> = {}) =>
  createHandler({ supabaseUrl, serviceKey: SERVICE, nuchUrl, nuchToken: TOKEN, now: () => clock, log: (l) => logs.push(l), turnMs: 2000, shortMs: 300, dbMs: 300, ...over });
type Handler = ReturnType<typeof make>;
async function post(handler: Handler, body: unknown, headers: Record<string, string> = {}) {
  const res = await handler(new Request('http://edge/chat-nuch', {
    method: 'POST',
    headers: { origin: 'https://betaoil-v2.vercel.app', 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
  const text = await res.text();
  return { status: res.status, text, body: text.startsWith('{') ? JSON.parse(text) : null, headers: res.headers };
}
const fallback = (reason: string) => ({ kind: 'fallback', reason });

test('a turn reaches the shop with the key, the visitor and the prices, and its answer comes back', async () => {
  const r = await post(make(), { ...turn, trial: 'abc' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, REPLY);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://betaoil-v2.vercel.app');
  assert.equal(asked.length, 1);
  assert.equal(asked[0].headers.authorization, `Bearer ${TOKEN}`);
  const { visitor, catalog, ...rest } = asked[0].body;
  assert.deepEqual(rest, { ...turn, trial: 'abc' });
  assert.match(String(visitor), /^[0-9a-f]{32}$/);
  assert.deepEqual(hits, [`n:${visitor}`]);
  assert.deepEqual(catalog, [
    { slug: 'beta-oil', boxes: 1, price: 690, days: [10, 10] }, { slug: 'beta-oil', boxes: 4, price: 1790, days: [40, 40] },
    { slug: 'beta-life', boxes: 4, price: 1790, days: [20, 40] }, { slug: 'beta-liv-pro-plus', boxes: 1, price: 690, days: null },
  ]);
});

test('only the known fields of an answer go to the browser', async () => {
  nuch = () => ({ body: { ...REPLY, cost: 1, card: { layout: 'single', item: { slug: 'beta-oil', boxes: 4, note: 'x' }, why: 'x' } } });
  assert.deepEqual((await post(make(), turn)).body, REPLY);
});

test('pending is passed on, and asking again neither counts as a message nor loses the answer', async () => {
  const h = make();
  nuch = (b) => ({ body: b.again ? REPLY : { kind: 'pending' } });
  assert.deepEqual((await post(h, turn)).body, { kind: 'pending' });
  assert.deepEqual((await post(h, { ...turn, again: true })).body, REPLY);
  assert.equal(asked[1].body.again, true);
  assert.equal(asked[1].body.page, asked[0].body.page);
  assert.equal(hits.length, 1);
});

test('every fallback reason is passed on', async () => {
  const h = make();
  for (const reason of ['off', 'cap', 'limit', 'busy', 'held', 'quiet', 'urgent', 'error']) {
    nuch = () => ({ body: fallback(reason) });
    assert.deepEqual((await post(h, turn)).body, fallback(reason));
  }
});

test('403 and 409 are passed on without the reason, other refusals become the website\'s own answer', async () => {
  const h = make();
  for (const [status, expected, body] of [
    [403, 403, { error: 'forbidden' }], [409, 409, { error: 'conflict' }],
    [400, 200, fallback('error')], [401, 200, fallback('error')], [413, 200, fallback('error')], [500, 200, fallback('error')], [502, 200, fallback('error')],
  ] as const) {
    nuch = () => ({ status, body: { error: 'inner detail' } });
    const r = await post(h, turn);
    assert.equal(r.status, expected, String(status));
    assert.deepEqual(r.body, body);
  }
});

test('an answer of the wrong shape is never shown', async () => {
  const h = make();
  const bad: Reply[] = [
    { raw: '<html>' }, { body: null }, { body: { kind: 'other' } }, { body: fallback('unknown') }, { body: { ...REPLY, text: [] } }, { body: { ...REPLY, text: [1] } },
    { body: { ...REPLY, go: 'https://x' } }, { body: { ...REPLY, card: { layout: 'compare', items: [REPLY.card.item] } } }, { body: { ...REPLY, card: { layout: 'single' } } },
  ];
  for (const r of bad) {
    nuch = () => r;
    assert.deepEqual((await post(h, turn)).body, fallback('error'), JSON.stringify(r));
  }
});

test('the key is not sent on after a redirect', async () => {
  nuch = () => ({ status: 307, headers: { location: `${supabaseUrl}/rest/v1/rpc/stolen` }, body: {} });
  let stolen = false;
  db = (fn) => { if (fn === 'stolen') stolen = true; return { body: fn === 'chat_hit' ? true : { packages: PACKAGES } }; };
  assert.deepEqual((await post(make(), turn)).body, fallback('error'));
  assert.equal(stolen, false);
});

test('a slow or unreachable shop is a 504 in time, not a hanging chat', async () => {
  nuch = () => ({ body: REPLY, wait: 1500 });
  const from = Date.now();
  assert.equal((await post(make({ turnMs: 200 }), turn)).status, 504);
  assert.equal((await post(make(), { ...turn, again: true })).status, 504); // shortMs
  assert.ok(Date.now() - from < 1200);
  nuch = () => ({ drop: true });
  assert.equal((await post(make(), turn)).status, 504);
  assert.equal((await post(make({ nuchUrl: 'http://127.0.0.1:1/ask' }), turn)).status, 504);
});

test('without the secrets the function is off and calls nothing', async () => {
  for (const over of [{ nuchUrl: '' }, { nuchToken: '' }]) {
    const h = make(over);
    assert.deepEqual((await post(h, turn)).body, fallback('off'));
    assert.equal((await post(h, shown)).status, 504);
  }
  assert.equal(asked.length + hits.length + reads, 0);
});

test('over the quota, or when it cannot be counted, nothing is asked', async () => {
  const h = make();
  db = () => ({ body: false });
  assert.deepEqual((await post(h, turn)).body, fallback('limit'));
  db = () => ({ status: 500, body: {} });
  assert.deepEqual((await post(h, turn)).body, fallback('error'));
  db = () => ({ body: true, wait: 600 });
  assert.deepEqual((await post(h, turn)).body, fallback('error'));
  assert.equal(asked.length, 0);
});

test('asking again and shown share 40 a minute per visitor', async () => {
  const h = make();
  for (let i = 0; i < 39; i++) await post(h, { ...turn, again: true });
  assert.equal((await post(h, shown)).status, 200);
  assert.equal(asked.length, 40);
  assert.deepEqual((await post(h, { ...turn, again: true })).body, { kind: 'pending' });
  assert.equal((await post(h, shown)).status, 504);
  assert.equal(asked.length, 40);
  assert.deepEqual((await post(h, { ...turn, again: true }, { 'cf-connecting-ip': '203.0.113.8' })).body, REPLY);
  clock += 60_000;
  assert.deepEqual((await post(h, { ...turn, again: true })).body, REPLY);
});

test('the visitor follows cf-connecting-ip and the Thai day, and no other header', async () => {
  const h = make();
  const visitor = async (headers: Record<string, string>) => { await post(h, turn, headers); return hits.at(-1); };
  const first = await visitor({});
  assert.equal(await visitor({ 'x-forwarded-for': '1.1.1.1', 'x-real-ip': '1.1.1.1', forwarded: 'for=1.1.1.1' }), first);
  assert.equal(await visitor({ 'x-forwarded-for': '8.8.8.8' }), first);
  assert.notEqual(await visitor({ 'cf-connecting-ip': '203.0.113.8' }), first);
  assert.equal(await visitor({ 'cf-connecting-ip': '', 'x-forwarded-for': '1.1.1.1' }), 'n:no-ip');
  assert.equal(asked.at(-1)!.body.visitor, 'no-ip');
  clock = Date.parse('2026-12-28T16:59:59Z');
  assert.equal(await visitor({}), first);
  clock = Date.parse('2026-12-28T17:00:00Z');
  assert.notEqual(await visitor({}), first);
});

test('a request that is too large, malformed or carries more than the contract is refused before anything is called', async () => {
  const h = make();
  assert.equal((await post(h, { ...turn, text: 'ก'.repeat(2000) })).status, 413);
  assert.equal((await post(h, 'x'.repeat(1_000_000))).status, 413);
  const bad: unknown[] = [
    'not json', '', '[]', 'null', { ...turn, visitor: 'me' }, { ...turn, catalog: [] }, { ...shown, text: 'x' }, { ...shown, shown: 'maybe' },
    { ...turn, chat: 'x' }, { ...turn, turn: 1 }, { ...turn, key: 'short' }, { ...turn, text: ' ' }, { ...turn, text: 'ก'.repeat(301) }, { ...turn, text: 'a\0b' },
    { ...turn, page: undefined }, { ...turn, page: 5 }, { ...turn, lang: 'fr' }, { ...turn, trial: 'x'.repeat(129) }, { ...turn, again: false },
  ];
  for (const b of bad) assert.equal((await post(h, b)).status, 400, JSON.stringify(b)?.slice(0, 80));
  assert.equal(asked.length + hits.length + reads, 0);
  assert.equal((await post(h, { ...turn, text: '😀'.repeat(300) })).status, 200);
});

test('only the shop\'s own sites and POST are served', async () => {
  const h = make();
  for (const origin of ['https://evil.example', 'https://betaoil.com.evil.example', '']) assert.equal((await post(h, turn, { origin })).status, 403);
  const ask = (method: string) => h(new Request('http://edge/chat-nuch', { method, headers: { origin: 'https://betaoil.com' } }));
  assert.equal((await ask('OPTIONS')).status, 204);
  assert.equal((await ask('GET')).status, 405);
  assert.equal(asked.length, 0);
});

test('a page that is not a product on sale is sent as null', async () => {
  const h = make();
  for (const page of ['no-such-product', 'x'.repeat(500), 'constructor', null]) {
    await post(h, { ...turn, page });
    assert.equal(asked.at(-1)!.body.page, null);
  }
});

test('a card of a set that is not sold is left out, and the words stay', async () => {
  const single = (slug: string, boxes: number) => ({ layout: 'single', item: { slug, boxes } });
  for (const card of [single('gone', 1), single('beta-oil', 0), single('beta-oil', -4), single('beta-oil', 2), { layout: 'compare', items: [REPLY.card.item, { slug: 'beta-life', boxes: 9 }] }]) {
    nuch = () => ({ body: { ...REPLY, card } });
    assert.deepEqual((await post(make(), turn)).body, { ...REPLY, card: null });
  }
  const compare = { layout: 'compare', items: [REPLY.card.item, { slug: 'beta-life', boxes: 4 }] };
  nuch = () => ({ body: { ...REPLY, card: compare } });
  assert.deepEqual((await post(make(), turn)).body, { ...REPLY, card: compare });
});

test('200 without ok: true does not confirm shown', async () => {
  for (const r of [{ raw: '<html>' }, { body: { ok: false } }, { body: null }]) {
    nuch = () => r;
    assert.equal((await post(make(), shown)).status, 504);
  }
});

test('the database key does not follow a redirect', async () => {
  let followed = 0;
  const other = await serve(() => { followed++; return { body: true }; });
  db = () => ({ status: 307, headers: { location: `${other}/x` }, body: null });
  assert.deepEqual((await post(make(), turn)).body, { kind: 'fallback', reason: 'error' });
  assert.equal(followed, 0);
});

test('shown is confirmed only when the shop took it', async () => {
  const h = make();
  assert.deepEqual((await post(h, shown)).body, { ok: true });
  assert.deepEqual(asked[0].body, shown);
  assert.equal(hits.length, 0);
  for (const [status, expected] of [[403, 403], [401, 504], [503, 504]]) {
    nuch = () => ({ status, body: {} });
    assert.equal((await post(h, shown)).status, expected);
  }
  nuch = () => ({ drop: true });
  assert.equal((await post(h, shown)).status, 504);
});

test('prices are read once in 5 minutes, and no prices means no question', async () => {
  const h = make();
  await post(h, turn);
  clock += 299_000;
  await post(h, turn);
  assert.equal(reads, 1);
  clock += 1000;
  await post(h, turn);
  assert.equal(reads, 2);

  const before = asked.length;
  for (const config of [{ status: 500, body: {} }, { body: null }, { body: { packages: [] } }]) {
    db = (fn) => (fn === 'chat_hit' ? { body: true } : config);
    const fresh = make();
    assert.deepEqual((await post(fresh, turn)).body, fallback('error'));
    assert.equal((await post(fresh, { ...turn, again: true })).status, 504);
  }
  assert.equal(asked.length, before);
});

test('one wrong price row is skipped and the others are kept', () => {
  const { rows, skipped } = catalogOf({ packages: [...PACKAGES, null, { sku: 'x', price: 1 }, { sku: 'x:0', price: 1 }, { sku: 'x:1', price: 690.5 }, { sku: 'x:1', price: null }, { sku: 'x:100', price: 1 }] });
  assert.equal(rows.length, PACKAGES.length);
  assert.equal(skipped, 6);
});

test('every product the website sells has its dose decided', () => {
  const sold = products.filter((p) => p.packs.some((k) => k.price !== null)).map((p) => p.slug);
  assert.deepEqual(Object.keys(DOSES).sort(), sold.sort());
});

test('neither the logs nor the answers carry a secret, an address, a message or a chat code', async () => {
  const h = make();
  let answers = '';
  const run = async (body: unknown) => { answers += (await post(h, body)).text; };
  for (const r of [{ status: 401, body: { error: TOKEN } }, { status: 500, raw: `${TEXT} ${KEY}` }, { drop: true }, { raw: TOKEN }] as Reply[]) {
    nuch = () => r;
    for (const b of [turn, { ...turn, again: true }, shown, { ...turn, text: '' }]) await run(b);
  }
  db = () => ({ status: 500, body: { message: SERVICE } });
  await run(turn);
  assert.ok(logs.length > 5);
  for (const secret of [TOKEN, SERVICE, TEXT, KEY, CHAT, TURN, '127.0.0.1', '203.0.113.7']) assert.ok(!`${logs.join('\n')}${answers}`.includes(secret), secret);
});
