// ภาพกองกล่องคู่กับพี่บินในส่วน "เลือกจำนวนกล่อง" หน้าแรก (Shop.astro): กล่อง 3D ลายพิมพ์จริง วางซ้อนนอนเป็นตั้ง + กล่องตั้งโชว์หน้า
// จำนวนกล่องในภาพ = จำนวนในชุดจริงเสมอ (ตรวจใน PACKS ด้านล่าง ถ้าไม่ตรงสคริปต์หยุด)
// ใช้: node scripts/product-shots/shop_packs.cjs แล้ว python3 scripts/product-shots/shop_packs.py (ต้องมี Playwright + Chromium)
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const REPO = path.resolve(__dirname, '../..');
const OUT = process.env.OUT || '/tmp/product-shots';
// tower: กล่องนอนซ้อนกัน n ใบ (สันกล่อง BETA OIL หันหน้า) top = มีกล่องตั้งบนยอด 1 ใบ · stand: กล่องตั้งบนพื้น
// x ซ้าย-ขวา, z เข้าหากล้อง, ry เอียงหน้า (เรเดียน) หน่วย = ความกว้างกล่อง
const PACKS = {
  1: { stand: [{ x: 0, z: 0, ry: 0.36 }], gel: [[-0.44, 0.42, 0.5], [-0.22, 0.56, -0.4], [0.5, 0.42, 0.9]] },
  4: { tower: [{ x: 0.3, z: -0.3, n: 2, ry: 0.1, top: 0.2 }], stand: [{ x: -0.46, z: 0.42, ry: 0.42 }], gel: [[0.28, 0.62, 0.5], [0.52, 0.72, -0.5], [0.72, 0.5, 1.1]] },
  8: { tower: [{ x: 0.5, z: -0.42, n: 5, ry: 0.06, top: 0.16 }], stand: [{ x: -0.58, z: 0.42, ry: 0.46 }, { x: 0.36, z: 0.6, ry: 0.14 }], gel: [[-0.2, 0.98, 0.5], [0.0, 1.06, -0.5], [0.84, 0.96, 1.1]] },
  15: { tower: [{ x: 0.72, z: -0.5, n: 7, ry: 0.05, top: 0.14 }, { x: -0.36, z: -0.2, n: 4, ry: 0.24, top: null }], stand: [{ x: -0.74, z: 0.62, ry: 0.46 }, { x: 0.24, z: 0.72, ry: 0.2 }, { x: 0.98, z: 0.42, ry: -0.06 }], gel: [[-0.3, 1.08, 0.5], [-0.12, 1.16, -0.5], [0.86, 0.94, 1.1]] },
  24: { tower: [{ x: 0.78, z: -0.5, n: 11, ry: 0.04, top: 0.12 }, { x: -0.34, z: -0.25, n: 9, ry: 0.22, top: null }], stand: [{ x: -0.84, z: 0.6, ry: 0.48 }, { x: 0.08, z: 0.74, ry: 0.24 }, { x: 0.94, z: 0.5, ry: -0.04 }], gel: [[-0.42, 1.08, 0.5], [-0.24, 1.18, -0.5], [0.6, 1.02, 1.1]] },
};
for (const [n, p] of Object.entries(PACKS)) {
  p.stand = p.stand || []; p.tower ||= [];
  const c = p.stand.length + p.tower.reduce((a, t) => a + t.n + (t.top != null ? 1 : 0), 0);
  if (c !== Number(n)) throw new Error(`ชุด ${n} กล่อง วางไว้ ${c} กล่อง`);
}
const page = `<!doctype html><style>body{margin:0;background:transparent}</style><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const W = 1400, H = 1400, HB = 1181 / 1654, DB = 190 / 1654;
const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(W, H); r.toneMapping = T.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.VSMShadowMap;
document.body.append(r.domElement);
const load = async (n) => { const t = await new T.TextureLoader().loadAsync('/faces/' + n + '.webp'); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; return t; };
const [front, back, left, right, top, bottom] = await Promise.all(['front', 'back', 'left', 'right', 'top', 'bottom'].map(load));
// ห้องสตูดิโอ: เพดานสว่าง ผนังอุ่น มีกล่องไฟซ้าย ให้ผิวเคลือบมีแสงไล่
const st = new T.Scene(); st.add(new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: '#b9ae98', side: T.BackSide })));
const lamp = (w, h, x, y, z, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(1, .97, .9).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); st.add(m); };
lamp(16, 16, 0, 5.8, 0, 1.6); lamp(4, 7, -8, 3, 5, 5); lamp(8, 4, 3, 4, 9, 2);
const env = new T.PMREMGenerator(r).fromScene(st, .03).texture;
const geo = new RoundedBoxGeometry(1, HB, DB, 3, .006);
const mats = [right, left, top, bottom, front, back].map((map) => new T.MeshPhysicalMaterial({ map, roughness: .42, clearcoat: .25, clearcoatRoughness: .3, envMapIntensity: .62 }));
const gelMat = new T.MeshPhysicalMaterial({ color: '#d98400', emissive: '#a85400', emissiveIntensity: .12, roughness: .08, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.1 });
window.shot = (p) => {
  const s = new T.Scene(); s.environment = env;
  const key = new T.DirectionalLight('#fff4dc', 2.1); key.position.set(-3.2, 5, 4.6); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .5, far: 14 }); key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.blurSamples = 16; key.shadow.bias = -.0006; key.shadow.normalBias = .004;
  s.add(key);
  const objs = [];
  const box = (x, y, z, rx, ry) => { const g = new T.Group(), m = new T.Mesh(geo, mats); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; g.add(m); g.position.set(x, y, z); g.rotation.y = ry; s.add(g); objs.push(g); };
  const jit = [0, .07, -.05, .04, -.08, .06, -.03, .08, -.06, .03, -.04];   // แต่ละใบเหลื่อมกันนิดๆ เหมือนวางด้วยมือ
  for (const t of p.tower) {
    for (let i = 0; i < t.n; i++) box(t.x + jit[(i * 3) % 11] * .35, DB * (i + .5), t.z, -Math.PI / 2, Math.PI + t.ry + jit[i % 11]);
    if (t.top != null) box(t.x, DB * t.n + HB / 2, t.z + .06, 0, t.top);
  }
  for (const b of p.stand) box(b.x, HB / 2, b.z, 0, b.ry);
  // แคปซูลเจลสีทองวางหน้ากอง (ขนาดเทียบกล่องจริงโดยประมาณ ขยายเล็กน้อยให้เห็นบนมือถือ)
  for (const [x, z, a] of p.gel || []) { const m = new T.Mesh(new T.SphereGeometry(1, 48, 32), gelMat); m.scale.set(.078, .04, .04); m.position.set(x, .04, z); m.rotation.y = a; m.castShadow = true; s.add(m); objs.push(m); }
  const floor = new T.Mesh(new T.PlaneGeometry(20, 20), new T.ShadowMaterial({ color: '#4a2c06', opacity: .34 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
  const bb = new T.Box3(); objs.forEach((o) => { o.updateMatrixWorld(true); bb.expandByObject(o); });
  const c = bb.getCenter(new T.Vector3()), rad = bb.getSize(new T.Vector3()).length() / 2;
  const cam = new T.PerspectiveCamera(32, 1, .1, 50), d = rad / Math.sin(T.MathUtils.degToRad(16)) * 1.05, el = .17;
  cam.position.set(c.x - Math.sin(.06) * d, c.y + Math.sin(el) * d, c.z + Math.cos(el) * d); cam.lookAt(c);
  r.render(s, cam); return r.domElement.toDataURL('image/png');
};
window.ready = true;
</script>`;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('err', e.message));
  await p.route('http://r.test/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    if (u === '/') return r.fulfill({ body: page, contentType: 'text/html' });
    if (u.startsWith('/three/')) return r.fulfill({ path: path.join(REPO, 'node_modules', u), contentType: 'text/javascript' });
    if (u.startsWith('/faces/')) return r.fulfill({ path: path.join(REPO, 'design-reference/packaging-3d/box-faces', path.basename(u)), contentType: 'image/webp' });
    r.fulfill({ status: 404 });
  });
  await p.goto('http://r.test/'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  for (const [n, s] of Object.entries(PACKS)) {
    const url = await p.evaluate((s) => window.shot(s), s);
    fs.writeFileSync(path.join(OUT, `shop-${n}.png`), Buffer.from(url.split(',')[1], 'base64')); console.log('shop', n);
  }
  await b.close();
})();
