// หน้าแรก: ย้าย CSS ของแต่ละส่วนจากหัวเอกสารไปวางไว้หน้าส่วนนั้น ทำเองตอน build
// เดิมเบราว์เซอร์ต้องอ่าน CSS ของทั้งหน้า (ราว 220 KB) ให้จบก่อนวาดภาพแรก ตอนนี้อ่านเฉพาะของหัวเว็บกับฉากเปิดตัวก่อน
// - ย้ายเฉพาะกฎที่ผูกกับคอมโพเนนต์เดียว (data-astro-cid-…) ซึ่งโผล่ครั้งแรกใต้ฉากเปิดตัว · กฎอื่นทุกข้ออยู่ที่เดิม
// - CSS มาก่อนส่วนของตัวเองเสมอ จึงไม่มีจังหวะที่เห็นหน้าเปล่าๆ ไม่มีสไตล์
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** แยก CSS เป็นข้อระดับบนสุด (กฎหนึ่งข้อ หรือ @media ทั้งก้อน) */
export function statements(css) {
  const out = []; let depth = 0, at = 0, quote = '';
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\\') { i++; continue; }
    if (quote) { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '/' && css[i + 1] === '*') i = css.indexOf('*/', i + 2) + 1;
    else if (c === '{') depth++;
    else if ((c === '}' && --depth === 0) || (c === ';' && !depth)) { out.push(css.slice(at, i + 1)); at = i + 1; }
  }
  if (depth || quote) throw new Error('อ่าน CSS ไม่ครบวงเล็บ');
  return [...out, css.slice(at)];
}

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
/** ตำแหน่งเริ่มและจบของก้อนระดับบนสุดใน body (ใน main นับลูกของ main แทน) */
function blocks(html) {
  const tag = /<!--[^]*?-->|<(script|style|textarea|title)\b[^]*?<\/\1>|<(\/?)([a-z][\w-]*)(?:"[^"]*"|'[^']*'|[^>"'])*?(\/?)>/gi;
  tag.lastIndex = html.indexOf('<body');
  const out = [], stack = []; let start = 0;
  const top = () => (stack.length === 1 || (stack.length === 2 && stack[1] === 'main'));
  for (let m; (m = tag.exec(html));) {
    const name = m[3]?.toLowerCase();
    if (!name || VOID.test(name) || m[4]) continue;
    if (!m[2]) { if (top() && name !== 'main') start = m.index; stack.push(name); continue; }
    if (stack.pop() !== name) throw new Error(`แท็กไม่ครบคู่ที่ ${name}`);
    if (!stack.length) return out;
    if (top() && name !== 'main') out.push([start, tag.lastIndex]);
  }
  throw new Error('ไม่พบท้าย body');
}

export function splitCss() {
  return {
    name: 'split-css',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        for (const f of ['index.html', 'en/index.html']) {
          const file = join(fileURLToPath(dir), f), html = await readFile(file, 'utf8');
          const open = html.indexOf('<style>'), end = html.indexOf('</style>', open), all = blocks(html);
          const hero = all.findIndex(([a, b]) => html.slice(a, b).includes('data-opening'));
          if (open < 0 || open > html.indexOf('<body') || hero < 0) throw new Error(`${f}: ไม่พบ CSS หรือฉากเปิดตัว`);
          const home = new Map(), head = [], moved = new Map(); let n = 0;
          const blockOf = (id) => { if (!home.has(id)) home.set(id, all.findIndex(([a, b]) => html.slice(a, b).includes(`data-astro-cid-${id}`))); return home.get(id); };
          const put = (i, css) => { if (i > hero) { moved.set(i, (moved.get(i) ?? '') + css); n += css.length; } else head.push(css); };
          // @media ที่รวมกฎของหลายส่วนไว้ด้วยกัน: แยกเป็นของใครของมัน ลำดับในส่วนเดียวกันคงเดิม
          const share = (s, wrap) => {
            const ids = new Set([...s.matchAll(/data-astro-cid-(\w+)/g)].map((m) => m[1])), at = s.indexOf('{');
            if (/^@(media|supports|container|layer)\b/.test(s) && at > 0 && ids.size) {
              for (const r of statements(s.slice(at + 1, -1))) if (r) share(r, (x) => wrap(`${s.slice(0, at)}{${x}}`));
            } else put(ids.size === 1 && !s.startsWith('@') ? blockOf([...ids][0]) : -1, wrap(s));
          };
          for (const s of statements(html.slice(open + 7, end))) if (s) share(s, (x) => x);
          let out = html.slice(0, open + 7) + head.join(''), at = end;
          for (const [i, css] of [...moved].sort((a, b) => a[0] - b[0])) { out += html.slice(at, all[i][0]) + `<style>${css}</style>`; at = all[i][0]; }
          await writeFile(file, out + html.slice(at));
          logger.info(`${f}: ย้าย CSS ${Math.round(n / 1024)} KB จาก ${Math.round((end - open) / 1024)} KB ไปไว้หน้าส่วนของตัวเอง ${moved.size} จุด`);
        }
      },
    },
  };
}
