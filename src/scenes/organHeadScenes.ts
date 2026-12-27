// ศีรษะผ่าครึ่งด้านข้าง (หน้าหันซ้าย): กะโหลก สมอง โพรงจมูก ลิ้น คอ หลอดลม หลอดอาหาร กระดูกคอ
// ใช้กับ คัดจมูก ไอแห้ง ปวดหัว มึนหัว (ลูกค้าขอ 27 ธ.ค. 2569 "ทำให้ดูเข้าใจง่ายและสวยกว่านี้") กติกาเดียวกับ organSignScenes.ts
import { N, blob, mix, path, spark, trace, type Scene } from './organVesselScenes';
import { dot, fill, glow, line, rays, shape } from './organSignScenes';
type G = CanvasRenderingContext2D;
const T = (P: number[][]) => trace(P.map(([x, y]) => [x, y, 0]));
const rgba = (c: number[], a: number) => `rgb(${c.join(' ')} / ${a})`;
const fade = (u: number, k = 6) => Math.min(1, u * k, (1 - u) * k);

const face = (g: G) => { blob(g, [
  [-.12, -1.14], [.4, -1.14], [.84, -.9], [1.04, -.46], [.98, -.04], [.82, .24], [.76, .5], [.8, .8], [.92, 1.12], [.92, 1.12],
  [.04, 1.12], [.04, 1.12], [0, .88], [-.14, .76], [-.4, .76], [-.6, .75], [-.7, .64], [-.64, .53], [-.7, .46], [-.72, .4], [-.62, .355], [-.74, .3], [-.73, .23], [-.7, .18],
  [-.86, .17], [-1.0, .1], [-.96, .0], [-.84, -.16], [-.75, -.32], [-.74, -.42], [-.8, -.52], [-.8, -.7], [-.66, -.94], [-.4, -1.1]]); };
const SKULL = [[-.1, -1.0], [.38, -1.0], [.74, -.8], [.9, -.44], [.86, -.1], [.68, .1], [.5, .12], [.36, .0], [.1, -.06], [-.2, -.14], [-.5, -.2], [-.64, -.34], [-.68, -.6], [-.56, -.82], [-.36, -.95]];
const BRAIN = SKULL.map(([x, y]) => [.1 + (x - .1) * .87, -.46 + (y + .46) * .86]);
// กลีบสมองขดเรียงซ้อนกัน: ท่อนสั้นยาวสลับ โค้งตามรูปศีรษะ
const GYRI = Array.from({ length: 8 }, (_, r) => { const R = .16 + r * .125, n = Math.max(2, Math.round(R * 7)); return Array.from({ length: n }, (_, i) => { const a = Math.PI + (i + (r % 2) * .5) / n * Math.PI * 1.1 - .1, w = Math.PI * 1.1 / n - .11 / R; return trace(Array.from({ length: 5 }, (_, j) => { const q = a + w * j / 4, d = R + .026 * Math.sin(j * 2.6 + i * 1.9 + r); return [.12 + Math.cos(q) * d * .98, -.16 + Math.sin(q) * d * .86, 0]; })); }); }).flat();
// ทางที่สัญญาณวิ่งในสมอง
const FOLDS = [
  [[-.44, -.42], [-.3, -.54], [-.36, -.68], [-.22, -.78]], [[-.2, -.36], [-.12, -.5], [-.2, -.62], [-.06, -.74], [-.08, -.84]], [[.06, -.34], [.02, -.48], [.14, -.58], [.08, -.72], [.2, -.84]],
  [[.28, -.32], [.24, -.46], [.38, -.54], [.32, -.68], [.44, -.78]], [[.48, -.3], [.46, -.42], [.6, -.5], [.56, -.62]], [[-.48, -.32], [-.3, -.36], [-.1, -.26], [.12, -.3], [.36, -.2], [.6, -.24], [.74, -.36]],
].map(T);
const AIR = T([[-.86, .13], [-.6, .06], [-.2, .0], [.1, .08], [.2, .32], [.2, .62], [.2, 1.24]]), GUT = T([[.24, .5], [.36, .68], [.38, 1.24]]), CORD = T([[.44, -.06], [.54, .2], [.56, .5], [.6, .8], [.66, 1.24]]);
const TURB = [[[-.62, -.06], [-.42, -.12], [-.2, -.1], [-.1, -.06]], [[-.66, .03], [-.44, -.01], [-.2, .0], [-.06, .03]], [[-.68, .12], [-.46, .1], [-.22, .1], [-.08, .12]]].map(T);

// calm = สีสมองปกติ · swell = เยื่อบุจมูกบวม 0-1
const inside = (g: G, swell = 0) => {
  g.lineCap = g.lineJoin = 'round';
  // กะโหลกกับสมอง
  g.beginPath(); blob(g, SKULL); line(g, .045, '#d8b98a'); fill(g, '#fbf1d9');
  g.beginPath(); blob(g, BRAIN); line(g, .03, '#b9656b');
  const q = g.createRadialGradient(-.1, -.76, .05, .1, -.46, .85); q.addColorStop(0, '#fbcfd0'); q.addColorStop(.6, '#f0a7ab'); q.addColorStop(1, '#d97f88'); g.fillStyle = q; g.fill();
  g.save(); g.clip(); g.fillStyle = '#c0616f'; g.fillRect(-1, -1.1, 2.2, 1.4);
  for (const [w, c, o] of [[.104, '#e58b95', 0], [.078, '#f4adb1', -.008], [.03, 'rgb(255 236 234 / .6)', -.022]] as const) { g.save(); g.translate(o, o); for (const P of GYRI) { path(g, P); g.lineWidth = w; g.strokeStyle = c; g.stroke(); } g.restore(); }
  g.fillStyle = q; g.globalAlpha = .26; g.fillRect(-1, -1.1, 2.2, 1.4); g.restore();
  // สมองน้อยกับก้านสมองต่อลงไขสันหลัง
  g.beginPath(); g.ellipse(.6, -.08, .2, .13, -.3, 0, 7); line(g, .03, '#b9656b'); fill(g, '#eaa0a4'); for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(.6, -.08 + i * .042, .16 - Math.abs(i) * .03, .02, -.3, 0, Math.PI); line(g, .014, 'rgb(150 56 72 / .7)'); }
  path(g, CORD); line(g, .13, '#e7cfa2'); path(g, CORD); line(g, .075, '#f6e6b8');
  // กระดูกคอเรียงเป็นข้อ
  for (let i = 0; i < 6; i++) { const y = .22 + i * .17, x = .5 + i * .026; g.beginPath(); g.roundRect(x - .085, y - .058, .13, .116, .035); line(g, .025, '#cfae7c'); fill(g, '#fdf4de'); g.beginPath(); g.roundRect(x + .12, y - .03, .13, .06, .03); line(g, .025, '#cfae7c'); fill(g, '#fdf4de'); }
  // โพรงจมูก
  shape(g, [[-.9, .16], [-.86, .04], [-.7, -.14], [-.4, -.2], [-.08, -.16], [.12, -.02], [.24, .14], [.08, .18], [-.3, .18], [-.7, .19]], '#a8414b');
  shape(g, [[-.87, .15], [-.83, .05], [-.68, -.11], [-.4, -.17], [-.08, -.13], [.1, .0], [.2, .13], [.06, .155], [-.3, .16], [-.7, .17]], '#7d2733');
  // เพดานปาก ฟัน ลิ้น ขากรรไกร
  shape(g, [[-.68, .3], [-.6, .24], [-.2, .24], [.08, .26], [.2, .42], [.14, .46], [.02, .34], [-.3, .3], [-.56, .33]], '#f2a79c'); path(g, T([[-.6, .26], [-.3, .25], [-.06, .26]])); line(g, .045, '#fbf1d9');
  shape(g, [[-.6, .36], [-.3, .31], [0, .36], [.14, .5], [.12, .66], [-.1, .68], [-.5, .6]], '#6f2230');
  g.beginPath(); blob(g, [[-.54, .46], [-.4, .36], [-.12, .345], [.08, .44], [.12, .62], [.02, .74], [-.2, .7], [-.4, .58]]); line(g, .025, '#b8444f'); const l = g.createLinearGradient(0, .34, 0, .74); l.addColorStop(0, '#f58c8e'); l.addColorStop(1, '#cf5561'); g.fillStyle = l; g.fill();
  for (const [y, h] of [[.335, .085], [.47, .085]]) { g.beginPath(); g.roundRect(-.635, y, .065, h, .025); line(g, .014, '#c9b58e'); fill(g, '#fffdf4'); }
  g.beginPath(); g.ellipse(-.5, .64, .1, .065, .2, 0, 7); line(g, .025, '#cfae7c'); fill(g, '#fdf4de');
  // คอ: หลอดลม (หน้า) กับหลอดอาหาร (หลัง)
  path(g, GUT); line(g, .12, '#c96a66'); path(g, GUT); line(g, .05, '#8f3440');
  const P = [AIR, Math.round(N * .4), N] as const; path(g, ...P); line(g, .23, '#e9989a'); path(g, ...P); line(g, .13, '#7d2733');
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(.095, .76 + i * .08); g.lineTo(.11, .795 + i * .08); line(g, .035, '#a9cfe6'); }
  shape(g, [[.06, .62], [.13, .5], [.19, .52], [.16, .66]], '#f3b27a'); // ฝาปิดกล่องเสียง
  // เยื่อบุจมูกสามชั้น: บวมแล้วหนาและแดงจนแทบปิดทางลม
  TURB.forEach((L) => { const w = .05 + .045 * swell; path(g, L); line(g, w + .02, mix([176, 74, 82], [150, 14, 28], swell)); path(g, L); line(g, w, mix([240, 160, 160], [236, 60, 70], swell)); path(g, L); line(g, w * .3, 'rgb(255 255 255 / .4)'); });
  // ตากับคิ้ว
  g.beginPath(); g.ellipse(-.6, -.27, .085, .06, 0, 0, 7); line(g, .025, '#b86d5c'); fill(g, '#fffdf8'); dot(g, -.645, -.27, .042, '#5b3a2a'); g.beginPath(); g.arc(-.6, -.27, .1, 3.6, 5.8); line(g, .03, '#7c4a38');
};
const pollen = (g: G, x: number, y: number, r: number, a: number, turn: number) => { if (a <= .02) return; g.save(); g.globalAlpha = a; for (let j = 0; j < 8; j++) dot(g, x + Math.cos(j * .785 + turn) * r * 1.05, y + Math.sin(j * .785 + turn) * r * 1.05, r * .3, '#b9790c'); dot(g, x, y, r, '#f6bd2a'); g.restore(); };
const base = { cells: 0, tint: '#f4c0ab', routes: [], away: true, outline: face };

export const HEAD: Record<string, Scene> = {
  // คัดจมูก: ละอองสิ่งที่แพ้ลอยเข้าจมูก เยื่อบุบวมแดง
  nose: { ...base, live: (g, k, t) => {
    inside(g, k); glow(g, -.4, .02, .56, .3, [230, 20, 36], .42 * k * (.85 + .15 * Math.sin(t * 3)));
    for (let i = 0; i < 8; i++) { const u = (t * .13 + i / 8) % 1, x = -.98 + u * .8, y = .12 + .07 * Math.sin(i * 2.3) - Math.sin(u * 2.4) * .1; pollen(g, x, y, .042, fade(u), i + t * .6); }
    // น้ำมูกใส
    for (let i = 0; i < 2; i++) { const u = (t * .3 + i / 2) % 1; g.beginPath(); g.ellipse(-.82, .2 + u * .1, .022, .034, 0, 0, 7); fill(g, rgba([120, 190, 235], k * fade(u, 4))); }
  } },
  // ไอแห้ง: คอแดงระคายเคือง ลมไอพุ่งออกจากปาก
  cough: { ...base, live: (g, k, t) => {
    inside(g); path(g, AIR, N * .55, N * .92); line(g, .14, rgba([226, 24, 40], .9 * k)); glow(g, .2, .68, .4, .44, [220, 20, 34], .8 * k * (.85 + .15 * Math.sin(t * 4)));
    rays(g, .2, .68, .2 + .02 * Math.sin(t * 5), k, [255, 248, 236]);
    for (let i = 0; i < 3; i++) { const u = (t * .7 + i / 3) % 1; g.beginPath(); g.arc(-.42, .42, .22 + u * .34, 2.72, 3.5); line(g, .045, rgba([179, 38, 30], k * (1 - u))); }
  } },
  // ปวดหัว: ปวดจากท้ายทอยร้าวขึ้นไปรอบศีรษะ
  headache: { ...base, live: (g, k, t) => {
    inside(g); glow(g, .72, .2, .46, .46, [206, 10, 26], .95 * k); glow(g, .3, -.5, .7, .5, [206, 20, 36], .34 * k * (.8 + .2 * Math.sin(t * 3)));
    for (let i = 0; i < 4; i++) { const u = (t * .26 + i / 4) % 1; g.beginPath(); g.arc(.74, .2, .2 + u * 1.1, Math.PI * .98, Math.PI * 1.56); line(g, .055, rgba([255, 250, 240], k * (1 - u) * .8)); line(g, .034, rgba([190, 14, 28], k * (1 - u))); }
    rays(g, .74, .2, .13, k);
  } },
  // มึนหัว: หมอกคลุมสมอง สัญญาณวิ่งช้า
  fog: { ...base, live: (g, k, t) => {
    inside(g); FOLDS.forEach((P, i) => { const u = (t * .14 + i * .37 + .3) % 1, p = P[Math.round(u * N)]; spark(g, p.x, p.y, .034, fade(u) * (1 - .3 * k)); });
    g.save(); g.beginPath(); blob(g, SKULL); g.clip();
    for (let i = 0; i < 7; i++) { const x = -.5 + (i * .37 % 1) * 1.3 + Math.sin(t * .3 + i * 1.7) * .1, y = -.78 + (i % 3) * .28; glow(g, x, y, .42, .17, [240, 240, 250], .9 * k); }
    g.restore();
  } },
};
