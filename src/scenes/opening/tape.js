/* เล่นไฟล์วิดีโอของฉากเปิดด้วยการถอดภาพเองทีละเฟรม (WebCodecs) แล้ววาดลง canvas
   ใช้เมื่อเบราว์เซอร์ไม่ให้ <video> เล่นเอง ที่เจอบ่อยสุดคือ iPhone โหมดประหยัดแบต (ไอคอนแบตสีเหลือง)
   คืน canvas ที่มีคำสั่งชุดเดียวกับ <video> เท่าที่ scene.js ใช้: play pause currentTime paused ended seeking readyState playbackRate load
   ไฟล์ต้องเป็น mp4 H.264 ที่มีส่วนหัว (moov) อยู่หน้าไฟล์ ไม่มีเสียง (อัดด้วย -movflags +faststart) */
const AHEAD = 8;                                                                  // เฟรมที่ถอดรอไว้ล่วงหน้า มากกว่านี้มือถือกินแรมการ์ดจอเปล่าๆ

// อ่านส่วนหัว mp4: คืนรายการเฟรมตามลำดับในไฟล์ { at, size, ts, key } กับค่าที่ตัวถอดภาพต้องใช้ · ข้อมูลยังมาไม่ครบคืน null
function head(buf) {
  const d = new DataView(buf.buffer, buf.byteOffset, buf.length), name = o => String.fromCharCode(...buf.subarray(o + 4, o + 8));
  const box = (from, to, want) => { for (let o = from; o + 8 <= to; o += d.getUint32(o) || to) if (name(o) === want) return [o + 8, o + d.getUint32(o)]; return null; };
  const moov = box(0, buf.length, 'moov'); if (!moov || moov[1] > buf.length) return null;
  const inside = (b, ...path) => path.reduce((x, n) => x && box(x[0], x[1], n), b);
  const mdia = inside(moov, 'trak', 'mdia'), stbl = inside(mdia, 'minf', 'stbl'), mdhd = box(...mdia, 'mdhd'), rate = d.getUint32(mdhd[0] + (buf[mdhd[0]] ? 20 : 12));
  const stsd = box(...stbl, 'stsd'), entry = stsd[0] + 8, avcC = box(entry + 86, entry + d.getUint32(entry), 'avcC');
  const table = n => { const b = box(...stbl, n); return b && b[0]; }, u = o => d.getUint32(o);
  const stsz = table('stsz'), stts = table('stts'), ctts = table('ctts'), stss = table('stss'), stsc = table('stsc'), stco = table('stco');
  const n = u(stsz + 8), list = Array.from({ length: n }, (_, i) => ({ at: 0, size: u(stsz + 4) || u(stsz + 12 + i * 4), ts: 0, key: !stss }));
  for (let k = 0, i = 0, t = 0; k < u(stts + 4); k++) for (let c = u(stts + 8 + k * 8); c--; t += u(stts + 12 + k * 8)) list[i++].ts = t;
  if (ctts) for (let k = 0, i = 0; k < u(ctts + 4); k++) for (let c = u(ctts + 8 + k * 8); c--;) list[i++].ts += d.getInt32(ctts + 12 + k * 8);
  if (stss) for (let k = 0; k < u(stss + 4); k++) list[u(stss + 8 + k * 4) - 1].key = true;
  for (let c = 0, i = 0, r = 0; c < u(stco + 4); c++) {
    if (r + 1 < u(stsc + 4) && c + 1 >= u(stsc + 8 + (r + 1) * 12)) r++;
    for (let k = u(stsc + 12 + r * 12), o = u(stco + 8 + c * 4); k-- && i < n; i++) { list[i].at = o; o += list[i].size; }
  }
  const zero = Math.min(...list.map(s => s.ts)); for (const s of list) s.ts = (s.ts - zero) / rate;       // เวลาแสดงผลเป็นวินาที เริ่มที่ 0
  const conf = buf.slice(...avcC);
  return { list, config: { codec: 'avc1.' + [1, 2, 3].map(i => conf[i].toString(16).padStart(2, '0')).join(''), description: conf, codedWidth: d.getUint16(entry + 32), codedHeight: d.getUint16(entry + 34) } };
}

export const canTape = () => typeof VideoDecoder === 'function' && typeof EncodedVideoChunk === 'function';

export function createTape(url) {
  const el = /** @type {HTMLCanvasElement & Pick<HTMLVideoElement, 'play' | 'pause' | 'load' | 'playbackRate'>} */ (document.createElement('canvas')), pen = el.getContext('2d', { alpha: false }), stop = new AbortController();
  el.dataset.tape = '';
  let film = null, buf = new Uint8Array(0), got = 0, end = 0, dec = null, next = 0, flushed = false, queue = [], time = 0, aim = 0, seeking = true, paused = true, drawn = -1, raf = 0, last = 0, pace = 16, dry = 0, half = false, tries = 0, dead = false;
  const have = i => { const s = film.list[i]; return got >= s.at + s.size; };
  const fail = () => { if (dead) return; close(); el.dispatchEvent(new Event('error')); };
  const empty = () => { for (const f of queue) f.close(); queue = []; };
  function close() { dead = true; stop.abort(); cancelAnimationFrame(raf); empty(); try { dec?.close(); } catch { /* ปิดไปแล้ว */ } }

  function open() {                                                                // ตัวถอดภาพชุดใหม่ เริ่มจากเฟรมหลักก่อนเวลาที่ต้องการ
    try { dec?.close(); } catch { /* ปิดไปแล้ว */ }
    empty(); flushed = false; seeking = true;
    next = Math.max(0, film.list.findLastIndex(s => s.key && s.ts <= aim + 1e-3));
    const mine = dec = new VideoDecoder({
      output: f => { if (dead || mine !== dec) return f.close(); if (f.timestamp / 1e6 < aim - .009) { f.close(); return feed(); } queue.push(f); if (seeking) { paint(queue.shift()); seeking = false; } feed(); },
      error: () => { if (mine === dec && !dead) { if (++tries > 3) fail(); else { aim = time; if (!document.hidden) open(); else dec = null; } } },      // สลับแอปแล้วระบบยึดตัวถอดภาพคืน: เปิดใหม่ที่เวลาเดิม
    });
    try { dec.configure(film.config); } catch { return fail(); }
    feed();
  }
  // เฟรมที่ไม่มีเฟรมอื่นอ้างถึง ข้ามได้โดยภาพไม่เสีย (อัดไว้เฟรมเว้นเฟรม) · ใช้ตอนจอวาดแค่ 30 ครั้งต่อวินาที (โหมดประหยัดแบต) หรือเครื่องถอดไม่ทัน
  const spare = s => { for (let o = s.at, z = o + s.size; o < z;) { const n = (buf[o] << 24 | buf[o + 1] << 16 | buf[o + 2] << 8 | buf[o + 3]) >>> 0, h = buf[o + 4]; if ((h & 31) === 1) return !(h & 96); if ((h & 31) === 5) return false; o += n + 4; } return false; };
  function feed() {
    if (!film || !dec || dec.state !== 'configured') return;
    while (next < film.list.length && have(next) && queue.length + dec.decodeQueueSize < AHEAD) {
      const s = film.list[next++]; if (half && !seeking && spare(s)) continue; dec.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(s.ts * 1e6), data: buf.subarray(s.at, s.at + s.size) }));
    }
    if (next >= film.list.length && !flushed) { flushed = true; dec.flush().catch(() => {}); }
  }
  function paint(f) { if (el.width !== f.displayWidth) { el.width = f.displayWidth; el.height = f.displayHeight; } pen.drawImage(f, 0, 0); drawn = f.timestamp / 1e6; f.close(); }
  function tick(now) {
    if (paused || dead) return; raf = requestAnimationFrame(tick);
    if (!dec && film) open();
    const dt = Math.min(.1, (now - last) / 1000); last = now; if (seeking) return; pace += (Math.min(60, dt * 1000) - pace) * .12; dry = queue.length || next >= film.list.length || !have(next) ? Math.max(0, dry - .1) : dry + 1; half = half ? pace > 20 || dry > 0 : pace > 26 || dry > 8;
    // เวลาเดินไม่เกินเฟรมที่ถอดเสร็จแล้ว: เครื่องหรือเน็ตตามไม่ทันจะช้าลงนิดเดียว ไม่กระโดดข้าม
    const edge = queue.length ? queue.at(-1).timestamp / 1e6 : drawn; time = Math.min(Math.max(time, drawn) + dt * el.playbackRate, Math.max(edge, drawn), end);
    let f = null; while (queue.length && queue[0].timestamp / 1e6 <= time + .002) { f?.close(); f = queue.shift(); }
    if (f) { paint(f); tries = 0; } feed();
  }

  Object.defineProperties(el, {
    currentTime: { get: () => time, set: v => { time = aim = Math.max(0, Math.min(v, end || v)); if (film && (seeking || Math.abs(drawn - aim) > .009)) open(); } },
    duration: { get: () => end + 1 / 60 }, paused: { get: () => paused }, seeking: { get: () => seeking }, ended: { get: () => end > 0 && time >= end - .005 },
    readyState: { get: () => { if (seeking) return 1; const i = film.list.findIndex(s => s.ts > time + 2.5); return have(i < 0 ? film.list.length - 1 : i) ? 4 : 3; } },
  });
  el.playbackRate = 1;
  el.play = async () => { if (paused) { paused = false; last = performance.now(); raf = requestAnimationFrame(tick); } };
  el.pause = () => { paused = true; cancelAnimationFrame(raf); };
  el.load = close;

  (async () => {
    const r = await fetch(url, { signal: stop.signal }); if (!r.ok) throw r.status;
    const size = +r.headers.get('content-length') || 0, read = r.body.getReader(); buf = new Uint8Array(size || 1 << 21);
    for (;;) {
      const { done, value } = await read.read(); if (done) break;
      if (got + value.length > buf.length) { const b = new Uint8Array((got + value.length) * 2); b.set(buf); buf = b; }
      buf.set(value, got); got += value.length;
      if (!film && (film = head(buf.subarray(0, got)))) {
        end = Math.max(...film.list.map(s => s.ts)); if (!(await VideoDecoder.isConfigSupported(film.config)).supported) throw 'ถอดไฟล์นี้ไม่ได้';
        if (dead) return; aim = Math.min(aim, end); open();
      } else if (film) feed();
    }
    if (!film) throw 'อ่านไฟล์ไม่ได้';
  })().catch(fail);
  return el;
}
