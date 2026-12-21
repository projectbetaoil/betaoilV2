// ล็อกอินแอดมินด้วย Supabase Auth (อีเมล + รหัสผ่าน) ผ่าน fetch ล้วน
// สิทธิ์แอดมินจริงตรวจในฐานข้อมูล (ตาราง admins) ไม่ใช่ที่หน้าเว็บ: ใครล็อกอินได้แต่ไม่อยู่ในตาราง เรียกฟังก์ชันแอดมินไม่ได้
import { backend } from '@/data/site';

type Session = { access_token: string; refresh_token: string; expires_at: number; email: string };
const KEY = 'betaoil-admin-session';

const save = (s: Session | null) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* โหมดส่วนตัว */ } };
const load = (): Session | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };

async function auth(path: string, body: unknown): Promise<Session> {
  const res = await fetch(`${backend.url}/auth/v1/${path}`, {
    method: 'POST', headers: { apikey: backend.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error_code || j.error || `http_${res.status}`);
  const s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in ?? 3600) * 1000, email: j.user?.email ?? '' };
  save(s);
  return s;
}

export const signIn = (email: string, password: string) => auth('token?grant_type=password', { email, password });

let refreshing: Promise<Session> | null = null;
/** token ที่ใช้ได้ตอนนี้ (หมดอายุภายใน 1 นาที = ต่ออายุก่อน) · ไม่มี session = null */
export async function token(): Promise<string | null> {
  const s = load();
  if (!s) return null;
  if (s.expires_at - Date.now() > 60_000) return s.access_token;
  try {
    refreshing ??= auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token }).finally(() => { refreshing = null; });
    return (await refreshing).access_token;
  } catch {
    save(null);
    return null;
  }
}
export const email = () => load()?.email ?? '';

export async function signOut() {
  const s = load();
  save(null);
  if (s) await fetch(`${backend.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: backend.key, Authorization: `Bearer ${s.access_token}` } }).catch(() => {});
}
