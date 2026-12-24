// รูป เสียง และไฟล์ในหน้าแชต: ปุ่มเลือก แถบอัดเสียง และของที่รอส่ง (chat-panel.ts เป็นตัวเรียก)
// เปิดใช้ที่ chat.media ใน src/data/site.ts · ⚠ ห้ามเปิดบนเว็บจริงจนกว่า deliver() ด้านล่างจะส่งถึงผู้รับจริง
import { icon, type IconName } from '@/lib/icons';
import { tx } from '@/i18n/client';

export type Media = { kind: 'image' | 'audio' | 'file'; name: string; blob: Blob; url: string };
const MAX_FILES = 3, MAX_MB = 10, MAX_SEC = 120;
const ACCEPT = 'image/*,application/pdf';

/** ส่งของถึงร้าน: ยังไม่มีปลายทาง (รอเลือกว่าทีมงานหรือ AI เป็นผู้รับ)
 *  ตอนทำจริง: ตรวจชนิด/ขนาดซ้ำฝั่ง server เก็บในที่ส่วนตัว กำหนดวันลบ แล้วแก้ /privacy/ และ NOTE ใน chat-panel.ts */
export async function deliver(_items: Media[], _text: string): Promise<void> {
  throw new Error('chat media: no destination yet');
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const ico = (n: IconName, size = 22) => { const s = el('span', 'cp-i'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = icon(n, size, 2); return s; };
const button = (n: IconName, text: string, cls = '') => { const b = el('button', cls); b.type = 'button'; b.append(ico(n), el('span', '', text)); return b; };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** ตัวอย่างของ 1 ชิ้น: รูปย่อ / เครื่องเล่นเสียง / ชื่อไฟล์ */
export function preview(m: Media): HTMLElement {
  if (m.kind === 'image') { const i = el('img', 'cp-pic'); i.src = m.url; i.alt = tx('รูปที่แนบ', 'Attached photo'); return i; }
  if (m.kind === 'audio') { const a = el('audio', 'cp-audio'); a.src = m.url; a.controls = true; a.preload = 'metadata'; a.setAttribute('aria-label', tx('เสียงที่อัดไว้', 'Your recording')); return a; }
  const f = el('span', 'cp-file'); f.append(ico('file-text'), el('span', '', m.name)); return f;
}

/** change = ของที่รอส่งหรือสถานะอัดเสียงเปลี่ยน */
export function createMedia(change: () => void) {
  let items: Media[] = [];
  const tools = el('div', 'cp-tools'), tray = el('ul', 'cp-tray'), rec = el('div', 'cp-rec'), note = el('p', 'cp-err');
  note.setAttribute('role', 'alert'); note.hidden = tray.hidden = rec.hidden = true;
  const warn = (t = '') => { note.textContent = t; note.hidden = !t; };

  const draw = () => {
    tray.hidden = !items.length;
    tray.replaceChildren(...items.map((m) => {
      const li = el('li'), x = button('x', tx('ลบ', 'Remove'), 'cp-del');
      x.addEventListener('click', () => { URL.revokeObjectURL(m.url); items = items.filter((i) => i !== m); draw(); });
      li.append(preview(m), x);
      return li;
    }));
    change();
  };
  const put = (blob: Blob, name: string) => {
    if (items.length >= MAX_FILES) return warn(tx(`ส่งได้ครั้งละ ${MAX_FILES} ชิ้นค่ะ`, `You can send ${MAX_FILES} items at a time.`));
    if (blob.size > MAX_MB * 1048576) return warn(tx(`ไฟล์ใหญ่เกิน ${MAX_MB} MB ค่ะ`, `This file is over ${MAX_MB} MB.`));
    const kind = blob.type.startsWith('image/') ? 'image' : blob.type.startsWith('audio/') ? 'audio' : blob.type === 'application/pdf' ? 'file' : null;
    if (!kind) return warn(tx('ส่งได้เฉพาะรูปและไฟล์ PDF ค่ะ', 'Only photos and PDF files can be sent.'));
    items.push({ kind, name, blob, url: URL.createObjectURL(blob) });
    draw();
  };

  const picker = (n: IconName, text: string, camera: boolean) => {
    const inp = el('input'); inp.type = 'file'; inp.hidden = true; inp.accept = camera ? 'image/*' : ACCEPT;
    if (camera) inp.setAttribute('capture', 'environment'); else inp.multiple = true;
    const b = button(n, text);
    b.addEventListener('click', () => { warn(); inp.click(); });
    inp.addEventListener('change', () => { [...(inp.files ?? [])].forEach((f) => put(f, f.name)); inp.value = ''; });
    tools.append(b, inp);
  };
  // คอมไม่มีกล้องหลังให้ถ่าย: ใช้ปุ่มแนบไฟล์แทน
  if (matchMedia('(pointer: coarse)').matches) picker('camera', tx('ถ่ายรูป', 'Photo'), true);

  // ---------- อัดเสียง ----------
  let mr: MediaRecorder | null = null, timer = 0, keep = false, asking = 0;
  const time = el('span', 'cp-time', '0:00');
  const cancel = button('x', tx('ยกเลิก', 'Cancel')), done = button('check', tx('อัดเสร็จ', 'Done'), 'cp-done');
  const label = el('span', 'cp-live'); label.append(el('i'), tx('กำลังอัด ', 'Recording '), time);
  rec.append(label, cancel, done);
  const finish = (ok: boolean) => { asking++; keep = ok; if (mr?.state === 'recording') mr.stop(); };
  cancel.addEventListener('click', () => finish(false));
  done.addEventListener('click', () => finish(true));
  const start = async () => {
    warn();
    const mine = ++asking;
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { warn(tx('ใช้ไมโครโฟนไม่ได้ค่ะ อนุญาตไมโครโฟนในการตั้งค่าของเบราว์เซอร์ แล้วลองใหม่', 'The microphone is not available. Allow it in your browser settings and try again.')); return; }
    const off = () => stream.getTracks().forEach((t) => t.stop());
    if (mine !== asking) return off(); // ปิดแชตไปก่อนกดอนุญาต
    const type = ['audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const parts: Blob[] = [], r = mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => {
      clearInterval(timer); off(); mr = null; rec.hidden = true;
      if (keep && parts.length) put(new Blob(parts, { type: (r.mimeType || 'audio/mp4').split(';')[0] }), tx('เสียง', 'Recording'));
      change();
    };
    keep = false; let sec = 0; time.textContent = '0:00'; rec.hidden = false;
    r.start(); change(); done.focus({ preventScroll: true });
    timer = window.setInterval(() => { time.textContent = clock(++sec); if (sec >= MAX_SEC) finish(true); }, 1000);
  };
  // เบราว์เซอร์ในบางแอปอัดเสียงไม่ได้: ไม่แสดงปุ่มที่กดแล้วไม่ทำงาน
  if ('MediaRecorder' in window && navigator.mediaDevices) {
    const b = button('mic', tx('อัดเสียง', 'Record'));
    b.addEventListener('click', () => { if (!mr) void start(); });
    tools.append(b);
  }
  picker('paperclip', tx('แนบไฟล์', 'Attach'), false);

  return {
    tools, tray, rec, note,
    count: () => items.length,
    recording: () => !!mr,
    /** หยิบของที่รอส่งออกไป (ผู้รับดูแล URL ต่อ) */
    take: () => { const out = items; items = []; warn(); draw(); return out; },
    /** ปิดแชต: หยุดไมโครโฟน ไม่เก็บเสียงที่อัดค้าง */
    stop: () => finish(false),
  };
}
