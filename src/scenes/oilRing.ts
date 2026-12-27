// น้ำมันไหลวนรอบเม็ด (บทน้ำมัน 3 ชนิด หน้าแรก) · WebGL2 ผืนเดียว วาดสายน้ำมันหลังเม็ด → เม็ด → สายน้ำมันหน้าเม็ด
// - น้ำมันในเม็ด: เปลือกโปร่ง เห็นเนื้อน้ำมัน ผิวน้ำ และฟองอากาศ (ฟังก์ชัน inside)
// - ใช้ภาพเดียวกับภาพนิ่ง (ring, gel) เลื่อนลายตามแนววงรีสองจังหวะสลับจาง ลายจึงไหลต่อเนื่องไม่มีรอยต่อ ขอบสายน้ำมันเป็นคลื่นเบา ๆ
// - วาดเฉพาะตอนบทอยู่บนจอ (run(false) = หยุด) · เปิด WebGL2 ไม่ได้ = คืนค่า null หน้าเว็บใช้ภาพนิ่งต่อ
// - ตำแหน่งในกรอบ 1200x1180 ต้องตรงกับ .ring ใน StoryTour.astro และ scripts/oilset.py
const VS = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = vec2(a.x*.5+.5, .5-a.y*.5) * vec2(1200.,1180.); gl_Position = vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D uRing, uGel, uOil; uniform vec4 uBox; uniform float uT, uPour;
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
// น้ำมันในเม็ด · q = พิกัดในกรอบ 1200x1180 · ผิวน้ำอยู่แนวราบแม้เม็ดเอียง · shell = ภาพเม็ดทึบ ใช้แสงเงาและไฮไลต์ของภาพเดิม
const vec2 GC = vec2(702.,500.), GA = vec2(444.,307.); const vec2 AX = vec2(.4848,-.8746);    // กึ่งกลาง ครึ่งแกนยาว/สั้น ทิศแกนยาว
vec3 inside(vec3 shell, vec2 q){
  vec2 d = q - GC; vec2 e = vec2(dot(d,AX), dot(d,vec2(-AX.y,AX.x))) / (GA*.935);
  float r = length(e), z = sqrt(max(0., 1.-r*r)), in_ = smoothstep(1., .93, r);
  float lum = dot(shell, vec3(.3,.59,.11)), hi = smoothstep(.76, .98, lum);
  // เนื้อน้ำมัน: ลายหักเหจากภาพน้ำมันจริง โค้งตามความหนาของเม็ด ไหลวนช้า ๆ
  vec2 v = d/900.*(1.25 - .45*z);
  v += .035*vec2(sin(v.y*9.+uT*.55), cos(v.x*8.-uT*.45)) + .02*vec2(sin(v.y*17.-uT*.8), sin(v.x*15.+uT*.7));
  float a = .25*sin(uT*.17); v = mat2(cos(a),-sin(a),sin(a),cos(a))*v;
  vec3 t = texture(uOil, vec2(.5,.53)+v*.62).rgb; float tl = dot(t, vec3(.3,.59,.11));
  vec3 oil = mix(vec3(.72,.33,.01), vec3(1.,.80,.22), smoothstep(.22,.78,tl)) + .35*smoothstep(.72,.95,tl);
  oil *= mix(vec3(.80,.62,.40), vec3(1.), smoothstep(0.,.55,z));                                  // ขอบหนาเข้ม
  oil += vec3(.30,.20,.04)*smoothstep(.2,1.,e.x*-.5+dot(d,vec2(.0011,.0019)))*z;                   // แสงทะลุสว่างด้านล่าง
  // ผิวน้ำ: วงรีแนวราบใกล้ยอดเม็ด กระเพื่อมเบา ๆ
  float lv = -205. + d.x*(.05*sin(uT*1.05)) + 5.*sin(d.x*.022+uT*1.6) + 3.*sin(d.x*.041-uT*2.1);
  float half_ = 24.*sqrt(max(0., 1.-pow((d.x-85.)/215.,2.)));
  float back = lv - half_, frnt = lv + half_;
  float wet = smoothstep(frnt-1.5, frnt+1.5, d.y), top = smoothstep(back-1.5, back+1.5, d.y)*(1.-wet);
  vec3 air = mix(shell, vec3(1.,.93,.74), .50);
  vec3 sf = mix(vec3(.98,.74,.24), vec3(1.,.90,.55), smoothstep(back, frnt, d.y));
  vec3 c = mix(air, sf, top*.85); c = mix(c, oil, wet);
  c += vec3(.55,.42,.18)*(exp(-pow((d.y-frnt)/3.,2.)) + .5*exp(-pow((d.y-back)/2.5,2.)))*step(1.,half_);
  // ฟองอากาศลอยขึ้น
  for (int i=0; i<9; i++) {
    float n = float(i), h = fract(sin(n*12.99+1.7)*43758.5), k = fract(h + uT*(.035+.03*fract(h*7.3)));
    vec2 b = vec2(-120.+230.*fract(h*5.7) + k*95. + 9.*sin(uT*1.3+n), 290.-k*470.); float R1 = 6.+15.*fract(h*9.1);
    vec2 g = (d-b)/R1; float m = length(g); if (m > 1.2) continue;
    float al = smoothstep(1.06,.94,m)*smoothstep(0.,.1,k)*smoothstep(1.,.93,k)*wet;
    vec3 bc = mix(c*1.12, vec3(1.,.92,.60), smoothstep(.2,1.,dot(g,vec2(.45,.7)))*.75) * mix(1., .62, smoothstep(.72,1.,m)*(1.-smoothstep(-.2,.9,dot(g,vec2(.5,.75)))));
    bc += smoothstep(.30,.10,length(g+vec2(.38,.42)));
    c = mix(c, bc, al);
  }
  c = mix(c, shell, .16);                                       // เนื้อเปลือกเจลบาง ๆ
  c = mix(c, vec3(1.,.99,.95), hi*.88);                         // ไฮไลต์ผิวเม็ดเดิม
  return mix(shell, c, in_);
}
vec4 over(vec4 a, vec4 b){ return a + b*(1.-a.a); }
void main(){
  vec2 l = local(p); vec4 rg = ring(l, 0.); float front = step(0., l.y);
  vec2 g = p - vec2(700.,500.); float an = .022*sin(uT*.8), ca = cos(an), sa = sin(an);
  g = mat2(ca,-sa,sa,ca)*g + vec2(0., 9.*sin(uT*1.05)) + vec2(700.,500.);
  vec2 gu = (g - uBox.xy)/uBox.zw; vec4 gel = vec4(0.);
  if (all(greaterThan(gu, vec2(0.))) && all(lessThan(gu, vec2(1.)))) {
    gel = texture(uGel, gu); if (gel.a > .9) gel.rgb = inside(gel.rgb/gel.a, g)*gel.a;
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
  // shell = เม็ดทึบ (ภาพนิ่ง gel มีน้ำมันแล้ว สร้างด้วย scripts/oilgel.mjs) · oil = เนื้อน้ำมันจากภาพดีไซน์ · ใช้นามสกุลเดียวกับที่เบราว์เซอร์เลือกให้ gel
  const ext = gelImg.currentSrc.split('.').pop();
  const [shell, oil] = ['oilset/shell', 'unbox/oil-splash'].map((n) => Object.assign(new Image(), { src: `/images/design/${n}.${ext}` }));
  await Promise.all([shell!.decode(), oil!.decode()]);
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
  [ringImg, shell!, oil!].forEach((im, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  });
  const u = (n: string) => gl.getUniformLocation(pr, n);
  gl.uniform1i(u('uRing'), 0); gl.uniform1i(u('uGel'), 1); gl.uniform1i(u('uOil'), 2);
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
