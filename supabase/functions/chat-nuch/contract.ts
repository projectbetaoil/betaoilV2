// รูปแบบข้อมูลที่หน้าแชตส่งมาและได้กลับไป (ฟังก์ชันล้วน ทดสอบได้โดยไม่ต่อเน็ต)
export type Item = { slug: string; boxes: number };
export type Card = { layout: 'single'; item: Item } | { layout: 'compare'; items: Item[] };
export type Reason = 'off' | 'cap' | 'limit' | 'busy' | 'held' | 'quiet' | 'urgent' | 'error';
export type Answer =
  | { kind: 'reply'; text: string[]; card: Card | null; replies: string[]; go: 'cart' | 'line' | null }
  | { kind: 'pending' }                      // ยังคิดอยู่ ให้ถามซ้ำด้วย again
  | { kind: 'fallback'; reason: Reason };    // ใช้คำตอบเดิมของเว็บ

export type Turn = { chat: string; key: string; turn: string; text: string; page: string | null; lang: 'th' | 'en'; trial?: string; again?: true };
export type Shown = { chat: string; key: string; turn: string; shown: 'reply' | 'fallback' };
export type ChatRequest = { kind: 'turn'; body: Turn } | { kind: 'shown'; body: Shown };

export const MAX_BODY = 2000; // ตัวอักษร
const REASONS: readonly unknown[] = ['off', 'cap', 'limit', 'busy', 'held', 'quiet', 'urgent', 'error'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const only = (o: Obj, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));

/** ผิดรูปแบบหรือมีช่องเกิน = null (หน้าเว็บจึงส่งราคาหรือรหัสผู้เข้าชมมาเองไม่ได้) */
export function parseRequest(raw: string): ChatRequest | null {
  let o: unknown;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!isObj(o)) return null;
  const { chat, key, turn } = o;
  if (typeof chat !== 'string' || !UUID.test(chat) || typeof turn !== 'string' || !UUID.test(turn)) return null;
  if (typeof key !== 'string' || key.length < 32 || key.length > 128) return null;

  if ('shown' in o) {
    if (!only(o, ['chat', 'key', 'turn', 'shown']) || (o.shown !== 'reply' && o.shown !== 'fallback')) return null;
    return { kind: 'shown', body: { chat, key, turn, shown: o.shown } };
  }
  if (!only(o, ['chat', 'key', 'turn', 'text', 'page', 'lang', 'trial', 'again'])) return null;
  const { text, page, lang, trial, again } = o;
  if (typeof text !== 'string' || !text.trim() || text.includes('\0') || [...text].length > 300) return null;
  if (page !== null && typeof page !== 'string') return null;
  if (lang !== 'th' && lang !== 'en') return null;
  if (trial !== undefined && (typeof trial !== 'string' || trial.length > 128)) return null;
  if (again !== undefined && again !== true) return null;
  return { kind: 'turn', body: { chat, key, turn, text, page, lang, ...(trial === undefined ? {} : { trial }), ...(again ? { again } : {}) } };
}

const readItem = (v: unknown): Item | null =>
  isObj(v) && typeof v.slug === 'string' && Number.isInteger(v.boxes) ? { slug: v.slug, boxes: v.boxes as number } : null;

/** undefined = การ์ดผิดรูป */
function readCard(v: unknown): Card | null | undefined {
  if (v === null) return null;
  if (!isObj(v)) return undefined;
  if (v.layout === 'single') {
    const item = readItem(v.item);
    return item ? { layout: 'single', item } : undefined;
  }
  if (v.layout !== 'compare' || !Array.isArray(v.items) || v.items.length < 2 || v.items.length > 3) return undefined;
  const items = v.items.map(readItem).filter((i) => i !== null);
  return items.length === v.items.length ? { layout: 'compare', items } : undefined;
}

/** คำตอบที่ส่งต่อให้หน้าเว็บ สร้างใหม่จากช่องที่รู้จักเท่านั้น ช่องอื่นไม่หลุดไปเบราว์เซอร์ · ผิดรูป = null */
export function readAnswer(v: unknown): Answer | null {
  if (!isObj(v)) return null;
  if (v.kind === 'pending') return { kind: 'pending' };
  if (v.kind === 'fallback') return REASONS.includes(v.reason) ? { kind: 'fallback', reason: v.reason as Reason } : null;
  if (v.kind !== 'reply') return null;
  const card = readCard(v.card);
  const { text, replies, go } = v;
  if (card === undefined || !isStrings(text) || !text.length || !isStrings(replies)) return null;
  if (go !== 'cart' && go !== 'line' && go !== null) return null;
  return { kind: 'reply', text, card, replies, go };
}
