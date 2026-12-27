// หนังสือแต่งตั้งตัวแทน (PDF จากโฮปฟูล) → รูปบนเว็บ: รูปย่อในการ์ด + รูปเต็มสำหรับอ่านเต็มจอ (DocViewer)
// รัน: npm run dealer-letter -- <ไฟล์.pdf> <ปี พ.ศ.>   เช่น npm run dealer-letter -- ~/letter.pdf 2570
// แล้วแก้ store.appointment ใน src/data/site.ts (year, period, letterImg) และปี/ช่วงเวลาภาษาอังกฤษใน src/i18n/data.ts
// ชื่อไฟล์มีปีต่อท้าย: ลูกค้าที่เคยเปิดเว็บจะไม่เห็นหนังสือปีเก่าค้างในเครื่อง · ต้องมีคำสั่ง pdftoppm (poppler)
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';

const [pdf, year] = process.argv.slice(2);
if (!pdf || !/^25\d\d$/.test(year ?? '')) { console.error('ใช้: npm run dealer-letter -- <ไฟล์.pdf> <ปี พ.ศ.>'); process.exit(1); }
const png = execFileSync('pdftoppm', ['-r', '220', '-f', '1', '-l', '1', '-png', pdf], { maxBuffer: 64 * 1024 * 1024 });
const out = `public/images/d/dealer-letter-${year}`;
for (const [suffix, width, avif, webp] of [['', 136, 60, 82], ['@3x', 204, 60, 82], ['-full', 1600, 60, 84]]) {
  const img = sharp(png).flatten({ background: '#fff' }).resize({ width });
  await img.clone().avif({ quality: avif }).toFile(`${out}${suffix}.avif`);
  const { height } = await img.clone().webp({ quality: webp }).toFile(`${out}${suffix}.webp`);
  console.log(`${out}${suffix} ${width}x${height}`);
}
