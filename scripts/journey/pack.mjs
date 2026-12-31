// เขียนชุดเฟรมของฉากวิธีทานเป็นไฟล์ .bin = [uint32 จำนวนเฟรม][uint32 ขนาดของแต่ละเฟรม...][ไฟล์ภาพ avif เรียงกัน] (little endian)
import { writeFile } from 'node:fs/promises';

// ⚠ ต้องตรงกับ isKey ใน src/lib/oilJourney.ts
const isKey = (i, n) => i % 6 === 0 || i === n - 1;
const bin = (files) => Buffer.concat([Buffer.from(new Uint32Array([files.length, ...files.map((f) => f.length)]).buffer), ...files]);

/** split = แบ่งเป็น -key (ทุกเฟรมที่ 6 กับเฟรมสุดท้าย โหลดก่อน) และ -rest (ที่เหลือ) */
export async function pack(dir, name, files, split) {
  if (!split) return writeFile(new URL(`${name}.bin`, dir), bin(files));
  for (const key of [true, false]) await writeFile(new URL(`${name}-${key ? 'key' : 'rest'}.bin`, dir), bin(files.filter((_, i) => isKey(i, files.length) === key)));
}
