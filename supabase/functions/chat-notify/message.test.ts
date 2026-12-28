// node --test supabase/functions/chat-notify/message.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('ข้อความแชตถูกทิ้ง: ไม่อ่าน ไม่ส่งต่อ ไม่จดลง log', async (t) => {
  let handler!: (req: Request) => Response | Promise<Response>;
  Object.assign(globalThis, { Deno: { serve: (h: typeof handler) => { handler = h; } } });
  await import('./index.ts');
  const out = [t.mock.method(globalThis, 'fetch', () => { throw new Error('ห้ามส่งออก'); }), ...(['log', 'info', 'warn', 'error'] as const).map((k) => t.mock.method(console, k, () => {}))];
  const req = (origin: string) => new Request('http://edge/chat-notify', { method: 'POST', headers: { origin }, body: JSON.stringify({ id: 'A7K2', q: 'ราคาเท่าไร', a: 'ก', page: '/', handoff: false }) });
  const post = req('https://betaoil.com'), res = await handler(post);
  assert.deepEqual([res.status, await res.json(), post.bodyUsed], [200, { ok: true }, false]);
  assert.equal((await handler(req('https://evil.example'))).status, 403);
  assert.deepEqual(out.map((m) => m.mock.callCount()), [0, 0, 0, 0, 0]);
});
