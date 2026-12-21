// ทำไฟล์หุ่น 3D แบบเบา: เปิดฉากต้นแบบตัวเต็ม (/lab/body-bake/) ในเบราว์เซอร์ ปล่อยให้มันจัดเส้นเลือด/อวัยวะเข้าที่
// แล้วดึงรูปทรงที่เสร็จแล้ว (พิกัดโลก) + สี + เท็กซ์เจอร์ ออกมาเป็น JSON ให้ scripts/bake-body-pack.mjs ทำเป็น .glb
// ใช้: npm run build && (cd dist && python3 -m http.server 4399 &) && node scripts/bake-body.cjs http://localhost:4399 /tmp/body-bake.json
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [base = 'http://localhost:4399', out = '/tmp/body-bake.json'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(base + '/lab/body-bake/');
  await p.waitForFunction(() => (window).__ibReady, null, { timeout: 120000 });
  await p.waitForTimeout(25000); // โมเดลย่อย (หัวใจ ตับ ไต สมอง ตัวหุ่น James) โหลดและจัดที่เสร็จ
  const data = await p.evaluate(() => {
    const api = (window).__ibApi; const { scene, parts, skin, meshes, anchors } = api._bake();
    if (meshes.Heart && meshes.Heart.isGroup) { meshes.Heart.scale.setScalar(1); meshes.Heart.position.set(0, 0, 0); }
    scene.updateMatrixWorld(true);
    const inScene = (o) => { while (o.parent) o = o.parent; return o === scene; };
    const b64 = (ta) => { const u = new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
    const tex = new Map();
    const texOf = (t) => { if (!t || !t.image) return null; if (tex.has(t)) return tex.get(t); const im = t.image; const c = document.createElement('canvas'); const S = 512; c.width = c.height = S; c.getContext('2d').drawImage(im, 0, 0, S, S); const id = tex.size; tex.set(t, id); return id; };
    const texData = [];
    const items = [];
    const add = (m, group) => {
      const g = m.geometry; const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; const mw = m.matrixWorld; const nm = new (P.constructor === undefined ? Object : Object)();
      const n = P.count; const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = U ? new Float32Array(n * 2) : null;
      const v = { x: 0, y: 0, z: 0 }; const e = mw.elements; const det = mw.determinant();
      // normal matrix = inverse transpose of upper 3x3
      const a = e; const m3 = [a[0], a[1], a[2], a[4], a[5], a[6], a[8], a[9], a[10]];
      const inv = (() => { const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = m3; const d = a0 * (a4 * a8 - a5 * a7) - a3 * (a1 * a8 - a2 * a7) + a6 * (a1 * a5 - a2 * a4); return [(a4 * a8 - a5 * a7) / d, (a2 * a7 - a1 * a8) / d, (a1 * a5 - a2 * a4) / d, (a5 * a6 - a3 * a8) / d, (a0 * a8 - a2 * a6) / d, (a2 * a3 - a0 * a5) / d, (a3 * a7 - a4 * a6) / d, (a1 * a6 - a0 * a7) / d, (a0 * a4 - a1 * a3) / d]; })();
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        pos[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (N) { const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i); // (M^-1)^T * n ; inv is column-major 3x3 of M^-1
          let ox = inv[0] * nx + inv[1] * ny + inv[2] * nz, oy = inv[3] * nx + inv[4] * ny + inv[5] * nz, oz = inv[6] * nx + inv[7] * ny + inv[8] * nz; const l = Math.hypot(ox, oy, oz) || 1; nor[i * 3] = ox / l; nor[i * 3 + 1] = oy / l; nor[i * 3 + 2] = oz / l; }
        if (U) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
      }
      let idx = g.index ? Uint32Array.from(g.index.array) : null;
      if (!idx) { idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; }
      if (det < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      const mat = m.material;
      items.push({ name: m.name, group, color: mat.color ? mat.color.getHexString() : 'ffffff', map: mat.map && group !== 'Skin' ? texOf(mat.map) : null,
        pos: b64(pos), nor: N ? b64(nor) : null, uv: uv ? b64(uv) : null, idx: b64(idx) });
    };
    add(skin, 'Skin');
    for (const m of parts) { if (!inScene(m) || !m.visible && m.material.opacity < .02) continue; const grp = /Kidney/.test(m.name) && m.geometry.attributes.position.count < 5000 ? 'Adrenal' : m.name; add(m, grp); }
    tex.forEach((id, t) => { const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(t.image, 0, 0, 512, 512); texData[id] = c.toDataURL('image/jpeg', .88); });
    const A = {}; for (const k in anchors) if (anchors[k]) A[k] = anchors[k].toArray();
    return { items, tex: texData, anchors: A };
  });
  fs.writeFileSync(out, JSON.stringify(data));
  console.log('items', data.items.length, data.items.map((i) => i.group + (i.map != null ? '*' : '')).join(' '), 'tex', data.tex.length, 'anchors', Object.keys(data.anchors).join(','));
  await b.close();
})();
