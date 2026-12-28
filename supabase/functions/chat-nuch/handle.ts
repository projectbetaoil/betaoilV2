// คำขอจากหน้าแชต 1 ครั้ง → คำตอบ 1 ครั้ง: ตรวจรูปแบบ → นับโควตา → เติมราคาและรหัสผู้เข้าชม → ถามระบบของร้าน → ส่งกลับ
// ⚠ ห้าม log ข้อความลูกค้า รหัสแชต key หรือข้อความของ error (มีที่อยู่ปลายทางติดมา) จดได้แค่ชื่อขั้นกับรหัสสถานะ
import { catalogOf, type Row } from './catalog.ts';
import { type Answer, MAX_BODY, parseRequest, type Reason, readAnswer, type Shown, type Turn } from './contract.ts';

export type Config = {
  supabaseUrl: string;
  serviceKey: string;
  nuchUrl: string;    // ที่อยู่ปลายทางเต็ม · ว่าง = ปิด
  nuchToken: string;  // ว่าง = ปิด
  now?: () => number;
  log?: (line: string) => void;
  turnMs?: number;    // เวลารวมทั้งคำขอ หน้าเว็บรอ 40 วินาที
  shortMs?: number;   // again และ shown ไม่ต้องรอ AI
  dbMs?: number;
};

const SITES = ['https://betaoil-v2.vercel.app', 'https://projectbetaoil-com.vercel.app', 'https://www.betaoil.com', 'https://betaoil.com'];
const CATALOG_MS = 5 * 60_000;
const ASKS_PER_MINUTE = 40; // again + shown ต่อคน

/** ผู้เข้าชมคนเดียวกันในวันเดียวกัน (เวลาไทย) = ค่าเดียวกัน ย้อนกลับเป็น IP ไม่ได้
 *  ใช้ cf-connecting-ip เท่านั้น เพราะค่าแรกของ x-forwarded-for ผู้ส่งใส่เองได้ · ไม่มี = ทุกคนใช้โควตาช่องเดียวกัน */
async function visitorOf(req: Request, secret: string, now: number): Promise<string> {
  const ip = req.headers.get('cf-connecting-ip')?.trim();
  if (!ip) return 'no-ip';
  const enc = new TextEncoder();
  const day = new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${ip}|${day}`));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** null = ยาวเกิน · หยุดอ่านทันทีที่เกิน ไม่ดึงของใหญ่เข้าหน่วยความจำ */
async function readBody(req: Request): Promise<string | null> {
  if (!req.body) return '';
  const decoder = new TextDecoder();
  const reader = req.body.getReader();
  let raw = '';
  for (;;) {
    const { done, value } = await reader.read();
    raw += done ? decoder.decode() : decoder.decode(value, { stream: true });
    if (raw.length > MAX_BODY) { void reader.cancel().catch(() => {}); return null; }
    if (done) return raw;
  }
}

export function createHandler(config: Config): (req: Request) => Promise<Response> {
  const { supabaseUrl, serviceKey, nuchUrl, nuchToken, now = Date.now, log = console.error, turnMs = 38_000, shortMs = 10_000, dbMs = 5000 } = config;

  async function rpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      redirect: 'error', // ไม่พา service key ไปที่อื่น
      signal: AbortSignal.timeout(dbMs),
    });
    if (!res.ok) { log(`[chat-nuch] ${fn} ${res.status}`); throw new Error(fn); }
    return await res.json();
  }

  let cached: { rows: Row[]; at: number } | null = null;
  async function catalog(): Promise<Row[]> {
    if (cached && now() - cached.at < CATALOG_MS) return cached.rows;
    const { rows, skipped } = catalogOf(await rpc('checkout_config', {}));
    if (skipped) log(`[chat-nuch] catalog skipped ${skipped}`);
    if (!rows.length) throw new Error('catalog empty');
    cached = { rows, at: now() };
    return rows;
  }

  // again และ shown นับในหน่วยความจำของเครื่องนี้ ไม่ใช้ chat_hit เพราะล็อกที่ 10 ครั้ง และกินโควตารวมของข้อความใหม่
  let asks = { minute: 0, hits: new Map<string, number>() };
  function mayAsk(visitor: string): boolean {
    const minute = Math.floor(now() / 60_000);
    if (asks.minute !== minute) asks = { minute, hits: new Map() };
    const hits = (asks.hits.get(visitor) ?? 0) + 1;
    asks.hits.set(visitor, hits);
    return hits <= ASKS_PER_MINUTE;
  }

  /** null = ต่อไม่ได้หรือหมดเวลา */
  async function ask(body: unknown, signal: AbortSignal): Promise<{ status: number; body: unknown } | null> {
    try {
      const res = await fetch(nuchUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${nuchToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'manual', // ไม่พากุญแจไปที่อื่น
        signal,
      });
      const text = await res.text();
      let json: unknown = null;
      try { json = JSON.parse(text); } catch { /* ไม่ใช่ JSON = ผิดรูป */ }
      if (res.status !== 200) log(`[chat-nuch] nuch ${res.status}`);
      return { status: res.status, body: json };
    } catch (e) {
      log(`[chat-nuch] nuch ${(e as Error).name}`);
      return null;
    }
  }

  type Out = { status: number; body: Answer | { ok: true } | { error: string } };
  const fallback = (reason: Reason): Out => ({ status: 200, body: { kind: 'fallback', reason } });
  const refuse = (status: number, error: string): Out => ({ status, body: { error } });
  const askAgain = refuse(504, 'unavailable'); // หน้าเว็บถามซ้ำหรือเก็บไว้ส่งใหม่

  async function onShown(body: Shown, visitor: string): Promise<Out> {
    if (!nuchUrl || !nuchToken || !mayAsk(visitor)) return askAgain;
    const res = await ask(body, AbortSignal.timeout(shortMs));
    if (res?.status === 200 && (res.body as { ok?: unknown } | null)?.ok === true) return { status: 200, body: { ok: true } };
    return res?.status === 403 ? refuse(403, 'forbidden') : askAgain;
  }

  async function onTurn(body: Turn, visitor: string, deadline: AbortSignal): Promise<Out> {
    if (!nuchUrl || !nuchToken) return fallback('off');
    if (body.again) {
      if (!mayAsk(visitor)) return { status: 200, body: { kind: 'pending' } }; // ถามถี่ไป รอบเดิมยังอยู่ ให้ถามใหม่ทีหลัง
    } else {
      try {
        if ((await rpc('chat_hit', { p_key: `n:${visitor}` })) !== true) return fallback('limit');
      } catch { return fallback('error'); } // นับไม่ได้ = ไม่ปล่อยผ่าน
    }
    let rows: Row[];
    try { rows = await catalog(); } catch { return body.again ? askAgain : fallback('error'); }
    const page = rows.some((r) => r.slug === body.page) ? body.page : null;

    const res = await ask({ ...body, page, visitor, catalog: rows }, body.again ? AbortSignal.timeout(shortMs) : deadline);
    if (!res) return askAgain; // รอบอาจยังวิ่งอยู่
    if (res.status === 403) return refuse(403, 'forbidden');
    if (res.status === 409) return refuse(409, 'conflict');
    if (res.status !== 200) return fallback('error');
    const answer = readAnswer(res.body);
    if (!answer) { log('[chat-nuch] nuch bad shape'); return fallback('error'); }
    // การ์ดของชุดที่ไม่มีขาย หน้าเว็บไม่มีราคาให้แสดง ส่งแค่ข้อความ
    if (answer.kind === 'reply' && answer.card) {
      const items = answer.card.layout === 'single' ? [answer.card.item] : answer.card.items;
      if (!items.every((i) => rows.some((r) => r.slug === i.slug && r.boxes === i.boxes))) {
        log('[chat-nuch] card not sold');
        return { status: 200, body: { ...answer, card: null } };
      }
    }
    return { status: 200, body: answer };
  }

  return async (req) => {
    const deadline = AbortSignal.timeout(turnMs);
    const origin = req.headers.get('origin') ?? '';
    if (!SITES.includes(origin)) return new Response('forbidden', { status: 403 });
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };
    const send = ({ status, body }: Out) => Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return send(refuse(405, 'method'));
    try {
      const raw = await readBody(req);
      if (raw === null) return send(refuse(413, 'too large'));
      const parsed = parseRequest(raw);
      if (!parsed) return send(refuse(400, 'invalid'));
      const visitor = await visitorOf(req, serviceKey, now());
      return send(parsed.kind === 'shown' ? await onShown(parsed.body, visitor) : await onTurn(parsed.body, visitor, deadline));
    } catch (e) {
      log(`[chat-nuch] ${(e as Error).name}`);
      return send(fallback('error'));
    }
  };
}
