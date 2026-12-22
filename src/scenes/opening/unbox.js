// @ts-nocheck
// ช่วงแกะกล่อง: กล่องเปิดฝา ซองลอยออก ฉีกซอง แผงเลื่อนขึ้น (three.js)
// ใช้พิกัดเดียวกับ scene.js: กล้องอยู่ที่ z=9 ระนาบ z=0 ตรงกับจอ กล่องขนาดเต็มกว้าง 2 หน่วย
import { img, modelsUrl } from './assets.js';
import * as THREE from 'three';
import { LIGHT } from './base.js';

const W = 2, H = 1.428, D = .2298, TH = .012;
export const BLISTER_CAP = { row: 0, col: 1 };          // เม็ดที่ถูกแกะ: แถวบน ช่องขวา
const TEAR = .418;                                       // แนวฉีกซอง (สัดส่วนจากกึ่งกลาง ซองสูง 1)

function studio() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(100, 60, 100), new THREE.MeshBasicMaterial({ color: '#b3a88f', side: THREE.BackSide }));
  room.position.y = 20; s.add(room);
  const panel = (w, h, p, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .97, .9).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(90, 90, [0, 49, 0], 1.3); panel(40, 26, [-18, 40, 30], 4.5); panel(10, 44, [-46, 14, 14], 5);
  panel(10, 44, [46, 12, -10], 3.2); panel(36, 16, [8, 10, 48], 2.4);
  return s;
}
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
function geometry(e) {                                    // models.json: ตำแหน่ง/ทิศผิว/uv แบบจำนวนเต็ม
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(bytes(e.p)), v => v / 32767), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(e.n)), 3, true));
  if (e.u) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(e.u)), 2, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(e.i)), 1));
  return g;
}

export async function createUnbox(canvas) {
  const load = async n => {
    const r = await fetch(img(`${n}.webp`)); if (!r.ok) throw new Error(n);
    const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY' }));
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
  };
  const [models, front, back, left, right, top, bottom, pouchTex, blTex, blOpen] = await Promise.all([
    fetch(modelsUrl).then(r => r.json()), ...['front-1654', 'back-1024', 'left', 'right', 'top', 'bottom', 'pouch', 'blister', 'blister-open'].map(load)]);
  // ภาพของโมเดล (glTF) นับ v จากบนลงล่าง จึงพลิกกลับ
  for (const t of [pouchTex, blTex, blOpen]) { t.repeat.y = -1; t.offset.y = 1; }
  for (const t of [blTex, blOpen]) t.repeat.x = .965;       // ตัดขอบขาวด้านขวาของไฟล์ภาพแผง

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 30);
  camera.position.z = 9;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(studio(), .03, .1, 100).texture; pm.dispose();
  scene.environmentIntensity = .95;
  const key = new THREE.DirectionalLight(0xfff3e0, 1.1); key.position.set(-2, 3, 4);
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0xcdbb94, .35));

  /* ---------- กล่อง: ผนัง 5 ด้าน + ฝาบนที่พับไปข้างหลัง ---------- */
  const print = map => new THREE.MeshPhysicalMaterial({ map, roughness: .42, clearcoat: .5, clearcoatRoughness: .22, specularIntensity: .6 });
  const board = new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: .92 });
  const wall = (w, h, d, x, y, z, side, map) => {         // side = ลำดับด้านที่มีลายพิมพ์ของ BoxGeometry
    const m = Array(6).fill(board); m[side] = print(map);
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o;
  };
  const box = new THREE.Group(), i = TH / 2;
  box.add(
    wall(W, H, TH, 0, 0, D / 2 - i, 4, front), wall(W, H, TH, 0, 0, -D / 2 + i, 5, back),
    wall(TH, H, D - 2 * TH, W / 2 - i, 0, 0, 0, right), wall(TH, H, D - 2 * TH, -W / 2 + i, 0, 0, 1, left),
    wall(W - 2 * TH, TH, D - 2 * TH, 0, -H / 2 + i, 0, 3, bottom));
  const lid = new THREE.Group(); lid.position.set(0, H / 2, -D / 2);
  lid.add(wall(W, TH, D, 0, i, D / 2, 2, top));
  const tongue = new THREE.Group(); tongue.position.set(0, 0, D - TH);
  const ts = new THREE.Shape(), tw = W * .47, tl = .24, c = .09;
  ts.moveTo(-tw, 0).lineTo(tw, 0).lineTo(tw, -tl + c).quadraticCurveTo(tw, -tl, tw - c, -tl).lineTo(-tw + c, -tl).quadraticCurveTo(-tw, -tl, -tw, -tl + c).closePath();
  tongue.add(new THREE.Mesh(new THREE.ShapeGeometry(ts, 8), new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: .92, side: THREE.DoubleSide })));
  lid.add(tongue); box.add(lid);

  /* ---------- ซอง: ตัวซองกับแถบที่ฉีกใช้รูปทรงเดียวกัน ตัดกันที่แนวฉีก ---------- */
  const pg = geometry(models.pouch[0]);
  const foil = strip => {
    const m = new THREE.MeshPhysicalMaterial({ map: pouchTex, roughness: .34, metalness: .08, clearcoat: .6, clearcoatRoughness: .08, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position*.5;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float jag=${TEAR}+.004*sin(vP.x*60.)+.003*sin(vP.x*143.+1.)+.002*sin(vP.x*331.);
          if(vP.y${strip ? '<' : '>'}jag)discard;`)
        .replace('#include <map_fragment>', '#include <map_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb=vec3(.74,.74,.72);if(abs(vP.y-jag)<.0022)diffuseColor.rgb=vec3(.93,.92,.88);');
    };
    m.customProgramCacheKey = () => 'foil' + strip;
    return m;
  };
  const pouch = new THREE.Group(), body = new THREE.Mesh(pg, foil(false)), strip = new THREE.Mesh(pg, foil(true));
  body.scale.setScalar(.5); strip.scale.setScalar(.5);
  const peel = new THREE.Group(); peel.position.set(.315, TEAR, 0); strip.position.set(-.315, -TEAR, 0); peel.add(strip);
  pouch.add(body, peel);

  /* ---------- แผงยา: แยกเม็ดบนขวาออกจากก้อนรวม เพื่อให้หายไปตอนแกะ ---------- */
  const K = .5007, blister = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ map: blTex, roughness: .38, metalness: .35 });
  const plate = new THREE.Mesh(geometry(models.blister[0]), face);
  const plateBack = new THREE.Mesh(plate.geometry, new THREE.MeshStandardMaterial({ color: '#c9c9c9', roughness: .4, metalness: .5, side: THREE.BackSide }));
  // เม็ดทุกเม็ดใช้ผิวเจลเดียวกับเม็ดในมือ ขนาดและตำแหน่งทับเม็ดในภาพถ่ายพอดี ฐานอยู่ที่ผิวแผงจึงไม่เหลื่อมเป็นขอบซ้อนตอนแผงเอียง
  const CAP = new THREE.Vector3(.186, .121, .125), CZ = -.086, spots = [.672, .311, -.0385, -.39, -.7495].flatMap(y => [[-.2475, y], [.2455, y]]), pick = BLISTER_CAP.row * 2 + BLISTER_CAP.col;
  const gel = new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { R: { value: CAP } },
    vertexShader: `uniform vec3 R;varying vec3 vP,vN;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position*R,1.);vP=w.xyz;vN=mat3(modelMatrix)*(position/R);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `${LIGHT}
      varying vec3 vP,vN;void main(){gl_FragColor=vec4(tone(gelcap(normalize(vP-vec3(0,0,9)),normalize(vN))),1.);}` });
  const ball = new THREE.SphereGeometry(1, 40, 28), pills = at => {
    const m = new THREE.InstancedMesh(ball, gel, at.length), q = new THREE.Matrix4(); at.forEach(([x, y], k) => m.setMatrixAt(k, q.makeTranslation(x, y, CZ))); m.frustumCulled = false; return m;
  };
  const caps = pills(spots.filter((_, k) => k !== pick)), one = pills([spots[pick]]);
  const dome = new THREE.Mesh(geometry(models.blister[2]), new THREE.MeshPhysicalMaterial({ color: '#eef4ff', transparent: true, opacity: .2, roughness: .05, depthWrite: false }));
  blister.add(plate, plateBack, caps, one, dome); blister.children.forEach(o => o.scale.setScalar(K));
  const capC = new THREE.Vector3(...spots[pick], CZ).multiplyScalar(K), capR = CAP.clone().multiplyScalar(K);

  /* ---------- เงานุ่มหลังวัตถุ ---------- */
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const g2 = sc.getContext('2d');
  const gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(96,58,6,.5)'); gr.addColorStop(.55, 'rgba(96,58,6,.2)'); gr.addColorStop(1, 'rgba(96,58,6,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
  const shade = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = -1; return m; };
  const sh = { box: shade(), pouch: shade(), blister: shade() };
  scene.add(box, pouch, blister, ...Object.values(sh));

  const put = (o, p) => { o.visible = !!p; if (p) { o.position.set(p.x, p.y, p.z || 0); o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); o.scale.setScalar(p.s); } };
  const shadow = (m, p, w, h, k) => { m.visible = !!p && k > .01; if (m.visible) { m.position.set(p.x + .12 * p.s, p.y - .2 * p.s, -1.1); m.scale.set(w * p.s, h * p.s, 1); m.rotation.z = p.rz || 0; m.material.opacity = k; } };
  camera.updateMatrixWorld();
  await renderer.compileAsync(scene, camera);
  for (const t of [front, back, left, right, top, bottom, pouchTex, blTex, blOpen]) renderer.initTexture(t);

  const v = new THREE.Vector3();
  return {
    renderer, camera, capR,
    size(w, h, half, dpr) {
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      camera.fov = 2 * Math.atan(half / 9) * 180 / Math.PI; camera.aspect = w / h; camera.updateProjectionMatrix();
    },
    // ตำแหน่งเม็ดที่จะแกะในโลกจริง ใช้ต่อกับเม็ดใน scene.js
    capAt(p) { put(blister, p); blister.updateMatrixWorld(); v.copy(capC); blister.localToWorld(v); return [v.x, v.y, v.z]; },
    render(s) {
      put(box, s.box); put(pouch, s.pouch); put(blister, s.blister);
      // ลิ้นฝาห้อยตรงลงในกล่องจนพ้นขอบหน้า แล้วค่อยคลี่ออก จึงไม่ทะลุผนังหน้า
      const la = s.lid * 1.95, un = Math.min(1, Math.max(0, (s.lid - .6) / .4)), k = un * un * (3 - 2 * un);
      lid.rotation.x = -la; tongue.rotation.x = la * (1 - k) - 1.35 * k;
      const q = s.tear, fly = Math.max(0, q - 1);          // 0..1 ฉีกจากซ้ายไปขวา, 1..2 แถบหลุดปลิวออก
      peel.rotation.set(0, -Math.min(1, q) * .5 - fly * 1.2, -Math.min(1, q) * .42 - fly * 1.1);
      peel.position.set(.315 + fly * 1.1, TEAR + fly * .35 - fly * fly * 1.5, .02 + fly * .5); peel.visible = q < 1.99;
      one.visible = !s.popped; face.map = s.popped ? blOpen : blTex;
      shadow(sh.box, s.box, 2.9, 2.2, s.shade); shadow(sh.pouch, s.pouch, 1.15, 1.6, s.shade * .8); shadow(sh.blister, s.blister, 1.1, 1.6, s.shade * .8);
      renderer.autoClear = !s.over; renderer.render(scene, camera); renderer.autoClear = true;
    },
  };
}
