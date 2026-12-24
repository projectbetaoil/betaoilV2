// บัญชีผู้ใช้ (ลูกค้า + แอดมิน ใช้ระบบเดียวกัน): Supabase Auth อีเมล + รหัสผ่าน ผ่าน fetch ล้วน ไม่โหลดไลบรารี
// สิทธิ์แอดมินตรวจในฐานข้อมูลเท่านั้น (ตาราง admins) ใครสมัครเองก็เป็นแค่ลูกค้า เรียกฟังก์ชันแอดมินไม่ได้
// session เก็บใน localStorage ของเครื่องนี้ ต่ออายุเองอัตโนมัติ · ออกจากระบบ = ลบทิ้ง
import { backend } from '@/data/site';

export type Session = { access_token: string; refresh_token: string; expires_at: number; email: string; user_id: string };
const KEY = 'betaoil-session';
const OLD = 'betaoil-admin-session'; // ชื่อเดิมตอนมีแค่หน้าแอดมิน ย้ายมาใช้ชื่อใหม่ให้เอง
const EVT = 'auth:change';

export class AuthError extends Error {
  constructor(public code: string, public status = 0) { super(code); }
}

const save = (s: Session | null) => {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY);
    localStorage.removeItem(OLD);
  } catch { /* โหมดส่วนตัว */ }
  dispatchEvent(new CustomEvent(EVT));
};
const load = (): Session | null => {
  try { return JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(OLD) || 'null'); } catch { return null; }
};

/** ส่วนของคำตอบจาก Supabase Auth ที่ใช้ (สมัครแบบต้องยืนยันอีเมลจะไม่มี access_token) */
type AuthReply = { access_token: string; refresh_token: string; expires_in?: number; user?: { id?: string; email?: string } };
const toSession = (j: AuthReply): Session => ({
  access_token: j.access_token,
  refresh_token: j.refresh_token,
  expires_at: Date.now() + Number(j.expires_in ?? 3600) * 1000,
  email: j.user?.email ?? '',
  user_id: j.user?.id ?? '',
});

/** เรียก /auth/v1/<path> · error คืนเป็น AuthError(code) เช่น invalid_credentials, user_already_exists, weak_password */
async function call(path: string, body: unknown, o: { method?: string; token?: string } = {}): Promise<AuthReply> {
  let res: Response;
  try {
    res = await fetch(`${backend.url}/auth/v1/${path}`, {
      method: o.method ?? 'POST',
      headers: { apikey: backend.key, 'Content-Type': 'application/json', ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch { throw new AuthError('network'); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new AuthError(j.error_code || j.code || j.error || `http_${res.status}`, res.status);
  return j;
}

/** ลิงก์ในอีเมล (ยืนยันอีเมล / ตั้งรหัสใหม่) พากลับมาหน้านี้ · ต้องอยู่ใน Redirect URLs ของ Supabase Auth */
const back = (path: string) => `?redirect_to=${encodeURIComponent(location.origin + path)}`;

export async function signIn(email: string, password: string) {
  const s = toSession(await call('token?grant_type=password', { email, password }));
  save(s);
  return s;
}

/** สมัคร: ปิด "Confirm email" = ได้ session เลย · เปิด = คืน null แล้วลูกค้าต้องกดลิงก์ในอีเมลก่อน */
export async function signUp(email: string, password: string, loginPath = '/login/'): Promise<Session | null> {
  const j = await call(`signup${back(loginPath)}`, { email, password });
  if (!j.access_token) return null;
  const s = toSession(j);
  save(s);
  return s;
}

export const sendReset = (email: string, loginPath = '/login/') => call(`recover${back(loginPath)}`, { email }).then(() => undefined);

export async function setPassword(password: string) {
  const t = await token();
  if (!t) throw new AuthError('unauthorized', 401);
  await call('user', { password }, { method: 'PUT', token: t });
}

/** กลับมาจากลิงก์ในอีเมล: #access_token=…&type=signup|recovery|magiclink หรือ #error_code=… · คืนชนิดลิงก์ (ไม่มี = null) */
export function fromLink(): { type: string; error?: string } | null {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('access_token') && !h.has('error_code') && !h.has('error')) return null;
  history.replaceState(null, '', location.pathname + location.search); // ไม่ให้ token ค้างใน URL/ประวัติ
  if (!h.get('access_token')) return { type: h.get('type') || '', error: h.get('error_code') || h.get('error') || 'link_invalid' };
  // email/user_id จาก JWT (ส่วนกลาง base64url)
  let claims: { email?: string; sub?: string } = {};
  try { claims = JSON.parse(atob(h.get('access_token')!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { /* ใช้ค่าว่าง */ }
  save({
    access_token: h.get('access_token')!, refresh_token: h.get('refresh_token') || '',
    expires_at: Date.now() + Number(h.get('expires_in') || 3600) * 1000, email: claims.email ?? '', user_id: claims.sub ?? '',
  });
  return { type: h.get('type') || '' };
}

let refreshing: Promise<Session> | null = null;
/** token ที่ใช้ได้ตอนนี้ (หมดอายุภายใน 1 นาที = ต่ออายุก่อน) · ไม่มี session / ต่ออายุไม่ได้ = null */
export async function token(): Promise<string | null> {
  const s = load();
  if (!s) return null;
  if (s.expires_at - Date.now() > 60_000) return s.access_token;
  try {
    refreshing ??= call('token?grant_type=refresh_token', { refresh_token: s.refresh_token })
      .then((j) => { const n = toSession(j); save(n); return n; })
      .finally(() => { refreshing = null; });
    return (await refreshing).access_token;
  } catch (e) {
    if (e instanceof AuthError && e.code === 'network') return null; // เน็ตหลุด: ยังไม่ลบ session
    save(null);
    return null;
  }
}

export const session = () => load();
export const email = () => load()?.email ?? '';
export const signedIn = () => !!load();
export const onAuthChange = (cb: () => void) => {
  addEventListener(EVT, cb);
  addEventListener('storage', (e) => { if (e.key === KEY) cb(); });
};

export async function signOut() {
  const s = load();
  save(null);
  if (s) await fetch(`${backend.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: backend.key, Authorization: `Bearer ${s.access_token}` } }).catch(() => {});
}

/** ข้อความผิดพลาดสำหรับลูกค้า (ไทย/อังกฤษ) */
export const AUTH_ERR: Record<string, [string, string]> = {
  invalid_credentials: ['อีเมลหรือรหัสผ่านไม่ถูกต้อง', 'Wrong email or password'],
  invalid_grant: ['อีเมลหรือรหัสผ่านไม่ถูกต้อง', 'Wrong email or password'],
  email_not_confirmed: ['ยังไม่ได้ยืนยันอีเมล กรุณากดลิงก์ในอีเมลที่ส่งไปก่อน', 'Please confirm your email first using the link we sent'],
  user_already_exists: ['อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบ หรือกด "ลืมรหัสผ่าน"', 'This email already has an account. Try signing in or reset your password'],
  email_exists: ['อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบ หรือกด "ลืมรหัสผ่าน"', 'This email already has an account. Try signing in or reset your password'],
  weak_password: ['รหัสผ่านง่ายเกินไป ใช้อย่างน้อย 8 ตัว ผสมตัวอักษรกับตัวเลข', 'Password is too weak: use 8+ characters with letters and numbers'],
  same_password: ['รหัสใหม่ต้องไม่ซ้ำรหัสเดิม', 'The new password must differ from the old one'],
  email_address_invalid: ['รูปแบบอีเมลไม่ถูกต้อง', 'Invalid email address'],
  validation_failed: ['กรอกอีเมลและรหัสผ่านให้ถูกต้อง', 'Please check your email and password'],
  signup_disabled: ['ตอนนี้ยังไม่เปิดรับสมัครสมาชิก สั่งซื้อได้ตามปกติโดยไม่ต้องสมัคร', 'Sign-ups are not open yet. You can still order without an account'],
  over_email_send_rate_limit: ['ระบบส่งอีเมลได้จำกัด กรุณาลองใหม่ภายหลัง', 'Too many emails sent. Please try again later'],
  email_address_not_authorized: ['ระบบยังส่งอีเมลไปที่อยู่นี้ไม่ได้ กรุณาติดต่อร้านทาง LINE', 'We cannot email this address yet. Please contact us on LINE'],
  unexpected_failure: ['ระบบขัดข้องชั่วคราว (ส่งอีเมลไม่สำเร็จ) กรุณาลองใหม่ภายหลัง หรือติดต่อร้านทาง LINE', 'Something went wrong sending the email. Please try again later or contact us on LINE'],
  over_request_rate_limit: ['ลองหลายครั้งเกินไป กรุณารอสักครู่', 'Too many attempts. Please wait a moment'],
  otp_expired: ['ลิงก์หมดอายุหรือใช้ไปแล้ว กรุณาขอใหม่', 'This link has expired or was already used. Please request a new one'],
  link_invalid: ['ลิงก์ไม่ถูกต้อง กรุณาขอใหม่', 'Invalid link. Please request a new one'],
  unauthorized: ['หมดเวลาเข้าสู่ระบบ กรุณาเข้าใหม่', 'Your session expired. Please sign in again'],
  network: ['เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่', 'Cannot connect. Check your internet and try again'],
};
export const authErr = (e: unknown, en = false) => {
  const c = e instanceof AuthError ? e.code : (e as { code?: string })?.code ?? 'network';
  const m = AUTH_ERR[c];
  return m ? m[en ? 1 : 0] : en ? `Something went wrong (${c})` : `เกิดข้อผิดพลาด (${c})`;
};
