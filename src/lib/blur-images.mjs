// ภาพเบลอระหว่างรอโหลด: ย่อภาพจริงเหลือกว้าง 16 จุด (ราว 100-200 ไบต์) ฝังมากับหน้า ขยายเต็มช่องจึงเห็นเป็นภาพเบลอของภาพนั้นทันที
// - ทำเองตอน build กับทุก <img> ในหน้า ที่มีไฟล์อยู่ในเว็บ ไม่ต้องใส่อะไรเพิ่มในคอมโพเนนต์ (ตอน npm run dev จะไม่เห็นภาพเบลอ)
// - ภาพจริงมาถึงแล้ว blurScript ใน inline-scripts.mjs เอาภาพเบลอออก · หน้าตาอยู่ใน styles/global.css (img[data-lq])
// - ข้าม: ภาพจิ๋วกว้างไม่เกิน 64 จุด · ไม่อยากให้ภาพไหนเบลอ ใส่ data-no-lq
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tiny = async (file, width) => {
  const { default: sharp } = await import('sharp');
  const b = await sharp(file).resize({ width }).webp({ quality: 20, alphaQuality: 20, effort: 6 }).toBuffer();
  return `url(data:image/webp;base64,${b.toString('base64')})`;
};
/** ภาพเบลอของไฟล์ใน public/ สำหรับภาพพื้นหลังใน CSS (ใช้ใน frontmatter) คืนค่า url(data:...) */
export const blurOf = (src) => tiny(join(process.cwd(), 'public', src), 16);

const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

export function blurImages() {
  return {
    name: 'blur-images',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir), made = new Map();
        const get = (src, w) => { const k = `${w} ${src}`; if (!made.has(k)) made.set(k, tiny(join(root, decodeURIComponent(src)), w).catch(() => null)); return made.get(k); };
        const pages = (await readdir(root, { recursive: true })).filter((f) => f.endsWith('.html') && !/^(admin|lab)\b/.test(f));
        let n = 0;
        for (const f of pages) {
          const html = await readFile(join(root, f), 'utf8'), out = []; let at = 0;
          for (const m of html.matchAll(/<img\s[^>]*>/g)) {
            const tag = m[0], src = attr(tag, 'src') ?? (attr(tag, 'data-srcset') && attr(tag, 'data-src')), w = +(attr(tag, 'width') ?? 0), first = /^m[01]$/.test(attr(tag, 'id') ?? '');
            if (!src?.startsWith('/') || src.startsWith('//') || /\.svg/.test(src) || (w && w <= 64) || (!w && !first) || /\sdata-(no-)?lq/.test(tag)) continue;
            const lq = await get(src.split('?')[0], first ? 32 : 16); if (!lq) continue;
            const style = attr(tag, 'style'), v = `--lq:${lq}`;
            out.push(html.slice(at, m.index), style === undefined ? tag.replace('<img', `<img data-lq style="${v}"`) : tag.replace(/\sstyle="/, ` data-lq style="${v};`));
            at = m.index + tag.length; n++;
          }
          if (at) await writeFile(join(root, f), out.join('') + html.slice(at));
        }
        if (!n) logger.warn('ไม่ได้ใส่ภาพเบลอเลย: เปิด sharp ไม่ได้ หรือไม่พบภาพ');
        else logger.info(`ใส่ภาพเบลอ ${n} จุด ใน ${pages.length} หน้า`);
      },
    },
  };
}
