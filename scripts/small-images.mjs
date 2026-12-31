// รูปย่อของภาพสินค้า (public/images/products/*/*.webp กว้าง 900) เป็นกว้าง 240 และ 480 ใช้ในการ์ด ตะกร้า และรายการเล็กๆ (src/lib/small.ts)
// เดิมช่องกว้างไม่ถึง 80px โหลดภาพ 900px ทุกกล่อง หน้ารวมสินค้าจึงหนักเกินไปราว 500 KB
// รันเองทุกครั้งที่ build (prebuild ใน package.json) เปลี่ยนภาพสินค้าแล้วไม่ต้องทำอะไรเพิ่ม · รันเอง: node scripts/small-images.mjs
import { readdirSync } from 'node:fs';
const root = new URL('../public/images/', import.meta.url).pathname, SMALL = /-(240|480)\.webp$/;
const { default: sharp } = await import('sharp').catch(() => ({}));
if (!sharp) { console.warn('[small-images] เปิด sharp ไม่ได้ ใช้รูปย่อเดิมที่อยู่ใน repo'); process.exit(0); }
const jobs = [];
for (const slug of readdirSync(`${root}products`)) for (const f of readdirSync(`${root}products/${slug}`)) if (f.endsWith('.webp') && !SMALL.test(f)) for (const w of [240, 480]) jobs.push([`${root}products/${slug}/${f}`, w]);
for (const n of ['olive', 'canola', 'rice']) jobs.push([`${root}scene/bub-${n}.webp`, 240]);
await Promise.all(jobs.map(([f, w]) => sharp(f).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, alphaQuality: 85, effort: 5 }).toFile(f.replace(/\.webp$/, `-${w}.webp`))));
console.log(`[small-images] ${jobs.length} ภาพ`);
