// เบอร์โทรไทย: ใช้ร่วมกันทุกช่องในเว็บ (ชำระเงิน ค้นคำสั่งซื้อ บัญชีของฉัน)
// มือถือ 06/08/09 + 8 หลัก (รวม 10) · บ้าน 02–05/07 + 7 หลัก (รวม 9, 06 คือมือถือ) · พิมพ์เกิน/ตัวอักษร ถูกตัดทิ้งทันที
export const telDigits = (s: string) => {
  const d = s.replace(/\D/g, '');
  return d.slice(0, /^0[2-57]/.test(d) ? 9 : 10);
};

/** จัดรูป 081-234-5678 (มือถือ) / 02-123-4567 (กรุงเทพฯ) / 053-123-456 (ต่างจังหวัด) */
export const fmtTel = (s: string) => {
  const d = telDigits(s);
  const a = d.startsWith('02') ? 2 : 3;
  return d.length > a + 3 ? `${d.slice(0, a)}-${d.slice(a, a + 3)}-${d.slice(a + 3)}` : d.length > a ? `${d.slice(0, a)}-${d.slice(a)}` : d;
};

/** เบอร์ที่โทรได้จริง: ขึ้นต้น 0 ตามด้วยรหัสพื้นที่/เครือข่าย ไม่ใช่เลขซ้ำทั้งเบอร์ (เช่น 000-000-0000) */
export const telOk = (s: string) => {
  const d = s.replace(/\D/g, '');
  return /^0(?:[689]\d{8}|[2-57]\d{7})$/.test(d) && !/^0(\d)\1+$/.test(d);
};

/** ผูกกับช่องกรอก: กรองเหลือตัวเลข จำกัด 10 หลัก จัดขีดให้ระหว่างพิมพ์ (เคอร์เซอร์ไม่กระโดด) */
export const bindTel = (el: HTMLInputElement) => {
  el.removeAttribute('maxlength'); el.inputMode = 'numeric'; // ตัดที่ telDigits แทน วางเบอร์ที่มีช่องว่าง/ขีดได้
  const fix = () => {
    const before = el.value; const at = el.selectionStart ?? before.length;
    const nBefore = telDigits(before.slice(0, at)).length; // ตัวเลขก่อนเคอร์เซอร์
    const v = fmtTel(before);
    if (v === before) return;
    el.value = v;
    let pos = 0, n = 0; while (pos < v.length && n < nBefore) { if (/\d/.test(v[pos])) n++; pos++; }
    if (document.activeElement === el) el.setSelectionRange(pos, pos);
  };
  el.addEventListener('input', fix);
  if (el.value) fix();
};
