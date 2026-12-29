// การ์ด "อยากดูเรื่องไหนก่อน?" และปุ่มเลือกดู: ทุกลิงก์ต้องมีส่วนปลายทางอยู่จริงในหน้า (เคยหลุดตอนเปลี่ยนฉากเส้นเลือดเป็น OilFlow กดแล้วไม่ไปไหน)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const [name, file] of [['ไทย', 'index.html'], ['อังกฤษ', 'en/index.html']]) {
  test(`หน้าแรก${name}: ทุกจุดเลือกดูมีปลายทาง`, () => {
    const html = readFileSync(new URL(`../dist/${file}`, import.meta.url), 'utf8');
    const ids = new Set([...html.matchAll(/data-jn="([^"]+)"/g)].map((m) => m[1]));
    assert.ok(ids.size >= 6);
    assert.deepEqual([...ids].filter((id) => !html.includes(`id="${id}"`)), []);
  });
}
