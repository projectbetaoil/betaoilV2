// ชุดที่ลูกค้ากดหัวใจ: เก็บ SKU ในเครื่องลูกค้า (localStorage) เหมือนตะกร้า ไม่ต้องล็อกอิน
// ล็อกอินอยู่ = เก็บในบัญชีด้วย (src/lib/favs-sync.ts) ไฟล์นี้แค่จดว่าอะไรยังไม่ได้ส่ง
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

// สถานะการส่งเข้าบัญชี: uid = บัญชีล่าสุดที่รายการนี้ผูกอยู่ ('' = ยังไม่เคย) · ops = ที่ยังไม่ได้ส่ง (1 เพิ่ม 0 เอาออก) · at = ส่งล่าสุดเมื่อไร
const SYNC = 'betaoil-fav-sync';
export type SyncState = { uid: string; ops: Record<string, 0 | 1>; at: number };
export const syncState = (): SyncState => {
  try { const v = JSON.parse(localStorage.getItem(SYNC) || 'null'); if (v && typeof v.uid === 'string' && v.ops) return v; } catch { /* เริ่มใหม่ */ }
  return { uid: '', ops: {}, at: 0 };
};
export const saveSync = (s: SyncState) => { try { localStorage.setItem(SYNC, JSON.stringify(s)); } catch { /* โหมดส่วนตัว */ } };
const note = (sku: string, v: 0 | 1) => { const s = syncState(); s.ops[sku] = v; saveSync(s); };

/** รายการจากบัญชี (ชุดที่เลิกขายแล้วไม่แสดง) */
export const replaceFavs = (list: string[]) => { const l = list.filter((s) => findSku(s)); if (l.join() !== favs().join()) write(l); };
/** ลบบัญชีแล้ว: ไม่ทิ้งรายการของบัญชีนั้นไว้ในเครื่อง */
export const forgetFavs = () => { write([]); try { localStorage.removeItem(SYNC); } catch { /* โหมดส่วนตัว */ } };

/** เรียงตามที่กด ล่าสุดอยู่ท้าย */
export const favs = (): string[] => [...(mem ??= read())];
export const isFav = (sku: string) => favs().includes(sku);
export const addFav = (sku: string) => { if (!isFav(sku)) { note(sku, 1); write([...favs(), sku], { added: sku }); } };
export const removeFav = (sku: string) => { const l = favs(), index = l.indexOf(sku); if (index >= 0) { l.splice(index, 1); note(sku, 0); write(l, { removed: sku, index }); } };
/** เลิกทำ: กลับมาที่ลำดับเดิม */
export const restoreFav = (sku: string, index: number) => { const l = favs().filter((s) => s !== sku); l.splice(index, 0, sku); note(sku, 1); write(l); };

export const onFavs = (cb: (d: FavChange) => void) => {
  addEventListener(EVT, (e) => cb((e as CustomEvent<FavChange>).detail ?? {}));
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { mem = null; cb({}); } }); // แท็บอื่น
  addEventListener('pageshow', (e) => { if (e.persisted) { mem = null; cb({}); } }); // กดย้อนกลับมาหน้าที่เบราว์เซอร์พักไว้
};
