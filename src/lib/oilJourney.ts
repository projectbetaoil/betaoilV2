// ตัวเล่นฉาก "วิธีทาน → น้ำมัน → หลอดเลือด" (ใช้ใน OilJourney.astro)
// ทุกเฟรมวาดไว้ล่วงหน้าด้วย scripts/journey/bake.mjs ที่นี่แค่เลือกเฟรมตามตำแหน่งเลื่อนแล้ววาดลงจอ
//   (เดิมคำนวณทุกพิกเซลด้วย JS ขณะเลื่อน เฟรมละ 50-190 ms บนคอม จึงกระตุก)
// ช่วงแรกเป็นภาพพี่บินเต็มจอ: ตัวพี่บิน เม็ด และกล่อง ย่อขยายเท่ากันทั้งภาพเสมอ
//   จอกว้างหรือสูงกว่าภาพ ยืดเฉพาะพื้นหลังห้องว่างๆ (ขวามือ ผนังด้านบน โต๊ะด้านล่าง) ห้ามยืดหรือแต่งตัวคน
import { headerH } from '@/lib/motion';
import { isHigh } from '@/lib/quality';

const { min, max, sin, PI, round, floor } = Math;
const cl = (v: number) => max(0, min(1, v));
const S = (a: number, b: number, v: number) => { const u = cl((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const CREAM = '#fff9ed';

// ⚠ ต้องตรงกับ SETS ใน scripts/journey/bake.mjs
const HANDS = 21, FILM = 92, BLOOD = 104;
const FILM_W = 880, FILM_H = 720; // ภาพช่วงน้ำมัน: ส่วนซ้ายของเฟรม 1280×720 ที่เหลือเป็นพื้นครีม
/** เวลาในฉากน้ำมัน (o) → ลำดับเฟรม นับ film ต่อด้วย blood */
const frameAt = (o: number) => o < 11.1 ? ((max(5.5, o) - 5.5) / 5.6) * (FILM - 1) : FILM + ((min(o, 20) - 11.1) / 8.9) * (BLOOD - 1);
// ฉาก "ไหลผ่านลำคอ" ถูกตัดออก (เจ้าของงานสั่ง 29 ธ.ค. 2569) เวลาของฉากน้ำมันจึงข้ามไปข้างหน้าเท่านี้: ภาพพี่บินจางแล้วเจอเม็ดในฉากน้ำมันเลย
const CUT = 3;

// ระยะเลื่อน (หน่วย svh) → จังหวะในฉาก (track) · อยากให้ช่วงไหนสั้นหรือยาว แก้ตัวเลขแรกของแต่ละคู่
//   0-160 พี่บินและ "พิสูจน์ผลลัพธ์" (คงความยาวไว้ จะได้อ่านทัน) · 160-325 น้ำมัน · 325-510 หลอดเลือด
const KEYS: [number, number][] = [[0, 0], [160, 4.08], [325, 11.2], [510, 18.6]];
export const LENGTH = KEYS[KEYS.length - 1]![0];
const slopes = (() => { // เส้นโค้งไม่ย้อนกลับ (Fritsch-Carlson) ความเร็วจึงเปลี่ยนนุ่มๆ ตรงรอยต่อ
  const d = KEYS.slice(1).map(([x, y], i) => (y - KEYS[i]![1]) / (x - KEYS[i]![0]));
  return KEYS.map((_, i) => i === 0 ? d[0]! : i === d.length ? d[i - 1]! : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!));
})();
function trackAt(p: number) {
  const x = cl(p) * LENGTH;
  let i = 0;
  while (i < KEYS.length - 2 && x > KEYS[i + 1]![0]) i++;
  const [x0, y0] = KEYS[i]!, [x1, y1] = KEYS[i + 1]!, h = x1 - x0, u = (x - x0) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * h * slopes[i]! + (3 * u2 - 2 * u3) * y1 + (u3 - u2) * h * slopes[i + 1]!;
}
function progressFor(track: number) {
  let a = 0, b = 1;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (trackAt(m) < track) a = m; else b = m; }
  return b;
}

// จังหวะมือยกเม็ดเข้าปาก (คงของเดิม)
const lifts = (() => {
  const out: number[] = [];
  let x = 0, v = 0;
  for (let n = 0; n <= 480; n++) {
    const t = n / 120, to = .7 * S(.04, 1.52, t) + .3 * S(.79, 1.91, t) - .12 * S(2.24, 3.3, t);
    v += (94 * (to - x) - 16.4 * v) / 120; x += v / 120; out.push(cl(x));
  }
  return out;
})();

// แต่ละชุดแบ่งเป็น 2 ไฟล์: -key (ทุกเฟรมที่ 6 กับเฟรมสุดท้าย มาก่อน เห็นครบทั้งเรื่องทันที) และ -rest (ที่เหลือ มาเติมให้ลื่น)
// ⚠ ต้องตรงกับ isKey ใน scripts/journey/pack.mjs
const isKey = (i: number, n: number) => i % 6 === 0 || i === n - 1;
const order = (n: number, key: boolean) => Array.from({ length: n }, (_, i) => i).filter((i) => isKey(i, n) === key);
const load = (name: string, n: number, key: boolean, onFrame: (i: number, b: Blob) => void) => {
  const at = order(n, key);
  return stream(`/animations/journey/${name}-${key ? 'key' : 'rest'}.bin`, (i, b) => onFrame(at[i]!, b));
};

/** ไฟล์ .bin = [จำนวนเฟรม][ขนาดแต่ละเฟรม][ภาพ avif เรียงกัน] · เฟรมที่โหลดถึงก่อนใช้ได้เลย */
async function stream(url: string, onFrame: (i: number, b: Blob) => void) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url} ${res.status}`);
  const rd = res.body.getReader();
  let buf = new Uint8Array(0), sizes: Uint32Array | null = null, i = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    const next = new Uint8Array(buf.length + value.length);
    next.set(buf); next.set(value, buf.length); buf = next;
    if (!sizes) {
      if (buf.length < 4) continue;
      const n = new DataView(buf.buffer).getUint32(0, true);
      if (buf.length < 4 + 4 * n) continue;
      sizes = new Uint32Array(buf.slice(4, 4 + 4 * n).buffer);
      buf = buf.slice(4 + 4 * n);
    }
    let o = 0;
    while (i < sizes.length && buf.length - o >= sizes[i]!) { onFrame(i++, new Blob([buf.slice(o, o + sizes[i - 1]!)], { type: 'image/avif' })); o += sizes[i - 1]!; }
    if (o) buf = buf.slice(o);
  }
}

/** แตกไฟล์ภาพเฉพาะเฟรมใกล้ตำแหน่งปัจจุบัน แรมจึงไม่บวม */
class Frames {
  blobs: (Blob | undefined)[] = [];
  bits = new Map<number, ImageBitmap>();
  busy = new Set<number>();
  at = 0; dir = 1;
  constructor(private ready: () => void) {}
  add(i: number, b: Blob) { this.blobs[i] = b; this.pump(); }
  seek(f: number) {
    const i = round(f);
    if (i !== this.at) { this.dir = i > this.at ? 1 : -1; this.at = i; }
    for (const [k, b] of this.bits) if ((k - i) * this.dir > 14 || (k - i) * this.dir < -7) { b.close(); this.bits.delete(k); }
    this.pump();
  }
  private pump() {
    for (let n = 0; n <= 18 && this.busy.size < 4; n++) {
      // ไปข้างหน้า 12 เฟรม สลับกับข้างหลัง 6
      const k = this.at + this.dir * (n % 3 === 2 ? -(n + 1) / 3 : n - floor(n / 3)), b = this.blobs[k];
      if (!b || this.bits.has(k) || this.busy.has(k)) continue;
      this.busy.add(k);
      createImageBitmap(b).then((bmp) => {
        if (Math.abs(k - this.at) > 24) bmp.close(); else { this.bits.set(k, bmp); this.ready(); }
      }).catch(() => { this.blobs[k] = undefined; }).finally(() => { this.busy.delete(k); this.pump(); });
    }
  }
  /** เฟรมที่ขอ หรือเฟรมใกล้ที่สุดในช่วงเดียวกันที่พร้อมแล้ว */
  get(f: number, lo: number, hi: number) {
    let best: ImageBitmap | undefined, d = 1e9;
    for (const [k, b] of this.bits) if (k >= lo && k < hi && Math.abs(k - f) < d) { d = Math.abs(k - f); best = b; }
    return best;
  }
}

// ===== ภาพพี่บินเต็มจอ =====
const PW = 1464, PH = 1075, MOUTH = [360, 476] as const;
const FREE_X = 725, WALL = 172, TABLE = 1003; // ตัวพี่บิน มือ และกล่องอยู่ซ้ายของ 725 ระหว่าง 172-1003 ห้ามยืดในช่วงนี้
const HAND = [300, 430, 420, 490] as const;
interface Hero { s: number; x: number; y: number; r: number; mx: number; my: number }

function layoutHero(cv: HTMLCanvasElement, photo: ImageBitmap, W: number, H: number, tall: boolean, textBottom: number): Hero {
  let s: number, top: number, bottom: number; // top/bottom = ระยะบนจอของผนังด้านบนและโต๊ะด้านล่าง (ก่อน/หลังช่วงห้ามยืด)
  if (tall) {
    // แนวตั้ง: ข้อความอยู่บนผนังเหนือศีรษะ กล่องอยู่เหนือแถบปุ่ม
    const from = textBottom + 4;
    s = max((H - from - 84) / (TABLE - WALL), W / 960);
    top = from; bottom = max((PH - TABLE) * s, H - from - (TABLE - WALL) * s);
  } else {
    s = max(H / 890, W / (FREE_X + (PW - FREE_X) * 2.15));
    const start = max(0, min(150, PH - H / s));
    top = (WALL - start) * s; bottom = (PH - TABLE) * s;
  }
  const r = max(1, min(2, 1.35 / s)), w = round(W * r), h = round(H * r);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  // ขั้น 1: ยืดแนวตั้งเฉพาะผนังกับโต๊ะ
  const mid = document.createElement('canvas'), g = mid.getContext('2d')!;
  mid.width = PW; mid.height = h;
  const y1 = round(top * r), y2 = round((top + (TABLE - WALL) * s) * r), wallSrc = tall ? WALL : min(WALL, top / s);
  g.imageSmoothingQuality = 'high';
  g.drawImage(photo, 0, WALL - wallSrc, PW, wallSrc, 0, 0, PW, y1);
  g.drawImage(photo, 0, WALL, PW, TABLE - WALL, 0, y1, PW, y2 - y1);
  g.drawImage(photo, 0, TABLE, PW, PH - TABLE, 0, y2, PW, max(1, round(bottom * r)));
  // ขั้น 2: แนวนอน ช่วงตัวพี่บินเท่าเดิม ที่เหลือค่อยๆ ยืดให้ถึงขอบจอ (หนังสือบนโต๊ะยืดน้อยกว่าผนังกับโซฟา)
  const c = cv.getContext('2d')!, k = s * r, extra = max(0, W / s - PW);
  c.imageSmoothingQuality = 'high';
  c.drawImage(mid, 0, 0, FREE_X, h, 0, 0, FREE_X * k, h);
  const N = 74, step = (PW - FREE_X) / N, dens: number[] = [];
  for (let i = 0; i < N; i++) { const x = FREE_X + (i + .5) * step; dens.push(S(FREE_X, FREE_X + 70, x) * (1 - .62 * S(840, 890, x) * (1 - S(1260, 1310, x)))); }
  const sum = dens.reduce((a, b) => a + b, 0);
  let x = FREE_X;
  for (let i = 0; i < N; i++) {
    const to = x + step + (extra * dens[i]!) / sum, a = floor(x * k), b = Math.ceil(to * k);
    if (a < w) c.drawImage(mid, FREE_X + i * step, 0, step, h, a, 0, b - a, h);
    x = to;
  }
  return { s, x: 0, y: top - WALL * s, r, mx: MOUTH[0] * s, my: top + (MOUTH[1] - WALL) * s };
}

/** near: ผู้ใช้เลื่อนมาใกล้ฉากแล้ว (ก่อนหน้านั้นโหลดแค่ภาพพี่บินกับเฟรมหลัก) */
export function mountOilJourney(section: HTMLElement, close: Promise<unknown>) {
  const q = <T extends HTMLElement>(k: string) => section.querySelector<T>(k)!;
  const pin = q('.journey-pin'), view = q('[data-oil-view]'), stage = q<HTMLCanvasElement>('.oj-stage'), heroCv = q<HTMLCanvasElement>('.oj-hero');
  const ctx = stage.getContext('2d', { alpha: false })!, hctx = heroCv.getContext('2d')!;
  const first = q('.oj-first'), proof = q('.oj-proof'), third = q('.oj-third'), blood = q('.oj-blood'), hint = q('.oj-hint'), meter = q('.oj-meter');
  const buttons = [...section.querySelectorAll<HTMLButtonElement>('.oj-nav button')];
  const tallMq = matchMedia('(max-aspect-ratio: 1/1)'), shortMq = matchMedia('(max-aspect-ratio: 1/1) and (max-height: 700px)');
  const hands: ImageBitmap[] = [];
  let photo: ImageBitmap | undefined, hero: Hero | undefined, W = 1, H = 1, tall = false, dpr = 1, raf = 0, near = false, handShown = -1, bloodSet = '';
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
  const frames = new Frames(kick);

  // ลำดับการโหลด: ภาพพี่บิน → เฟรมหลักของน้ำมัน → เฟรมหลักของหลอดเลือด → (ใกล้ถึงแล้ว) มือยกเม็ด → เฟรมที่เหลือ
  let begin = () => {};
  const filmKey = new Promise<void>((r) => { begin = r; }).then(() => load('film', FILM, true, (i, b) => frames.add(i, b)));
  const filmRest = filmKey.then(() => close)
    .then(() => stream('/animations/journey/hand.bin', (i, b) => { void createImageBitmap(b).then((bmp) => { hands[i] = bmp; kick(); }).catch(() => {}); }))
    .then(() => load('film', FILM, false, (i, b) => frames.add(i, b)));
  filmRest.catch(console.error);

  const loadBlood = () => { // จอแนวตั้งกับแนวนอนใช้คนละชุด โหลดเฉพาะชุดที่ใช้
    const name = tall ? (isHigh() ? 'blood-tall' : 'blood-phone') : 'blood-wide';
    if (bloodSet === name) return;
    bloodSet = name;
    for (let i = FILM; i < FILM + BLOOD; i++) { frames.blobs[i] = undefined; frames.bits.get(i)?.close(); frames.bits.delete(i); }
    const add = (i: number, b: Blob) => { if (bloodSet === name) frames.add(FILM + i, b); };
    void filmKey.then(() => load(name, BLOOD, true, add)).then(() => filmRest).then(() => { if (bloodSet === name) return load(name, BLOOD, false, add); }).catch(console.error);
  };
  const measure = () => {
    W = view.clientWidth || 1; H = view.clientHeight || 1; tall = tallMq.matches;
    dpr = min(devicePixelRatio || 1, isHigh() ? 2 : 1.5, Math.sqrt(2.2e6 / (W * H)));
    stage.width = round(W * dpr); stage.height = round(H * dpr);
    if (photo) { hero = layoutHero(heroCv, photo, W, H, tall, first.offsetTop + first.offsetHeight); handShown = -1; }
    if (section.classList.contains('ready')) loadBlood();
    kick();
  };

  function drawFilm(t: number, img: ImageBitmap) {
    // ตำแหน่งและการซูมเข้าหาหยดน้ำมัน (สูตรเดียวกับ bridge() ใน source-v65.js)
    const boxTop = tall ? (shortMq.matches ? .25 : .22) * H : 0, boxH = tall ? (shortMq.matches ? .66 : .72) * H : H;
    const u = tall ? max(W / 1280, boxH / FILM_H) : min(W / 1280, H / FILM_H);
    const px = tall ? W / 2 : W / 2 - 234 * u, py = boxTop + boxH / 2;
    const f = S(9.66, 12.54, t), zoom = 1 + .28 * S(10.4, 12.55, t), fac = tall ? mix(1, min(1, W / (u * 700)), S(6.5, 9.1, t)) : 1;
    const x = mix(px, W / 2, f) + sin(f * PI) * W * .024, y = mix(py, H / 2, f) - sin(f * PI) * H * .035, k = u * zoom * fac;
    const L = x - 406 * k, T = y - 360 * k, w = FILM_W * k, h = FILM_H * k;
    ctx.drawImage(img, L, T, w, h);
    // ขอบภาพละลายเข้าพื้นครีม
    const fade = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, CREAM); g.addColorStop(1, '#fff9ed00'); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
    };
    fade(L, 0, L + 26 * k, 0, L - 1, T, 27 * k + 1, h);
    fade(L + w, 0, L + w - 60 * k, 0, L + w - 60 * k, T, 60 * k + 1, h);
    if (T > 1 || tall) fade(0, T, 0, T + h * .12, L, T - 1, w, h * .12 + 1);
    if (T + h < H - 1 || tall) fade(0, T + h, 0, T + h * .86, L, T + h * .86, w, h * .14 + 1);
  }

  function draw() {
    raf = 0;
    const p = cl((headerH() - section.getBoundingClientRect().top) / max(1, section.offsetHeight - pin.offsetHeight));
    const track = trackAt(p), t = track - 1.6 * S(1.43, 3.94, track), o = t + CUT; // t = ช่วงพี่บิน · o = ช่วงน้ำมันและหลอดเลือด
    // 1) พี่บินทานแคปซูล: กล้องค่อยๆ เข้าหาปาก แล้วจางเข้าฉากน้ำมัน
    const out = S(2.5, 2.78, t), into = S(2.74, 3.02, t); // จางหมดก่อนแล้วฉากน้ำมันค่อยขึ้น ไม่ซ้อนบนใบหน้า
    heroCv.style.opacity = String(1 - out);
    heroCv.style.visibility = out >= 1 ? 'hidden' : 'visible';
    if (hero && out < 1) {
      const lift = lifts[min(480, round(t * 120))]!, n = round(lift * (HANDS - 1));
      if (n !== handShown && hands[n]) {
        const k = hero.s * hero.r;
        hctx.drawImage(hands[n]!, HAND[0] * k, (hero.y + HAND[1] * hero.s) * hero.r, HAND[2] * k, HAND[3] * k);
        handShown = n;
      }
      const z = (v: number) => .97 + .22 * S(-.8, 3.8, v) + .61 * S(1.94, 3.9, v), e = cl((z(t) - z(0)) / (z(2.78) - z(0)));
      // ปลายทางของปาก = จุดที่เม็ดโผล่ในฉากน้ำมัน
      const u = min(W / 1280, H / FILM_H), tx = tall ? W / 2 : W / 2 - 234 * u, ty = H * (tall ? .5 : .47);
      const Z = 1 + (max(1.5, min(2, tx / hero.mx)) - 1) * e;
      const x = min(0, max(W - W * Z, mix(hero.mx, tx, e) - hero.mx * Z)), y = min(0, max(H - H * Z, mix(hero.my, ty, e) - hero.my * Z));
      heroCv.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${Z.toFixed(4)})`;
    }
    // 2) น้ำมัน → หลอดเลือด
    const f = frameAt(o);
    frames.seek(f);
    if (out > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H);
      const turn = S(11.1, 11.36, o), vein = o >= 11.1 ? frames.get(f, FILM, FILM + BLOOD) : undefined;
      if (turn < 1 || !vein) { const img = frames.get(f, 0, FILM); if (img) { ctx.globalAlpha = into; drawFilm(min(o, 11.36), img); ctx.globalAlpha = 1; } }
      if (vein) {
        const [bw, bh] = tall ? [390, 630] : [1650, 600], k = max(W / bw!, H / bh!);
        ctx.globalAlpha = turn;
        ctx.drawImage(vein, (W - bw! * k) / 2, (H - bh! * k) / 2, bw! * k, bh! * k);
      }
    }
    // 3) ข้อความ
    const show = (el: HTMLElement, a: number) => { el.style.opacity = a.toFixed(3); el.style.transform = `translateY(${((1 - a) * 10).toFixed(1)}px)`; el.style.visibility = a > 0 ? 'visible' : 'hidden'; };
    show(first, 1 - S(1.42, 1.96, track));
    show(proof, S(1.93, 2.35, track) * (1 - S(3.64, 4.08, track)));
    proof.style.setProperty('--line', S(2, 2.86, track).toFixed(3));
    show(third, S(5.85, 6.35, o) * (1 - S(10.12, 11.16, o)));
    show(blood, S(14.85, 15.6, o));
    hint.style.opacity = (1 - S(0, .76, t)).toFixed(3);
    const on = o < 5.75 ? 0 : o < 12.6 ? 1 : 2;
    buttons.forEach((b, i) => { const v = String(i === on); if (b.getAttribute('aria-current') !== v) b.setAttribute('aria-current', v); });
    meter.style.transform = `scaleX(${p.toFixed(4)})`;
  }

  buttons.forEach((b, i) => { b.onclick = () => scrollTo({ top: scrollY + section.getBoundingClientRect().top - headerH() + progressFor([0, 6.9, 11.24][i]!) * (section.offsetHeight - pin.offsetHeight), behavior: 'smooth' }); });
  new IntersectionObserver((es) => {
    const now = es.some((e) => e.isIntersecting);
    if (now === near) return;
    near = now;
    if (now) { addEventListener('scroll', kick, { passive: true }); kick(); } else removeEventListener('scroll', kick);
  }, { rootMargin: '50% 0px' }).observe(section);

  const start = async () => {
    const pic = await fetch('/images/design/howto/presenter-1464.avif');
    if (!pic.ok) throw new Error(`presenter ${pic.status}`);
    photo = await createImageBitmap(await pic.blob());
    await Promise.all([document.fonts.load('800 40px BetaOilDB65', 'วันละ'), document.fonts.load('400 20px BetaOilDB65', 'วันละ')]).catch(() => {});
    section.classList.add('ready');
    const ro = new ResizeObserver(measure);
    ro.observe(view); ro.observe(first);
    measure();
    begin();
  };
  return start();
}
