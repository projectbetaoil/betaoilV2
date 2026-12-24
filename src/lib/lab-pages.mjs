// หน้าทดลองของทีมใน src/lab/ (/lab/3d/, /lab/design/ …): มีเฉพาะตอน npm run dev ไม่ขึ้นเว็บจริง
// สคริปต์ที่ต้องใช้หน้าพวกนี้จากเว็บที่ build แล้ว: PUBLIC_LAB=1 npm run build
import { readdirSync } from 'node:fs';

export function labPages() {
  return {
    name: 'lab-pages',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command !== 'dev' && !process.env.PUBLIC_LAB) return;
        for (const f of readdirSync('./src/lab').filter((n) => n.endsWith('.astro'))) injectRoute({ pattern: `/lab/${f.replace('.astro', '')}`, entrypoint: `./src/lab/${f}` });
      },
    },
  };
}
