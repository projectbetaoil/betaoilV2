// ธงพริ้วที่ติดเหรียญรางวัล: จำลองผืนผ้า 3 มิติ คิดแสงเงาจากรอยพับจริง แล้วบันทึกเป็นภาพโปร่งใส
// ใช้: node scripts/awards-flags.mjs → public/images/design/awards/flag-us|ch(.avif|.webp)
// สีหม่นอมทองกว่าสีธงมาตรฐานเล็กน้อย เพื่อให้กลืนกับเหรียญโลหะบนพื้นมืด
import sharp from 'sharp';

const OUT = new URL('../public/images/design/awards/', import.meta.url).pathname;
const W = 960, H = 720;             // ผืนวาด (ย่อเหลือ 1/4 ตอนบันทึก)
const FW = 740, FH = 470;           // ขนาดผ้า
const red = [168, 30, 44], blue = [34, 46, 92], ivory = [246, 238, 220], swiss = [196, 30, 34];

const star = (x, y, r) => {         // ดาวห้าแฉก
  const a = Math.atan2(x, -y), d = Math.hypot(x, y), k = Math.PI / 5;
  const m = Math.abs(((a % (2 * k)) + 3 * k) % (2 * k) - k);
  return d * (Math.cos(m) + Math.sin(m) * 1.38) < r;
};
const us = (u, v) => {
  if (u < 0.4 && v < 7 / 13) {
    const row = Math.min(8, Math.floor((v / (7 / 13)) * 9)), n = row % 2 ? 5 : 6;
    const cw = 0.4 / 6.2, x0 = (0.4 - n * cw) / 2;
    const c = Math.floor((u - x0) / cw);
    if (c < 0 || c >= n) return blue;
    const dx = (u - x0 - (c + 0.5) * cw) * FW, dy = (v - ((row + 0.5) / 9) * (7 / 13)) * FH;
    return star(dx, dy, 12) ? ivory : blue;
  }
  return Math.floor(v * 13) % 2 ? ivory : red;
};
const ch = (u, v) => {
  const x = Math.abs(u - 0.5) * FW, y = Math.abs(v - 0.5) * FH, arm = (FH * 3) / 32, len = (FH * 10) / 32;
  return (x < arm && y < len) || (y < arm && x < len) ? ivory : swiss;
};

// รูปผ้า: ด้านเสา (ซ้าย) นิ่ง ปลายธงพริ้วมากขึ้น รอยพับเฉียง
const cloth = (phase) => (u, v) => {
  const amp = 14 + 44 * Math.pow(u, 0.8);
  const z = amp * Math.sin(2 * Math.PI * (1.3 * u - 0.22 * v) + phase) + 0.3 * amp * Math.sin(2 * Math.PI * (2.3 * u + 0.35 * v) + 1.1);
  return [105 + u * FW * 0.98 + 0.28 * z + 14 * v * (1 - u), 105 + v * FH * (1 - 0.05 * u) - 0.62 * z + 26 * u * u, z * 2.1];
};
const norm = (a) => { const l = Math.hypot(...a); return a.map((n) => n / l); };
const L = norm([-0.45, -0.55, 0.9]), HV = norm([L[0], L[1], L[2] + 1]);

// phase เลื่อนรอยพับ: ธงสวิสให้กากบาทตกในส่วนที่โดนแสง
for (const [name, paint, phase] of [['us', us, 0.5], ['ch', ch, 2.6]]) {
  const pos = cloth(phase);
  const rgb = new Float32Array(W * H * 3), depth = new Float32Array(W * H).fill(-1e9), cov = new Uint8Array(W * H);
  const NU = 2200, NV = 1500, e = 0.002;
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    const u = (i + 0.5) / NU, v = (j + 0.5) / NV, p = pos(u, v);
    const o = Math.floor(p[1]) * W + Math.floor(p[0]);
    if (o < 0 || o >= W * H || p[2] < depth[o]) continue;
    const a = pos(u + e, v), b = pos(u, v + e), s = a.map((n, k) => n - p[k]), t = b.map((n, k) => n - p[k]);
    const n = norm([s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]);
    const dif = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    const spec = Math.pow(Math.max(0, n[0] * HV[0] + n[1] * HV[1] + n[2] * HV[2]), 26) * 0.2;
    const hem = Math.min(u * FW, (1 - u) * FW, v * FH, (1 - v) * FH) < 7 ? 0.82 : 1;   // ชายผ้าเย็บ
    const lit = (0.48 + 0.64 * dif) * hem, c = paint(u, v);
    depth[o] = p[2]; cov[o] = 1;
    // แสงอมทอง เงาอมน้ำตาล
    rgb[o * 3] = c[0] * lit * 1.03 + 255 * spec; rgb[o * 3 + 1] = c[1] * lit * 0.99 + 232 * spec; rgb[o * 3 + 2] = c[2] * lit * 0.93 + 180 * spec;
  }
  const px = Buffer.alloc(W * H * 4), sh = Buffer.alloc(W * H * 4);
  for (let o = 0; o < W * H; o++) if (cov[o]) {
    for (let k = 0; k < 3; k++) px[o * 4 + k] = Math.min(255, rgb[o * 3 + k]);
    px[o * 4 + 3] = 255; sh[o * 4 + 3] = 150;
  }
  const raw = { raw: { width: W, height: H, channels: 4 } };
  const shadow = await sharp(sh, raw).blur(14).png().toBuffer();
  const big = await sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } })
    .composite([{ input: shadow, left: 0, top: 0 }, { input: await sharp(px, raw).png().toBuffer() }]).png().toBuffer();
  const small = sharp(big).resize(W / 4, H / 4, { kernel: 'lanczos3' });
  await small.clone().webp({ quality: 88, alphaQuality: 95 }).toFile(`${OUT}flag-${name}.webp`);
  await small.clone().avif({ quality: 70 }).toFile(`${OUT}flag-${name}.avif`);
  if (process.env.BIG) await sharp(big).flatten({ background: '#777' }).toFile(`${process.env.BIG}/flag-${name}.png`);
}
