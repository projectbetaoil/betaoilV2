// @ts-nocheck
// เนื้อน้ำมันและเม็ดซอฟต์เจล: แสงสตูดิโอชุดเดียวกันทุกช่วงของเรื่อง และท่อน้ำมัน 3 มิติที่วาดตามเส้นโค้งใดก็ได้
import * as THREE from 'three';

export const LIGHT = `
float soft(vec3 d,vec3 c,vec2 s,float e){       // กล่องไฟสตูดิโอ
  vec3 x=normalize(cross(vec3(0,1,.001),c)),y=cross(c,x);float z=dot(d,c);
  if(z<=0.)return 0.;vec2 q=abs(vec2(dot(d,x),dot(d,y))/z);
  return smoothstep(s.x+e,s.x-e,q.x)*smoothstep(s.y+e,s.y-e,q.y);
}
vec3 env(vec3 d){
  float b=d.y+.22*sin(d.x*4.+1.)+.12*sin(d.x*9.+d.z*5.);
  vec3 c=mix(vec3(.30,.13,.012),vec3(1.,.86,.52),smoothstep(-.55,.15,b));
  c=mix(c,vec3(.42,.20,.02),.75*smoothstep(.16,.24,b)*smoothstep(.46,.34,b));c=mix(c,vec3(1.,.93,.70),smoothstep(.5,.8,b));
  c+=vec3(1.,.96,.86)*2.6*soft(d,normalize(vec3(-.55,.75,.55)),vec2(.42,.26),.08);
  c+=vec3(1.,.93,.78)*1.9*soft(d,normalize(vec3(.95,.15,.35)),vec2(.13,.75),.07);
  c+=vec3(1.,.95,.80)*1.5*soft(d,normalize(vec3(-.9,.0,-.5)),vec2(.2,.8),.12);
  c+=vec3(1.,.90,.62)*1.5*exp(-9.*(1.-max(dot(d,normalize(vec3(.1,.2,-1.))),0.)));   // ไฟหลัง
  return c;
}
vec3 gelcap(vec3 rd,vec3 n){                     // เปลือกซอฟต์เจลทึบสีเหลืองทองแบบเม็ดจริง: เนื้อแน่น เงานุ่มแบบเจล ไม่ใสเห็นทะลุ
  vec3 K=normalize(vec3(-.45,.7,.75)),r=reflect(rd,n);float l=dot(n,K),v=max(dot(n,-rd),0.),F=.035+.5*pow(1.-v,5.);
  vec3 b=mix(vec3(.50,.155,.004),vec3(.98,.46,.018),smoothstep(-.75,.55,l));b=mix(b,vec3(1.12,.62,.055),.6*smoothstep(.35,1.,l));
  b+=vec3(.42,.17,.008)*.6*pow(max(dot(n,normalize(vec3(.42,-.62,.45))),0.),2.2);     // แสงซึมในเนื้อเจลด้านล่าง
  b*=mix(vec3(.66,.52,.40),vec3(1.),smoothstep(.0,.62,v));
  float s=soft(r,normalize(vec3(-.45,.62,.7)),vec2(.22,.34),.07),s2=soft(r,normalize(vec3(.75,.25,.6)),vec2(.05,.42),.07);
  float glow=soft(r,normalize(vec3(-.35,.5,.8)),vec2(.35,.45),.7);
  return b+vec3(1.,.96,.84)*(s*.95+s2*.38+glow*.12+F*.22*(.3+.7*smoothstep(-.2,.6,r.y)));
}
// เนื้อน้ำมัน: n ผิวหน้า, m ผิวหลัง (ชี้ออก), L ระยะที่แสงเดินในเนื้อ, vC สี
vec3 oilShade(vec3 rd,vec3 n,vec3 m,float L,vec3 vC){
  float v=max(dot(n,-rd),0.),F=.035+.965*pow(1.-v,5.),k=1.-v;vec3 r=refract(rd,n,1./1.45),e=refract(r,-m,1.45);if(dot(e,e)<.01)e=reflect(r,-m);
  vec3 ab=exp(-(1.-vC)*(1.35+3.2*(1.-exp(-L*3.2))+2.6*k*k*k));                                            // ยิ่งหนายิ่งเข้ม ขอบเข้มแบบแก้ว
  vec3 c=env(e)*ab*1.18+vC*vC*vec3(.24,.20,.08)*(1.-exp(-L*7.));
  c+=vC*vec3(1.,.8,.4)*.55*pow(max(dot(n,normalize(vec3(.35,-.65,.5))),0.),4.);          // แสงลอดมารวมด้านล่าง
  c=mix(c,c*vC*1.32,.55);                                                               // สีทองอิ่มขึ้น ไม่ออกน้ำตาล
  vec3 q=reflect(rd,n);c=mix(c,env(q),min(F,.55));
  float s=soft(q,normalize(vec3(-.35,.72,.6)),vec2(.60,.12),.04)+.45*soft(q,normalize(vec3(.75,.12,.62)),vec2(.07,.6),.05);
  return c+vec3(1.,.97,.88)*s*1.05;
}
vec3 tone(vec3 c){c=max(c,0.);c=mix(c,1.-exp(-c*1.25),smoothstep(.55,1.2,max(c.r,max(c.g,c.b))));return pow(c,vec3(1./2.2));}`;

const OIL_FS = `${LIGHT}
varying vec3 vP,vN,vG,vC;varying vec3 vI;uniform float uFlow,uLive;
void main(){
  vec3 N=normalize(vN),G=normalize(vG+1e-5),B=cross(N,G),rd=normalize(vP-vec3(0,0,9));
  N=normalize(N-rd*max(0.,dot(N,rd)+.02));                                            // ผิวที่ขอบสายต้องหันหาผู้ชมเสมอ ไม่งั้นขอบเป็นจุด
  float R=vI.x,s=vI.y,a=vI.z,thick=smoothstep(.012,.07,R);
  // กระแสน้ำมัน: ริ้วยาวตามทางไหล เลื่อนไปกับเวลา
  float x=s*2.2-uFlow*9.;
  float f1=sin(a*3.+x*.55+1.7*sin(x*.31+a))+.6*sin(a*5.-x*.8+2.*sin(x*.23-a*2.)),f2=sin(x*1.3+a*2.+sin(x*.7));
  vec3 n=normalize(N+(B*f1*.17+G*f2*.08)*thick);
  vec3 r=refract(rd,n,1./1.45);float L=2.*R*max(dot(r,-n),.08);
  vec3 q=n*R+r*L;q-=G*dot(q,G)*.85;vec3 m=normalize(normalize(q)+(B*sin(a*3.+x*.6+uLive*.5+1.5*sin(x*.4))*.55+G*sin(x*.8-a*2.)*.30)*thick);
  gl_FragColor=vec4(tone(oilShade(rd,n,m,L,vC)),1.);
}`;
const uniforms = () => ({ uFlow: { value: 0 }, uLive: { value: 0 } });

/* ท่อน้ำมันหลายเส้นในคำสั่งวาดเดียว: เส้นกลางกับรัศมีของแต่ละเส้นอยู่ในแถวของ texture */
// จุดหนึ่งของสายมี: ตำแหน่ง, รัศมี r, ระยะตามสาย s, lob 0..1 = บิดเป็นสามเกลียว, tw = มุมบิด
export function createTubes(rows, N, M) {
  const data = new Float32Array(rows * 2 * N * 4), tex = new THREE.DataTexture(data, N, rows * 2, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  const g = new THREE.InstancedBufferGeometry(), p = new Float32Array(N * (M + 1) * 3), ix = [];
  for (let i = 0; i < N; i++) for (let j = 0; j <= M; j++) { const k = (i * (M + 1) + j) * 3; p[k] = i; p[k + 1] = j / M * Math.PI * 2; if (i < N - 1 && j < M) { const a = i * (M + 1) + j; ix.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); } }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = rows;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, toneMapped: false, uniforms: { ...uniforms(), D: { value: tex }, uN: { value: N } }, fragmentShader: OIL_FS,
    vertexShader: `uniform highp sampler2D D;uniform float uN,uFlow,uLive;varying vec3 vP,vN,vG,vC,vI;
      vec4 at(float i){return texelFetch(D,ivec2(int(clamp(i,0.,uN-1.)),gl_InstanceID*2),0);}
      vec3 S(float i){return texelFetch(D,ivec2(int(clamp(i,0.,uN-1.)),gl_InstanceID*2+1),0).xyz;}
      vec3 T;vec4 C;
      vec3 P(float i,float a){
        C=at(i);T=normalize(at(i+1.).xyz-at(i-1.).xyz+1e-6);vec3 b=normalize(cross(T,vec3(0,0,1))+vec3(1e-5,0,0)),k=cross(b,T);
        vec3 q=S(i);float s=q.x,w=smoothstep(.02,.09,C.w)*(1.-q.y),x=s-uFlow*4.;
        float r=C.w*(1.+w*(.10*sin(a*2.+x*1.7)+.055*sin(a*3.-x*2.9+uLive)+.05*sin(x*3.3-uLive*1.6))+q.y*(.27*cos(3.*(a-q.z))+.05*sin(x*2.1-uLive*1.4)));
        return C.xyz+r*(b*cos(a)+k*sin(a)*mix(1.,.72,w));
      }
      void main(){
        float i=position.x,a=position.y;vec3 di=P(i+1.,a)-P(i-1.,a),da=P(i,a+.08)-P(i,a-.08),p=P(i,a),n=cross(di,da);
        vec3 o=p-C.xyz;if(dot(n,o)<0.)n=-n;if(dot(n,n)<1e-16)n=dot(o,o)>1e-12?o:T;
        vP=p;vN=normalize(n);vG=T;vec3 q=S(i);
        // สามสันของเกลียว = น้ำมันสามชนิด: คาโนลา รำข้าว มะกอก สีค่อยๆ ไล่เข้าหากัน
        vec3 k=a-q.z-vec3(0.,2.0944,4.18879),e=pow(.5+.5*cos(k),vec3(2.));e/=e.x+e.y+e.z;
        vC=mix(vec3(.99,.68,.08),e.x*vec3(1.,.78,.14)+e.y*vec3(.98,.58,.04)+e.z*vec3(.90,.74,.10),q.y*.85);vI=vec3(C.w,q.x,a);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  return {
    mesh, N, rows, data,
    set(row, i, x, y, z, r, s, lob = 0, tw = 0) { const k = (row * 2 * N + i) * 4, q = k + N * 4; data[k] = x; data[k + 1] = y; data[k + 2] = z; data[k + 3] = r; data[q] = s; data[q + 1] = lob; data[q + 2] = tw; },
    hide(row) { data.fill(0, row * 2 * N * 4, (row * 2 + 1) * N * 4); },
    done(flow, live) { tex.needsUpdate = true; mat.uniforms.uFlow.value = flow; mat.uniforms.uLive.value = live; },
  };
}

/* รวมสายน้ำมันกับหยดทั้งหมดให้เป็นผิวน้ำเดียวกัน
   แต่ละจุดวาดเป็นก้อนฟุ้ง (gaussian) บวกกันลงภาพพัก ผลรวม F ให้ความหนา = R*sqrt(1+log2 F) ซึ่งเป็นหน้าตัดกลมพอดีเมื่อมีสายเดียว
   และหลอมเข้าหากันเองเมื่อหลายสายมาเจอกัน ขอบคมเท่าจอเพราะคำนวณผิวที่ความละเอียดเต็ม */
export function createMerge(n) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene(), q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', q.attributes.position); g.setIndex(q.index);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('sp', A); g.setAttribute('sd', B);
  const dots = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec4 sp,sd;varying vec4 v;void main(){vec2 s=vec2(max(sp.w*.849,sd.z),sp.w*.849),d=sd.xy;v=vec4(position.xy*3.2,sp.w,sd.w);
      gl_Position=projectionMatrix*viewMatrix*vec4(sp.xyz+vec3(d*position.x*s.x*3.2+vec2(-d.y,d.x)*position.y*s.y*3.2,0.),1.);}`,
    fragmentShader: 'varying vec4 v;void main(){float e=max(0.,exp(-.5*dot(v.xy,v.xy))-.006)*v.w;gl_FragColor=vec4(e,e*v.z,0.,e);}' }));
  dots.frustumCulled = false; scene.add(dots);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { F: { value: rt.texture }, uHalf: { value: 2.2 }, uAsp: { value: 1 }, uOp: { value: 1 }, uLive: { value: 0 }, uBox: { value: new THREE.Vector4(-1, -1, 1, 1) } },
    vertexShader: 'uniform vec4 uBox;varying vec2 vUv;void main(){vec2 p=mix(uBox.xy,uBox.zw,uv);vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}',      // วาดเฉพาะกรอบที่มีน้ำมัน ไม่ต้องคำนวณทั้งจอ
    fragmentShader: `${LIGHT}
      varying vec2 vUv;uniform sampler2D F;uniform float uHalf,uAsp,uOp,uLive;
      vec2 at(vec2 uv,vec2 z){                       // ขยายแบบโค้งเนียน (B-spline) ไม่เห็นตารางพิกเซล
        vec2 p=uv*z-.5,f=fract(p);p-=f;vec2 a=(1.-f)*(1.-f)*(1.-f)/6.,b=(4.-6.*f*f+3.*f*f*f)/6.,d=f*f*f/6.,c=1.-a-b-d,s0=a+b,s1=c+d,o0=(p-.5+b/s0)/z,o1=(p+1.5+d/s1)/z;
        return s0.y*(s0.x*texture2D(F,vec2(o0.x,o0.y)).xy+s1.x*texture2D(F,vec2(o1.x,o0.y)).xy)+s1.y*(s0.x*texture2D(F,vec2(o0.x,o1.y)).xy+s1.x*texture2D(F,vec2(o1.x,o1.y)).xy);}
      void main(){
        vec2 z=vec2(textureSize(F,0));if(texture2D(F,vUv).x<.12)discard;
        vec2 e=.75/z;float w=2.*e.y*2.*uHalf;
        vec2 f=at(vUv,z),l=at(vUv-vec2(e.x,0.),z),r=at(vUv+vec2(e.x,0.),z),b=at(vUv-vec2(0.,e.y),z),u=at(vUv+vec2(0.,e.y),z);
        float R=f.y/f.x,H=1.+log2(max(f.x,1e-4));                                   // (ความหนา/R)^2
        vec2 dH=vec2(log2(max(r.x,1e-4)/max(l.x,1e-4)),log2(max(u.x,1e-4)/max(b.x,1e-4)))/w;
        float al=smoothstep(-.75,.75,H/max(fwidth(H),1e-5));if(al<=0.)discard;
        float h=sqrt(max(H,.0));vec2 g=R*dH/(2.*max(h,.12));g+=.10*vec2(sin(f.x*5.+vUv.y*31.+uLive),cos(f.x*4.-vUv.x*37.-uLive*.8))*smoothstep(1.,3.,H);
        vec3 n=normalize(vec3(-g,1.)),p=vec3((vUv*2.-1.)*vec2(uAsp,1.)*uHalf,h*R),rd=normalize(p-vec3(0.,0.,9.));
        vec3 m=normalize(vec3(g*.85+.13*vec2(sin(p.y*7.+p.x*4.+uLive),sin(p.x*8.-p.y*3.-uLive*.8)),-1.));
        gl_FragColor=vec4(tone(oilShade(rd,n,m,2.4*h*R,vec3(.99,.67,.05))),al*uOp*mix(.86,1.,smoothstep(.02,.10,h*R)));
      }` });
  const mesh = new THREE.Mesh(q, mat); mesh.frustumCulled = false; const sz = new THREE.Vector2(); let k = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  return {
    mesh, scene,
    start() { k = 0; x0 = y0 = 1e3; x1 = y1 = -1e3; },
    // จุดหนึ่งของสาย: รัศมี r, ทิศของสาย (dx,dy), ระยะถึงจุดถัดไป gap (0 = หยดเดี่ยว)
    add(x, y, z, r, dx, dy, gap, stretch = 0) {
      if (k >= n || r <= 1e-4) return; const s = r * .849, long = Math.max(s, gap * .95), f = 9 / (9 - z), w = 1.6 * r + gap;
      x0 = Math.min(x0, (x - w) * f); x1 = Math.max(x1, (x + w) * f); y0 = Math.min(y0, (y - w) * f); y1 = Math.max(y1, (y + w) * f);
      A.setXYZW(k, x, y, z, r); B.setXYZW(k++, dx, dy, gap ? long : s * (1 + stretch), gap ? gap / (long * 2.5066) : 1);
    },
    // เรียกก่อนวาดฉาก
    render(renderer, camera, half, op, live, on) {
      mesh.visible = on && op > 0 && k > 0; if (!mesh.visible) return;
      A.needsUpdate = B.needsUpdate = true; g.instanceCount = k;
      renderer.getDrawingBufferSize(sz); const w = Math.ceil(sz.x / 2), h = Math.ceil(sz.y / 2); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      const u = mat.uniforms, a = half * sz.x / sz.y, c = v => Math.max(-1, Math.min(1, v)); u.uBox.value.set(c(x0 / a), c(y0 / half), c(x1 / a), c(y1 / half)); u.uHalf.value = half; u.uAsp.value = sz.x / sz.y; u.uOp.value = op; u.uLive.value = live;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
    },
  };
}
