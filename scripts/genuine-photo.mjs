// เพิ่มรูปเทียบของแท้-ของปลอม 1 รูป เข้าส่วน "ระวังสินค้าปลอม!" (GenuineSteps)
// ใช้: node scripts/genuine-photo.mjs <ไฟล์ต้นฉบับ> <ชื่อ> [ซ้าย,บน,กว้าง,สูง]   (กรอบครอบเป็นพิกเซลของต้นฉบับ ไม่ใส่ = ทั้งรูป)
// ได้ 3 ขนาด: จอปกติ 800 · @3x 1200 · -zoom 1800 (โหลดเมื่อแตะซูมเท่านั้น) แล้วเพิ่ม 1 รายการใน genuineSteps[].pics ที่ src/data/design.ts
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const [src, name, crop] = process.argv.slice(2);
if (!src || !name) { console.error('ใช้: node scripts/genuine-photo.mjs <ไฟล์> <ชื่อ> [ซ้าย,บน,กว้าง,สูง]'); process.exit(1); }
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public/images/design/genuine');
const [left, top, width, height] = crop ? crop.split(',').map(Number) : [];
const base = () => { const s = sharp(src).rotate(); return crop ? s.extract({ left, top, width, height }) : s; };
for (const [suffix, w] of [['', 800], ['@3x', 1200], ['-zoom', 1800]]) {
  const img = () => base().resize({ width: w, withoutEnlargement: true });
  await img().avif({ quality: 55, effort: 4 }).toFile(join(out, `${name}${suffix}.avif`));
  const r = await img().webp({ quality: 78, effort: 4 }).toFile(join(out, `${name}${suffix}.webp`));
  if (!suffix) console.log(`${name}: ar ${(r.width / r.height).toFixed(2)}`);
}
