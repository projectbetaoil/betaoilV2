// หน้าชำระเงิน /checkout/ (และ /en/checkout/): ฟอร์มที่อยู่ สรุปยอด ส่งคำสั่งซื้อ (แยกออกจาก src/pages/checkout.astro)
// ราคาและยอดรวมที่ใช้คิดเงินจริงคำนวณในฐานข้อมูล (place_order) ตัวเลขในหน้านี้เป็นแค่ตัวแสดงผล
import { rows, onChange, baht, markRound, takeRound, type Row } from '@/lib/cart';
import { fmtTel, telOk, bindTel } from '@/lib/phone';
import { totals as promoTotals } from '@/lib/promo';
import { provinceFromZip } from '@/data/provinces';
import { shop } from '@/data/site';
import { lineUrl } from '@/lib/line';
import { tx, isEn, lp } from '@/i18n/client';
import { placeOrder, rpc, RpcError, type Receipt } from '@/lib/backend';
import { depotButtons } from '@/lib/depotButton';
import { track, itemOf } from '@/lib/track';
import { provinceNameEn } from '@/i18n/provinces-en';
import { uuid } from '@/lib/compat';
import { newId, save as saveOrder, update as updateOrder, find as findOrder } from '@/lib/orders';
import { token as authToken, signedIn } from '@/lib/auth';
import { byZip, load as loadPlaces, type Place } from '@/lib/thaiAddress';
import { parseAddress } from '@/lib/parseAddress';
import { thumb } from '@/lib/thumb';
const EN = isEn();

const q = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const form = q<HTMLFormElement>('[data-co-form]');
const F = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
const PAY: Record<string, string> = EN
  ? { promptpay: 'PromptPay / bank transfer', cod: 'Cash on delivery', card: 'Card / online payment' }
  : { promptpay: 'พร้อมเพย์ / โอนเงิน', cod: 'เก็บเงินปลายทาง', card: 'บัตรเครดิต / จ่ายออนไลน์' };
const vLabel = (v: { label: string; labelEn: string }) => (EN ? v.labelEn : v.label);

// ---------- สรุปยอด ----------
const miniHtml = (ul: HTMLElement, list = rows(), rc?: Receipt) => {
  ul.replaceChildren(...list.map((r) => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="m-img"><img alt="" width="48" height="48" loading="lazy" /><b></b></span><span class="m-t"><span class="n"></span><small></small></span><span class="m-p"></span>';
    li.querySelector('img')!.src = thumb(r.variant.image);
    li.querySelector('b')!.textContent = String(r.qty);
    li.querySelector('.n')!.textContent = `${r.product.name} ${vLabel(r.variant)}`;
    const lt = lineTotalOf(rc, r.sku, r.lineTotal);
    li.querySelector('small')!.textContent = lt == null ? tx('รอราคา', 'Price pending') : `${baht(lt / r.qty)} × ${r.qty}`;
    li.querySelector('.m-p')!.textContent = lt == null ? '–' : baht(lt);
    return li;
  }));
};
const totals = () => {
  const { sub, ship, total } = promoTotals();
  return { sub, ship, total,
    subT: sub == null ? tx('รอราคา', 'Price pending') : baht(sub),
    shipT: ship == null ? tx('ร้านแจ้งยืนยัน', 'Confirmed by the store') : ship === 0 ? tx('ส่งฟรี', 'Free') : baht(ship),
    totT: total == null ? tx('รอราคา', 'Price pending') : baht(total) };
};
// จ่ายออนไลน์: เปิดตามสวิตช์ card_enabled ของร้าน (อ่านไม่ได้ = ปิดไว้) และยอดก่อนส่วนลดไม่เกินที่ออกลิงก์ได้ (pay_limit() ในฐานข้อมูล)
const CARD_MAX = 100_000;
let cardOn = false;
const drawCard = (sum: number) => {
  if (!cardOn) return;
  const r = form.querySelector<HTMLInputElement>('input[name=pay][value=card]')!;
  const over = sum > CARD_MAX;
  r.disabled = over; r.closest('.pm')!.classList.toggle('off', over);
  if (over && r.checked) form.querySelector<HTMLInputElement>('input[name=pay][value=promptpay]')!.click();
  q('[data-card-note]').textContent = over ? tx('จ่ายออนไลน์ได้ไม่เกิน ฿100,000 ต่อออเดอร์', 'Online payment is limited to ฿100,000 per order') : tx('จ่ายบนหน้าของ Payso หลังยืนยันคำสั่งซื้อ', 'Pay on the Payso page after you confirm');
};
let leaving = false; // ร้านรับออเดอร์แล้ว รถกำลังออกตัว: ตะกร้าว่างแล้วแต่ฟอร์มต้องอยู่จนภาพจบ
const draw = () => {
  if (leaving) return;
  const r = rows(); const t = totals();
  drawCard((t.sub ?? 0) + (t.ship ?? 0));
  q('[data-co-empty]').hidden = r.length > 0 || !q('[data-co-done]').hidden;
  q('[data-co-main]').hidden = r.length === 0 || !q('[data-co-done]').hidden;
  q('[data-co-bar]').hidden = r.length === 0 || !q('[data-co-done]').hidden;
  miniHtml(q('[data-mini]'));
  q('[data-s-sub]').textContent = t.subT; q('[data-s-ship]').textContent = t.shipT; q('[data-s-total]').textContent = t.totT;
  q('[data-total-top]').textContent = t.totT; q('[data-total-bar]').textContent = t.totT;
  const n = r.reduce((s, x) => s + x.qty, 0);
  q('[data-sum-label]').textContent = tx(`สินค้า ${n}\u00a0ชุด`, `Your items (${n})`);
  if (!r.length) return;
  const [first] = r, more = r.length - 1;
  q<HTMLImageElement>('[data-sum-img]').src = thumb(first.variant.image);
  q('[data-sum-name]').textContent = `${first.product.name} ${vLabel(first.variant)}`;
  const m = q('[data-sum-more]'); m.hidden = !more;
  m.textContent = tx(`และอีก ${more} รายการ`, `and ${more} more`);
};

// สรุปพับได้ (มือถือ)
const tg = q<HTMLButtonElement>('[data-sum-toggle]');
tg.addEventListener('click', () => {
  const on = tg.getAttribute('aria-expanded') !== 'true';
  tg.setAttribute('aria-expanded', String(on));
  q('.co-sum').classList.toggle('open', on);
  q('[data-sum-act]').textContent = on ? tx('ซ่อน', 'Hide') : tx('ดูทั้งหมด', 'View all');
});

// ---------- ตรวจข้อมูล ----------
const digits = (s: string) => s.replace(/\D/g, '');
const rules: [name: string, errId: string, check: (v: string, el: HTMLInputElement) => string][] = [
  ['name', 'e-name', (v) => (v.trim().length >= 2 ? '' : tx('กรุณากรอกชื่อ-นามสกุล', 'Please enter your full name'))],
  ['phone', 'e-tel', (v) => (telOk(v) ? '' : v ? tx('เบอร์โทรไม่ถูกต้อง ตัวอย่าง 081-234-5678', 'Invalid Thai mobile number, e.g. 081-234-5678') : tx('กรุณากรอกเบอร์มือถือ', 'Please enter your mobile number'))],
  ['address', 'e-addr', (v) => (v.trim() ? '' : tx('กรุณากรอกบ้านเลขที่', 'Please enter your house number'))],
  ['postcode', 'e-zip', (v) => (/^[1-9]\d{4}$/.test(v.trim()) ? '' : tx('รหัสไปรษณีย์ 5 หลัก', 'Postcode must be 5 digits'))],
  ['province', 'e-prov', (v) => (v ? '' : tx('กรุณาเลือกจังหวัด', 'Please choose a province'))],
  ['district', 'e-dist', (v) => (v.trim().length >= 2 ? '' : tx('กรุณากรอกอำเภอ/เขต', 'Please enter your district'))],
  ['subdistrict', 'e-sub', (v) => (v.trim().length >= 2 ? '' : tx('กรุณากรอกตำบล/แขวง', 'Please enter your subdistrict'))],
  ['pdpa', 'e-pdpa', (_, el) => (el.checked ? '' : tx('กรุณากดยินยอมเพื่อให้ร้านจัดส่งสินค้าได้', 'Please give consent so the store can deliver your order'))],
];
const check = (name: string) => {
  const r = rules.find((x) => x[0] === name); if (!r) return true;
  const el = F(name); const msg = r[2](el.value, el);
  const box = el.closest('.f, .ck');
  el.setAttribute('aria-invalid', String(!!msg));
  box?.classList.toggle('bad', !!msg);
  q(`#${r[1]}`).textContent = msg;
  return !msg;
};
bindTel(F('phone'));
const touched = new Set<string>();
form.addEventListener('focusout', (e) => { const n = (e.target as HTMLInputElement).name; if (n) { touched.add(n); check(n); } });
form.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.name === 'postcode') {
    el.value = digits(el.value).slice(0, 5);
    const p = provinceFromZip(el.value);
    if (p && F('province').value !== p) { F('province').value = p; F('province').dispatchEvent(new Event('change')); check('province'); F('province').closest('.f')!.classList.add('flash'); setTimeout(() => F('province').closest('.f')!.classList.remove('flash'), 700); }
  }
  if (touched.has(el.name) || el.type === 'checkbox') check(el.name);
});

// ---------- เลือกจังหวัด (แผ่นจากด้านล่าง ค้นหาได้) ----------
const sel = F('province') as unknown as HTMLSelectElement;
const pBtn = q<HTMLButtonElement>('#f-prov-btn');
const pLab = q('[data-prov-label]');
const sheet = q<HTMLDialogElement>('[data-prov-sheet]');
const pList = q('[data-ps-list]');
const pQ = q<HTMLInputElement>('[data-ps-q]');
const pEmpty = q('[data-ps-empty]');
const opts = [...sel.options].filter((o) => o.value).map((o) => ({ v: o.value, l: o.textContent!.trim() }));
const norm = (s: string) => s.toLowerCase().replace(/^(จ\.|จังหวัด)\s*/, '').replace(/\s+/g, '');
const syncProv = () => { pLab.textContent = sel.value ? sel.selectedOptions[0].textContent!.trim() : tx('เลือกจังหวัด', 'Choose a province'); pBtn.classList.toggle('empty', !sel.value); };
const renderProv = () => {
  const k = norm(pQ.value);
  const hits = opts.filter((o) => !k || norm(o.l).includes(k) || norm(o.v).includes(k));
  pList.replaceChildren(...hits.map((o) => {
    const li = document.createElement('li'); const b = document.createElement('button');
    b.type = 'button'; b.dataset.v = o.v; b.textContent = o.l;
    if (o.v === sel.value) { b.setAttribute('aria-current', 'true'); }
    li.append(b); return li;
  }));
  pEmpty.hidden = hits.length > 0;
};
const pickProv = (v: string) => {
  sel.value = v; syncProv(); sheet.close();
  touched.add('province'); check('province'); pBtn.focus();
  sel.dispatchEvent(new Event('change'));
  // เลือกจังหวัดเองแล้ว อำเภอยังว่าง: เปิดรายการอำเภอต่อเลย (แบบแอปส่งของทั่วไป)
  if (!F('district').value.trim()) setTimeout(() => openPick?.('district'), 50);
};
if (pBtn && sheet && typeof sheet.showModal === 'function') {
  sel.classList.add('sr-sel'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
  pBtn.hidden = false; syncProv();
  q('label[for=f-prov]').setAttribute('for', 'f-prov-btn');
  pBtn.addEventListener('click', () => {
    pQ.value = ''; renderProv(); sheet.showModal();
    if (matchMedia('(pointer: fine)').matches) pQ.focus(); else (pList.querySelector('[aria-current]') as HTMLElement | null)?.scrollIntoView({ block: 'center' });
  });
  pQ.addEventListener('input', renderProv);
  pQ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = pList.querySelector<HTMLButtonElement>('button'); if (b) pickProv(b.dataset.v!); } });
  pList.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]'); if (b) pickProv(b.dataset.v!); });
  q('[data-ps-close]').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); }); // แตะพื้นหลังเพื่อปิด
  sel.addEventListener('change', syncProv); // รหัสไปรษณีย์เติมจังหวัดให้
}

// ---------- ตัวช่วยที่อยู่: เติมช่องให้ + กระพริบช่องที่เปลี่ยน ----------
const setField = (n: string, v: string | null | undefined, overwrite = true) => {
  const el = F(n); if (!v || (!overwrite && el.value.trim()) || el.value === v) return;
  el.value = v;
  if (n === 'province') { sel.dispatchEvent(new Event('change')); }
  touched.add(n); check(n); syncPick();
  const box = el.closest('.f')!; box.classList.remove('flash'); void (box as HTMLElement).offsetWidth; box.classList.add('flash');
  setTimeout(() => box.classList.remove('flash'), 700);
};
const fillPlace = (p: Pick<Place, 'subdistrict' | 'district' | 'province'>, zip?: string | null) => {
  setField('province', p.province); setField('district', p.district); setField('subdistrict', p.subdistrict);
  if (zip) setField('postcode', zip);
};

// รหัสไปรษณีย์ครบ 5 หลัก: ดูว่ามีตำบลไหนบ้าง · ตำบลเดียว = เติมให้เลย · หลายตำบล = ให้แตะเลือก
const zipBox = q('[data-zip-pick]');
const zipList = q('[data-zip-list]');
let zipSeq = 0;
const onZip = async (zip: string, typed: boolean) => {
  const id = ++zipSeq;
  if (!/^\d{5}$/.test(zip)) { zipBox.hidden = true; return; }
  let all: Place[], hits: Place[];
  try { all = await loadPlaces(); hits = await byZip(zip); } catch { return; }
  if (id !== zipSeq) return;
  if (!hits.length) { zipBox.hidden = true; return; } // ไม่รู้จักรหัสนี้: เลือกเองจากรายการทั้งจังหวัด
  const val = (n: string) => F(n).value.trim();
  // ลูกค้าพิมพ์รหัสเอง: รหัสเป็นตัวกำหนดพื้นที่ จังหวัด/อำเภอ/ตำบลเดิมที่อยู่นอกรหัสนี้ล้างออก
  // (ชื่อที่ลูกค้าพิมพ์เองซึ่งไม่มีในฐานข้อมูล และที่อยู่ที่บัญชีเติมให้ ไม่แตะ)
  if (typed) {
    const provs = new Set(hits.map((h) => h.province));
    if (provs.size === 1) setField('province', hits[0].province);
    const known = (f: (p: Place) => boolean) => all.some((p) => p.province === sel.value && f(p));
    if (!hits.some((h) => h.district === val('district')) && known((p) => p.district === val('district'))) { F('district').value = ''; F('subdistrict').value = ''; }
    else if (!hits.some((h) => h.district === val('district') && h.subdistrict === val('subdistrict')) && known((p) => p.district === val('district') && p.subdistrict === val('subdistrict'))) F('subdistrict').value = '';
    syncPick();
  }
  // ช่องที่กรอกไว้ตรงกับรหัสนี้อยู่แล้ว ไม่ต้องถาม
  if (hits.some((h) => h.subdistrict === val('subdistrict') && h.district === val('district'))) { zipBox.hidden = true; return; }
  if (hits.length === 1) { if (typed) fillPlace(hits[0]); zipBox.hidden = true; return; }
  if (new Set(hits.map((h) => h.district)).size === 1) setField('district', hits[0].district, false);
  showChoices(hits, tx('รหัสนี้มีหลายตำบล แตะเลือกของคุณ', 'This postcode covers several subdistricts. Tap yours:'));
};
function showChoices(hits: Place[], title: string) {
  const dists = new Set(hits.map((h) => h.district));
  q('#zp-h').textContent = title;
  zipList.replaceChildren(...hits.map((h) => {
    const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button';
    b.textContent = dists.size === 1 ? h.subdistrict : `${h.subdistrict} · ${h.district}`;
    b.addEventListener('click', () => {
      const z = F('postcode').value.trim();
      fillPlace(h, h.zips.includes(z) ? null : h.zips[0]); zipBox.hidden = true;
      if (!F('address').value.trim()) F('address').focus();
    });
    li.append(b); return li;
  }));
  zipBox.hidden = !hits.length;
}
// ฟังที่ฟอร์ม (หลังตัวเติมจังหวัดจากรหัส) ให้จังหวัดเปลี่ยนก่อน แล้วค่อยเติมอำเภอ ไม่งั้นการล้างอำเภอเก่าตอนเปลี่ยนจังหวัดจะลบอำเภอที่เพิ่งเติม
form.addEventListener('input', (e) => { if ((e.target as HTMLInputElement).name === 'postcode') onZip(F('postcode').value, e.isTrusted); });

// ---------- วางที่อยู่ทั้งก้อน แล้วแยกลงช่องให้ (src/lib/parseAddress.ts) ----------
// วางได้ทั้งช่องบ้านเลขที่และช่องชื่อ · แยกเฉพาะข้อความที่รู้พื้นที่จริง ไม่งั้นปล่อยไว้ตามที่วาง · กดเอาข้อความเดิมกลับได้
const PASTE_FIELDS = ['name', 'phone', 'address', 'postcode', 'province', 'district', 'subdistrict'];
const splitBox = q('[data-split]');
let splitUndo: (() => void) | null = null, addrLen = F('address').value.length;
const splitInto = async (text: string, from: 'address' | 'name') => {
  let all: Place[];
  try { all = await loadPlaces(); } catch { return; }
  const p = parseAddress(text, all);
  // ระหว่างรอโหลดรายชื่อ ลูกค้าพิมพ์ต่อแล้ว: ไม่เขียนทับ
  if (!p || F(from).value !== text.slice(0, F(from).value.length) || (from === 'name' && F('address').value.trim())) return;
  const before = PASTE_FIELDS.map((n) => [n, F(n).value] as const);
  // ช่องชื่อ/เบอร์ที่กรอกไว้แล้วและไม่ตรงกัน: ไม่ทับ เก็บข้อความนั้นไว้ในช่องบ้านเลขที่
  const keep: string[] = [];
  const own = (n: 'name' | 'phone') => { const v = p[n]; if (!v) return; const now = from === n ? '' : F(n).value.trim(); if (!now) { F(n).value = ''; setField(n, v); } else if ((n === 'phone' ? digits(now) : now) !== v) keep.push(v); };
  own('name'); own('phone');
  if (from === 'name' && !p.name) F('name').value = '';
  F('address').value = [...keep, p.address].filter(Boolean).join(' '); addrLen = F('address').value.length; touched.add('address'); check('address');
  // พื้นที่: ที่อยู่ที่วางเป็นตัวกำหนด ส่วนที่ไม่รู้ให้ว่างไว้แล้วให้แตะเลือก
  F('district').value = ''; F('subdistrict').value = '';
  setField('province', p.province); setField('district', p.district); setField('subdistrict', p.subdistrict);
  F('postcode').value = p.postcode ?? ''; if (p.postcode) { touched.add('postcode'); check('postcode'); }
  syncPick(); await onZip(p.postcode ?? '', false);
  // รู้อำเภอแล้วแต่ไม่รู้ตำบล: ให้แตะเลือกเฉพาะตำบลในอำเภอนั้น
  if (p.district && !p.subdistrict && p.postcode) showChoices(all.filter((x) => x.district === p.district && x.province === p.province && x.zips.includes(p.postcode!)), tx('แตะเลือกตำบล/แขวงของคุณ', 'Tap your subdistrict:'));
  splitUndo = () => {
    for (const [n, v] of before) { F(n).value = v; if (n === 'province') sel.dispatchEvent(new Event('change')); }
    for (const [n, v] of before) F(n).value = v; // เปลี่ยนจังหวัดล้างอำเภอ จึงใส่ซ้ำ
    addrLen = F('address').value.length; syncPick(); zipBox.hidden = true;
  };
  q('[data-split-t]').textContent = p.subdistrict && p.postcode ? tx('แยกที่อยู่ลงช่องให้แล้ว ตรวจอีกครั้งก่อนสั่งซื้อ', 'We split your address into the fields. Please check it.')
    : tx('แยกที่อยู่ให้แล้ว เหลือช่องที่ยังว่างให้เลือกเอง', 'We split your address. Please fill in the fields that are still empty.');
  splitBox.hidden = false;
};
q('[data-split-undo]').addEventListener('click', () => { splitUndo?.(); splitUndo = null; splitBox.hidden = true; F('address').focus(); });
// ช่องบ้านเลขที่: ข้อความยาวขึ้นทีเดียวหลายตัว = วาง (แป้นพิมพ์ Android บางรุ่นวางโดยไม่มีเหตุการณ์ paste)
F('address').addEventListener('input', () => {
  const v = F('address').value, grew = v.length - addrLen; addrLen = v.length;
  if (grew >= 12) void splitInto(v, 'address');
});
// ช่องชื่อเป็นบรรทัดเดียวและจำกัดความยาว: อ่านข้อความเต็มจากคลิปบอร์ด
F('name').addEventListener('paste', (e) => {
  const text = (e as ClipboardEvent).clipboardData?.getData('text/plain') ?? '';
  if (text.length < 20 || !/\d/.test(text) || F('address').value.trim()) return;
  setTimeout(() => { const flat = F('name').value; void loadPlaces().then((all) => { if (parseAddress(text, all) && F('name').value === flat) { F('name').value = ''; return splitInto(text, 'name'); } }).catch(() => {}); });
});

// ---------- เลือกอำเภอ/เขต แล้วตำบล/แขวง จากรายการในจังหวัดที่เลือก ----------
// โหลดรายชื่อตำบลทั้งประเทศ (public/data/th-address.json) ตอนเครื่องว่าง แล้วเปลี่ยนช่องพิมพ์เป็นปุ่มเปิดรายการ
// กรอกรหัสไปรษณีย์แล้ว: รายการเหลือเฉพาะอำเภอ/ตำบลของรหัสนั้น (กดดูทั้งหมดได้) · เลือกตำบลแล้วเติมรหัสไปรษณีย์ให้ · ช่องที่รหัสไปรษณีย์/บัญชีเติมให้ แสดงบนปุ่มด้วย
// โหลดรายชื่อไม่ได้ = ใช้ช่องพิมพ์เองแบบเดิม · ไม่มีในรายการ = พิมพ์ในช่องค้นหาแล้วกด "ใช้ ..." ได้
const dBtn = q<HTMLButtonElement>('#f-dist-btn');
const sBtn = q<HTMLButtonElement>('#f-sub-btn');
const pk = q<HTMLDialogElement>('[data-pick-sheet]');
const pkList = q('[data-pk-list]');
const pkQ = q<HTMLInputElement>('[data-pk-q]');
const pkEmpty = q('[data-pk-empty]');
let places: Place[] | null = null;
let openPick: ((m: 'district' | 'subdistrict') => void) | null = null;
const isBkk = () => sel.value === 'กรุงเทพมหานคร';
function syncPick() {
  if (!places) return;
  const bkk = isBkk(), d = F('district').value.trim(), sd = F('subdistrict').value.trim();
  const put = (b: HTMLButtonElement, v: string, ph: string, off: boolean, offText: string) => {
    b.disabled = off && !v; b.classList.toggle('empty', !v);
    b.querySelector('.pb-v')!.textContent = v || (b.disabled ? offText : ph);
  };
  put(dBtn, d, tx(bkk ? 'เลือกเขต' : 'เลือกอำเภอ', 'Choose a district'), !sel.value, tx('เลือกจังหวัดก่อน', 'Choose a province first'));
  put(sBtn, sd, tx(bkk ? 'เลือกแขวง' : 'เลือกตำบล', 'Choose a subdistrict'), !d, tx(bkk ? 'เลือกเขตก่อน' : 'เลือกอำเภอก่อน', 'Choose a district first'));
}
if (typeof pk.showModal === 'function') {
  const idle = (cb: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 600));
  idle(() => loadPlaces().then((all) => {
    places = all;
    for (const [inp, btn] of [[F('district'), dBtn], [F('subdistrict'), sBtn]] as const) {
      inp.classList.add('sr-sel'); inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true');
      btn.hidden = false; q(`label[for=${inp.id}]`).setAttribute('for', btn.id);
      inp.addEventListener('input', syncPick); inp.addEventListener('change', syncPick); // บัญชีลูกค้าเติมให้
    }
    syncPick();
  }).catch(() => { /* โหลดไม่ได้: พิมพ์เองตามเดิม */ }));

  let mode: 'district' | 'subdistrict' = 'district';
  type Item = { v: string; l: string; z?: string; p?: string };
  let items: Item[] = []; // ทั้งจังหวัด (หรือทั้งอำเภอ)
  let near: Item[] = [];  // เฉพาะที่ใช้รหัสไปรษณีย์ที่กรอกไว้ (ว่าง = ไม่ได้กรอง)
  let wide = false;       // ลูกค้ากด "ดูทั้งหมด"
  const norm = (s: string) => s.toLowerCase().replace(/^(อำเภอ|อ\.|เขต|ตำบล|ต\.|แขวง)\s*/, '').replace(/\s+/g, '');
  const render = () => {
    const k = norm(pkQ.value); const cur = F(mode).value.trim();
    const find = (list: Item[]) => list.filter((o) => !k || norm(o.l).includes(k) || (o.z ?? '').includes(k));
    // กรองตามรหัสไปรษณีย์ก่อน · ค้นหาแล้วไม่เจอในรหัสนี้ ค่อยหาทั้งหมด
    const scoped = wide ? [] : find(near);
    const hits = scoped.length ? scoped : find(items);
    const lis = hits.map((o) => {
      const li = document.createElement('li'); const b = document.createElement('button');
      b.type = 'button'; b.dataset.v = o.v; if (o.p) b.dataset.p = o.p; b.append(o.l);
      if (o.z) { const z = document.createElement('small'); z.textContent = o.z; b.append(z); }
      if (o.v === cur) b.setAttribute('aria-current', 'true');
      li.append(b); return li;
    });
    // ไม่มีในรายการ (ชื่อใหม่/สะกดต่าง): ใช้ตามที่พิมพ์ได้
    const typed = pkQ.value.trim();
    if (typed.length >= 2 && !hits.some((o) => norm(o.l) === k)) {
      const li = document.createElement('li'); const b = document.createElement('button');
      b.type = 'button'; b.className = 'pk-own'; b.dataset.v = typed; b.textContent = tx(`ใช้ "${typed}"`, `Use "${typed}"`);
      li.append(b); lis.push(li);
    }
    if (scoped.length && near.length < items.length) {
      const li = document.createElement('li'); const b = document.createElement('button');
      const what = mode === 'district' ? (isBkk() ? 'เขต' : 'อำเภอ') : (isBkk() ? 'แขวง' : 'ตำบล');
      b.type = 'button'; b.className = 'pk-own'; b.dataset.all = ''; b.textContent = tx(`ไม่ใช่? ดู${what}ทั้งหมด`, `Not listed? Show all ${mode}s`);
      li.append(b); lis.push(li);
    }
    pkList.replaceChildren(...lis);
    pkEmpty.hidden = hits.length > 0;
  };
  openPick = (m) => {
    if (!places || !sel.value) return;
    const bkk = isBkk(), prov = sel.value, dist = F('district').value.trim();
    const zip = F('postcode').value.trim();
    const inZip = places.filter((p) => p.zips.includes(zip));
    mode = m; wide = false; near = [];
    if (m === 'district') {
      items = [...new Set(places.filter((p) => p.province === prov).map((p) => p.district))].sort((a, b) => a.localeCompare(b, 'th')).map((d) => ({ v: d, l: d }));
      // จังหวัดที่เลือกตรงกับรหัสไปรษณีย์: เหลือเฉพาะอำเภอของรหัสนั้น (บางรหัสคาบเกี่ยว 2 จังหวัด: บอกชื่อจังหวัดไว้ด้วย)
      if (inZip.some((p) => p.province === prov)) {
        near = [...new Map(inZip.map((p) => [`${p.province}|${p.district}`, p])).values()].sort((a, b) => a.district.localeCompare(b.district, 'th'))
          .map((p) => ({ v: p.district, l: p.district, p: p.province, z: p.province === prov ? undefined : tx(`จ.${p.province}`, provinceNameEn[p.province] ?? p.province) }));
      }
    } else {
      if (!dist) return;
      const list = (ps: Place[]) => ps.filter((p) => p.province === prov && p.district === dist).sort((a, b) => a.subdistrict.localeCompare(b.subdistrict, 'th')).map((p) => ({ v: p.subdistrict, l: p.subdistrict, z: p.zips.join(', ') }));
      items = list(places); near = list(inZip);
    }
    q('[data-pk-h]').textContent = m === 'district' ? tx(bkk ? `เลือกเขต · ${prov}` : `เลือกอำเภอ · จ.${prov}`, `Choose a district · ${provinceNameEn[prov] ?? prov}`)
      : tx(bkk ? `เลือกแขวง · เขต${dist}` : `เลือกตำบล · อ.${dist}`, `Choose a subdistrict · ${dist}`);
    pkQ.placeholder = m === 'district' ? tx(bkk ? 'พิมพ์ชื่อเขต' : 'พิมพ์ชื่ออำเภอ', 'Type a district') : tx(bkk ? 'พิมพ์ชื่อแขวง หรือรหัสไปรษณีย์' : 'พิมพ์ชื่อตำบล หรือรหัสไปรษณีย์', 'Type a subdistrict or postcode');
    pkQ.setAttribute('aria-label', pkQ.placeholder);
    pkEmpty.textContent = tx('ไม่พบในรายการ ลองพิมพ์ใหม่ หรือกด "ใช้" เพื่อใช้ตามที่พิมพ์', 'Not in the list. Try another spelling, or tap "Use" to keep what you typed.');
    pkQ.value = ''; render();
    if (!pk.open) pk.showModal();
    pkList.scrollTop = 0;
    if (matchMedia('(pointer: fine)').matches) pkQ.focus(); else (pkList.querySelector('[aria-current]') as HTMLElement | null)?.scrollIntoView({ block: 'center' });
  };
  const choose = (v: string, prov?: string) => {
    if (mode === 'district') {
      if (prov) setField('province', prov);
      const changed = F('district').value.trim() !== v;
      F('district').value = v; touched.add('district'); check('district');
      if (changed) { F('subdistrict').value = ''; zipBox.hidden = true; }
      syncPick();
      if (!F('subdistrict').value.trim()) { openPick!('subdistrict'); return; } // ต่อไปเลือกตำบลเลย
      pk.close(); dBtn.focus(); return;
    }
    F('subdistrict').value = v; touched.add('subdistrict'); check('subdistrict');
    const hit = places!.find((p) => p.province === sel.value && p.district === F('district').value.trim() && p.subdistrict === v);
    if (hit && !hit.zips.includes(F('postcode').value.trim())) setField('postcode', hit.zips[0]);
    zipBox.hidden = true; syncPick(); pk.close();
    if (!F('address').value.trim()) F('address').focus(); else sBtn.focus();
  };
  dBtn.addEventListener('click', () => openPick!('district'));
  sBtn.addEventListener('click', () => openPick!('subdistrict'));
  pkQ.addEventListener('input', render);
  pkQ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = pkList.querySelector<HTMLButtonElement>('button[data-v]'); if (b) choose(b.dataset.v!, b.dataset.p); } });
  pkList.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!b) return;
    if ('all' in b.dataset) { wide = true; render(); pkList.scrollTop = 0; pkList.querySelector('button')?.focus({ preventScroll: true }); return; }
    choose(b.dataset.v!, b.dataset.p);
  });
  q('[data-pk-close]').addEventListener('click', () => pk.close());
  pk.addEventListener('click', (e) => { if (e.target === pk) pk.close(); });
  // เปลี่ยนจังหวัด (เลือกเอง/รหัสไปรษณีย์): อำเภอที่ไม่อยู่ในจังหวัดใหม่ ล้างออก
  sel.addEventListener('change', () => {
    if (!places) return;
    const d = F('district').value.trim();
    if (d && !places.some((p) => p.province === sel.value && p.district === d)) { F('district').value = ''; F('subdistrict').value = ''; }
    syncPick();
  });
}

// ---------- นโยบายความเป็นส่วนตัว: เปิดเป็น popup ในหน้านี้ ข้อมูลที่กรอกอยู่ครบและไม่ติ๊กยินยอมแทนลูกค้า ----------
const pv = q<HTMLDialogElement>('[data-pv-sheet]');
if (typeof pv.showModal === 'function') {
  q('[data-pv-open]').addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // ตั้งใจเปิดแท็บใหม่
    e.preventDefault(); // กันทั้งการออกจากหน้าและการติ๊กช่องที่ลิงก์อยู่ข้างใน
    pv.showModal(); q('[data-pv-body]').scrollTop = 0;
  });
  pv.addEventListener('click', (e) => { if (e.target === pv || (e.target as Element).closest('[data-pv-close]')) pv.close(); });
}


// ---------- ยืนยัน ----------
const data = () => ({
  name: F('name').value.trim(), phone: fmtTel(F('phone').value),
  address: F('address').value.trim(), subdistrict: F('subdistrict').value.trim(), district: F('district').value.trim(),
  province: F('province').value, postcode: F('postcode').value.trim(),
  pay: (form.querySelector<HTMLInputElement>('input[name=pay]:checked')?.value ?? 'promptpay'),
  note: (F('note').value || '').trim(),
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  let first: HTMLElement | null = null;
  for (const [n] of rules) { touched.add(n); if (!check(n) && !first) first = F(n); }
  const err = q('[data-form-err]');
  if (first) {
    err.hidden = false; err.textContent = tx('กรุณาตรวจข้อมูลที่ไฮไลต์สีแดง', 'Please check the fields highlighted in red');
    if (first === (sel as unknown as HTMLElement) && !pBtn.hidden) first = pBtn;
    else if (first === F('district') && !dBtn.hidden) first = dBtn;
    else if (first === F('subdistrict') && !sBtn.hidden) first = sBtn;
    first.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    first.focus({ preventScroll: true });
    return;
  }
  err.hidden = true;
  if (shop.recordOrders) submitOrder(); else showReview(shoot());
});

// เลขคำสั่งซื้อ + กุญแจกันส่งซ้ำ (idempotency key): กดซ้ำ/เน็ตหลุด/รีเฟรช/กลับมาจาก LINE แล้วส่งใหม่ ได้ออเดอร์เดิม
// เก็บไว้ในแท็บนี้จนกว่าระบบยืนยันว่ารับออเดอร์แล้ว (ไม่มีข้อมูลลูกค้า)
const PEND = 'betaoil-pending-order-v1';
// อ่านจากแท็บใหม่ทุกครั้ง ไม่จำไว้ในหน้า: หน้าที่เบราว์เซอร์พักไว้แล้วกดย้อนกลับมา ต้องเห็นกุญแจล่าสุด
type Round = { id: string; key: string };
let held: Round | null = null; // เฉพาะเครื่องที่เก็บลงแท็บไม่ได้
const pending = (): Round | null => {
  if (held) return held;
  try { const o = JSON.parse(sessionStorage.getItem(PEND) || 'null'); return o?.id && o?.key ? { id: String(o.id), key: String(o.key) } : null; } catch { return null; }
};
const resetOrder = () => { held = null; try { sessionStorage.removeItem(PEND); } catch { /* โหมดส่วนตัว */ } };
/** ออเดอร์ในเครื่องมี token = ร้านรับแล้ว · ทาง LINE จดไว้ก่อนส่งสำเร็จ จึงยังไม่มี token และใช้กุญแจเดิมต่อ */
const received = (id: string) => !!findOrder(id)?.token;
const needOrder = (): Round => {
  const old = pending(); if (old && !received(old.id)) return old;
  resetOrder(); // แท็บสำเนาอาจถือกุญแจของรอบที่อีกแท็บสั่งจบไปแล้ว
  const made = { id: newId(), key: uuid() };
  try { sessionStorage.setItem(PEND, JSON.stringify(made)); } catch { held = made; }
  return made;
};

/** สำเนาตอนกดยืนยัน: ทุกอย่างหลังส่งใช้ชุดนี้ ไม่กลับไปอ่านตะกร้าหรือฟอร์มที่ลูกค้าอาจแก้ระหว่างรอ */
type Shot = Round & { d: ReturnType<typeof data>; t: ReturnType<typeof totals>; rows: Row[]; payload: Record<string, unknown> };
const shoot = ({ id, key }: Round = needOrder()): Shot => {
  markRound(id);
  return { id, key, d: data(), t: totals(), rows: rows(), payload: payloadOf(id, key) };
};
const setsIn = (s: Shot) => s.rows.reduce((n, x) => n + x.qty, 0);
const itemsOf = (s: Shot, rc?: Receipt) => s.rows.map((x) => ({ sku: x.sku, name: `${x.product.name} ${vLabel(x.variant)}`, qty: x.qty, image: x.variant.image, lineTotal: lineTotalOf(rc, x.sku, x.lineTotal) }));
/** ร้านรับออเดอร์แล้ว: ทิ้งกุญแจและหักของที่สั่งออกจากตะกร้า ครั้งเดียวต่อรอบ · false = จบไปแล้วหรือลูกค้าเริ่มรอบอื่น ไม่แตะ */
const settle = (s: Shot) => {
  if (pending()?.key !== s.key) return false;
  resetOrder(); takeRound(s.id, s.rows);
  return true;
};

// ยอดที่ระบบร้านบันทึกจริง (ใช้แทนยอดที่หน้าเว็บคำนวณ ทันทีที่สั่งสำเร็จ)
const lineTotalOf = (rc: Receipt | undefined, sku: string, shown: number | null) => {
  const v = rc?.items?.find((i) => i.sku === sku)?.line_total;
  return v == null ? shown : Number(v);
};
const drawReceipt = (rc: Receipt, shown: number | null) => {
  const ship = Number(rc.shipping_fee), cod = Number(rc.cod_fee), disc = Number(rc.discount), total = Number(rc.total);
  q('[data-r-sub]').textContent = baht(Number(rc.subtotal));
  // ร้านยังไม่กำหนดค่าส่ง (shop.shippingFee = null) และระบบบันทึก 0: ยังไม่ใช่ "ส่งฟรี" ให้คงข้อความ "ร้านแจ้งยืนยัน"
  if (ship > 0 || shop.shippingFee != null) q('[data-r-ship]').textContent = ship > 0 ? baht(ship) : tx('ส่งฟรี', 'Free');
  q('[data-r-cod]').hidden = !(cod > 0); q('[data-r-camt]').textContent = baht(cod);
  q('[data-r-disc]').hidden = !(disc > 0); if (disc > 0) q('[data-r-damt]').textContent = `−${baht(disc)}`;
  q('[data-r-total]').textContent = baht(total);
  const diff = q('[data-r-diff]'); diff.hidden = shown === total;
  if (shown !== total) diff.textContent = shown == null
    ? tx(`ยอดที่ร้านบันทึกคือ ${baht(total)}`, `The store recorded a total of ${baht(total)}.`)
    : tx(`ยอดที่ร้านบันทึกคือ ${baht(total)} ไม่ตรงกับ ${baht(shown)} ที่หน้าเว็บแสดงก่อนกดยืนยัน ถ้าไม่ต้องการยอดนี้ ทักร้านทาง LINE หรือยกเลิกได้ที่ "คำสั่งซื้อของฉัน"`, `The store recorded ${baht(total)}, not the ${baht(shown)} shown before you confirmed. If you do not want this total, message the store on LINE or cancel on "My orders".`);
};
/** placed = ใบสรุปจากระบบ (สั่งสำเร็จ) · edit = มีออเดอร์เลขนี้อยู่แล้ว ส่งข้อมูลใหม่ให้ร้านแก้ทาง LINE */
let review: { shot: Shot; kind: 'line' | 'edit' | 'placed' } | null = null;
const showReview = (shot: Shot, placed?: Receipt, edit = false) => {
  review = { shot, kind: placed ? 'placed' : edit ? 'edit' : 'line' };
  const { id: orderId, d, t, rows: r } = shot;
  q('[data-r-id]').textContent = placed?.order_no ?? orderId;
  q('[data-r-orders]').hidden = true;
  miniHtml(q('[data-review-items]'), r, placed);
  q('[data-r-sub]').textContent = t.subT; q('[data-r-ship]').textContent = t.shipT; q('[data-r-total]').textContent = t.totT; q('[data-r-disc]').hidden = true;
  q('[data-r-cod]').hidden = true; q('[data-r-diff]').hidden = true;
  if (placed) drawReceipt(placed, t.total);
  q('[data-r-name]').textContent = d.name; q('[data-r-tel]').textContent = d.phone;
  const addr = EN
    ? `${d.address}, ${d.subdistrict}, ${d.district}, ${provinceNameEn[d.province] ?? d.province} (${d.province}) ${d.postcode}`
    : `${d.address} ต.${d.subdistrict} อ.${d.district} จ.${d.province} ${d.postcode}`;
  q('[data-r-addr]').textContent = addr;
  q('[data-r-pay]').textContent = PAY[d.pay];
  // ข้อความที่ส่งเข้า LINE ร้าน: หน้าอังกฤษส่งเป็นภาษาอังกฤษ (บรรทัดแรกบอกร้านว่าลูกค้าสั่งจากหน้าภาษาอังกฤษ)
  const msg = EN ? [
    edit ? `Hello, please change my order ${orderId}. The updated details are below.` : 'Hello, I would like to order from the website (English page).',
    `Order number: ${orderId}`,
    ...r.map((x) => `• ${x.product.name} ${x.variant.labelEn} × ${x.qty}${x.lineTotal != null ? ` = ${baht(x.lineTotal)}` : ''}`),
    `Subtotal ${t.subT} · Shipping ${t.shipT}`,
    `Total ${t.totT}`,
    `Payment: ${PAY[d.pay]}`,
    '',
    `Recipient: ${d.name}`,
    `Phone: ${d.phone}`,
    `Address: ${addr}`,
    ...(d.note ? [`Note: ${d.note}`] : []),
  ].join('\n') : [
    edit ? `สวัสดีครับ/ค่ะ ขอแก้ไขคำสั่งซื้อ ${orderId} เป็นข้อมูลด้านล่างนี้` : 'สวัสดีครับ/ค่ะ ขอสั่งซื้อสินค้าจากเว็บไซต์',
    `เลขคำสั่งซื้อ: ${orderId}`,
    ...r.map((x) => `• ${x.product.name} ${x.variant.label} × ${x.qty}${x.lineTotal != null ? ` = ${baht(x.lineTotal)}` : ''}`),
    `ยอดสินค้า ${t.subT} · ค่าส่ง ${t.shipT}`,
    `ยอดรวม ${t.totT}`,
    `ชำระเงิน: ${PAY[d.pay]}`,
    '',
    `ผู้รับ: ${d.name}`,
    `โทร: ${d.phone}`,
    `ที่อยู่: ${d.address} ต.${d.subdistrict} อ.${d.district} จ.${d.province} ${d.postcode}`,
    ...(d.note ? [`หมายเหตุ: ${d.note}`] : []),
  ].join('\n');
  q<HTMLAnchorElement>('[data-line-go]').href = lineUrl(msg);
  q('[data-done-h]').textContent = edit ? tx('ส่งข้อมูลใหม่ให้ร้านทาง LINE', 'Send your changes on LINE') : tx('อีกขั้นเดียว ส่งคำสั่งซื้อทาง LINE', 'One more step: send your order on LINE');
  q('[data-line-txt]').textContent = edit ? tx('ส่งข้อมูลใหม่ทาง LINE', 'Send changes on LINE') : tx('ส่งคำสั่งซื้อทาง LINE', 'Send order on LINE');
  if (placed) donePlaced(placed, shot);
  q('[data-co-main]').hidden = true; q('[data-co-bar]').hidden = true;
  const done = q('[data-co-done]'); done.hidden = false;
  q('[data-step-confirm]').classList.add('now'); q('.co-steps .now[aria-current]')?.classList.replace('now', 'done');
  scrollTo({ top: 0 }); done.focus({ preventScroll: true });
};
const backToForm = () => {
  review = null;
  q('[data-co-done]').hidden = true;
  depotButtons().forEach((d) => d.reset());
  q('[data-step-confirm]').classList.remove('now');
  const s = document.querySelectorAll('.co-steps li')[1]; s.classList.remove('done'); s.classList.add('now');
  draw(); scrollTo({ top: 0 });
};
q('[data-co-edit]').addEventListener('click', backToForm);

// ---------- สั่งซื้อจบในเว็บ (shop.recordOrders) ----------
const NEXT: Record<string, string> = {
  cod: tx('ร้านจะยืนยันคำสั่งซื้อแล้วจัดส่งให้ ชำระเงินกับพนักงานตอนรับสินค้า', 'The store will confirm and ship your order. Pay the courier when it arrives.'),
  promptpay: tx('ร้านจะยืนยันออเดอร์ แล้วแจ้งเลขบัญชีหรือ QR พร้อมเพย์ให้ทางโทรศัพท์หรือ LINE โอนแล้วแนบสลิปได้ที่ "คำสั่งซื้อของฉัน"', 'The store will confirm your order, then send the PromptPay QR or account by phone or LINE. After paying, attach your slip on "My orders".'),
  // ปกติไปหน้าจ่ายเงินของ /orders/ เลย เห็นข้อความนี้เฉพาะเครื่องที่เก็บออเดอร์ไว้ไม่ได้ (โหมดส่วนตัว)
  card: tx('เครื่องนี้เปิดหน้าจ่ายเงินไม่ได้ ทักร้านทาง LINE พร้อมเลขคำสั่งซื้อ', 'This browser cannot open the payment page. Message the store on LINE with your order number.'),
};
const donePlaced = (rc: Receipt, shot: Shot) => {
  q('[data-done-h]').textContent = tx('สั่งซื้อสำเร็จ', 'Order placed');
  q('[data-done-lead]').textContent = NEXT[shot.d.pay] ?? NEXT.promptpay;
  q('[data-done-note]').textContent = tx('ยังไม่มีการตัดเงิน ดูสถานะล่าสุดได้ตลอดที่ "คำสั่งซื้อของฉัน" มีคำถามทักร้านทาง LINE ได้ ไม่ต้องส่งคำสั่งซื้อซ้ำ', 'Nothing has been charged. Follow the latest status on "My orders". Questions? Message the store on LINE. No need to send the order again.');
  const line = q<HTMLAnchorElement>('[data-line-go]');
  line.href = lineUrl(tx(`สอบถามคำสั่งซื้อ ${rc.order_no}`, `Question about order ${rc.order_no}`));
  line.classList.add('soft'); q('[data-line-txt]').textContent = tx('มีคำถาม? ทักร้านทาง LINE', 'Questions? Message us on LINE');
  const mine = q<HTMLAnchorElement>('[data-r-orders]'); mine.href = lp(`/orders/?id=${rc.order_no}`); mine.hidden = false; mine.classList.add('first');
  // จอแรกต้องเห็นปุ่มหลักทันที: พับรายละเอียด (ยอด ที่อยู่) ไว้ แตะเพื่อดู
  q('[data-co-done]').classList.add('placed');
  const rv = q<HTMLDetailsElement>('[data-rv]'); rv.open = false;
  const n = setsIn(shot);
  const sum = q('[data-rv-sum]'); const sp = document.createElement('span');
  sp.textContent = `${n} ${tx('ชุด', n > 1 ? 'sets' : 'set')} · ${q('[data-r-total]').textContent ?? ''}`;
  sum.replaceChildren(tx('รายละเอียดคำสั่งซื้อ', 'Order details'), sp);
  q('[data-co-edit]').hidden = true;
};
const ORDER_ERR: Record<string, string> = {
  out_of_stock: tx('สินค้าบางรายการหมดชั่วคราว ลดจำนวนหรือทักถามร้านทาง LINE', 'Some items are out of stock. Lower the amount or ask the store on LINE.'),
  rate_limited: tx('สั่งถี่เกินไป รอสักครู่แล้วลองใหม่', 'Too many orders in a short time. Please wait a moment and try again.'),
  orders_closed: tx('ร้านปิดรับคำสั่งซื้อชั่วคราว ทักถามร้านทาง LINE ได้', 'The store is not taking orders right now. Please ask on LINE.'),
  already_placed: tx('คำสั่งซื้อรอบก่อนเข้าระบบร้านแล้ว ด้วยข้อมูลเดิมก่อนแก้ไข ไม่ต้องสั่งซ้ำ เลือกว่าจะทำอย่างไรต่อ', 'Your earlier order already reached the store, with the details from before you changed them. Choose what to do next.'),
  method_unavailable: tx('วิธีชำระเงินนี้ยังไม่เปิด เลือกวิธีอื่น', 'This payment method is not available yet. Please pick another.'),
};
let sending = false;
// ปุ่มยืนยันเป็นปุ่มรถส่งของ (DepotOrderButton): รถมารับกล่องระหว่างส่งคำสั่งซื้อ สำเร็จแล้วรถออกตัว ปุ่มขึ้นเครื่องหมายถูก
// เล่นเฉพาะปุ่มที่เห็นอยู่ (มือถือ = แถบล่างจอ · คอม = ในกล่องสรุป)
const shownDepots = () => depotButtons().filter((d) => d.root.getClientRects().length > 0);
const submitOrder = async () => {
  if (sending) return;
  const shot = shoot(); // ลองใหม่ = กุญแจเดิม ไม่ได้ออเดอร์ซ้ำ
  const err = q('[data-form-err]');
  sending = true; err.hidden = true;
  try {
    const work = (async () => {
      const rc = await placeOrder(shot.payload, await authToken().catch(() => null));
      saveOrder({
        id: rc.order_no, at: Date.now(), status: 'placed', pay: shot.d.pay, province: shot.d.province, token: rc.token,
        total: Number(rc.total), totalText: baht(Number(rc.total)), items: itemsOf(shot, rc),
      });
      // จบรอบทันที ไม่รอภาพรถออกตัว (รีเฟรชช่วงนั้นต้องไม่ได้สั่งซ้ำ) · เครื่องเก็บออเดอร์ไม่ได้ = ถือกุญแจไว้จนลูกค้าเห็นเลข รีเฟรชแล้วได้ใบเดิม
      const saved = findOrder(rc.order_no)?.token === rc.token;
      if (saved) { leaving = true; settle(shot); }
      return { rc, saved };
    })();
    const vans = shownDepots();
    const { rc, saved } = vans.length ? (await Promise.all(vans.map((d) => d.play(work))))[0] : await work;
    track('order_recorded', { value: rc.total, currency: 'THB' });
    track('order_placed', { currency: 'THB', value: Number(rc.total), cart_items: setsIn(shot), items: gaItems(shot.rows), order_ref: rc.order_no });
    const payNow = shot.d.pay === 'card' && saved;
    if (!payNow) showReview(shot, rc);
    if (!saved) settle(shot);
    if (payNow) location.assign(lp(`/orders/?id=${rc.order_no}&pay=1`)); // จ่ายบัตรต่อที่หน้าสถานะ (CardPay.astro) · pay=1 = เปิด popup (PayDialog.astro)
  } catch (e) {
    const code = e instanceof RpcError ? e.code : 'network';
    track('order_record_failed', { reason: code });
    const msg = ORDER_ERR[code] ?? (code.startsWith('invalid_') || code === 'consent_required'
      ? tx('ข้อมูลบางช่องไม่ถูกต้อง ตรวจอีกครั้งแล้วกดยืนยัน', 'Some details look wrong. Please check and confirm again.')
      : tx('ส่งคำสั่งซื้อไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดยืนยันอีกครั้ง', 'Could not place the order. Check your connection and press confirm again.'));
    err.replaceChildren(msg);
    const alt = (label: string, fn: () => void) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'alt'; b.textContent = label;
      b.addEventListener('click', () => { err.hidden = true; fn(); });
      err.append(' ', b);
    };
    // ออเดอร์รอบก่อนเข้าระบบแล้ว แต่ข้อมูลรอบนี้เปลี่ยน: ให้ลูกค้าเลือกเอง (แก้ออเดอร์เดิม หรือสั่งเพิ่มอีกออเดอร์)
    if (code === 'already_placed') {
      alt(tx('ส่งข้อมูลใหม่ให้ร้านแก้ทาง LINE', 'Send the changes to the store on LINE'), () => showReview(shoot(shot), undefined, true));
      alt(tx('สั่งเป็นออเดอร์ใหม่อีก 1 รายการ', 'Place it as a separate new order'), () => { if (pending()?.key === shot.key) resetOrder(); submitOrder(); }); // กุญแจของรอบอื่นที่ยังไม่รู้ผล ห้ามทิ้ง
    }
    // ระบบล่ม/เน็ตมีปัญหา: เสนอทางสำรองส่งทาง LINE (ไม่ให้เสียออเดอร์)
    if (!ORDER_ERR[code] && !code.startsWith('invalid_')) {
      alt(tx('หรือส่งคำสั่งซื้อทาง LINE แทน', 'Or send the order on LINE instead'), () => showReview(shoot()));
    }
    err.hidden = false;
    err.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } finally { sending = false; if (leaving) { leaving = false; draw(); } }
};

if (shop.recordOrders) rpc<{ card_enabled?: boolean }>('checkout_config').then((c) => {
  cardOn = c?.card_enabled === true; draw();
}).catch(() => { /* บัตรปิดไว้ วิธีอื่นใช้ได้ปกติ */ });

onChange(draw);
// กดย้อนกลับมาหน้าส่ง LINE ที่เบราว์เซอร์พักไว้ แต่รอบนั้นจบไปแล้วจากหน้าอื่น: กลับไปที่ฟอร์ม
addEventListener('pageshow', (e) => { if (e.persisted && review?.kind === 'line' && pending()?.key !== review.shot.key) backToForm(); });
draw();
// ---------- ลูกค้าที่ล็อกอิน: เติมชื่อ/ที่อยู่จากบัญชี (เฉพาะช่องที่ยังว่าง) ----------
if (signedIn()) (async () => {
  const tk = await authToken(); if (!tk) return;
  try {
    const a = await rpc<{ profile: Record<string, string> }>('my_account', {}, { token: tk });
    const p = a.profile ?? {};
    const put = (n: string, v?: string) => { const el = F(n); if (el && v && !el.value) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } };
    put('name', p.name); put('phone', p.phone); put('address', p.address_line);
    put('postcode', p.postcode); put('province', p.province); put('district', p.district); put('subdistrict', p.subdistrict);
  } catch { /* ไม่ได้ก็กรอกเองตามปกติ */ }
})();
// วัดผล: เริ่มกรอกข้อมูลสั่งซื้อ / ส่งต่อไป LINE (ยังไม่ใช่ยอดขาย: ยอดขายจริงนับจากออเดอร์ที่ร้านยืนยันแล้วเท่านั้น)
// ไม่ส่งชื่อ เบอร์ ที่อยู่ หรือข้อความออเดอร์เข้า GA
const gaItems = (list = rows()) => list.map((x) => itemOf(x.sku, x.variant.price ?? null, x.qty));
if (rows().length) track('begin_checkout', { currency: 'THB', value: totals().sub ?? undefined, items: gaItems() });
// ---------- บันทึกลงระบบหลังบ้าน (shop.recordOrders) ----------
// ส่งพร้อมกับตอนลูกค้ากดไป LINE: ร้านได้ทั้งข้อความใน LINE และออเดอร์ในระบบ (ระบบล่ม = ยังมีข้อความ LINE เป็นสำรอง)
// keepalive = ส่งต่อให้จบแม้หน้าเปลี่ยนไปแอป LINE · ไม่สำเร็จลองใหม่ 3 ครั้ง (กุญแจเดิม ฐานข้อมูลไม่สร้างซ้ำ)
const record = (shot: Shot, attempt = 0) => {
  const { id } = shot;
  authToken().catch(() => null).then((tk) => placeOrder(shot.payload, tk)).then((rc) => {
    const local = findOrder(id);
    if (local) updateOrder(id, { token: rc.token, total: Number(rc.total), totalText: baht(Number(rc.total)), ...(rc.order_no !== id ? { id: rc.order_no } : {}) });
    track('order_recorded', { value: rc.total, currency: 'THB' });
    // ร้านรับออเดอร์แล้ว: หักของที่สั่งและปิดปุ่มแก้ไข ไม่ให้กลับมากดสั่งซ้ำ
    if (!settle(shot)) return;
    if (review?.shot === shot) review.kind = 'placed';
    q('[data-co-edit]').hidden = true;
    q<HTMLAnchorElement>('[data-r-orders]').href = lp(`/orders/?id=${rc.order_no}`);
  }).catch((e: unknown) => {
    const code = e instanceof RpcError ? e.code : 'network';
    // ข้อมูลไม่ผ่านกฎ/สต็อกหมด: ไม่ลองซ้ำ (ร้านเห็นข้อความใน LINE และตอบลูกค้าเอง)
    if (['network', 'timeout', 'try_again'].includes(code) || code.startsWith('http_5')) {
      if (attempt < 3) setTimeout(() => record(shot, attempt + 1), [3000, 10000, 30000][attempt]);
    }
    track('order_record_failed', { reason: code });
  });
};
const payloadOf = (id: string, key: string) => {
  const d = data();
  return {
    idempotency_key: key, order_no: id, channel: shop.recordOrders ? 'web' : 'line', lang: EN ? 'en' : 'th',
    payment_method: d.pay, note: d.note.slice(0, 500), promo_code: null,
    pdpa_consent: F('pdpa').checked, pdpa_version: shop.pdpaVersion, marketing_consent: F('marketing').checked,
    customer: { name: d.name, phone: d.phone, address: d.address, subdistrict: d.subdistrict, district: d.district, province: d.province, postcode: d.postcode },
    items: rows().map((x) => ({ sku: x.sku, qty: x.qty })),
  };
};

// เก็บคำสั่งซื้อไว้ในเครื่อง (ไม่เก็บชื่อ เบอร์ ที่อยู่) ให้ติดตามได้ที่ /orders/
// กุญแจเดิมใช้ต่อจนกว่าระบบยืนยันว่ารับแล้ว: กลับจาก LINE มากดซ้ำ ไม่ได้ออเดอร์ที่สอง
q('[data-line-go]').addEventListener('click', () => {
  // แก้ออเดอร์เดิม: ส่งข้อความอย่างเดียว ร้านเป็นคนแก้ในระบบ · รอบที่จบแล้วไม่ส่งซ้ำ
  if (review?.kind !== 'line' || pending()?.key !== review.shot.key || received(review.shot.id)) return;
  const { shot } = review;
  saveOrder({ id: shot.id, at: Date.now(), status: 'placed', pay: shot.d.pay, province: shot.d.province, total: shot.t.total, totalText: shot.t.totT, items: itemsOf(shot) });
  if (shop.recordOrders) record(shot);
  const a = q<HTMLAnchorElement>('[data-r-orders]'); a.href = lp(`/orders/?id=${shot.id}`); a.hidden = false;
  if (!shop.recordOrders) resetOrder(); // ไม่มีระบบบันทึก: สั่งรอบใหม่ได้เลขใหม่
});
q('[data-line-go]').addEventListener('click', () => {
  if (!review) return;
  const { shot, kind } = review, asking = kind === 'placed'; // สั่งไปแล้ว แค่ทักถามร้าน: ยอดเป็น 0 ไม่นับซ้ำ
  track('line_order_handoff', { currency: 'THB', value: asking ? 0 : shot.t.total ?? undefined, cart_items: asking ? 0 : setsIn(shot), items: asking ? [] : gaItems(shot.rows) });
});
