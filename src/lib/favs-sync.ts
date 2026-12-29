// รายการที่ชอบกับบัญชีลูกค้า: ล็อกอินแล้วรวมชุดที่กดไว้ในเครื่องนี้เข้าบัญชี และเห็นเหมือนกันทุกเครื่อง
// โหลดเฉพาะตอนล็อกอินอยู่ (FavToast.astro) · ต่อไม่ได้ = รายการในเครื่องยังใช้ได้ ของที่ค้างส่งรอบหน้า
import { token, session } from '@/lib/auth';
import { rpc } from '@/lib/backend';
import { favs, syncState, saveSync, replaceFavs } from '@/lib/favs';

const FRESH = 5 * 60_000;
let running: Promise<boolean> | null = null;

const once = async (force: boolean): Promise<boolean> => {
  const t = await token(), uid = session()?.user_id;
  if (!t || !uid) return false;
  const s = syncState(), mine = s.uid === uid;
  if (mine && !force && !Object.keys(s.ops).length && Date.now() - s.at < FRESH) return true;
  // บัญชีนี้ครั้งแรกบนเครื่องที่ไม่เคยผูกกับใคร = ส่งทั้งรายการ · เครื่องเคยใช้บัญชีอื่น = ส่งเฉพาะที่กดหลังจากนั้น ไม่เอาของคนอื่นเข้าบัญชีนี้
  const ops: Record<string, 0 | 1> = s.uid ? s.ops : Object.fromEntries(favs().map((k) => [k, 1 as const]));
  const pick = (v: 0 | 1) => Object.keys(ops).filter((k) => ops[k] === v && (v === 1 || mine)).slice(0, 100);
  const list = await rpc<string[]>('sync_my_favorites', { p: { add: pick(1), remove: pick(0) } }, { token: t });
  if (session()?.user_id !== uid) return false; // ออกจากระบบระหว่างรอ
  // กดเพิ่มระหว่างรอคำตอบ: ยังไม่ได้ส่ง เก็บไว้ส่งรอบหน้า และไม่ให้คำตอบเก่าทับ
  const now = syncState().ops, left = Object.fromEntries(Object.entries(now).filter(([k, v]) => s.ops[k] !== v));
  saveSync({ uid, ops: left, at: Date.now() });
  const keep = list.filter((k) => left[k] !== 0);
  replaceFavs([...keep, ...Object.keys(left).filter((k) => left[k] === 1 && !keep.includes(k))]);
  return true;
};

/** true = รายการตรงกับบัญชีแล้ว · force = ถามฐานข้อมูลใหม่แม้เพิ่งถาม (หน้า /favorites/) */
export const syncFavs = (force = false): Promise<boolean> => {
  const prev = running;
  const p = (prev ? prev.then(() => once(force)) : once(force)).catch(() => false).finally(() => { if (running === p) running = null; });
  running = p;
  return p;
};
