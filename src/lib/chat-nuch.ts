// คุยกับน้องนุชที่เป็น AI ผ่าน Edge Function chat-nuch (รูปแบบข้อมูลอยู่ที่ supabase/functions/chat-nuch/contract.ts ที่เดียว)
// ไฟล์นี้ส่งและรอคำตอบเท่านั้น หน้าจออยู่ที่ chat-panel.ts · เปิดใช้ที่ chat.brain ใน src/data/site.ts
// ⚠ ห้ามส่งข้อความลูกค้า key หรือรหัสทดลองเข้าระบบวัดผลหรือ console
import { backend } from '@/data/site';
import { readAnswer, type Answer } from '../../supabase/functions/chat-nuch/contract.ts';

export type Brain = 'canned' | 'trial' | 'nuch';
export type Final = Exclude<Answer, { kind: 'pending' }>;
/** คำถามที่ส่งไปแล้ว: ถามซ้ำต้องส่งค่าเดิมทุกช่อง แม้ลูกค้าเปลี่ยนหน้าไปแล้ว */
export type Ask = { id: string; at: number; page: string | null; lang: 'th' | 'en' };

const LIMIT_MS = 40_000; // นับจากส่งครั้งแรก
const EVERY_MS = 3000;
const SHORT_MS = 10_000; // ถามผลเดิมและบอกว่าลูกค้าเห็นอะไร ไม่ต้องรอ AI
const OWNER = 'betaoil-nuch-v1';
const TRIAL = 'betaoil-nuch-trial'; // chatTrialScript ใน inline-scripts.mjs เป็นตัวใส่

const trialCode = () => { try { return sessionStorage.getItem(TRIAL) || undefined; } catch { return undefined; } };
/** แชตนี้ให้ AI ตอบไหม */
export const isLive = (brain: Brain) => brain === 'nuch' || (brain === 'trial' && !!trialCode());

const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** สุ่ม UUID v4 เอง: iPhone ที่ต่ำกว่า iOS 15.4 ไม่มี crypto.randomUUID */
export function uuid() {
  const s = hex(16);
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-${'89ab'[parseInt(s[16]!, 16) % 4]}${s.slice(17, 20)}-${s.slice(20)}`;
}

// ---------- เจ้าของแชต: chat บอกว่าแชตไหน key พิสูจน์ว่าเป็นเจ้าของ (ห้ามแสดง key) ----------
type Owner = { chat: string; key: string };
let mine: Owner | null = null;
function owner(): Owner {
  if (mine) return mine;
  try {
    const v = JSON.parse(sessionStorage.getItem(OWNER) || 'null');
    if (typeof v?.chat === 'string' && typeof v?.key === 'string') return (mine = v);
  } catch { /* อ่านไม่ได้ = สร้างใหม่ */ }
  mine = { chat: uuid(), key: hex(32) };
  try { sessionStorage.setItem(OWNER, JSON.stringify(mine)); } catch { /* โหมดส่วนตัว: ใช้เฉพาะหน้านี้ */ }
  return mine;
}
export const chatId = () => owner().chat;
/** เริ่มแชตใหม่: ข้อความถัดไปได้ chat และ key ใหม่ */
export function forgetChat() {
  mine = null;
  try { sessionStorage.removeItem(OWNER); } catch { /* ไม่มีอะไรให้ลบ */ }
}

// ---------- ส่ง ----------
/** null = ต่อไม่ติด หลุด หมดเวลา หรือถูกยกเลิก */
async function post(body: object, ms: number, signal?: AbortSignal, keepalive = false): Promise<{ status: number; body: unknown } | null> {
  if (signal?.aborted) return null;
  const c = new AbortController();
  const stop = () => c.abort();
  const timer = setTimeout(stop, ms);
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const res = await fetch(`${backend.url}/functions/v1/chat-nuch`, {
      method: 'POST', headers: { apikey: backend.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal, keepalive,
    });
    const text = await res.text();
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { /* ไม่ใช่ JSON = ผิดรูป */ }
    return { status: res.status, body: json };
  } catch { return null; } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((done) => {
  if (signal.aborted) return done();
  const end = () => { clearTimeout(t); signal.removeEventListener('abort', end); done(); };
  const t = setTimeout(end, ms);
  signal.addEventListener('abort', end);
});

/** ถามจนได้ผลสุดท้ายหรือครบ 40 วินาทีนับจากส่งครั้งแรก · again = ถามผลของรอบที่ส่งไปแล้ว (ไม่เริ่มใหม่) · null = ถูกยกเลิก
 *  เปิดหน้ากลับมาหลังครบเวลาแล้ว: ถามผลอีก 1 ครั้ง */
export async function askNuch(ask: Ask, text: string, again: boolean, signal: AbortSignal): Promise<Final | null> {
  const left = () => Math.min(LIMIT_MS, ask.at + LIMIT_MS - Date.now()); // นาฬิกาเครื่องถูกปรับย้อน: ไม่รอเกิน 40 วินาที
  const late: Final = { kind: 'fallback', reason: 'error' };
  const { id: turn, page, lang } = ask;
  const trial = trialCode();
  for (let repeat = again; ; repeat = true) {
    const ms = left();
    const res = await post({ ...owner(), turn, text, page, lang, ...(trial ? { trial } : {}), ...(repeat ? { again: true } : {}) }, ms <= 0 ? SHORT_MS : repeat ? Math.min(ms, SHORT_MS) : ms, signal);
    if (signal.aborted) return null;
    if (res && res.status !== 504) {
      const answer = res.status === 200 ? readAnswer(res.body) : null;
      if (answer?.kind !== 'pending') return answer ?? late;
    }
    if (left() <= 0) return late;
    await sleep(Math.min(EVERY_MS, left()), signal);
    if (signal.aborted) return null;
    if (left() <= 0) return late;
  }
}

/** บอกว่าลูกค้าเห็นอะไรจริง · false = ยังไม่ถึง ให้เก็บไว้ส่งใหม่ */
export async function tellShown(turn: string, shown: 'reply' | 'fallback'): Promise<boolean> {
  const res = await post({ ...owner(), turn, shown }, SHORT_MS, undefined, true);
  if (!res) return false;
  return res.status === 200 ? (res.body as { ok?: unknown } | null)?.ok === true : res.status === 400 || res.status === 403; // รูปแบบผิดหรือไม่ใช่เจ้าของ: ส่งซ้ำก็ไม่ผ่าน
}
