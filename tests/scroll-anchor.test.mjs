// กดกลับแล้วอยู่ที่เดิม (src/lib/scroll-anchor.ts): หัวข้อที่ซ่อนอยู่ (display: none) ต้องไม่ถูกใช้เป็นจุดอ้างอิง
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let vite, anchor;
before(async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  vite = await createServer({ configFile: false, root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, ws: false } });
  anchor = await vite.ssrLoadModule('/src/lib/scroll-anchor.ts');
});
after(() => vite?.close());

// หน้าจำลอง: ตัวเลข = ตำแหน่งบนหน้า · null = ซ่อนอยู่ (เบราว์เซอร์วัดได้ 0 ทุกค่า)
function page(tops, y) {
  const els = tops.map((t) => ({
    contains(o) { return o === this; },
    getClientRects: () => (t === null ? [] : [{}]),
    getBoundingClientRect: () => (t === null ? { top: 0, height: 0 } : { top: t - globalThis.scrollY, height: 1000 }),
  }));
  Object.assign(globalThis, { scrollY: y, innerHeight: 800, document: { querySelectorAll: () => els, querySelector: () => ({ getBoundingClientRect: () => ({ height: 56 }) }), documentElement: { scrollHeight: 10000 } } });
}

test('มีหัวข้อที่ซ่อนอยู่ถัดไป: กลับมาอยู่ที่เดิม ไม่เด้งไปบนสุด', () => {
  page([0, 2000, 4000, null, 6000], 4300);
  const s = anchor.capture();
  assert.equal(s.i, 2);
  page([0, 2000, 4000, null, 6000], 0);
  assert.equal(anchor.anchorY(s, true), 4300);
});

test('หัวข้อที่จำไว้ถูกซ่อนไปแล้ว (เช่น หมุนจอ): ใช้สัดส่วนของทั้งหน้าแทน', () => {
  page([0, 2000, 4000, 6000], 4300);
  const s = anchor.capture();
  page([0, 2000, null, 6000], 0);
  assert.ok(Math.abs(anchor.anchorY(s, true) - 4300) < 1);
});

test('ของข้างในส่วนที่ยังอยู่ใต้จอ: ไม่ถูกวัด (วัดแล้วเบราว์เซอร์ต้องจัดวางส่วนที่พักไว้ใหม่ หน้าค้าง)', () => {
  const box = (top) => ({ getClientRects: () => [{}], getBoundingClientRect: () => ({ top, height: 1000 }) });
  const inner = { getClientRects: () => [{}], getBoundingClientRect: () => assert.fail('วัดของใต้จอ') };
  const here = { ...box(-300), contains: (o) => o === here }, far = { ...box(5000), contains: (o) => o === far || o === inner };
  page([], 300);
  document.querySelectorAll = (sel) => (sel === 'main > *' ? [here, far] : [here, far, inner]);
  assert.equal(anchor.capture().i, 0);
});
