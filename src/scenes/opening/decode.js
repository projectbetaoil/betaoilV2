// แตกไฟล์ภาพของฉาก 3D ในเธรดแยก: การพลิกภาพและแปลงสีของภาพใหญ่ทำให้หน้าเว็บค้างถ้าทำในเธรดหลัก
// ไฟล์นี้ใช้ได้สองทาง: เป็น worker (ปกติ) หรือเรียก work() ตรงๆ เมื่อเบราว์เซอร์เก่าใช้ worker ไม่ได้
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function half(x) {                                  // เลขทศนิยม 16 บิต (ค่าเดียวกับ THREE.DataUtils.toHalfFloat)
  f32[0] = Math.min(65504, x); const m = u32[0] & 0x7fffff, e = (u32[0] >> 23 & 255) - 127;
  return e < -24 ? 0 : e < -14 ? (0x400 >> (-e - 14)) + (m >> (-e - 1)) : (e + 15 << 10) + (m >> 13);
}
// แสงสตูดิโอ: ครึ่งบนของภาพ = สี ครึ่งล่าง = เลขยกกำลังของความสว่าง
async function light(blob) {
  const b = await createImageBitmap(blob, { colorSpaceConversion: 'none' }), w = b.width, h = b.height / 2;
  const c = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h * 2 }) : new OffscreenCanvas(w, h * 2);
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); b.close();
  const d = g.getImageData(0, 0, w, h * 2).data, len = w * h * 4, data = new Uint16Array(len), tab = new Map();
  for (let k = 0; k < len; k += 4) {
    const e = d[len + k]; let T = tab.get(e); if (!T) { T = new Uint16Array(256); if (e) for (let v = 0; v < 256; v++) T[v] = half(v / 255 * 2 ** (e - 128)); tab.set(e, T); }
    data[k] = T[d[k]]; data[k + 1] = T[d[k + 1]]; data[k + 2] = T[d[k + 2]]; data[k + 3] = 15360;
  }
  return { data, w, h };
}
export const work = (blob, opt) => opt === 'light' ? light(blob) : opt ? createImageBitmap(blob, opt) : createImageBitmap(blob);
if (typeof document === 'undefined') self.onmessage = async ({ data: { id, blob, opt } }) => {
  try { const out = await work(blob, opt); /** @type {any} */(self).postMessage({ id, out }, ['data' in out ? out.data.buffer : out]); }
  catch { self.postMessage({ id }); }
};
