// ตรวจว่าราคาที่หน้าเว็บแสดง (src/data/products.ts ทุกสินค้าที่เปิดขาย, src/data/site.ts > shop) ตรงกับราคาที่ระบบคิดเงินจริง (Supabase checkout_config)
// ราคาจริงอยู่ในฐานข้อมูลที่เดียว หน้าเว็บเป็นแค่ "สำเนาเพื่อแสดงผล" สคริปต์นี้กันไม่ให้สองที่เพี้ยนกันโดยไม่มีใครรู้
// ใช้: node scripts/check-prices.mjs            (ไม่ตรง = เตือน แต่ไม่ทำให้ build ล้ม · ต่อเน็ตไม่ได้ = ข้าม)
//      node scripts/check-prices.mjs --strict   (ใช้ใน CI: ราคาไม่ตรง หรือเรียกฐานข้อมูลไม่ได้ = ล้ม เพราะยังไม่ได้ตรวจจริง)
import { shop, backend } from '../src/data/site.ts';
import { activeProducts } from '../src/data/products.ts';

const strict = process.argv.includes('--strict');
const errors = [];
const notes = [];

let cfg;
try {
  const res = await fetch(`${backend.url}/rest/v1/rpc/checkout_config`, {
    method: 'POST',
    headers: { apikey: backend.key, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  cfg = await res.json();
} catch (e) {
  console.warn(`[check-prices] ${strict ? 'ไม่ผ่าน: ยังไม่ได้เทียบราคา' : 'ข้าม'}: เรียกฐานข้อมูลไม่ได้ (${e.message})`);
  process.exit(strict ? 1 : 0);
}

const db = new Map((cfg.packages ?? []).map((p) => [p.sku, p]));
for (const product of activeProducts) for (const p of product.packs) {
  const sku = `${product.slug}:${p.boxes}`;
  const d = db.get(sku);
  if (p.price == null) { if (d) notes.push(`${sku}: ฐานข้อมูลเปิดขายที่ ${d.price} แต่หน้าเว็บยังไม่แสดงราคา`); continue; }
  if (!d) { errors.push(`${sku}: หน้าเว็บขาย ${p.price} แต่ในฐานข้อมูลไม่มีชุดนี้ (หรือปิดขาย) ลูกค้าจะสั่งไม่ได้`); continue; }
  if (Number(d.price) !== p.price) errors.push(`${sku}: หน้าเว็บ ${p.price} แต่ฐานข้อมูลคิดเงิน ${d.price}`);
  if (d.compare_at_price != null && Number(d.compare_at_price) !== p.compareAt) notes.push(`${sku}: ราคาเต็มหน้าเว็บ ${p.compareAt} ฐานข้อมูล ${d.compare_at_price}`);
  db.delete(sku);
}
for (const sku of db.keys()) notes.push(`${sku}: มีในฐานข้อมูลแต่ไม่มีบนหน้าเว็บ`);

const money = [['shippingFee', 'shipping_fee'], ['freeShippingMin', 'free_shipping_min'], ['codFee', 'cod_fee']];
for (const [site, col] of money) {
  const a = shop[site], b = cfg[col] == null ? null : Number(cfg[col]);
  if (a != null && a !== b) errors.push(`shop.${site}: หน้าเว็บ ${a} แต่ฐานข้อมูล ${col} = ${b}`);
  // ฐานข้อมูลเก็บเงินเพิ่มโดยที่หน้าเว็บไม่บอกลูกค้า = ไม่ผ่าน (0 = ร้านยังไม่กำหนด แค่แจ้งไว้)
  else if (a == null && b > 0 && site !== 'freeShippingMin') errors.push(`shop.${site}: หน้าเว็บยังไม่แสดง แต่ฐานข้อมูลคิดเงินลูกค้า ${b}`);
  else if (a == null && b != null) notes.push(`shop.${site}: หน้าเว็บยังไม่แสดง แต่ฐานข้อมูลเป็น ${b}`);
}

for (const n of notes) console.warn(`[check-prices] หมายเหตุ: ${n}`);
if (!errors.length) { console.log(`[check-prices] ราคาตรงกับฐานข้อมูล (${activeProducts.length} สินค้า ${activeProducts.reduce((n, p) => n + p.packs.length, 0)} ชุด)`); process.exit(0); }
for (const e of errors) console.error(`[check-prices] ไม่ตรง: ${e}`);
console.error('[check-prices] แก้ราคาใน src/data/products.ts (BetaOil: src/data/site.ts) ให้ตรงกับ Supabase > product_packages / shop_settings (ฐานข้อมูลคือราคาจริง)');
process.exit(strict ? 1 : 0);
