// มือถือรุ่นเก่า: เติม CSS สำรองให้เองตอน build เขียน svh / dvh / color-mix ในคอมโพเนนต์ได้ตามปกติ
// เครื่องที่ไม่รู้จักค่าเหล่านี้ (iOS ต่ำกว่า 15.4 / Chrome ต่ำกว่า 108 · color-mix: iOS ต่ำกว่า 16.2 / Chrome ต่ำกว่า 111) จะทิ้งทั้งบรรทัด
// ความสูงฉาก สีพื้น และสีตัวหนังสือจึงหายไป · กฎสำรองอยู่ใน @supports not (…) เครื่องรุ่นใหม่ข้ามไป หน้าตาจึงเหมือนเดิมทุกจุด
// (เขียนค่าสำรองไว้บรรทัดก่อนหน้าไม่ได้ผล เพราะบรรทัดที่มี var() จะถูกทิ้งตอนคำนวณค่า ไม่ย้อนไปใช้บรรทัดก่อน)
// - svh / dvh / lvh ใช้ --vh (1% ของความสูงจอจริง ดู vhScript) · color-mix ใช้สีที่มีสัดส่วนมากกว่าในสองสี
// - @container ใช้ความกว้างจอแทนความกว้างกล่องแม่ (หน้าสินค้ากล่องแม่กว้างเต็มจออยู่แล้ว)
// - cqw / cqh เติมให้เองไม่ได้ เพราะขึ้นกับกล่องแม่ เขียน @supports not (width: 1cqw) ไว้ในคอมโพเนนต์นั้น
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { statements } from './split-css.mjs';

/** แยกข้อความด้วยตัวคั่น โดยไม่ตัดในวงเล็บหรือในเครื่องหมายคำพูด */
function split(text, sep) {
  const out = []; let depth = 0, quote = '', at = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') { i++; continue; }
    if (quote) { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === sep && !depth) { out.push(text.slice(at, i)); at = i + 1; }
  }
  return [...out, text.slice(at)];
}

/** color-mix(in srgb, A 14%, B) → สีที่มีสัดส่วนมากกว่า */
export function unmix(value) {
  for (let at; (at = value.lastIndexOf('color-mix(')) >= 0;) {
    let end = at + 10;
    for (let depth = 1; depth; end++) {
      if (end >= value.length) throw new Error(`color-mix วงเล็บไม่ครบ: ${value}`);
      if (value[end] === '(') depth++; else if (value[end] === ')') depth--;
    }
    const [a, b] = split(value.slice(at + 10, end - 1), ',').slice(1).map((s) => {
      const m = /^(.*?)\s+([\d.]+)%$/.exec(s.trim());
      return { color: m ? m[1] : s.trim(), part: m ? +m[2] : null };
    });
    const part = a.part ?? (b.part === null ? 50 : 100 - b.part);
    value = value.slice(0, at) + (part >= 50 ? a : b).color + value.slice(end);
  }
  return value;
}

const VH = /(?<![\w.-])(-?(?:\d+\.?\d*|\.\d+))[sdl]vh\b/g;
const KINDS = [
  ['(height:1svh)', (v) => v.replace(VH, 'calc(var(--vh,1vh)*$1)')],
  ['(color:color-mix(in srgb,red,red))', unmix],
];

/** เติมกฎสำรองต่อท้ายกฎที่ใช้ค่าใหม่ ลำดับของกฎอื่นคงเดิม */
export function addFallbacks(css) {
  return statements(css).map((s) => {
    const at = s.indexOf('{');
    if (at < 0 || !/[sdl]vh\b|color-mix\(|@container/.test(s)) return s;
    const head = s.slice(0, at), body = s.slice(at + 1, -1);
    if (/^\s*@(media|supports|container|layer)\b/.test(head)) {
      const inner = addFallbacks(body);
      // (width<=959px) เป็นแบบที่เครื่องเก่าอ่านไม่ออก ต้องเขียนเป็น (max-width:959px)
      const size = /^\s*@container\s*(\(.*)$/s.exec(head)?.[1].replace(/\((width|height)\s*(<|>)=\s*/g, (_, side, c) => `(${c === '<' ? 'max' : 'min'}-${side}:`);
      return `${head}{${inner}}` + (size ? `@supports not (width:1cqw){@media ${size}{${inner}}}` : '');
    }
    if (/^\s*@/.test(head)) return s; // @keyframes / @font-face: ใส่ @supports ข้างในไม่ได้
    const decls = split(body, ';');
    return s + KINDS.map(([test, old]) => {
      const changed = decls.map((d) => [d, old(d)]).filter(([d, o]) => d !== o).map(([, o]) => o);
      return changed.length ? `@supports not ${test}{${head}{${changed.join(';')}}}` : '';
    }).join('');
  }).join('');
}

export function oldCss() {
  return {
    name: 'old-css',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir); let files = 0;
        for (const f of await readdir(root, { recursive: true })) {
          if (!/\.(html|css)$/.test(f)) continue;
          const file = join(root, f), text = await readFile(file, 'utf8');
          if (/:-(webkit|moz)-any\(/.test(text)) throw new Error(`${f}: :is() ถูกแปลงเป็น :-webkit-any() น้ำหนักของกฎเปลี่ยน ดู LEGACY ใน astro.config.mjs`);
          const out = f.endsWith('.css') ? addFallbacks(text) : text.replace(/(<style[^>]*>)([^]*?)(<\/style>)/g, (_, a, css, b) => a + addFallbacks(css) + b);
          if (out !== text) { await writeFile(file, out); files++; }
        }
        logger.info(`เติม CSS สำรองสำหรับมือถือรุ่นเก่า ${files} ไฟล์`);
      },
    },
  };
}
