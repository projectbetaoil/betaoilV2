// หาลิงก์ภายในเว็บที่พาไปหน้าที่ไม่มี (404) จากไฟล์ที่ build แล้วใน dist/
// ใช้: npm run build && npm run check:links · ตรวจ href ทุกตัว รวม hreflang, canonical และปุ่มสลับภาษา
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';
if (!existsSync(DIST)) { console.error('ไม่มีโฟลเดอร์ dist: รัน npm run build ก่อน'); process.exit(1); }
// ที่อยู่เว็บอ่านจาก canonical ของหน้าแรก (เปลี่ยนได้ตามที่ deploy)
const SITE_URL = new URL(readFileSync(join(DIST, 'index.html'), 'utf8').match(/rel="canonical" href="([^"]+)"/)[1]).origin;
const pages = readdirSync(DIST, { recursive: true }).map(String).filter((f) => f.endsWith('.html') && f !== '404.html'); // หน้า 404 มี canonical เป็น /404/ ซึ่งไม่ใช่หน้าจริงอยู่แล้ว
const isFile = (p) => existsSync(p) && statSync(p).isFile();
const found = (path) => isFile(join(DIST, path)) || isFile(join(DIST, path, 'index.html'));

const broken = new Map(); // ลิงก์ → หน้าที่มีลิงก์นี้
let count = 0;
for (const page of pages) {
  const html = readFileSync(join(DIST, page), 'utf8').replace(/<script\b[\s\S]*?<\/script>/g, '');
  for (const [, , raw] of html.matchAll(/<(?:a|link)\b[^>]*?\shref=(["'])(.*?)\1/g)) {
    const url = new URL(raw.replaceAll('&amp;', '&'), `${SITE_URL}/${page.replace(/index\.html$/, '')}`);
    if (url.origin !== SITE_URL) continue;
    count++;
    if (!found(decodeURIComponent(url.pathname))) broken.set(url.pathname, [...(broken.get(url.pathname) ?? []), page]);
  }
}
for (const [link, from] of broken) console.error(`✗ ${link}  (จาก ${[...new Set(from)].slice(0, 3).join(', ')}${from.length > 3 ? ` และอีก ${from.length - 3} จุด` : ''})`);
console.log(`ตรวจ ${count} ลิงก์ใน ${pages.length} หน้า: เสีย ${broken.size} ที่อยู่`);
process.exit(broken.size ? 1 : 0);
