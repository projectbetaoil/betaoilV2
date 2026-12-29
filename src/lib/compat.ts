// ตัวช่วยสำหรับเครื่องเก่า: iPhone ที่ต่ำกว่า iOS 15.4 ไม่มี crypto.randomUUID · ต่ำกว่า iOS 16 ไม่มี AbortSignal.timeout

const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** สุ่ม UUID v4 เอง ใช้ได้ทุกเครื่อง */
export function uuid() {
  const s = hex(16);
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-${'89ab'[parseInt(s[16]!, 16) % 4]}${s.slice(17, 20)}-${s.slice(20)}`;
}

/** ยกเลิก fetch เมื่อครบ ms · ดูว่าหมดเวลาจาก signal.aborted ไม่ใช่ชื่อ error (เครื่องเก่าได้ AbortError เสมอ) */
export function timeout(ms: number): AbortSignal {
  const ctl = new AbortController();
  setTimeout(() => ctl.abort(), ms);
  return ctl.signal;
}
