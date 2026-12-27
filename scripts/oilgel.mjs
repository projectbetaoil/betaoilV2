// ภาพนิ่งของเม็ดที่มีน้ำมันข้างใน (gel) วาดจาก shell ด้วยเชดเดอร์ตัวเดียวกับหน้าเว็บ (ฟังก์ชัน inside ใน src/scenes/oilRing.ts)
// ใช้ตอนลดการเคลื่อนไหว เครื่องช้า หรือเปิด WebGL2 ไม่ได้ · รันหลัง scripts/oilset.py: node scripts/oilgel.mjs <ไฟล์ .png ปลายทาง>
// แล้วแปลงเป็น public/images/design/oilset/gel.webp และ gel.avif
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const D = 'public/images/design/', src = readFileSync('src/scenes/oilRing.ts', 'utf8');
const inside = src.slice(src.indexOf('const vec2 GC'), src.indexOf('vec4 over('));
const box = readFileSync('src/components/home/StoryTour.astro', 'utf8').match(/\['gel',\s*\d+,\s*\d+,\s*([\d.]+),\s*([\d.]+)/).slice(1).map(Number);
const url = (f) => `data:image/webp;base64,${readFileSync(D + f).toString('base64')}`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
const png = await p.evaluate(async ({ inside, box, shell, oil }) => {
  const im = await Promise.all([shell, oil].map(async (s) => { const i = new Image(); i.src = s; await i.decode(); return i; }));
  const c = document.createElement('canvas'); c.width = im[0].naturalWidth; c.height = im[0].naturalHeight;
  const gl = c.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true }), pr = gl.createProgram();
  const VS = '#version 300 es\nin vec2 a; out vec2 v; void main(){ v = vec2(a.x*.5+.5,.5-a.y*.5); gl_Position = vec4(a,0.,1.); }';
  const FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uGel, uOil; uniform float uT; uniform vec4 uBox;
${inside}
void main(){ vec4 s = texture(uGel, v); o = vec4(s.a > .9 ? clamp(inside(s.rgb, uBox.xy + v*uBox.zw), 0., 1.) : s.rgb, s.a); }`;
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
    gl.attachShader(pr, h);
  }
  gl.linkProgram(pr); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  im.forEach((i, n) => {
    gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.generateMipmap(gl.TEXTURE_2D);
  });
  const u = (n) => gl.getUniformLocation(pr, n);
  gl.uniform1i(u('uGel'), 0); gl.uniform1i(u('uOil'), 1); gl.uniform1f(u('uT'), 4);
  gl.uniform4f(u('uBox'), box[0] * 12, box[1] * 11.8, c.width, c.height);
  gl.viewport(0, 0, c.width, c.height); gl.drawArrays(gl.TRIANGLES, 0, 3); return c.toDataURL('image/png').split(',')[1];
}, { inside, box, shell: url('oilset/shell.webp'), oil: url('unbox/oil-splash.webp') });
writeFileSync(process.argv[2] ?? '/tmp/gel.png', Buffer.from(png, 'base64')); await b.close();
