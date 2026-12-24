// node --test supabase/functions/chat-notify/message.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, larkText, parseEvent } from './message.ts';

const ok = { id: 'A7K2', q: 'ราคาเท่าไร', a: '1 กล่อง 690 บาท', page: '/products/beta-oil/', handoff: false };

test('message shows customer, question, answer and page', () => {
  const m = larkText(parseEvent(ok)!, 'https://x');
  for (const s of ['#A7K2', 'ถาม: ราคาเท่าไร', 'น้องนุช: 1 กล่อง 690 บาท', 'https://x/products/beta-oil/']) assert.ok(m.includes(s), s);
  assert.match(larkText({ ...ok, handoff: true }, ''), /ตอบไม่ได้/);
});
test('customer text cannot tag the group', () => assert.equal(/[<>]/.test(clean('<at user_id="all">ทุกคน</at>')), false));
test('phone, card number and email are hidden, prices and order numbers are not', () => {
  for (const s of ['0812345678', '081-234-5678', '+66 81 234 5678', '๐๘๑๒๓๔๕๖๗๘', '1-1234-56789-01-2', 'a.b@mail.com']) assert.equal(/\d|@|[๐-๙]/.test(clean(`ติดต่อ ${s} นะ`)), false, s);
  for (const s of ['24 กล่อง 8,290 บาท', 'BO-24A7K9', '10110', 'อย. 13-1']) assert.equal(clean(s), s);
});
test('bad input is refused', () => {
  for (const v of [null, 'x', {}, { ...ok, q: ' ' }, { ...ok, id: '<b>' }]) assert.equal(parseEvent(v), null);
  assert.equal(parseEvent({ ...ok, page: '//evil.com?x' })!.page, '/');
  assert.equal(parseEvent({ ...ok, q: 'ก'.repeat(999) })!.q.length, 300);
});
