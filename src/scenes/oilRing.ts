// น้ำมันไหลวนรอบเม็ด (บทน้ำมัน 3 ชนิด หน้าแรก) · WebGL2 ผืนเดียว วาดสายน้ำมันหลังเม็ด → เม็ด → สายน้ำมันหน้าเม็ด
// - ใช้ภาพเดียวกับภาพนิ่ง (ring, gel) เลื่อนลายตามแนววงรีสองจังหวะสลับจาง ลายจึงไหลต่อเนื่องไม่มีรอยต่อ ขอบสายน้ำมันเป็นคลื่นเบา ๆ
// - วาดเฉพาะตอนบทอยู่บนจอ (run(false) = หยุด) · เปิด WebGL2 ไม่ได้ = คืนค่า null หน้าเว็บใช้ภาพนิ่งต่อ
// - ตำแหน่งในกรอบ 1200x1180 ต้องตรงกับ .ring ใน StoryTour.astro และ scripts/oilset.py
const VS = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = vec2(a.x*.5+.5, .5-a.y*.5) * vec2(1200.,1180.); gl_Position = vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D uRing, uGel; uniform vec4 uBox; uniform float uT, uPour;
const vec2 C = vec2(640.,690.), AB = vec2(425.,180.); const float S = 1.13, TAU = 6.2831853;
const mat2 R = mat2(.97815,-.20791,.20791,.97815);           // หมุน 12 องศา
vec2 local(vec2 q){ return transpose(R) * (q - C) / S; }
vec2 uvOf(float r, float th){ return (vec2(500.) + r * AB * vec2(cos(th), sin(th))) / vec2(1000.,996.); }
vec4 ring(vec2 l, float lod){
  vec2 e = l / AB; float r = length(e), th = atan(e.y, e.x); if (th < -TAU*.25) th += TAU;      // -90..270 องศา ช่องว่างอยู่ด้านหลัง
  r += .016*sin(6.*th - 1.7*uT) + .009*sin(11.*th - 2.6*uT + 1.);
  vec4 m = texture(uRing, uvOf(r, th), lod);
  float k = uT*.22, f1 = fract(k), f2 = fract(k+.5), w = abs(f1*2.-1.);
  vec4 c = texture(uRing, uvOf(r, th-(f1-.5)*.46), lod)*(1.-w) + texture(uRing, uvOf(r, th-(f2-.5)*.46), lod)*w;
  c = c*c.a + m*.06;                                           // จุดที่ลายเลื่อนพ้นขอบ ใช้สีเดิมแทน
  float s = (th + 1.05) / 5.2;
  return vec4(c.rgb/max(c.a,1e-3), 1.) * m.a * smoothstep(0., .1, uPour*1.1 - s);
}
vec4 over(vec4 a, vec4 b){ return a + b*(1.-a.a); }
void main(){
  vec2 l = local(p); vec4 rg = ring(l, 0.); float front = step(0., l.y);
  vec2 g = p - vec2(700.,500.); float an = .022*sin(uT*.8), ca = cos(an), sa = sin(an);
  g = mat2(ca,-sa,sa,ca)*g + vec2(0., 9.*sin(uT*1.05)) + vec2(700.,500.);
  vec2 gu = (g - uBox.xy)/uBox.zw; vec4 gel = vec4(0.);
  if (all(greaterThan(gu, vec2(0.))) && all(lessThan(gu, vec2(1.)))) {
    gel = texture(uGel, gu);
    vec2 sl = local(p + vec2(0., 34.)); float sh = ring(sl, 5.).a * smoothstep(-20., 40., sl.y);   // เงานุ่มของสายน้ำมันบนเม็ด
    gel.rgb *= mix(vec3(1.), vec3(.80,.62,.38), sh*.75);
  }
  o = over(rg*front, over(gel, rg*(1.-front)));
}`;

export async function oilRing(host: HTMLElement, ringImg: HTMLImageElement, gelImg: HTMLImageElement) {
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const load = (im: HTMLImageElement) => { im.loading = 'eager'; return im.decode(); };
  await Promise.all([load(ringImg), load(gelImg)]);
  const pr = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const sh = gl.createShader(type)!; gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('oilRing', gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  [ringImg, gelImg].forEach((im, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  });
  const u = (n: string) => gl.getUniformLocation(pr, n);
  gl.uniform1i(u('uRing'), 0); gl.uniform1i(u('uGel'), 1);
  const box = gelImg.parentElement!.style, pc = (v: string, k: number) => (parseFloat(v) / 100) * k, gw = pc(box.width, 1200);
  gl.uniform4f(u('uBox'), pc(box.left, 1200), pc(box.top, 1180), gw, (gw * gelImg.naturalHeight) / gelImg.naturalWidth);
  const uT = u('uT'), uPour = u('uPour');
  let raf = 0, last = 0, time = 0, pour = 0, lost = false;
  const size = () => {
    const k = Math.min(devicePixelRatio, innerWidth < 800 ? 2 : 1.5), w = Math.round(host.clientWidth * k), h = Math.round(host.clientHeight * k);
    if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; pour = Math.min(1, pour + dt / 1.7);
    gl.uniform1f(uT, time); gl.uniform1f(uPour, 1 - (1 - pour) ** 2); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const run = (on: boolean) => {
    if (on === !!raf || lost) return;
    if (on) { size(); last = performance.now(); raf = requestAnimationFrame(frame); } else { cancelAnimationFrame(raf); raf = 0; }
  };
  new ResizeObserver(size).observe(host);
  // การ์ดจอถูกดึงคืน (มือถือสลับแอป): กลับไปใช้ภาพนิ่ง
  cv.addEventListener('webglcontextlost', () => { run(false); lost = true; cv.remove(); host.classList.remove('flowing'); });
  size(); gl.uniform1f(uT, 0); gl.uniform1f(uPour, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gelImg.parentElement!.before(cv); host.classList.add('flowing');
  return { run };
}
