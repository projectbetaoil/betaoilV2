// ปุ่มสั่งซื้อแบบรถส่งของ (DepotOrderButton.astro): เครื่องเล่นแอนิเมชัน
// ดัดแปลงจาก "Depot — Animated Order Button with a Delivery Van" (Code and Chill, ชิ้นฟรี) จาก React เป็น TypeScript ล้วน
// เหตุผล: เว็บนี้เป็น Astro ไม่มี React ถ้าเพิ่ม React ทั้งตัวเพื่อปุ่มเดียว หน้าชำระเงินจะโหลดหนักขึ้นราว 45 KB
//
// ลำดับภาพ: กดปุ่ม → ข้อความหายไป ในปุ่มกลายเป็นถนน กล่องพัสดุตกลงมา → รถตู้ขับเข้ามาเบรก (หัวทิ่มนิดๆ)
//   → ม้วนประตูข้างขึ้น กล่องกระโดดขึ้นรถ → ประตูปิด → (รอจนระบบบันทึกคำสั่งซื้อเสร็จ ไฟท้ายกะพริบระหว่างรอ)
//   → รถย่อตัวแล้วออกตัวไปทางขวา → ปุ่มเป็นเขียวเข้ม เครื่องหมายถูกสีทอง มีแสงทองกวาดผ่าน
// ถ้าบันทึกไม่สำเร็จ: ถนนจางหาย ปุ่มกลับเป็นแบบเดิมให้กดใหม่ได้
// ผู้ใช้ที่ตั้ง "ลดการเคลื่อนไหว" ในเครื่อง: ไม่มีรถ รอผลแล้วเฟดเป็นเครื่องหมายถูกเลย
//
// ตัวเลขทั้งหมดเป็นหน่วยของ viewBox (สูง 62 หน่วย) · ล้อหมุนตามระยะที่รถวิ่งจริง (7.639° ต่อหน่วย = 360 / 2π·7.5) ล้อจึงไม่ไถล

export type DepotPhase = 'idle' | 'running' | 'done';

const PARKED = 50; // ตำแหน่งจอด: ประตูข้างอยู่ตรงกล่องพอดี
const BAY_X = PARKED + 46; // กลางช่องประตูที่เปิด
const ROAD_X = 89; // จุดวางกล่องบนถนน (ระหว่างล้อหน้า-หลัง)
const ROAD_Y = 36.5;
const FLOOR_Y = 24.5; // พื้นในรถ
const PARCEL_START_Y = -12; // เริ่มเหนือขอบปุ่ม กล่องจึงตกลงมาในกรอบ
const WHEEL_DEG = 7.639;
const PITCH_OX = 77.5;
const PITCH_OY = 34.5;
const SHUTTER_TOP = 8;
const BAY_H = 24;
const VIEW_H = 62;
const CENTER = 166; // กลางฉาก (ฉากออกแบบไว้กว้าง 332)
const VAN_W = 122;

type Ease = (t: number) => number;

/** cubic-bezier() แบบเดียวกับ CSS */
function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = sx(t) - x;
      if (Math.abs(e) < 1e-5) return sy(t);
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 24; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-5) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}

const LINEAR: Ease = (t) => t;
const EASE_OUT = bezier(0, 0, 0.58, 1);
const BRAKE = bezier(0.24, 0.62, 0.3, 1); // เบรกแบบไม่เด้งถอยหลัง
const LAUNCH = bezier(0.5, 0, 0.74, 0.52);
const SETTLE = bezier(0.22, 1, 0.36, 1);
const DROP = bezier(0.42, 0, 0.72, 1);
const SHUTTER_UP = bezier(0.3, 0.85, 0.35, 1);
const SHUTTER_DOWN = bezier(0.45, 0, 0.4, 1);
const HOP_RISE = bezier(0.2, 0.72, 0.4, 1);
const HOP_FALL = bezier(0.5, 0, 0.85, 0.6);

/** ตัวเลขหนึ่งตัวที่เลื่อนค่าได้ตามเวลา */
class Channel {
  v: number; a: number; b: number; t = 1; d = 0; e: Ease = LINEAR;
  constructor(v: number) { this.v = this.a = this.b = v; }
  to(b: number, d: number, e: Ease) {
    this.a = this.v; this.b = b; this.d = d; this.e = e; this.t = d > 0 ? 0 : 1;
    if (this.t === 1) this.v = b;
  }
  set(v: number) { this.v = this.a = this.b = v; this.t = 1; }
  tick(dt: number) {
    if (this.t >= 1) return false;
    this.t = Math.min(1, this.t + dt / this.d);
    this.v = this.a + (this.b - this.a) * this.e(this.t);
    return true;
  }
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface DepotButton {
  readonly root: HTMLElement;
  readonly phase: DepotPhase;
  /** เล่นแอนิเมชันระหว่างรองาน (เช่น ส่งคำสั่งซื้อ) สำเร็จ = รถออกตัว ปุ่มขึ้นเครื่องหมายถูก · ล้มเหลว = ปุ่มกลับเป็นปกติ แล้วโยน error ต่อ */
  play<T>(work: Promise<T>): Promise<T>;
  /** กลับเป็นปุ่มปกติทันที */
  reset(): void;
}

const mounted = new WeakMap<HTMLElement, DepotButton>();

export function depotButton(root: HTMLElement): DepotButton {
  const have = mounted.get(root);
  if (have) return have;

  const $ = <E extends Element>(s: string) => root.querySelector<E>(s)!;
  const btn = $<HTMLButtonElement>('.dp-cta');
  const svg = $<SVGSVGElement>('.dp-scene svg');
  const vanEl = $<SVGGElement>('[data-dp-van]');
  const lift = $<SVGGElement>('[data-dp-lift]');
  const pitchEl = $<SVGGElement>('[data-dp-pitch]');
  const curtain = $<SVGRectElement>('[data-dp-curtain]');
  const rail = $<SVGRectElement>('[data-dp-rail]');
  const wheels = root.querySelectorAll<SVGGElement>('[data-dp-wheel]');
  const parcel = $<SVGGElement>('[data-dp-parcel]');
  const cut = $<SVGRectElement>('[data-dp-cut]');
  const status = $<HTMLElement>('[data-dp-status]');
  const { busyLabel = '', doneLabel = '', doneMessage = '' } = root.dataset;

  // ปุ่มกว้างแค่ไหนก็ได้: viewBox สูง 62 เสมอ ความกว้างตามสัดส่วนปุ่มจริง รถจึงไม่ถูกตัดหัว/ล้อ และเข้า-ออกพ้นขอบโค้งพอดี
  let offLeft = -130, offRight = 350;
  const fit = () => {
    const w = btn.clientWidth, h = btn.clientHeight;
    if (!w || !h) return;
    const W = Math.max(VAN_W + 40, (VIEW_H * w) / h);
    const x0 = CENTER - W / 2;
    svg.setAttribute('viewBox', `${x0.toFixed(2)} 0 ${W.toFixed(2)} ${VIEW_H}`);
    offLeft = Math.min(-130, x0 - VAN_W - 34); // รวมเส้นความเร็วท้ายรถ
    offRight = x0 + W + 12;
    if (state === 'idle') { vx.set(offLeft); draw(); }
  };

  const vx = new Channel(offLeft);
  const shutter = new Channel(1);
  const pitch = new Channel(0);
  const bob = new Channel(0);
  const px = new Channel(ROAD_X);
  const py = new Channel(PARCEL_START_Y);
  const all = [vx, shutter, pitch, bob, px, py];

  let state: DepotPhase = 'idle';
  let aboard = false;
  let raf = 0, last = 0;
  let timers: number[] = [];
  let run = 0; // รอบที่เล่นอยู่ (กันจังหวะของรอบเก่ามาทับรอบใหม่)

  const draw = () => {
    const x = vx.v;
    vanEl.setAttribute('transform', `translate(${x.toFixed(2)} 3.5)`);
    const spin = `rotate(${(x * WHEEL_DEG).toFixed(2)})`;
    wheels.forEach((w) => w.setAttribute('transform', spin));
    lift.setAttribute('transform', `translate(0 ${bob.v.toFixed(3)})`);
    pitchEl.setAttribute('transform', `rotate(${pitch.v.toFixed(3)} ${PITCH_OX} ${PITCH_OY})`);
    const s = shutter.v;
    curtain.setAttribute('transform', `translate(0 ${SHUTTER_TOP}) scale(1 ${s.toFixed(4)}) translate(0 ${-SHUTTER_TOP})`);
    rail.setAttribute('transform', `translate(0 ${((s - 1) * BAY_H).toFixed(3)})`);
    parcel.setAttribute('transform', `translate(${(px.v - x).toFixed(2)} ${py.v.toFixed(2)})`);
    // กล่องที่อยู่ในรถถูกบังตามระยะที่ประตูม้วนลงมา ประตูปิดสุด = หายพอดี
    const hidden = aboard ? Math.max(0, s * BAY_H - 9) : -40;
    cut.setAttribute('y', (-7.5 + hidden).toFixed(3));
  };

  const loop = (t: number) => {
    const dt = last ? Math.min(64, t - last) : 16.7;
    last = t;
    let moving = false;
    for (const c of all) moving = c.tick(dt) || moving;
    draw();
    if (moving) raf = requestAnimationFrame(loop);
    else { raf = 0; last = 0; }
  };
  const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };

  const van = (add: string[], remove: string[] = []) => {
    vanEl.classList.remove(...remove);
    vanEl.classList.add(...add);
  };
  const setPhase = (p: DepotPhase) => {
    state = p;
    root.dataset.phase = p;
    const busy = p === 'running';
    btn.toggleAttribute('aria-busy', busy);
    // ไม่ใช้ disabled: ปุ่มยังคงโฟกัสอยู่ระหว่างรถวิ่ง
    if (busy) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
    if (busy) btn.setAttribute('aria-label', busyLabel);
    else if (p === 'done') btn.setAttribute('aria-label', doneLabel);
    else btn.removeAttribute('aria-label');
  };
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const at = (id: number, ms: number, fn: () => void) => {
    timers.push(window.setTimeout(() => { if (id === run) { fn(); kick(); } }, ms));
  };

  const home = () => {
    van([], ['is-driving', 'is-braking', 'is-launching', 'is-waiting']);
    aboard = false;
    vx.set(offLeft); shutter.set(1); pitch.set(0); bob.set(0);
    px.set(ROAD_X); py.set(PARCEL_START_Y);
    draw();
  };

  const reset = () => {
    run++; clear(); cancelAnimationFrame(raf); raf = 0;
    home(); setPhase('idle'); status.textContent = '';
  };

  // ช่วงแรก: รถมารับกล่องแล้วปิดประตู (เวลานับจากตอนกด) เสร็จราว 2.7 วินาที แล้วจอดรอผล
  const LOADED_AT = 2720;
  const loadUp = (id: number) => {
    at(id, 80, () => py.to(ROAD_Y, 300, DROP));
    at(id, 260, () => { van(['is-driving']); vx.to(PARKED, 880, BRAKE); });
    at(id, 940, () => van(['is-braking']));
    at(id, 1140, () => pitch.to(1.8, 150, EASE_OUT));
    at(id, 1300, () => { van([], ['is-driving', 'is-braking']); pitch.to(0, 360, SETTLE); });
    at(id, 1380, () => shutter.to(0, 300, SHUTTER_UP));
    at(id, 1810, () => { px.to(93, 210, LINEAR); py.to(17.5, 210, HOP_RISE); });
    at(id, 2020, () => { px.to(BAY_X, 160, LINEAR); py.to(FLOOR_Y, 160, HOP_FALL); });
    at(id, 2180, () => { aboard = true; bob.to(1.5, 90, EASE_OUT); });
    at(id, 2270, () => bob.to(0, 320, SETTLE));
    at(id, 2420, () => shutter.to(1, 280, SHUTTER_DOWN));
  };
  // ช่วงท้าย: ย่อตัว ออกตัว ปุ่มปิดเป็นเครื่องหมายถูก (เวลานับจากตอนได้ผล) ราว 0.95 วินาที
  const driveOff = (id: number) => {
    van([], ['is-waiting']);
    at(id, 0, () => pitch.to(-2, 160, EASE_OUT));
    at(id, 160, () => { van(['is-driving', 'is-launching']); vx.to(offRight, 760, LAUNCH); pitch.to(0.5, 340, SETTLE); });
    at(id, 500, () => pitch.to(0, 300, EASE_OUT));
  };
  const DRIVE_OFF_MS = 940;
  const TICK_MS = 650; // ให้เห็นเครื่องหมายถูกก่อนเปลี่ยนหน้า

  const finish = () => {
    van([], ['is-driving', 'is-launching']);
    setPhase('done');
    status.textContent = doneMessage;
  };

  const play = async <T,>(work: Promise<T>): Promise<T> => {
    reset();
    const id = run;
    setPhase('running');
    status.textContent = busyLabel;
    fit();
    const still = reduced();
    if (!still) { home(); loadUp(id); }
    const loaded = still ? Promise.resolve() : wait(LOADED_AT);
    // รอผลนานกว่าที่รถขนของเสร็จ: ไฟท้ายกะพริบ บอกว่ายังทำงานอยู่ ไม่ได้ค้าง
    if (!still) loaded.then(() => { if (id === run && state === 'running') van(['is-waiting']); });
    let out: T;
    try {
      [out] = await Promise.all([work, loaded]);
    } catch (e) {
      if (id === run) reset();
      throw e;
    }
    if (id !== run) return out;
    if (!still) {
      driveOff(id);
      await wait(DRIVE_OFF_MS);
      if (id !== run) return out;
    }
    finish();
    await wait(TICK_MS);
    return out;
  };

  const ro = new ResizeObserver(fit);
  ro.observe(btn);
  // เปิด "ลดการเคลื่อนไหว" ระหว่างรถวิ่ง: ซ่อนฉากทันที (ผลลัพธ์ยังมาตามปกติ)
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
    if (e.matches && state === 'running') { clear(); cancelAnimationFrame(raf); raf = 0; }
  });

  home();
  const api: DepotButton = { root, get phase() { return state; }, play, reset };
  mounted.set(root, api);
  return api;
}

/** หาปุ่มทั้งหมดในหน้า (หรือในกล่องที่ส่งมา) */
export const depotButtons = (scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLElement>('[data-depot]')].map(depotButton);
