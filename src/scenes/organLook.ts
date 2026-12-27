// หน้าตาอวัยวะ 3D "แบบเข้าใจง่าย" (ลูกค้าเลือกจาก 3 แบบ 25 ธ.ค. 2569): อวัยวะสีอ่อนเรียบ ให้เส้นเลือดแดงเด่นที่สุด
// คู่กับเลข 1 2 3 ในหน้าเว็บ (organVessel.ts) · ใช้กับหุ่นใน bodyLite.ts
import * as THREE from 'three';

// เส้นเลือดบนผิวอวัยวะ: ความหนา (เท่า) และรัศมีเล็กสุดที่ยังแสดง (ตัดเส้นฝอยออก ให้ดูไม่รก)
export const ARTERY = { k: 1.6, min: 70 };

//            สีสว่าง     สีเงา
const COLORS: Record<string, [string, string]> = {
  Brain: ['#fbd9d3', '#e9b3ab'], Heart: ['#f9c3bd', '#e5958f'], Liver: ['#eec0a8', '#d2957c'], Kidney: ['#f0bfb0', '#d59484'],
  Lungs: ['#f8ccd0', '#e09aa2'], Stomach: ['#f6bfae', '#d98f7c'], Pancreas: ['#f8dda6', '#dfae68'], Duodenum: ['#f0bcb2', '#cf8f84'], Bone: ['#fdf4e0', '#dcc69c'], Cartilage: ['#a9d4f0', '#7fb0d6'],
  artery: ['#e0202c', '#b01020'], vein: ['#86aee8', '#5c86c6'], other: ['#f6e2bd', '#dfc18c'],
};

function material(cols: [string, string], map: THREE.Texture | null, center: THREE.Vector3 | null) {
  map?.updateMatrix();
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, defines: { ...(map ? { FOLD: 1 } : {}), ...(center ? { SMOOTH: 1 } : {}) },
    uniforms: { md: { value: new THREE.Vector4(1, 1, 1, 0) }, cA: { value: new THREE.Color(cols[0]) }, cB: { value: new THREE.Color(cols[1]) }, op: { value: 1 }, ctr: { value: center ?? new THREE.Vector3() }, tMap: { value: map }, uvT: { value: map?.matrix ?? new THREE.Matrix3() } },
    vertexShader: `uniform vec3 ctr; uniform mat3 uvT; varying vec3 vN, vV; varying vec2 vU;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vec3 n = normalize(mat3(modelMatrix) * normal);
        #ifdef SMOOTH
          n = normalize(mix(n, normalize(w.xyz - ctr), .55));
        #endif
        vU = (uvT * vec3(uv, 1.)).xy;
        vN = mat3(viewMatrix) * n; vec4 v = viewMatrix * w; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 cA, cB; uniform vec4 md; uniform float op; uniform sampler2D tMap; varying vec3 vN, vV; varying vec2 vU;
      void main(){ vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.) n = -n;
        float d = dot(n, normalize(vec3(-.45, .7, .75))) * .5 + .5, f = 1. - max(dot(n, v), 0.);
        vec3 c = mix(cB, cA, smoothstep(.2, .8, d)); c = mix(c, vec3(1.), pow(f, 3.) * .35);
        c = mix(c, md.rgb * (.55 + .75 * dot(c, vec3(.3, .5, .2))), md.a); // สีตามอาการ (organTags.ts)
        c *= 1. - .2 * smoothstep(.42, .05, d); // เงาด้านล่างเข้มขึ้น ให้เห็นความกลม
        float s = max(dot(n, normalize(normalize(vec3(-.45, .7, .75)) + v)), 0.); c += vec3(1., .96, .92) * (pow(s, 60.) * .42 + pow(s, 12.) * .1); // ผิวชุ่มมีแสงสะท้อน
        #ifdef FOLD
          // ร่องสมองจากภาพผิวของโมเดล → ลายหยักเรียบๆ
          c = mix(cB * .93, c, smoothstep(.2, .34, dot(texture2D(tMap, vU).rgb, vec3(.3, .5, .2))));
        #endif
        gl_FragColor = vec4(c, op);
        #include <colorspace_fragment>
      }`,
  });
}

// เปลี่ยนวัสดุของทุกชิ้นในหุ่น (ยกเว้นผิวกาย) เป็นแบบเข้าใจง่าย
export function applyLook(groups: Map<string, THREE.Mesh[]>) {
  for (const [g, meshes] of groups) meshes.forEach((m, i) => {
    const map = (m.material as THREE.MeshStandardMaterial).map;
    // ตับมีหลายชิ้น: ชิ้นแรกคือตัวตับ ชิ้นที่ไม่มีภาพผิวคือหลอดเลือดดำ ที่เหลือคือถุงน้ำดีกับท่อ
    const organ = g in COLORS && (g !== 'Liver' || i === 0);
    const key = organ ? g : /Art/.test(g) ? 'artery' : g === 'Vein' || (g === 'Liver' && !map) ? 'vein' : 'other';
    const brain = g === 'Brain';
    const mt = material(COLORS[key], brain ? map : null, brain ? new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()) : null);
    m.material = mt;
    // ฉากจางเข้าออกด้วย material.opacity: ส่งต่อให้ shader
    m.onBeforeRender = () => { mt.uniforms.op.value = mt.opacity; mt.uniformsNeedUpdate = true; };
  });
}
