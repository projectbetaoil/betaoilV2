// ฟอนต์ของทั้งเว็บ อยู่ที่ไฟล์นี้ที่เดียว (เว็บ หลังบ้าน และข้อความในฉากเปิดตัว)
// ตอนนี้: ไทย = Noto Sans Thai · อังกฤษและตัวเลข = Arimo (ทรง Helvetica) เป็นฟอนต์ฟรี (SIL OFL 1.1) คู่ที่ใกล้ DB Helvethaica X ที่สุดที่ลองมา
//
// จะเปลี่ยนเป็น DB Helvethaica X (ต้องมีสิทธิ์ webfont ของโดเมนนี้ก่อน และห้ามเอาไฟล์ฟอนต์ขึ้น repo สาธารณะ):
//   1. python3 scripts/build-helvethaica.py "DB HELVETHAICA X.zip" src/fonts
//   2. import ไฟล์จาก '@/fonts/helvethaica-400.woff2?url' (400, 700, 800) แล้วแทน FACES ด้วย
//      { weight: '400', url: h400, preload: 'all' }, { weight: '700', url: h700, preload: 'all' }, { weight: '800', url: h800 }
import thai400 from '@fontsource/noto-sans-thai/files/noto-sans-thai-thai-400-normal.woff2?url';
import thai700 from '@fontsource/noto-sans-thai/files/noto-sans-thai-thai-700-normal.woff2?url';
import thai800 from '@fontsource/noto-sans-thai/files/noto-sans-thai-thai-800-normal.woff2?url';
import latin400 from '@fontsource/arimo/files/arimo-latin-400-normal.woff2?url';
import latin700 from '@fontsource/arimo/files/arimo-latin-700-normal.woff2?url';

interface Face { weight: '400' | '700' | '800'; url: string; range?: string; size?: number; preload?: 'th' | 'all' }

const THAI = 'U+02D7,U+0303,U+0331,U+0E01-0E5B,U+200C-200D,U+25CC';
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2000-200B,U+2010-206F,U+20AC,U+2122,U+2212';
// ไทยกับอังกฤษต้องมีน้ำหนักชุดเดียวกันทุกตัว ไม่งั้นเบราว์เซอร์จับคู่ไม่ได้แล้วไปใช้ฟอนต์ของเครื่อง
// size = ย่อตัวอังกฤษให้สูงได้ส่วนกับตัวไทย (%) · preload = โหลดล่วงหน้า: ทุกหน้า หรือเฉพาะหน้าไทย
const FACES: Face[] = [
  { weight: '400', url: thai400, range: THAI, preload: 'th' },
  { weight: '700', url: thai700, range: THAI, preload: 'th' },
  { weight: '800', url: thai800, range: THAI },
  { weight: '400', url: latin400, range: LATIN, size: 94, preload: 'all' },
  { weight: '700', url: latin700, range: LATIN, size: 94, preload: 'all' },
  { weight: '800', url: latin700, range: LATIN, size: 94 },
];

// ใส่ใน <style data-site-font> เสมอ: src/lib/split-css.mjs ถือว่า <style> เปล่าตัวแรกคือ CSS ของหน้า
/** @font-face ทั้งชุดในชื่อ family · scale = ย่อทั้งชุด (%) · boldFrom = น้ำหนักต่ำสุดที่ใช้ตัวหนา 700 */
export const fontCss = (family = 'BetaOil Sans', scale = 100, boldFrom = 700) => FACES.map(({ weight, url, range, size = 100 }) => {
  const adjust = Math.round(size * scale) / 100;
  return `@font-face{font-family:'${family}';src:url(${url}) format('woff2');font-weight:${weight === '700' && boldFrom < 700 ? `${boldFrom} 700` : weight};font-display:swap;${adjust === 100 ? '' : `size-adjust:${adjust}%;`}${range ? `unicode-range:${range}` : ''}}`;
}).join('');

/** ไฟล์ที่ควรโหลดล่วงหน้า ตัวอักษรจะไม่กระพริบหรือกระโดด */
export const fontPreloads = (lang: string) => FACES.filter((f) => f.preload === 'all' || f.preload === lang).map((f) => f.url);
