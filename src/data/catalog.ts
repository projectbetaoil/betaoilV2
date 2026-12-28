// แคตตาล็อกสินค้าที่ขายได้บนเว็บ (รองรับหลายสินค้า): ตะกร้าและหน้าชำระเงินอ่านจากที่นี่ที่เดียว
// เพิ่มสินค้าใหม่ = เพิ่มใน src/data/products.ts (catalog สร้างจากที่นั่น) + เพิ่มสินค้า/ชุดราคาเดียวกันใน Supabase (products, product_packages)
// SKU = slug ของสินค้า + ":" + จำนวนกล่องของชุด เช่น beta-oil:4 (ฐานข้อมูลใช้รูปแบบเดียวกัน)
import { product } from './site';
import { countEn, packLabelEn } from '@/i18n';
import { products } from './products';

export type Variant = {
  sku: string;
  label: string;          // ชื่อชุด เช่น "ชุดทดลอง 4 กล่อง"
  labelEn: string;        // ชื่อชุดภาษาอังกฤษ (หน้า /en/)
  units: number;          // จำนวนกล่องในชุด
  price: number | null;   // ราคาขาย (บาท) null = ยังไม่เปิดขายชุดนี้
  compareAt: number | null;
  image: string;          // ชื่อรูปใน public/images/d/ (ไม่ต้องใส่นามสกุล) หรือที่อยู่รูปเต็มที่ขึ้นต้นด้วย /
};
export type CatalogProduct = { slug: string; name: string; url: string; variants: Variant[] };

// รูปในตะกร้า: BetaOil ใช้ชื่อรูปใน public/images/d/ (เดิม) · สินค้าอื่นใช้ที่อยู่รูปเต็ม (ขึ้นต้นด้วย /)
export const catalog: CatalogProduct[] = products.map((p) => ({
  slug: p.slug,
  name: p.shortName,
  url: p.url,
  variants: p.packs.map((k) => ({
    sku: `${p.slug}:${k.boxes}`,
    label: k.label,
    labelEn: p.slug === product.slug ? packLabelEn(k.boxes) : k.boxes === 1 ? countEn(1, p.unit) : `Set of ${countEn(k.boxes, p.unit)}`,
    units: k.boxes,
    price: k.price,
    compareAt: k.compareAt,
    image: p.slug === product.slug ? (product.packs.find((x) => x.boxes === k.boxes)?.image ?? 'box-front') : (p.packImages?.[k.boxes] ?? p.image),
  })),
}));

export const skuOf = (slug: string, units: number) => `${slug}:${units}`;
const index = new Map(catalog.flatMap((p) => p.variants.map((v) => [v.sku, { product: p, variant: v }] as const)));
export const findSku = (sku: string) => index.get(sku);
