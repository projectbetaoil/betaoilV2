// ภาพแผนที่ที่เห็นระหว่างรอแผนที่รีวิวโหลดบนหน้าแรก (public/images/reviews/map-poster.webp)
// ถ่ายจากแผนที่จริงบนจอมือถือ ไม่รวมหมุดรูปลูกค้า · ใช้: npm run build แล้ว npx astro preview แล้ว node scripts/globe-poster.mjs [ที่อยู่เว็บ]
// ทำใหม่เมื่อจำนวนรีวิวแต่ละจังหวัด (สีแผนที่) หรือสีแผนที่เปลี่ยน
import { chromium } from 'playwright';
import sharp from 'sharp';

const base = process.argv[2] ?? 'http://localhost:4321';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 393, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(`${base}/?q=mid#reviews`);
await page.locator('.rg-map').evaluate((el) => el.scrollIntoView({ block: 'center' }));
await page.waitForSelector('.rg.is-ready', { timeout: 40000 });
await page.waitForTimeout(2500);
await page.addStyleTag({ content: '.maplibregl-marker,.maplibregl-control-container,.maplibregl-popup,.rg-kl,.rg-card,.buybar,header.site,[data-chat-anchor],.chat-btn,dialog{visibility:hidden!important}' });
const png = await page.locator('.rg-map').screenshot();
const info = await sharp(png).webp({ quality: 72 }).toFile(new URL('../public/images/reviews/map-poster.webp', import.meta.url).pathname);
console.log(info.width, 'x', info.height, Math.round(info.size / 1024), 'KB');
await browser.close();
