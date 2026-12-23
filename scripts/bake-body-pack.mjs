// ต่อจาก scripts/bake-body.cjs: JSON → public/models/body/body-lite.glb (ไฟล์เดียว บีบด้วย meshopt)
// ใช้: node scripts/bake-body-pack.mjs /tmp/body-bake.json public/models/body/body-lite.glb
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, quantize, meshopt, textureCompress, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp = '/tmp/body-bake.json', out = 'public/models/body/body-lite.glb'] = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(inp, 'utf8'));
const doc = new Document(); const buf = doc.createBuffer();
const scene = doc.createScene('body');
const f32 = (s) => new Float32Array(Buffer.from(s, 'base64').buffer.slice(0));
const u32 = (s) => new Uint32Array(Buffer.from(s, 'base64').buffer.slice(0));
const lin = (h) => [0, 2, 4].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const texs = data.tex.map((d, i) => doc.createTexture('t' + i).setMimeType('image/jpeg').setImage(Buffer.from(d.split(',')[1], 'base64')));
for (const it of data.items) {
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(f32(it.pos)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(u32(it.idx)).setBuffer(buf));
  if (it.nor) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(f32(it.nor)).setBuffer(buf));
  if (it.uv && it.map != null) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(f32(it.uv)).setBuffer(buf));
  const mat = doc.createMaterial(it.group).setBaseColorFactor([...lin(it.color), 1]).setRoughnessFactor(.5).setMetallicFactor(0).setDoubleSided(true);
  if (it.map != null) mat.setBaseColorTexture(texs[it.map]).setBaseColorFactor([1, 1, 1, 1]);
  const mesh = doc.createMesh(it.group).addPrimitive(prim.setMaterial(mat));
  scene.addChild(doc.createNode(it.group).setMesh(mesh).setExtras({ group: it.group }));
}
scene.setExtras({ anchors: data.anchors });
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
await doc.transform(
  dedup(), weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: .45, error: .0006 }),
  // รอบสอง (23 ธ.ค. 2569 ให้หน้า 3D โหลดเร็วขึ้น): ไฟล์ 1.40 → 0.76 MB ภาพแทบไม่ต่าง
  // ไฟล์ที่ใช้อยู่ทำด้วย CLI: gltf-transform simplify --ratio 0.5 --error 0.0005 แล้ว gltf-transform meshopt (ระดับ high)
  simplify({ simplifier: MeshoptSimplifier, ratio: .5, error: .0005 }),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }),
  quantize(),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await io.write(out, doc);
let v = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) v += p.getAttribute('POSITION').getCount();
console.log(out, fs.statSync(out).size, 'bytes,', v, 'vertices');
