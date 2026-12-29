// ตะกร้าเก็บในเครื่องลูกค้า (localStorage) เก็บแค่ SKU + จำนวน
// ชื่อและราคาอ่านจากแคตตาล็อกทุกครั้ง (ไม่เชื่อค่าที่ค้างในเครื่อง) และตอนสั่งซื้อฐานข้อมูลคิดราคาใหม่อีกรอบ
import { findSku, type CatalogProduct, type Variant } from '@/data/catalog';
import { shop } from '@/data/site';

/** round = เลขรอบสั่งซื้อที่แถวนี้ถูกส่งไป (checkout.ts ใส่ตอนกดยืนยัน) · ลบแล้วเพิ่มใหม่ = แถวใหม่ ไม่มีเลขนี้ */
export type Line = { sku: string; qty: number; round?: string };
export type Row = Line & { product: CatalogProduct; variant: Variant; lineTotal: number | null };

const KEY = 'betaoil-cart-v2';
const EVT = 'cart:change';
export const MAX_QTY = shop.maxQty;
const MAX_LINES = 10;
const clamp = (n: number) => Math.max(1, Math.min(MAX_QTY, Math.round(Number(n) || 1)));

const read = (): Line[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    const out: Line[] = [];
    for (const l of raw) {
      if (!l || typeof l.sku !== 'string' || !findSku(l.sku) || out.some((o) => o.sku === l.sku)) continue;
      out.push({ sku: l.sku, qty: clamp(l.qty), ...(typeof l.round === 'string' && { round: l.round }) });
    }
    return out.slice(0, MAX_LINES);
  } catch { return []; }
};
let unsaved = false; // เขียนครั้งล่าสุดไม่สำเร็จ: ของครบอยู่ใน mem เท่านั้น
const store = (lines: Line[]) => {
  try { localStorage.setItem(KEY, JSON.stringify(lines)); unsaved = false; } catch { unsaved = true; /* โหมดส่วนตัวบางเครื่องเขียนไม่ได้: ตะกร้ายังใช้ได้ในหน้านี้ */ }
  mem = lines;
};
const write = (lines: Line[], detail: Record<string, unknown> = {}) => {
  store(lines);
  dispatchEvent(new CustomEvent(EVT, { detail }));
};
let mem: Line[] | null = null;

export const lines = (): Line[] => (mem ??= read()).map((l) => ({ ...l }));
export const rows = (): Row[] => lines().map((l) => {
  const hit = findSku(l.sku)!;
  return { ...l, product: hit.product, variant: hit.variant, lineTotal: hit.variant.price == null ? null : hit.variant.price * l.qty };
});
export const count = () => lines().reduce((s, l) => s + l.qty, 0);
export const subtotal = (r = rows()) => (r.every((x) => x.lineTotal != null) ? r.reduce((s, x) => s + (x.lineTotal ?? 0), 0) : null);
// ค่าส่ง: null = ร้านยังไม่กำหนด (แสดงว่า "ร้านแจ้งยืนยัน")
export const shippingFor = (sub: number | null): number | null => (sub != null && shop.freeShippingMin != null && sub >= shop.freeShippingMin ? 0 : shop.shippingFee);

/** ใส่ชุดนี้เพิ่มได้อีกกี่ชุด */
export const room = (sku: string): number => {
  const c = lines(); const hit = c.find((l) => l.sku === sku);
  return hit ? MAX_QTY - hit.qty : c.length < MAX_LINES ? MAX_QTY : 0;
};
/** คืนจำนวนที่เข้าจริง · 0 = ตะกร้าเต็ม · ปุ่มนอกแชตใช้ addToCart (src/lib/cart-add.ts) ที่มีข้อความให้ */
export const add = (sku: string, qty = 1): number => {
  const got = findSku(sku) ? Math.min(clamp(qty), room(sku)) : 0;
  if (!got) return 0;
  const c = lines(); const hit = c.find((l) => l.sku === sku);
  if (hit) hit.qty += got; else c.push({ sku, qty: got });
  write(c, { added: sku });
  return got;
};
export const setQty = (sku: string, qty: number) => write(lines().map((l) => (l.sku === sku ? { ...l, qty: clamp(qty) } : l)));
export const remove = (sku: string) => { const c = lines(); const i = c.findIndex((l) => l.sku === sku); if (i < 0) return null; const [gone] = c.splice(i, 1); write(c, { removed: sku }); return { line: gone, index: i }; };
export const restore = (line: Line, index: number) => { const c = lines().filter((l) => l.sku !== line.sku); c.splice(index, 0, line); write(c); };
/** กดยืนยันแล้ว: จำว่าแถวไหนไปกับรอบนี้ (จำนวนไม่เปลี่ยน จึงไม่แจ้งหน้าให้วาดใหม่) */
export const markRound = (round: string) => store(lines().map((l) => ({ ...l, round })));
/** ร้านรับออเดอร์แล้ว: หักเฉพาะจำนวนที่สั่ง · แถวที่ลบแล้วเพิ่มใหม่หรือลดจำนวนระหว่างรอ = ลูกค้าแก้เอง ไม่หัก */
export const takeRound = (round: string, ordered: Line[]) => write(lines().flatMap((l) => {
  const n = l.round === round ? ordered.find((o) => o.sku === l.sku)?.qty ?? 0 : 0;
  if (!n || l.qty < n) return [l];
  return l.qty > n ? [{ sku: l.sku, qty: l.qty - n }] : [];
}));

// ---------- อัปเกรดชุด (ชุดแนะนำในลิ้นชักตะกร้า) ----------
export type Upgrade = { from: number; to: Variant; pay: number }; // from = กล่องที่มีในตะกร้า · pay = จ่ายเพิ่มเท่าไร (ติดลบ = ถูกลง)
/** ชุดถัดไปของสินค้านี้ แทนที่ทุกแถวของสินค้าเดียวกันในตะกร้า เช่น 1 → 4 → 8 → 15 → 24 กล่อง · ไม่มีชุดที่ใหญ่กว่า = null */
export const upgradeFor = (slug: string, r = rows()): Upgrade | null => {
  const mine = r.filter((x) => x.product.slug === slug);
  if (!mine.length || mine.some((x) => x.lineTotal == null)) return null;
  const from = mine.reduce((s, x) => s + x.variant.units * x.qty, 0);
  const now = mine.reduce((s, x) => s + x.lineTotal!, 0);
  const to = mine[0]!.product.variants.filter((v) => v.price != null && (v.units > from || (v.units === from && v.price < now))).sort((a, b) => a.units - b.units)[0];
  return to ? { from, to, pay: to.price! - now } : null;
};
/** เปลี่ยนทุกแถวของสินค้านี้เป็นชุดใหม่ 1 ชุด (ไม่ใช่เพิ่มอีกชุด) คืนฟังก์ชันเลิกทำ */
export const swapTo = (slug: string, sku: string) => {
  const before = lines(); const at = before.findIndex((l) => l.sku.startsWith(`${slug}:`));
  const c = before.filter((l) => !l.sku.startsWith(`${slug}:`));
  c.splice(at < 0 ? c.length : at, 0, { sku, qty: 1 });
  write(c, { added: sku });
  return () => write(before);
};

// ฟังการเปลี่ยนแปลง: ทั้งในหน้านี้ และจากแท็บอื่น
export const onChange = (cb: (detail: Record<string, unknown>) => void) => {
  addEventListener(EVT, (e) => cb((e as CustomEvent).detail ?? {}));
  addEventListener('storage', (e) => { if (e.key === KEY) { mem = null; cb({}); } });
  addEventListener('pageshow', (e) => { if (e.persisted) { if (!unsaved) mem = null; cb({}); } }); // กดย้อนกลับมาหน้าที่เบราว์เซอร์พักไว้
};

// ย้ายตะกร้าเวอร์ชันเก่า (id = จำนวนกล่อง) มารูปแบบ SKU ครั้งเดียว
try {
  const old = localStorage.getItem('betaoil-cart');
  if (old) {
    localStorage.removeItem('betaoil-cart');
    for (const l of JSON.parse(old) as { id: string; qty: number }[]) add(`beta-oil:${l.id}`, l.qty);
  }
} catch { /* ข้าม */ }

// ใส่จุลภาคเอง ผลเหมือน toLocaleString('th-TH'): ครั้งแรกที่เรียก Intl เบราว์เซอร์ต้องโหลดข้อมูลภาษา ทำให้มือถือช้าค้างช่วงเปิดหน้า
export const baht = (n: number) => {
  const [a, b] = String(Math.round(Math.abs(n) * 100) / 100).split('.');
  return `฿${n < 0 ? '-' : ''}${a!.replace(/\B(?=(\d{3})+$)/g, ',')}${b ? `.${b}` : ''}`;
};
