// ทดสอบข้อความรายการสินค้าบนหน้าจ่ายเงิน: node --test supabase/functions/chat-pay/detail.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DETAIL_MAX, orderDetail, shopName, shopUnit } from './detail.ts';

const NO = 'BO-24A7K9';
const item = (slug: string, name: string, boxes: number, qty = 1) => ({ sku: `${slug}:${boxes}`, label: `${name} ${boxes} กล่อง`, qty });
const oil = (boxes: number, qty = 1) => item('beta-oil', 'เบต้าออยล์', boxes, qty);

test('ชื่อบนเว็บ x จำนวนกล่องจริง เลขออเดอร์', () => {
  assert.equal(orderDetail(NO, [oil(4)]), 'BetaOil x 4 กล่อง BO-24A7K9');
  assert.equal(orderDetail(NO, [oil(4, 3), item('beta-care', 'เบต้า แคร์', 1)]), 'BetaOil x 12 กล่อง เบต้า แคร์ x 1 กล่อง BO-24A7K9');
  assert.equal(orderDetail(NO, [oil(4), item('memora', 'เม็มโมร่า', 1), oil(1, 2)]), 'BetaOil x 6 กล่อง เม็มโมร่า x 1 กล่อง BO-24A7K9', 'สินค้าเดียวกันหลายชุดรวมเป็นรายการเดียว');
  assert.equal(orderDetail(NO, [item('beta-care-cream', 'เบต้า แคร์ ครีม', 2)]), 'เบต้า แคร์ ครีม x 2 หลอด BO-24A7K9');
});

test('ยาวเกินตัดทั้งรายการ บอกว่าเหลือกี่รายการ และเลขออเดอร์อยู่ครบเสมอ', () => {
  const all = [oil(4), item('beta-cal-pro-plus', 'เบต้า แคล โปร พลัส', 4), item('beta-life-balance', 'เบต้า ไลฟ์ บาลานซ์', 3), item('lab-balance', 'แล็บ บาลานซ์', 1), item('memora', 'เม็มโมร่า', 1)];
  assert.equal(orderDetail(NO, all), 'BetaOil x 4 กล่อง เบต้า แคล โปร พลัส x 4 กล่อง และอีก 3 รายการ BO-24A7K9');
  for (let n = 1; n <= 12; n++) for (const len of [3, 20, 30, 38, 60]) {
    const text = orderDetail(NO, Array.from({ length: n }, (_, i) => item(`p${i}`, 'ก'.repeat(len), 24, 20)))!;
    assert.ok(/^[ก-๛A-Za-z0-9 -]+$/.test(text) && text.length <= DETAIL_MAX && text.endsWith(` ${NO}`), text);
    const shown = text.split(' x 480 กล่อง').length - 1, rest = Number(/ และอีก (\d+) รายการ/.exec(text)?.[1] ?? 0);
    assert.equal(shown + rest, n);
  }
  assert.equal(orderDetail(NO, [item('p', 'ก'.repeat(120), 1)]), null, 'รายการแรกยังยาวเกิน = ไม่ส่ง');
});

test('ข้อมูลไม่ครบหรือผิดรูป = ไม่ส่งข้อความ ไม่เดา', () => {
  for (const bad of [null, undefined, {}, [], [null], [{}], [{ ...oil(4), qty: 0 }], [{ ...oil(4), qty: 1.5 }], [{ ...oil(4), sku: 'beta-care' }], [{ ...oil(4), sku: 'beta-care:x' }], [{ sku: 'beta-care:4', label: 'เบต้า แคร์ 8 กล่อง', qty: 1 }], [oil(4), {}]]) assert.equal(orderDetail(NO, bad), null, JSON.stringify(bad));
});

test('ชื่อและหน่วยตรงกับที่ลูกค้าเห็นบนเว็บทุกสินค้า (src/data/products.ts)', () => {
  const read = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8');
  const site = [...read('src/data/products.ts').matchAll(/^    slug: '([^']+)',[\s\S]*?shortName: '([^']+)',[\s\S]*?\n    unit: '([^']+)'/gm)];
  const names = new Map([...read('supabase/migrations/20261222024007_seed_hopeful_products.sql').matchAll(/^  \('([a-z-]+)', '([^']+)', '/gm)].map((m) => [m[1], m[2]]));
  assert.ok(names.size >= 11);
  for (const [slug, name] of names) { const p = site.find((x) => x[1] === slug)!; assert.deepEqual([shopName(slug, name), shopUnit(slug)], [p[2], p[3]], slug); }
  assert.equal(shopName('beta-oil', 'เบต้าออยล์'), /shortName: '([^']+)'/.exec(read('src/data/site.ts'))![1]);
});
