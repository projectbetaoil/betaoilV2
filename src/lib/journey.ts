// "เลือกดู" บนหน้าแรก: กดแล้วไปที่ส่วนนั้นทันที และบอกว่ากำลังดูส่วนไหนอยู่
// หน้าแรกยาวหลายสิบจอ ถ้าเลื่อนไหลไปจริงต้องวิ่งผ่านทุกฉาก จึงใช้ม่านสีครีมจางเข้า ย้ายตำแหน่ง แล้วจางออก
import { jump } from './scroll-anchor';
import { track } from './track';

const FADE_MS = 170;
const SETTLE_MS = 900;       // หลังย้าย: ฉากใกล้ๆ เพิ่งเริ่มจัดวาง ความสูงอาจเปลี่ยน คอยจัดให้ตรงอีกครู่หนึ่ง
const headH = () => document.querySelector('header.site')?.getBoundingClientRect().height ?? 0;
/** ส่วนเต็มๆ ของหน้า (ลูกของ main) ที่มี id นี้อยู่ข้างใน */
const partOf = (id: string) => document.getElementById(id)?.closest<HTMLElement>('main > *') ?? null;

let hold = 0;
function land(part: HTMLElement) {
  cancelAnimationFrame(hold);
  const until = performance.now() + SETTLE_MS;
  const quit = new AbortController();
  // ผู้ใช้เริ่มเลื่อนเอง: หยุดจัดตำแหน่งทันที
  for (const n of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(n, () => quit.abort(), { passive: true, signal: quit.signal });
  const step = () => {
    if (quit.signal.aborted) return;
    const off = part.getBoundingClientRect().top - headH();
    if (Math.abs(off) > 1) jump(scrollY + off);
    if (performance.now() < until) hold = requestAnimationFrame(step); else quit.abort();
  };
  step();
}

async function go(part: HTMLElement) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const veil = document.createElement('div');
  veil.className = 'jn-veil';
  if (!calm) {
    document.body.append(veil);
    await veil.animate({ opacity: [0, 1] }, { duration: FADE_MS, fill: 'forwards', easing: 'ease-out' }).finished;
  }
  land(part);
  part.tabIndex = -1;
  part.focus({ preventScroll: true });
  if (!calm) {
    await veil.animate({ opacity: [1, 0] }, { duration: FADE_MS * 2, delay: 90, fill: 'both', easing: 'ease-in' }).finished;
    veil.remove();
  }
}

// ทางกลับ: หลังกดไปดูส่วนใด ปุ่มบนหัวเว็บกลายเป็น "กลับไปเลือก" และปุ่มย้อนกลับของมือถือก็พากลับมาที่การ์ดเหมือนกัน
const inJump = () => !!(history.state as { jn?: number } | null)?.jn;

export function initJourney() {
  const head = document.querySelector<HTMLElement>('header.site');
  const btn = head?.querySelector<HTMLButtonElement>('[data-jn-btn]');
  const panel = head?.querySelector<HTMLElement>('[data-jn-panel]');
  if (!head || !btn || !panel) return;
  const now = btn.querySelector<HTMLElement>('[data-jn-now]')!;
  const idle = now.textContent;
  const back = head.querySelector<HTMLButtonElement>('[data-jn-back]')!;
  const path = document.querySelector<HTMLElement>('main > [data-jn-path]');
  const setAway = (on: boolean) => head.classList.toggle('jn-away', on && !!path);
  let was = inJump();
  back.addEventListener('click', () => { set(false); if (inJump()) history.back(); else { setAway(false); if (path) void go(path); } });
  addEventListener('popstate', () => {
    const on = inJump();
    if (was && !on && path && !location.hash) { setAway(false); void go(path); }
    was = on;
  });
  const links = [...panel.querySelectorAll<HTMLAnchorElement>('[data-jn]')];

  const isOpen = () => head.classList.contains('jn-open');
  const set = (on: boolean) => { head.classList.toggle('jn-open', on); btn.setAttribute('aria-expanded', String(on)); };
  btn.addEventListener('click', () => {
    const on = !isOpen();
    if (on && head.classList.contains('menu-open')) head.querySelector<HTMLButtonElement>('[data-menu-btn]')?.click();      // เปิดทีละแผง
    set(on);
    // เลื่อนเฉพาะในแผง ห้ามใช้ scrollIntoView: หัวเว็บเป็น sticky เบราว์เซอร์จะพาทั้งหน้าเลื่อนไปด้วย
    const cur = panel.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    if (on) panel.scrollTop = cur ? cur.offsetTop - panel.clientHeight / 2 : 0;
  });
  document.addEventListener('click', (e) => { const el = e.target as Element; if (isOpen() && !btn.contains(el) && !panel.contains(el)) set(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { set(false); btn.focus(); } });

  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-jn]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const part = partOf(a.dataset.jn!);
    if (!part) return;
    e.preventDefault();
    set(false);
    if (part === path) { back.click(); return; }
    if (!inJump()) history.pushState({ ...history.state, jn: 1 }, '');
    was = true;
    setAway(true);
    track('journey_jump', { location: a.closest('[data-jn-panel]') ? 'header' : 'path', link_text: a.dataset.jn });
    void go(part);
  });

  // ส่วนที่กำลังดู: ส่วนที่พาดเส้นใต้หัวเว็บ 35% ของจอ · ส่วนคั่นที่ไม่มีชื่อนับรวมกับส่วนก่อนหน้า
  const owner = new Map<Element, HTMLAnchorElement | null>();
  let last: HTMLAnchorElement | null = null;
  for (const el of document.querySelectorAll('main > :not(script, style, link)')) {
    last = links.find((a) => partOf(a.dataset.jn!) === el) ?? last;
    owner.set(el, last);
  }
  const mark = (a: HTMLAnchorElement | null) => {
    links.forEach((l) => (l === a ? l.setAttribute('aria-current', 'location') : l.removeAttribute('aria-current')));
    now.textContent = a ? a.dataset.short! : idle;
    btn.classList.toggle('on', !!a);
    if (!a) setAway(false);      // เลื่อนกลับขึ้นมาถึงการ์ดเองแล้ว
  };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) mark(owner.get(e.target) ?? null); }, { rootMargin: '-35% 0px -64% 0px' });
  owner.forEach((_, el) => io.observe(el));
}
