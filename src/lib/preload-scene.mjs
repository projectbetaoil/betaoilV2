// หน้าแรก: ใส่รายชื่อไฟล์โค้ดของฉากเปิดตัวไว้ที่ data-code ทำเองตอน build
// OpeningScene.astro ดึงทุกไฟล์พร้อมกันทันทีที่ภาพแรกมาถึง (ไม่ดึงก่อนหน้านั้น จะแย่งเน็ตกับภาพแรก)
// - เดิมโค้ดมาเป็นทอดๆ (หน้า > scene > unbox > three) เน็ตช้าเสียเวลารอทอดละครึ่งวินาที
// - โค้ดทุกไฟล์อยู่กับหน้าตั้งแต่ต้น เว็บอัปเดตระหว่างที่เปิดค้างไว้ก็ยังเล่นได้ครบ
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function preloadScene() {
  return {
    name: 'preload-scene',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir), assets = join(root, '_astro'), all = await readdir(assets);
        const first = all.filter((f) => /^scene\.[\w-]+\.js$/.test(f));
        if (first.length !== 1) throw new Error(`หาโค้ดฉากเปิดตัวไม่พบหรือมีหลายไฟล์: ${first}`);
        // แผนที่รีวิว: ใส่ชื่อไฟล์ไว้ให้หน้าแรกดึงมาก่อนเลื่อนถึง (ReviewGlobe.astro) · มีสองไฟล์ชื่อนี้ (ตัวแผนที่กับข้อมูล) ใช้ไฟล์ที่มีตัวแผนที่
        const globe = [];
        for (const f of all.filter((n) => /^reviewGlobe\.[\w-]+\.js$/.test(n))) if ((await readFile(join(assets, f), 'utf8')).includes('maplibregl-canvas')) globe.push(f);
        if (globe.length !== 1) throw new Error(`หาโค้ดแผนที่รีวิวไม่พบหรือมีหลายไฟล์: ${globe}`);
        const files = new Set(first);
        for (const f of files) for (const [, dep] of (await readFile(join(assets, f), 'utf8')).matchAll(/["'`]\.\/([\w.-]+\.js)["'`]/g)) if (all.includes(dep)) files.add(dep);
        const list = [...files].map((f) => `/_astro/${f}`).join(' ');
        // ตัวเดินเรื่องกับไฟล์ที่มันเรียกตรงๆ (ไม่รวม 3D): ทุกเครื่องใช้ จึงดึงพร้อมหน้าเลย มือถือเริ่มเล่นได้เร็วขึ้นหนึ่งถึงสองทอด
        const now = new Set(first);
        for (const f of now) for (const [, dep] of (await readFile(join(assets, f), 'utf8')).matchAll(/(?:^|[;}\s])import\s*(?:[^'"`();]*?from\s*)?["']\.\/([\w.-]+\.js)["']/g)) if (all.includes(dep)) now.add(dep);
        const eager = [...now].map((f) => `<link rel="modulepreload" href="/_astro/${f}">`).join('');
        for (const f of ['index.html', 'en/index.html']) {
          const file = join(root, f), html = await readFile(file, 'utf8'), at = html.split(' data-opening');
          if (at.length !== 2) throw new Error(`${f}: ไม่พบฉากเปิดตัว`);
          // ภาพแรกของฉากต้องมาก่อนใคร · ฟอนต์หัวข้อ (ตัวหนา 800) ใช้ใต้จอแรกเท่านั้น ไม่ต้องจองคิวเน็ตไว้ก่อน เบราว์เซอร์โหลดเองเมื่อถึงคิว
          const poster = /id="m0"[^>]*src="([^"]+)"/.exec(html)?.[1] ?? /src="([^"]*\/open-p\.[^"]+)"/.exec(html)?.[1];
          if (!poster) throw new Error(`${f}: ไม่พบภาพแรกของฉากเปิดตัว`);
          await writeFile(file, at.join(` data-code="${list}" data-opening`)
            .replace(/<link rel="preload" href="[^"]*line-seed-sans-th-thai-800[^"]*"[^>]*>/g, '')
            .replace(/(<meta charset[^>]*>)/i, `$1<link rel="preload" as="image" href="${poster}" media="(max-aspect-ratio:66/100)" fetchpriority="high">`)
            .replace('</head>', `${eager}</head>`)
            .replace(/(<section [^>]*)\sdata-rg(?=[\s>])/, `$1 data-code="/_astro/${globe[0]}" data-rg`));
        }
        logger.info(`ดึงโค้ดฉากเปิดตัวล่วงหน้า ${files.size} ไฟล์`);
      },
    },
  };
}
