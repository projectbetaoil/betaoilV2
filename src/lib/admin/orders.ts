// หน้าแอดมิน /admin/: ล็อกอิน เมนู รายการออเดอร์ รายละเอียดออเดอร์ สต็อก (แยกออกจาก src/pages/admin/index.astro)
// ส่วนแดชบอร์ด (ภาพรวม/วิเคราะห์/ลูกค้า) อยู่ที่ ./dashboard.ts · ตัวช่วยสร้าง element และป้ายสถานะอยู่ที่ ./ui.ts
import { authedRpc, RpcError, CARRIERS } from '@/lib/backend';
import { signIn, signOut, token, email } from '@/lib/admin-auth';
import { initDashboard } from '@/lib/admin/dashboard';
import { $, h, baht2 as baht, telFmt, STATUS, PAY, PAYST } from '@/lib/admin/ui';

type Row = { id: number; order_no: string; status: string; payment_method: string; payment_status: string; customer_name: string; phone: string; province: string; total: number; tracking_no: string | null; carrier: string | null; created_at: string; sets: number; refund_status: string | null };
type Detail = Row & { subtotal: number; shipping_fee: number; cod_fee: number; discount: number; email: string | null; address_line: string; subdistrict: string; district: string; postcode: string; note: string | null; admin_note: string | null; promo_code: string | null; channel: string; lang: string; cancel_reason: string | null; slip_path: string | null;
  cancelled_by: string | null; refund_reason: string | null; refund_detail: string | null; refund_account: string | null; refund_note: string | null; refund_requested_at: string | null;
  items: { label: string; qty: number; unit_price: number; line_total: number }[]; events: { type: string; payload: Record<string, unknown>; actor: string; at: string }[]; next: string[] };

// ใบจ่ายบัตรของออเดอร์บัตรในเว็บ (supabase/migrations/20261228120000_card_pay.sql)
type CardPayment = { state: string; said_paid_at: string | null; slow_sent_at: string | null; ref: string | null; amount: number; got_ref: string | null; got_amount: number | null; shop_amount: number | null; conflict: { ref: string; amount: number; verdict: string } | null; reason: string | null; resolution: string | null; expires_at: string };
const CARD_ST: Record<string, string> = { creating: 'กำลังสร้างลิงก์', open: 'ส่งลิงก์แล้ว รอเงิน', failed: 'สร้างลิงก์ไม่สำเร็จ', paid: 'ได้รับเงินแล้ว', review: 'ต้องให้คนดู' };
const CARD_WHY: Record<string, string> = {
  ref: 'เลขอ้างอิงไม่ตรงกับลิงก์', merchant: 'เงินเข้าร้านอื่น', amount: 'ยอดที่จ่ายไม่ตรงกับลิงก์', unissued: 'จ่ายผ่านลิงก์ที่ไม่ได้ส่งให้ลูกค้า', total: 'ร้านแก้ยอดหลังออกลิงก์',
  refunded: 'คืนเงินไปแล้ว', cancelled: 'ยกเลิกไปแล้ว', shop_amount: 'ยอดที่ร้านบันทึกไว้ไม่ตรงกับ Payso', newer_order: 'เบอร์นี้มีออเดอร์ใหม่กว่า ดูในประวัติ',
  ref_used: 'เลขอ้างอิงนี้เป็นของออเดอร์อื่น ดูในประวัติ', conflict: 'Payso ตอบผลไม่ตรงกับครั้งก่อน เทียบในหน้า Payso',
};

const ACTION: Record<string, string> = { confirmed: 'ยืนยันออเดอร์', packing: 'เริ่มแพ็ก', shipped: 'ส่งของ (ใส่เลขพัสดุ)', delivered: 'ลูกค้าได้รับแล้ว', cancelled: 'ยกเลิกออเดอร์' };
const EVT: Record<string, (p: Record<string, unknown>) => string> = {
  'order.placed': () => 'ลูกค้าสั่งซื้อ',
  'order.status_changed': (p) => `${p.by === 'courier' ? 'ขนส่งยืนยัน' : p.auto ? 'ระบบปรับให้เอง' : 'เปลี่ยนสถานะเป็น'} "${STATUS[String(p.to)] ?? p.to}"`,
  'order.shipped': (p) => `ส่งของ ${p.carrier ?? ''} ${p.tracking_no ?? ''}`,
  'order.tracking_updated': (p) => `แก้เลขพัสดุเป็น ${p.tracking_no}`,
  'order.cancelled': (p) => `ยกเลิก${p.reason ? `: ${p.reason}` : ''}`,
  'order.amounts_changed': (p) => `ปรับยอด ค่าส่ง ${baht(Number(p.shipping_fee))} ส่วนลด ${baht(Number(p.discount))}`,
  'payment.updated': (p) => `การชำระเงิน: ${PAYST[String(p.payment_status)] ?? p.payment_status}`,
  'payment.paid': (p) => `เงิน Payso เข้า ${baht(Number(p.amount))} · เลข Payso ${p.ref}`,
  'payment.review': (p) => `เงิน Payso เข้า ${baht(Number(p.amount))} ต้องให้คนดู: ${CARD_WHY[String(p.reason)] ?? p.reason}${p.other_no ? ` · ออเดอร์อีกใบ ${p.other_no}` : ''}`,
  'payment.slow': (p) => `${p.said ? 'ลูกค้าแจ้งว่าจ่ายแล้ว' : 'ครบ 49 ชม. แล้ว'} แต่ยังไม่พบเงิน`,
  'payment.resolved': (p) => (p.action === 'accept' ? 'ปิดเรื่องเงิน Payso: รับเงิน' : 'ปิดเรื่องเงิน Payso: คืนเงินแล้ว'),
  'payment.slip_uploaded': () => 'ลูกค้าแนบสลิป',
  'shipment.failed': (p) => `ขนส่งส่งไม่สำเร็จ ${p.carrier ?? ''} ${p.tracking_no ?? ''}`,
  'refund.requested': (p) => `ลูกค้าขอคืนเงิน: ${p.reason ?? ''}${p.detail ? ` (${p.detail})` : ''}`,
  'refund.updated': (p) => `คำขอคืนเงิน: ${REFUND[String(p.to)] ?? p.to}${p.note ? ` · ${p.note}` : ''}`,
};
// คำขอคืนเงิน (supabase/migrations/20261221030000_customer_cancel_refund.sql)
const REFUND: Record<string, string> = { requested: 'รอตรวจ', approved: 'อนุมัติแล้ว รอโอน', rejected: 'ไม่อนุมัติ', refunded: 'คืนเงินแล้ว' };
const REFUND_WHY: Record<string, string> = { cancelled: 'ยกเลิกหลังชำระเงิน', damaged: 'สินค้าเสียหาย', missing: 'ได้รับไม่ครบ', wrong_item: 'ได้รับสินค้าผิด', expired: 'หมดอายุ/ใกล้หมดอายุ', not_received: 'ยังไม่ได้รับสินค้า', other: 'อื่นๆ' };
const ERR: Record<string, string> = {
  invalid_transition: 'เปลี่ยนเป็นสถานะนี้ไม่ได้ (ลองรีเฟรช)', tracking_required: 'ส่งของต้องใส่เลขพัสดุ', invalid_amount: 'ยอดเงินไม่ถูกต้อง',
  not_found: 'ไม่พบออเดอร์', forbidden: 'บัญชีนี้ไม่มีสิทธิ์แอดมิน', unauthorized: 'หมดเวลาเข้าสู่ระบบ กรุณาเข้าใหม่', network: 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ต', timeout: 'ระบบตอบช้า ลองอีกครั้ง',
  invalid_credentials: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', invalid_grant: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  note_required: 'ไม่อนุมัติต้องใส่เหตุผลให้ลูกค้า',
  pay_no_link: 'ออเดอร์นี้ยังไม่เคยออกลิงก์ บันทึกเองไม่ได้', pay_use_found: 'ใช้ปุ่ม "พบเงินใน Payso แล้ว" (รีเฟรชหน้านี้)', pay_confirmed: 'Payso ยืนยันเงินแล้ว แก้เองไม่ได้ ถ้าจะคืนเงินให้ยกเลิกออเดอร์ก่อน', amount_locked: 'จ่ายผ่าน Payso แล้ว แก้ยอดไม่ได้',
  pay_unpaid: 'ยังไม่ได้รับเงิน แพ็กไม่ได้', pay_amount: 'ยอดออเดอร์ไม่ตรงกับเงินที่รับจริง แพ็กไม่ได้', pay_review: 'มีเรื่องเงิน Payso รอคนดู ปิดเรื่องนั้นก่อน', cancel_first: 'ยกเลิกออเดอร์ก่อน สต็อกจึงคืน แล้วค่อยกดคืนเงินแล้ว',
};

const when = (s: string) => new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(s));
const toastEl = $('[data-toast]'); let tt = 0;
const toast = (m: string, bad = false) => { clearTimeout(tt); toastEl.textContent = m; toastEl.className = `toast on${bad ? ' bad' : ''}`; tt = window.setTimeout(() => (toastEl.className = 'toast'), 3000); };
const errText = (e: unknown) => { const c = e instanceof RpcError ? e.code : e instanceof Error ? e.message : 'network'; return ERR[c] ?? `เกิดข้อผิดพลาด (${c})`; };

/** เรียกฟังก์ชันแอดมิน: แนบ token, หมดเวลาเข้าสู่ระบบ/ไม่มีสิทธิ์ = กลับหน้าล็อกอิน */
const call = authedRpc(token, (e) => showLogin(errText(e)), ['unauthorized', 'forbidden']);

// ---------- ล็อกอิน ----------
// ล็อกอินที่หน้าเดียวกับลูกค้า (/login/) แล้วระบบพากลับมาที่นี่ · ฟอร์มในหน้านี้เหลือไว้แจ้งกรณีบัญชีไม่มีสิทธิ์แอดมิน
const showLogin = (msg = '') => {
  if (!msg || msg === ERR.unauthorized) { location.replace('/login/?next=/admin/'); return; }
  $('[data-app]').hidden = true; $('[data-login]').hidden = false;
  const p = $('[data-login-err]'); p.hidden = !msg; p.textContent = msg;
};
const start = async () => {
  try {
    const ok = await call<boolean>('is_admin');
    if (!ok) { showLogin(ERR.forbidden); return; } // ไม่ออกจากระบบให้: ลูกค้าที่เผลอเข้ามายังล็อกอินอยู่ที่หน้าร้าน
  } catch { return; }
  $('[data-login]').hidden = true; $('[data-app]').hidden = false;
  const me = email() || '';
  $('[data-me]').textContent = me; $('[data-av]').textContent = me.slice(0, 1).toUpperCase();
  const first = location.hash.slice(1);
  if (new URLSearchParams(location.search).get('demo') === '1') dash.setDemo(true);
  setView(VIEWS[first] ? first : 'overview');
  await loadOrders(true);
  const o = new URLSearchParams(location.search).get('o');
  if (o) openOrder(o);
  health();
};
$<HTMLFormElement>('[data-login-form]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget as HTMLFormElement; const b = $<HTMLButtonElement>('button', f);
  const fd = new FormData(f); b.disabled = true;
  try { await signIn(String(fd.get('email')).trim(), String(fd.get('password'))); await start(); }
  catch (err) { showLogin(errText(err)); }
  finally { b.disabled = false; }
});
$('[data-logout]').addEventListener('click', async () => { await signOut(); showLogin(); });

// ---------- เมนู (แถบซ้าย · มือถือเป็นลิ้นชัก) ----------
const VIEWS: Record<string, string> = { overview: 'ภาพรวม', analytics: 'วิเคราะห์ราคาและยอดขาย', orders: 'ออเดอร์', customers: 'ลูกค้า', stock: 'สต็อก' };
const side = $('[data-side]');
const drawer = (open: boolean) => { document.body.classList.toggle('drawer-open', open); $('[data-menu]').setAttribute('aria-expanded', String(open)); if (open) $<HTMLButtonElement>('[data-view]', side).focus(); };
$('[data-menu]').addEventListener('click', () => drawer(true));
$('[data-scrim]').addEventListener('click', () => drawer(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('drawer-open')) drawer(false); });
const setCollapsed = (c: boolean) => { document.body.classList.toggle('rail', c); localStorage.setItem('adm-rail', c ? '1' : ''); $('[data-collapse]').setAttribute('aria-label', c ? 'ขยายเมนู' : 'ย่อเมนู'); };
setCollapsed(!!localStorage.getItem('adm-rail'));
$('[data-collapse]').addEventListener('click', () => setCollapsed(!document.body.classList.contains('rail')));
const setView = (v: string, arg?: string) => {
  document.querySelectorAll<HTMLElement>('[data-v]').forEach((s) => (s.hidden = s.dataset.v !== v));
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => { if (b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('[data-title]').textContent = VIEWS[v] ?? v;
  document.title = `${VIEWS[v] ?? v} · หลังบ้าน BetaOil`;
  if (location.hash.slice(1) !== v) history.replaceState(null, '', `${location.search}#${v}`);
  drawer(false);
  document.body.dataset.view = v;
  if (v === 'stock') loadStock();
  else if (v === 'orders') { if (arg !== undefined) { filter = arg; q = ''; $<HTMLInputElement>('[data-search] input').value = ''; loadOrders(true); } }
  else dash.show(v, arg);
  $('[data-main]').scrollTo?.({ top: 0 });
  window.scrollTo({ top: 0 });
};
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view!)));
$('[data-refresh]').addEventListener('click', () => { dash.reload(); loadOrders(true); health(); toast('โหลดข้อมูลล่าสุดแล้ว'); });

// ---------- รายการออเดอร์ ----------
let filter = 'new'; let q = ''; let rows: Row[] = []; let counts: Record<string, number> = {};
const FILTERS = ['new', 'refund', 'confirmed', 'packing', 'shipped', 'delivered', 'cancelled', ''];
const drawFilters = () => {
  const all = Object.entries(counts).reduce((s, [k, n]) => (k === 'refund' ? s : s + n), 0); // refund = คำขอคืนเงิน ไม่ใช่สถานะ
  $('[data-filters]').replaceChildren(...FILTERS.filter((f) => f !== 'refund' || counts.refund).map((f) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(f === filter && !q), class: (f === 'new' || f === 'refund') && counts[f] ? 'hot' : undefined }, f === 'refund' ? 'คำขอคืนเงิน' : f ? STATUS[f] : 'ทั้งหมด', h('b', {}, String(f ? counts[f] ?? 0 : all)));
    b.addEventListener('click', () => { filter = f; q = ''; $<HTMLInputElement>('[data-search] input').value = ''; loadOrders(true); });
    return b;
  }));
};
const card = (r: Row) => {
  const li = h('li');
  const b = h('button', { type: 'button', class: 'row' },
    h('span', { class: 'r1' }, h('strong', {}, r.order_no), h('span', { class: `st s-${r.status}` }, STATUS[r.status] ?? r.status), h('small', {}, when(r.created_at))),
    h('span', { class: 'r2' }, `${r.customer_name} · จ.${r.province}`),
    h('span', { class: 'r3' }, h('b', {}, baht(r.total)), ` · ${r.sets} ชุด · ${PAY[r.payment_method] ?? r.payment_method}`,
      r.payment_status === 'paid' ? h('span', { class: 'paid' }, 'ชำระแล้ว') : r.payment_status === 'slip_uploaded' ? h('span', { class: 'slip' }, 'มีสลิป') : null,
      r.tracking_no ? h('span', { class: 'trk' }, r.tracking_no) : null,
      r.refund_status === 'requested' || r.refund_status === 'approved' ? h('span', { class: 'slip' }, `คืนเงิน: ${REFUND[r.refund_status]}`) : null));
  b.addEventListener('click', () => openOrder(r.order_no));
  li.append(b); return li;
};
const loadOrders = async (reset = false) => {
  try {
    const before = reset ? null : rows.at(-1)?.id ?? null;
    const res = await call<{ orders: Row[]; counts: Record<string, number> | null }>('admin_list_orders', { p_status: q ? null : filter || null, p_q: q || null, p_before: before, p_limit: 50 });
    rows = reset ? res.orders : [...rows, ...res.orders]; counts = res.counts ?? {};
    drawFilters();
    const nb = $('[data-badge-new]'); nb.textContent = counts.new ? String(counts.new) : ''; nb.hidden = !counts.new;
    $('[data-list]').replaceChildren(...rows.map(card));
    $('[data-empty]').hidden = rows.length > 0;
    $('[data-more]').hidden = res.orders.length < 50;
  } catch (e) { toast(errText(e), true); }
};
$('[data-more]').addEventListener('click', () => loadOrders(false));
$<HTMLFormElement>('[data-search]').addEventListener('submit', (e) => { e.preventDefault(); q = String(new FormData(e.currentTarget as HTMLFormElement).get('q')).trim(); loadOrders(true); });
// รีเฟรชเองทุก 60 วินาทีเมื่อหน้าเปิดอยู่ (ไม่รีเฟรชตอนเปิดรายละเอียดค้างไว้)
setInterval(() => { if (document.visibilityState === 'visible' && !$<HTMLDialogElement>('[data-sheet]').open && !$('[data-app]').hidden && !dash.demo) { loadOrders(true); health(); } }, 60_000);

// ---------- รายละเอียด ----------
const sheet = $<HTMLDialogElement>('[data-sheet]');
let cur: Detail | null = null;
let curCard: CardPayment | null = null;
const isWebCard = (o: Detail) => o.channel === 'web' && o.payment_method === 'card';
/** ใบจ่ายบัตรของออเดอร์นี้ (ออเดอร์แบบอื่นไม่ถาม) */
const cardOf = (o: Detail) => (isWebCard(o) ? call<CardPayment | null>('admin_payment', { p_order_no: o.order_no }) : Promise.resolve(null));
const openOrder = async (no: string) => {
  try { const o = await call<Detail>('admin_get_order', { p_order_no: no }); curCard = await cardOf(o); cur = o; drawDetail(); if (!sheet.open) sheet.showModal(); history.replaceState(null, '', `?o=${cur.order_no}`); }
  catch (e) { toast(errText(e), true); }
};
sheet.addEventListener('close', () => { cur = null; history.replaceState(null, '', location.pathname); loadOrders(true); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

const act = async (fn: string, args: Record<string, unknown>, ok: string) => {
  if (!cur) return;
  try { const o = await call<Detail>(fn, { p_order_no: cur.order_no, ...args }); curCard = await cardOf(o); cur = o; drawDetail(); toast(ok); }
  catch (e) { toast(errText(e), true); }
};
const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast('คัดลอกแล้ว'); } catch { toast(t); } };

const drawDetail = () => {
  const o = cur!; const box = $('[data-detail]');
  const addr = `${o.customer_name}\n${telFmt(o.phone)}\n${o.address_line} ต.${o.subdistrict} อ.${o.district} จ.${o.province} ${o.postcode}`;
  const editable = ['new', 'confirmed', 'packing'].includes(o.status) && !(isWebCard(o) && o.payment_status === 'paid'); // จ่ายบัตรแล้ว ยอดล็อก

  // ปุ่มเปลี่ยนสถานะ: ส่งของต้องกรอกเลขพัสดุ · ยกเลิกต้องแตะ 2 ครั้ง + ใส่เหตุผล
  const actions = h('div', { class: 'acts' });
  for (const n of o.next) {
    if (n === 'shipped') {
      const f = h('form', { class: 'ship' },
        h('label', {}, 'ขนส่ง', h('select', { name: 'carrier' }, ...CARRIERS.map((c) => h('option', { value: c, selected: c === o.carrier }, c)), h('option', { value: '' }, 'อื่นๆ'))),
        h('label', {}, 'เลขพัสดุ', h('input', { name: 'tracking', required: true, autocomplete: 'off', autocapitalize: 'characters', value: o.tracking_no ?? '' })),
        h('button', { class: 'b primary', type: 'submit' }, ACTION.shipped)) as HTMLFormElement;
      f.addEventListener('submit', (e) => { e.preventDefault(); const d = new FormData(f); act('admin_set_status', { p_status: 'shipped', p_tracking_no: d.get('tracking'), p_carrier: d.get('carrier') }, 'บันทึกการส่งของแล้ว'); });
      actions.append(f);
    } else if (n === 'cancelled') {
      const f = h('form', { class: 'cancel' },
        h('input', { name: 'reason', placeholder: 'เหตุผลที่ยกเลิก (ไม่บังคับ)', maxlength: '300' }),
        h('button', { class: 'b danger', type: 'submit' }, ACTION.cancelled)) as HTMLFormElement;
      f.addEventListener('submit', (e) => {
        e.preventDefault(); const b = $<HTMLButtonElement>('button', f);
        if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = 'แตะอีกครั้งเพื่อยืนยันยกเลิก (คืนสต็อก)'; return; }
        act('admin_set_status', { p_status: 'cancelled', p_reason: new FormData(f).get('reason') }, 'ยกเลิกออเดอร์แล้ว');
      });
      actions.append(f);
    } else {
      const b = h('button', { type: 'button', class: 'b primary' }, ACTION[n] ?? n);
      b.addEventListener('click', () => act('admin_set_status', { p_status: n }, `เปลี่ยนเป็น "${STATUS[n]}" แล้ว`));
      actions.append(b);
    }
  }
  // แก้เลขพัสดุหลังส่งแล้ว (กรอกผิด)
  if (o.status === 'shipped') {
    const f = h('form', { class: 'ship fix' }, h('label', {}, 'แก้เลขพัสดุ', h('input', { name: 'tracking', value: o.tracking_no ?? '', required: true })), h('button', { class: 'b sm', type: 'submit' }, 'บันทึก')) as HTMLFormElement;
    f.addEventListener('submit', (e) => { e.preventDefault(); act('admin_set_status', { p_status: 'shipped', p_tracking_no: new FormData(f).get('tracking') }, 'แก้เลขพัสดุแล้ว'); });
    actions.append(f);
  }

  const amounts = h('form', { class: 'amt' },
    h('dl', {},
      h('div', {}, h('dt', {}, 'ยอดสินค้า'), h('dd', {}, baht(o.subtotal))),
      h('div', {}, h('dt', {}, 'ค่าส่ง'), h('dd', {}, editable ? h('input', { name: 'ship', type: 'number', min: '0', step: '0.01', value: String(o.shipping_fee), inputmode: 'decimal', 'aria-label': 'ค่าส่ง' }) : baht(o.shipping_fee))),
      o.cod_fee ? h('div', {}, h('dt', {}, 'ค่าเก็บปลายทาง'), h('dd', {}, baht(o.cod_fee))) : null,
      h('div', {}, h('dt', {}, 'ส่วนลด', o.promo_code ? h('small', {}, ` โค้ด ${o.promo_code}`) : null), h('dd', {}, editable ? h('input', { name: 'disc', type: 'number', min: '0', step: '0.01', value: String(o.discount), inputmode: 'decimal', 'aria-label': 'ส่วนลด' }) : `−${baht(o.discount)}`)),
      h('div', { class: 'tot' }, h('dt', {}, 'ยอดชำระ'), h('dd', {}, baht(o.total)))),
    editable ? h('button', { class: 'b sm', type: 'submit' }, 'บันทึกยอด') : null) as HTMLFormElement;
  amounts.addEventListener('submit', (e) => { e.preventDefault(); const d = new FormData(amounts); act('admin_set_amounts', { p_shipping_fee: Number(d.get('ship')), p_discount: Number(d.get('disc')) }, 'บันทึกยอดแล้ว'); });

  const pay = h('div', { class: 'pay' }, h('span', {}, `${PAY[o.payment_method] ?? o.payment_method} · `, h('b', { class: o.payment_status === 'paid' ? 'paid' : undefined }, PAYST[o.payment_status] ?? o.payment_status)));
  const webCard = isWebCard(o);
  // ลูกค้าอาจจ่ายด้วยวิธีที่ระบบมองไม่เห็น เช่น QR: ต้องมีคนเทียบ ระบบไม่ยกเลิกให้
  const unseen = webCard && curCard?.state === 'open' && o.payment_status === 'unpaid' && !!(curCard.said_paid_at || curCard.slow_sent_at);
  if (webCard) pay.append(h('p', { class: unseen || (curCard?.state === 'review' && !curCard.resolution) ? 'warn' : undefined }, curCard
    ? `${unseen ? `${curCard.said_paid_at ? 'ลูกค้าแจ้งว่าจ่ายแล้ว' : 'ลูกค้าเคยเปิดหน้า Payso ครบ 49 ชม. แล้ว'} แต่ระบบไม่พบเงิน เทียบในหน้า Payso รวมรายการ QR · พบ = กรอกยอดด้านล่าง ไม่พบ = ยกเลิกออเดอร์` : CARD_ST[curCard.state] ?? curCard.state}${curCard.reason ? `: ${CARD_WHY[curCard.reason] ?? curCard.reason}` : ''}${curCard.got_amount != null ? ` · Payso ยืนยัน ${baht(curCard.got_amount)}` : ''}${curCard.shop_amount != null ? ` · ร้านบันทึก ${baht(curCard.shop_amount)}` : ''}${curCard.got_amount != null || curCard.shop_amount != null ? '' : ` · ยอดตามลิงก์ ${baht(curCard.amount)}`}${curCard.got_ref ?? curCard.ref ? ` · เลข Payso ${curCard.got_ref ?? curCard.ref}` : ''}${curCard.conflict ? ` · ผลล่าสุด ${baht(curCard.conflict.amount)} เลข ${curCard.conflict.ref}` : ''}${curCard.resolution ? ` · ปิดเรื่องแล้ว (${curCard.resolution === 'accept' ? 'รับเงิน' : 'คืนเงินแล้ว'})` : ''}`
    : 'ลูกค้ายังไม่ได้เปิดหน้าจ่ายเงิน'));
  const canUndo = webCard && curCard?.shop_amount != null && curCard.got_amount == null && (o.status === 'new' || o.status === 'confirmed');
  const undo = () => { const b = h('button', { type: 'button', class: 'link' }, 'บันทึกผิด ย้อนเป็นยังไม่ชำระ'); b.addEventListener('click', () => act('admin_set_payment', { p_payment_status: 'unpaid' }, 'แก้สถานะการชำระเงินแล้ว')); return b; };
  if (webCard && curCard?.state === 'review' && !curCard.resolution) {
    // ต้องปิดเรื่องก่อน จึงจะแพ็กหรือบันทึกจ่ายเองได้ (ฐานข้อมูลบังคับ)
    const settle = (action: string, label: string, sure: string, done: string) => {
      const b = h('button', { type: 'button', class: 'b sm' }, label) as HTMLButtonElement;
      b.addEventListener('click', () => { if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = sure; return; } act('admin_pay_resolve', { p_action: action }, done); });
      return b;
    };
    const money = curCard.got_amount ?? curCard.shop_amount;
    const same = money === Number(o.total);
    const accept = o.status !== 'cancelled' && !['ref', 'ref_used', 'merchant'].includes(curCard.reason ?? '');
    if (accept) pay.append(settle('accept', same ? 'รับเงินนี้' : `รับเงินนี้ และปรับยอดออเดอร์เป็น ${baht(money!)}`, 'แตะอีกครั้ง: ยืนยันรับเงิน', 'รับเงินแล้ว แพ็กได้'));
    pay.append(settle('refund', 'คืนเงินใน Payso แล้ว', 'แตะอีกครั้ง: ยืนยันว่าคืนเงินแล้ว', 'บันทึกว่าคืนเงินแล้ว'));
    if (canUndo) pay.append(undo());
  } else if (webCard && o.payment_status === 'paid') {
    if (canUndo) pay.append(undo());
    else if (o.status !== 'cancelled') pay.append(h('p', {}, 'ถ้าจะคืนเงิน ให้ยกเลิกออเดอร์ก่อน'));
  } else if (webCard && o.payment_status === 'unpaid' && curCard?.ref) {
    const f = h('form', { class: 'pay' }, h('input', { name: 'amount', type: 'number', required: true, min: '0.01', step: '0.01', inputmode: 'decimal', placeholder: 'ยอดที่รับจริง (บาท)', 'aria-label': 'ยอดที่รับจริง (บาท)' }), h('button', { class: 'b sm', type: 'submit' }, 'พบเงินใน Payso แล้ว'),
      h('small', {}, `ค้นเลข ${curCard.ref} ในหน้า Payso แล้วกรอกยอดที่รับจริง`)) as HTMLFormElement;
    f.addEventListener('submit', (e) => { e.preventDefault(); act('admin_pay_found', { p_amount: Number(new FormData(f).get('amount')) }, 'บันทึกยอดที่รับแล้ว'); });
    pay.append(f);
  } else if (webCard) { /* ยังไม่เคยออกลิงก์ หรือคืนเงินแล้ว: ไม่มีอะไรให้บันทึก */
  } else if (o.payment_status !== 'paid') { const b = h('button', { type: 'button', class: 'b sm' }, 'ได้รับเงินแล้ว'); b.addEventListener('click', () => act('admin_set_payment', { p_payment_status: 'paid' }, 'บันทึกการชำระเงินแล้ว')); pay.append(b); }
  else { const b = h('button', { type: 'button', class: 'link' }, 'ย้อนเป็นยังไม่ชำระ'); b.addEventListener('click', () => act('admin_set_payment', { p_payment_status: 'unpaid' }, 'แก้สถานะการชำระเงินแล้ว')); pay.append(b); }

  const note = h('form', { class: 'note' }, h('label', {}, 'โน้ตของร้าน (ลูกค้าไม่เห็น)', h('textarea', { name: 'n', rows: '2', maxlength: '1000' }, o.admin_note ?? '')), h('button', { class: 'b sm', type: 'submit' }, 'บันทึกโน้ต')) as HTMLFormElement;
  note.addEventListener('submit', (e) => { e.preventDefault(); act('admin_set_note', { p_note: new FormData(note).get('n') }, 'บันทึกโน้ตแล้ว'); });

  // ---- คำขอคืนเงิน (บล็อกเดียว) ----
  let refund: HTMLElement | null = null;
  if (o.refund_status) {
    refund = h('section', { class: `refund r-${o.refund_status}` },
      h('h3', {}, 'คำขอคืนเงิน ', h('span', { class: 'st' }, REFUND[o.refund_status] ?? o.refund_status)),
      h('p', {}, `${REFUND_WHY[o.refund_reason ?? ''] ?? o.refund_reason ?? ''} · ยอด ${baht(o.total)}${o.refund_requested_at ? ` · ขอเมื่อ ${when(o.refund_requested_at)}` : ''}`),
      o.refund_detail ? h('p', { class: 'warn' }, `ลูกค้าแจ้ง: ${o.refund_detail}`) : null,
      o.refund_account ? h('p', { class: 'acct' }, 'โอนคืนที่: ', h('b', {}, o.refund_account), ' ') : null,
      !o.refund_account && (o.refund_status === 'requested' || o.refund_status === 'approved') ? h('p', { class: 'warn' }, 'ลูกค้ายังไม่ได้แจ้งบัญชี ขอทาง LINE หรือโทรถาม') : null,
      o.refund_note ? h('p', {}, `ข้อความถึงลูกค้า: ${o.refund_note}`) : null);
    if (o.refund_account) { const cb = h('button', { type: 'button', class: 'link' }, 'คัดลอก'); cb.addEventListener('click', () => copy(o.refund_account!)); refund.querySelector('.acct')!.append(cb); }
    if (o.refund_status === 'requested' || o.refund_status === 'approved') {
      const f = h('form', { class: 'rf' },
        h('label', {}, 'ข้อความถึงลูกค้า (ลูกค้าเห็นในหน้าติดตาม)', h('textarea', { name: 'note', rows: '2', maxlength: '300', placeholder: 'เช่น ส่งสินค้ากลับมาที่ร้าน ร้านออกค่าส่งให้' }, o.refund_note ?? '')),
        h('div', { class: 'acts' },
          h('button', { class: 'b primary', type: 'submit', value: 'refunded' }, 'โอนคืนแล้ว'),
          o.refund_status === 'requested' ? h('button', { class: 'b', type: 'submit', value: 'approved' }, 'อนุมัติ (ยังไม่โอน)') : null,
          h('button', { class: 'b danger', type: 'submit', value: 'rejected' }, 'ไม่อนุมัติ'))) as HTMLFormElement;
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const st = ((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value; if (!st) return;
        const b = (e as SubmitEvent).submitter as HTMLButtonElement;
        if (st !== 'approved' && !b.dataset.arm) { b.dataset.arm = '1'; b.textContent = st === 'refunded' ? 'แตะอีกครั้ง: ยืนยันว่าโอนแล้ว' : 'แตะอีกครั้งเพื่อยืนยัน'; return; }
        act('admin_set_refund', { p_status: st, p_note: new FormData(f).get('note') }, `คำขอคืนเงิน: ${REFUND[st]}`);
      });
      refund.append(f);
    }
  }

  const copyBtn = h('button', { type: 'button', class: 'b sm ghost' }, 'คัดลอกที่อยู่'); copyBtn.addEventListener('click', () => copy(addr));
  const close = h('button', { type: 'button', class: 'x', 'aria-label': 'ปิด' }, '✕'); close.addEventListener('click', () => sheet.close());

  box.replaceChildren(...[
    h('div', { class: 'd-head' }, h('h2', { id: 'd-no' }, o.order_no), h('span', { class: `st s-${o.status}` }, STATUS[o.status]), close),
    h('p', { class: 'd-meta' }, `สั่งเมื่อ ${when(o.created_at)} · ${o.channel === 'line' ? 'ผ่าน LINE' : 'หน้าเว็บ'}${o.lang === 'en' ? ' · หน้าภาษาอังกฤษ' : ''}`),
    o.status === 'cancelled' && o.cancel_reason ? h('p', { class: 'warn' }, `${o.cancelled_by === 'customer' ? 'ลูกค้ายกเลิกเอง' : 'เหตุผลที่ยกเลิก'}: ${o.cancel_reason}`) : null,
    refund,
    actions,
    h('section', {}, h('h3', {}, 'ลูกค้า'),
      h('p', { class: 'addr' }, addr),
      h('p', { class: 'cta' }, h('a', { class: 'b sm ghost', href: `tel:${o.phone}` }, 'โทร'), copyBtn),
      o.email ? h('p', {}, o.email) : null,
      o.note ? h('p', { class: 'warn' }, `หมายเหตุจากลูกค้า: ${o.note}`) : null),
    h('section', {}, h('h3', {}, 'สินค้า'),
      h('ul', { class: 'items' }, ...o.items.map((i) => h('li', {}, h('span', {}, `${i.label} × ${i.qty}`), h('b', {}, baht(i.line_total))))),
      amounts),
    h('section', {}, h('h3', {}, 'การชำระเงิน'), pay),
    h('section', {}, note),
    h('section', {}, h('h3', {}, 'ประวัติ'),
      h('ol', { class: 'events' }, ...[...o.events].reverse().map((ev) => h('li', {}, h('span', {}, (EVT[ev.type] ?? (() => ev.type))(ev.payload)), h('small', {}, `${when(ev.at)} · ${ev.actor.startsWith('admin') ? 'แอดมิน' : ev.actor === 'customer' ? 'ลูกค้า' : 'ระบบ'}`))))),
  ].filter((x): x is HTMLElement => !!x));
};

// ---------- สต็อก ----------
type Stock = { product_id: number; slug: string; name: string; on_hand: number | null; reserved_open: number };
const loadStock = async () => {
  try { drawStock(await call<Stock[]>('admin_stock')); } catch (e) { toast(errText(e), true); }
};
const drawStock = (list: Stock[]) => {
  $('[data-stock]').replaceChildren(...list.map((s) => {
    const f = h('form', { class: 'srow' },
      h('div', {}, h('strong', {}, s.name), h('small', {}, s.on_hand == null ? 'ไม่นับสต็อก' : `เหลือ ${s.on_hand} กล่อง · ออเดอร์ที่ยังไม่ส่ง ${s.reserved_open} กล่อง (ตัดไปแล้ว)`)),
      h('input', { name: 'n', type: 'number', min: '0', step: '1', inputmode: 'numeric', value: s.on_hand == null ? '' : String(s.on_hand), placeholder: 'ไม่นับ', 'aria-label': `จำนวนกล่อง ${s.name}` }),
      h('input', { name: 'note', placeholder: 'หมายเหตุ เช่น รับของล็อตใหม่', maxlength: '300', 'aria-label': 'หมายเหตุ' }),
      h('button', { class: 'b sm', type: 'submit' }, 'บันทึก')) as HTMLFormElement;
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const d = new FormData(f); const v = String(d.get('n')).trim();
      try { drawStock(await call<Stock[]>('admin_set_stock', { p_product_id: s.product_id, p_on_hand: v === '' ? null : Number(v), p_note: d.get('note') || null })); toast('บันทึกสต็อกแล้ว'); }
      catch (err) { toast(errText(err), true); }
    });
    return h('li', {}, f);
  }));
};

// ---------- สุขภาพระบบแจ้งเตือน ----------
const health = async () => {
  try {
    const j = await call<{ pending: number; dead: number; oldest_pending: string | null }>('admin_job_health');
    const late = j.oldest_pending && Date.now() - Date.parse(j.oldest_pending) > 10 * 60_000;
    const el = $('[data-health]');
    el.className = `health ${j.dead || late ? 'bad' : 'ok'}`;
    el.textContent = j.dead ? `แจ้งเตือนล้มเหลว ${j.dead}` : late ? `แจ้งเตือนค้าง ${j.pending}` : 'ระบบปกติ';
  } catch { /* ไม่สำคัญพอจะแจ้ง */ }
};

// ---------- แดชบอร์ด (ภาพรวม / วิเคราะห์ / ลูกค้า) ----------
const dash = initDashboard({ call, toast, errText, openOrder: (no) => openOrder(no), go: (v, arg) => setView(v, arg) });

// เริ่ม: มี session แล้วเข้าเลย ไม่มีก็แสดงหน้าล็อกอิน
token().then((t) => (t ? start() : showLogin()));
