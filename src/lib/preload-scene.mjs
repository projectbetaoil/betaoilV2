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
        const files = new Set(first);
        for (const f of files) for (const [, dep] of (await readFile(join(assets, f), 'utf8')).matchAll(/["'`]\.\/([\w.-]+\.js)["'`]/g)) if (all.includes(dep)) files.add(dep);
        const list = [...files].map((f) => `/_astro/${f}`).join(' ');
        for (const f of ['index.html', 'en/index.html']) {
          const file = join(root, f), html = await readFile(file, 'utf8'), at = html.split(' data-opening');
          if (at.length !== 2) throw new Error(`${f}: ไม่พบฉากเปิดตัว`);
          await writeFile(file, at.join(` data-code="${list}" data-opening`));
        }
        logger.info(`ดึงโค้ดฉากเปิดตัวล่วงหน้า ${files.size} ไฟล์`);
      },
    },
  };
}
