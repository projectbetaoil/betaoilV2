// ชุดที่ลูกค้ากดหัวใจ: เก็บ SKU ในเครื่องลูกค้า (localStorage) เหมือนตะกร้า ยังไม่ผูกกับบัญชี
// ใช้ที่การ์ดเลือกชุด (pack-cards.ts) หน้า /favorites/ และปุ่มหัวใจบนหัวเว็บ (FavToast.astro)
import { findSku } from '@/data/catalog';

const KEY = 'betaoil-fav-sets'; // favBtnScript ใน inline-scripts.mjs อ่านคีย์นี้ด้วย
const EVT = 'fav:change';
export type FavChange = { added?: string; removed?: string; index?: number };
let mem: string[] | null = null; // โหมดส่วนตัวบางเครื่องเขียนไม่ได้: ยังใช้ได้ในหน้านี้

const read = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) || '[]');
    // ชุดที่เลิกขายแล้วไม่แสดง
    return Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && !!findSku(s)))] : [];
  } catch { return []; }
};
const write = (list: string[], detail: FavChange = {}) => {
  mem = list;
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ดู mem */ }
  dispatchEvent(new CustomEvent<FavChange>(EVT, { detail }));
};

/** เรียงตามที่กด ล่าสุดอยู่ท้าย */
export const favs = (): string[] => [...(mem ??= read())];
export const isFav = (sku: string) => favs().includes(sku);
export const addFav = (sku: string) => { if (!isFav(sku)) write([...favs(), sku], { added: sku }); };
export const removeFav = (sku: string) => { const l = favs(), index = l.indexOf(sku); if (index >= 0) { l.splice(index, 1); write(l, { removed: sku, index }); } };
/** เลิกทำ: กลับมาที่ลำดับเดิม */
export const restoreFav = (sku: string, index: number) => { const l = favs().filter((s) => s !== sku); l.splice(index, 0, sku); write(l); };

export const onFavs = (cb: (d: FavChange) => void) => {
  addEventListener(EVT, (e) => cb((e as CustomEvent<FavChange>).detail ?? {}));
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { mem = null; cb({}); } }); // แท็บอื่น
  addEventListener('pageshow', (e) => { if (e.persisted) { mem = null; cb({}); } }); // กดย้อนกลับมาหน้าที่เบราว์เซอร์พักไว้
};
