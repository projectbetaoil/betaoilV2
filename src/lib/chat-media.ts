// รูป เสียง และไฟล์ในหน้าแชต แบบแอปแชต: ปุ่ม + กางเมนู ปุ่มไมค์อัดเสียงแล้วส่ง (chat-panel.ts เป็นตัวเรียก)
// เปิดใช้ที่ chat.media ใน src/data/site.ts · ⚠ ห้ามเปิดบนเว็บจริงจนกว่า deliver() ด้านล่างจะส่งถึงผู้รับจริง
import { icon, type IconName } from '@/lib/icons';
import { tx } from '@/i18n/client';

export type Media = { kind: 'image' | 'audio' | 'file'; name: string; blob: Blob; url: string; sec?: number; peaks?: number[] };
const MAX_FILES = 3, MAX_MB = 10, MAX_SEC = 120, BARS = 24;

/** ส่งของถึงร้าน: ยังไม่มีปลายทาง (รอต่อบอทและหน้าแอดมิน)
 *  ตอนทำจริง: ตรวจชนิด/ขนาดซ้ำฝั่ง server เก็บในที่ส่วนตัว กำหนดวันลบ แล้วแก้ /privacy/ และ NOTE ใน chat-panel.ts */
export async function deliver(_items: Media[], _text: string): Promise<void> {
  throw new Error('chat media: no destination yet');
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const ico = (n: IconName, size = 24) => { const s = el('span', 'cp-i'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = icon(n, size, 2); return s; };
/** ปุ่มไอคอน (คำบอกอยู่ใน aria-label) หรือปุ่มมีคำกำกับ (row) */
const button = (n: IconName, text: string, cls = 'cp-ib', row = false) => { const b = el('button', cls); b.type = 'button'; b.append(ico(n)); if (row) b.append(text); else b.setAttribute('aria-label', text); return b; };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** ข้อความเสียง: ปุ่มเล่น แท่งความดัง และเวลา */
function voice(m: Media) {
  const box = el('div', 'cp-voice'), b = button('play', tx('ฟังเสียง', 'Play recording'), 'cp-play'), wave = el('span', 'cp-wave'), time = el('span', 'cp-time', clock(m.sec ?? 0));
  const src = m.peaks?.length ? m.peaks : [0.3];
  const bars = Array.from({ length: BARS }, (_, i) => { const x = el('i'); x.style.height = `${Math.round(16 + 84 * src[Math.floor((i * src.length) / BARS)])}%`; return x; });
  wave.setAttribute('aria-hidden', 'true'); wave.append(...bars);
  const a = new Audio(m.url), total = m.sec || 1;
  const face = () => { b.replaceChildren(ico(a.paused ? 'play' : 'pause')); b.setAttribute('aria-label', a.paused ? tx('ฟังเสียง', 'Play recording') : tx('หยุด', 'Pause')); };
  const mark = (t: number) => { bars.forEach((x, i) => x.classList.toggle('on', i / BARS < t / total)); time.textContent = clock(t || total); };
  b.addEventListener('click', () => { if (a.paused) void a.play().catch(() => {}); else a.pause(); });
  a.addEventListener('play', face); a.addEventListener('pause', face);
  a.addEventListener('timeupdate', () => mark(a.currentTime)); a.addEventListener('ended', () => { face(); mark(0); });
  box.append(b, wave, time);
  return box;
}

/** ของ 1 ชิ้นในฟองข้อความหรือในแถวรอส่ง */
export function preview(m: Media): HTMLElement {
  if (m.kind === 'image') { const i = el('img', 'cp-pic'); i.src = m.url; i.alt = tx('รูปที่แนบ', 'Attached photo'); return i; }
  if (m.kind === 'audio') return voice(m);
  const f = el('span', 'cp-file'); f.append(ico('file-text'), el('span', '', m.name)); return f;
}

/** change = ของรอส่งหรือสถานะอัดเสียงเปลี่ยน · send = อัดเสียงแล้วกดส่ง */
export function createMedia({ change, send }: { change: () => void; send: (m: Media) => void }) {
  let items: Media[] = [];
  const tray = el('ul', 'cp-tray'), rec = el('div', 'cp-rec'), note = el('p', 'cp-err'), menu = el('div', 'cp-menu cp-menu-add');
  note.setAttribute('role', 'alert'); note.hidden = tray.hidden = rec.hidden = true;
  const plus = button('plus', tx('แนบรูปหรือไฟล์', 'Attach a photo or file')), mic = button('mic', tx('อัดเสียง', 'Record a voice message'));
  const warn = (t = '') => { note.textContent = t; note.hidden = !t; };

  const draw = () => {
    tray.hidden = !items.length;
    tray.replaceChildren(...items.map((m) => {
      const li = el('li'), x = button('x', tx(`เอา ${m.name} ออก`, `Remove ${m.name}`), 'cp-del');
      x.addEventListener('click', () => { URL.revokeObjectURL(m.url); items = items.filter((i) => i !== m); warn(); draw(); });
      li.append(preview(m), x);
      return li;
    }));
    change();
  };
  const add = (m: Media) => { items.push(m); draw(); };
  const put = (f: File) => {
    if (items.length >= MAX_FILES) return warn(tx(`ส่งได้ครั้งละ ${MAX_FILES} ชิ้น`, `You can send ${MAX_FILES} items at a time.`));
    if (f.size > MAX_MB * 1048576) return warn(tx(`ไฟล์ใหญ่เกิน ${MAX_MB} MB`, `This file is over ${MAX_MB} MB.`));
    const kind = f.type.startsWith('image/') ? 'image' : f.type === 'application/pdf' ? 'file' : null;
    if (!kind) return warn(tx('ส่งได้เฉพาะรูปและไฟล์ PDF', 'Only photos and PDF files can be sent.'));
    add({ kind, name: f.name, blob: f, url: URL.createObjectURL(f) });
  };

  const picker = (n: IconName, text: string, accept: string, camera = false) => {
    const inp = el('input'); inp.type = 'file'; inp.hidden = true; inp.accept = accept;
    if (camera) inp.setAttribute('capture', 'environment'); else inp.multiple = true;
    const b = button(n, text, '', true);
    b.addEventListener('click', () => { warn(); inp.click(); });
    inp.addEventListener('change', () => { [...(inp.files ?? [])].forEach(put); inp.value = ''; });
    menu.append(b, inp);
  };
  // คอมไม่มีกล้องหลังให้ถ่าย: เหลือเลือกรูปกับไฟล์
  if (matchMedia('(pointer: coarse)').matches) picker('camera', tx('ถ่ายรูป', 'Take a photo'), 'image/*', true);
  picker('image', tx('เลือกรูป', 'Choose a photo'), 'image/*');
  picker('file-text', tx('แนบไฟล์ PDF', 'Attach a PDF'), 'application/pdf');

  // ---------- อัดเสียง ----------
  // เบราว์เซอร์ในบางแอปอัดเสียงไม่ได้: ไม่แสดงปุ่มที่กดแล้วไม่ทำงาน
  const canRecord = 'MediaRecorder' in window && !!navigator.mediaDevices;
  let mr: MediaRecorder | null = null, end: 'drop' | 'keep' | 'send' = 'drop', asking = 0;
  const time = el('span', 'cp-time', '0:00'), live = el('span', 'cp-live');
  const drop = button('trash-2', tx('ลบเสียงที่อัด', 'Delete recording')), go = button('send-horizontal', tx('ส่งเสียง', 'Send recording'), 'cp-send');
  const pill = el('div', 'cp-recbar'); pill.append(el('b'), time, live);
  live.setAttribute('aria-hidden', 'true');
  rec.append(drop, pill, go);
  const finish = (how: typeof end) => { asking++; end = how; if (mr?.state === 'recording') mr.stop(); };
  drop.addEventListener('click', () => finish('drop'));
  go.addEventListener('click', () => finish('send'));

  const start = async () => {
    warn();
    const mine = ++asking;
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { warn(tx('ใช้ไมโครโฟนไม่ได้ เปิดสิทธิ์ไมโครโฟนให้เว็บนี้ในการตั้งค่าเบราว์เซอร์ แล้วลองใหม่', 'The microphone is not available. Allow it for this site in your browser settings and try again.')); return; }
    const off = () => stream.getTracks().forEach((t) => t.stop());
    if (mine !== asking) return off(); // ปิดแชตไปก่อนกดอนุญาต
    const type = ['audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const parts: Blob[] = [], peaks: number[] = [], r = mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);

    // ระดับเสียงจริงจากไมค์: ลูกค้าเห็นว่าไมค์ได้ยิน และใช้วาดแท่งในข้อความเสียง
    const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Uint8Array(an.fftSize);
    ctx.createMediaStreamSource(stream).connect(an); void ctx.resume();
    const bars = Array.from({ length: BARS }, () => el('i')); live.replaceChildren(...bars);
    const t0 = performance.now(), sec = () => (performance.now() - t0) / 1000;
    const timer = window.setInterval(() => {
      an.getByteTimeDomainData(buf);
      let max = 0; for (const v of buf) max = Math.max(max, Math.abs(v - 128));
      peaks.push(Math.min(1, max / 90));
      const last = peaks.slice(-BARS);
      bars.forEach((x, i) => { x.style.height = `${Math.round(12 + 88 * (last[i - BARS + last.length] ?? 0))}%`; });
      time.textContent = clock(sec());
      if (sec() >= MAX_SEC) finish('keep'); // ครบเวลา: เก็บไว้ให้ฟังก่อน ไม่ส่งเอง
    }, 100);

    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => {
      const long = sec();
      clearInterval(timer); off(); void ctx.close(); mr = null; rec.hidden = true; change();
      if (end === 'drop') return;
      if (long < 1 || !parts.length) return warn(tx('เสียงสั้นเกินไป ลองอัดใหม่', 'The recording is too short. Try again.'));
      const blob = new Blob(parts, { type: (r.mimeType || 'audio/mp4').split(';')[0] });
      const m: Media = { kind: 'audio', name: tx('เสียง', 'recording'), blob, url: URL.createObjectURL(blob), sec: long, peaks };
      if (end === 'send') send(m); else add(m);
    };
    end = 'drop'; time.textContent = '0:00'; rec.hidden = false;
    r.start(); change(); go.focus({ preventScroll: true });
  };
  mic.addEventListener('click', () => { if (!mr) void start(); });

  return {
    plus, menu, mic, tray, rec, note, canRecord,
    count: () => items.length,
    recording: () => !!mr,
    /** หยิบของที่รอส่งออกไป (ผู้รับดูแล URL ต่อ) */
    take: () => { const out = items; items = []; warn(); draw(); return out; },
    /** ปิดแชต: หยุดไมโครโฟน ไม่เก็บเสียงที่อัดค้าง */
    stop: () => finish('drop'),
  };
}
