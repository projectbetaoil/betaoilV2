// สคริปต์สั้นๆ ที่ต้องฝังในหน้า (inline) เพราะต้องรันก่อนวาดหน้า
// เก็บไว้ที่เดียวเพื่อให้ astro.config.mjs คำนวณลายนิ้วมือ (hash) ใส่ใน CSP ได้อัตโนมัติ
// ⚠ ห้ามฝัง <script is:inline> ที่อื่นโดยไม่ผ่านไฟล์นี้: CSP จะบล็อกสคริปต์ที่ไม่มี hash
import { createHash } from 'node:crypto';

// ลิงก์ทดลองแชต /#nuch=<รหัส>: เก็บรหัสไว้ในแท็บนี้แล้วลบออกจากที่อยู่เว็บ
// รหัสมาหลังหน้าเปิดแล้ว (hashchange): โหลดหน้าใหม่ ข้อความในแชตว่าใครอ่านได้จะได้ตรงตั้งแต่แรก
// ⚠ ต้องเป็นสคริปต์แรกของหน้า สคริปต์อื่น (เช่นระบบวัดผล) จะได้ไม่เห็นรหัส
export const chatTrialScript = "(function(){function f(e){var h=location.hash;if(h.indexOf('#nuch=')!==0)return;try{sessionStorage.setItem('betaoil-nuch-trial',decodeURIComponent(h.slice(6)))}catch(e){}history.replaceState(history.state,'',location.pathname+location.search);if(e)location.reload()}f();addEventListener('hashchange',f)})()";

// คำสั่ง JavaScript ที่ iOS ต่ำกว่า 15.4 / Chrome ต่ำกว่า 97 ยังไม่มี แต่ฉากเปิดหน้าแรกและแชตใช้ (ไม่มีแล้วสคริปต์ทั้งไฟล์หยุด)
export const oldJsScript = "(function(){var A=Array.prototype;function d(P,n,f){P[n]||Object.defineProperty(P,n,{value:f,writable:true,configurable:true})}function at(i){i=Math.trunc(i)||0;return this[i<0?this.length+i:i]}d(A,'at',at);d(String.prototype,'at',at);d(A,'findLastIndex',function(f,t){for(var i=this.length-1;i>=0;i--)if(f.call(t,this[i],i,this))return i;return -1});d(A,'findLast',function(f,t){return this[this.findLastIndex(f,t)]})})()";

// --vh = 1% ของความสูงจอ (ดูคำอธิบายใน layouts/Base.astro)
export const vhScript = "(function(){var d=document.documentElement,w=0;function f(){if(innerWidth===w)return;w=innerWidth;d.style.setProperty('--vh',innerHeight/100+'px')}f();addEventListener('resize',f,{passive:true})})()";

// ระดับคุณภาพตามเครื่อง (high / mid / low) ใส่ไว้ที่ <html data-q> ก่อนวาดหน้า ให้ CSS และสคริปต์ทุกฉากอ่านค่าเดียวกัน
// รายละเอียดเกณฑ์และการลดระดับระหว่างใช้ อยู่ใน src/lib/quality.ts (ต้องแก้ 2 ที่ให้ตรงกัน)
// - low: ประหยัดเน็ต / เน็ต 2G / RAM ไม่เกิน 2 GB / CPU ไม่เกิน 2 แกน / ครั้งก่อนสร้างฉาก 3D ไม่จบ (เครื่องค้าง/แท็บดับ)
// - mid: RAM 4 GB (Chrome ปัดลง: เครื่อง 4–7 GB) · ไม่ใช้จำนวนแกน CPU แบ่ง mid เพราะ Safari บน iPhone ทุกรุ่นรายงาน 4
// - ค่าที่จำไว้ (bo-q2): ระดับที่ลดลงเอง จำ 2 วันแล้วกลับมาวัดใหม่ · ?q=low|mid|high บังคับเอง (ทดสอบ) ?q=auto ล้างค่า
//   (เปลี่ยนชื่อจาก bo-q เดิม: ล้างค่า low ที่ค้างจากตัววัดรุ่นก่อน ซึ่งเคยปิดภาพเคลื่อนไหวทั้งเว็บไว้ 7 วัน)
// - เครื่องแรง (<html data-qs="1">) ลดเองต่ำสุดแค่ mid ไม่มีวันตกไป low จากการวัด:
//   คอม/มือถือ Android ที่ CPU ≥ 8 แกน และ RAM ≥ 8 GB (หรือเบราว์เซอร์ไม่บอก RAM เช่น Firefox)
//   iPhone/iPad ที่ใช้ iOS 17 ขึ้นไป (รองรับเฉพาะ iPhone XS/XR ปี 2018 ขึ้นไป) เพราะ Safari ไม่บอก RAM และรายงาน CPU 4 แกนทุกรุ่น
// - ธงสร้างฉาก 3D ค้าง (bo-q2-build) นับว่าเครื่องค้างเฉพาะถ้าเพิ่งเกิดไม่เกิน 30 นาที และลดลงทีละ 1 ระดับ (high→mid→low) ไม่ตกไป low ทันที
export const qualityScript = "(function(){var d=document.documentElement,n=navigator,c=n.connection||{},m=n.deviceMemory,k=n.hardwareConcurrency,r=['low','mid','high'],q=2,s=null,L,K='bo-q2',B='bo-q2-build',N=Date.now(),U=n.userAgent,I=/iP(hone|ad|od)/.test(U)||/Macintosh/.test(U)&&n.maxTouchPoints>1,V=Math.max(+(/Version\\/(\\d+)/.exec(U)||[])[1]||0,+(/OS (\\d+)_/.exec(U)||[])[1]||0),G=(k>=8&&(!m||m>=8))||(I&&V>=17)?1:0;if(G)d.dataset.qs='1';try{L=localStorage;L.removeItem('bo-q');L.removeItem('bo-q-build');var u=/[?&]q=(high|mid|low|auto)\\b/.exec(location.search);if(u){if(u[1]==='auto')L.removeItem(K);else L.setItem(K,JSON.stringify({q:u[1],t:N,f:1}))}s=JSON.parse(L.getItem(K)||'null');if(s&&N-s.t>(s.f?18e5:1728e5)){L.removeItem(K);s=null}var b=+L.getItem(B);if(b){L.removeItem(B);if(N-b<18e5&&!(s&&s.f)){var i=s&&r.indexOf(s.q)>=0?r.indexOf(s.q):2;s={q:r[Math.max(G,i-1)],t:N};L.setItem(K,JSON.stringify(s))}}}catch(e){}if(c.saveData||/(^|-)2g$/.test(c.effectiveType||'')||(m&&m<=2)||(k&&k<=2))q=0;else if(m&&m<8)q=1;if(s&&r.indexOf(s.q)>=0)q=s.f?r.indexOf(s.q):Math.min(q,Math.max(G,r.indexOf(s.q)));d.dataset.q=r[q]})()";

// วิดีโอเปิดหน้า: ตั้งความสูงฉากค้างจอก่อนวาดหน้า (ดู src/components/home/Hero.astro)
export const heroScrubScript = "(function(){var s=document.querySelector('[data-hero]');if(s&&s.hasAttribute('data-scrub')&&document.documentElement.dataset.q!=='low'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)s.classList.add('scrub')})()";

// ฉากแกะกล่อง: ใส่ .anim ทันทีที่ HTML ส่วนนี้มาถึง ภาพแรกเป็นฉากกล่อง (ภาพกล่อง 3D) เลย ไม่โผล่ภาพนิ่งก่อน (ดู src/components/home/UnboxScene.astro)
export const unboxAnimScript = "document.documentElement.dataset.q==='low'||matchMedia('(prefers-reduced-motion: reduce)').matches||document.currentScript.parentElement.classList.add('anim')";

// โหลดหน้าถัดไปล่วงหน้า (speculation rules)
// ไม่โหลดล่วงหน้าให้ปุ่มสลับภาษา: หน้าที่ prerender ไว้จะเด้งกลับบนสุดตอนเปิด ทำให้จำตำแหน่งเดิมไม่ได้ (ดู src/lib/lang-scroll.ts)
export const speculationRules = JSON.stringify({ prerender: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/(cart|checkout|account|orders)/*' } }, { not: { href_matches: '/en/(cart|checkout|account|orders)/*' } }, { not: { selector_matches: '[data-lang-switch]' } }] }, eagerness: 'moderate' }] });

// ปุ่ม "คำสั่งซื้อของฉัน" บนหัวเว็บ: โชว์เฉพาะเครื่องที่เคยสั่งซื้อ (ดู src/lib/orders.ts) รันทันทีหลังหัวเว็บ ปุ่มไม่กระโดด
export const ordersBtnScript = "try{var o=JSON.parse(localStorage.getItem('betaoil-orders-v1')||'[]');if(Array.isArray(o)&&o.length)document.querySelector('[data-orders-link]').hidden=false}catch(e){}";

// ปุ่มบัญชีบนหัวเว็บ: ปกติ = "เข้าสู่ระบบ" ไป /login/ · มี session ในเครื่อง (src/lib/auth.ts) = "บัญชีของฉัน" ไป /account/ (ทำก่อนวาดหน้า ไม่กระพริบ)
export const acctBtnScript = "try{if(localStorage.getItem('betaoil-session')||localStorage.getItem('betaoil-admin-session'))document.querySelectorAll('[data-acct]').forEach(function(a){a.setAttribute('href',a.getAttribute('href').replace('/login/','/account/'));var l=a.querySelector('[data-acct-l]');if(l)l.textContent=a.getAttribute('data-in')})}catch(e){}";

// ปุ่มหัวใจบนหัวเว็บ: แสดงเมื่อเคยกดหัวใจไว้ พร้อมจำนวน (คีย์เดียวกับ src/lib/favs.ts) ทำก่อนวาดหน้า ไม่กระพริบ
export const favBtnScript = "try{var o=JSON.parse(localStorage.getItem('betaoil-fav-sets')||'[]');if(Array.isArray(o)&&o.length){document.querySelector('[data-fav-link]').hidden=false;document.querySelectorAll('[data-fav-count]').forEach(function(b){b.textContent=o.length;b.hidden=false})}}catch(e){}";

// หน้าแรก: เปิดใหม่จากบนสุด ให้เบราว์เซอร์จัดวางเฉพาะส่วนที่เห็นก่อน ส่วนที่เหลือค่อยจัดทีละส่วน (ดู src/lib/lay-later.ts)
// ไม่ใช้ตอนย้อนกลับ รีเฟรช หรือมี #หัวข้อ เพราะต้องรู้ความสูงจริงเพื่อไปตำแหน่งเดิมทันที
export const layLaterScript = "try{var n=performance.getEntriesByType('navigation')[0];if(n&&n.type==='navigate'&&!location.hash&&!sessionStorage.getItem('scroll-mem-back')){var c=document.documentElement.classList,f=function(){c.remove('hold')};c.add('lay','hold');['scroll','wheel','touchstart','keydown'].forEach(function(t){addEventListener(t,f,{once:true,passive:true,capture:true})});setTimeout(f,15e3)}}catch(e){}";

// หน้าแรก: จอตั้งหรือจอกว้าง (html.tall) ให้ CSS จัดภาพแรกของฉากเปิดตัวได้เลยโดยไม่ต้องรอไฟล์ของฉาก
// รันในหัวเอกสาร ตอนที่ยังไม่มีอะไรให้จัดวาง จึงไม่ทำให้หน้าค้าง · 56/103/115 = ความสูงหัวเว็บ (ค่าเดียวกับ --hdr ใน OpeningScene.astro)
export const tallScript = "(function(){var w=innerWidth;document.documentElement.classList.toggle('tall',w/Math.max(440,innerHeight-(w<720?56:w<1024?103:115))<=1.28)})()";

// ภาพที่โหลดไม่สำเร็จ (เน็ตหลุดชั่วครู่ หรือเซิร์ฟเวอร์ปฏิเสธบางไฟล์): ขอใหม่เอง 3 ครั้ง ห่างกัน 1.2 / 5 / 15 วิ
// Safari จำความล้มเหลวของที่อยู่ภาพนั้นไว้ทั้งหน้า ภาพเดียวกันทุกจุดจึงว่าง (กล่องเบต้าออยล์หายใน /body/3d/ บน iPhone 28 ธ.ค. 2569) ต้องเปลี่ยนที่อยู่ (?r=1) จึงจะขอใหม่จริง
// อยู่ในหัวเอกสารเพื่อรับทุกภาพตั้งแต่ภาพแรก · data-r = ครั้งที่ลองแล้ว
export const imgRetryScript = "(function(){var W=[1200,5000,15e3],D=document;function u(el,a,n){var v=el.getAttribute(a);if(v)el.setAttribute(a,v.replace(/(\\/images\\/[^\\s,?#]+)(\\?r=\\d)?/g,'$1?r='+n))}D.addEventListener('error',function(e){var t=e.target,n,s,p;if(t.tagName!=='IMG'||(n=+t.getAttribute('data-r')||0)>=W.length)return;s=t.getAttribute('src');if(!s||s.indexOf('/images/')<0)return;t.setAttribute('data-r',n+1);setTimeout(function(){if(t.getAttribute('src')!==s)return;p=t.parentNode;if(p&&p.tagName==='PICTURE')[].forEach.call(p.querySelectorAll('source'),function(x){u(x,'srcset',n+1)});u(t,'srcset',n+1);u(t,'src',n+1)},W[n])},true);D.addEventListener('load',function(e){var t=e.target;if(t.tagName==='IMG'&&t.hasAttribute('data-r')){t.removeAttribute('data-r');if(t.style.visibility==='hidden')t.style.visibility=''}},true)})()";

// ภาพเบลอระหว่างรอโหลด (ดู src/lib/blur-images.mjs): ภาพจริงมาถึงแล้วเอาภาพเบลอที่อยู่ข้างหลังออก · อยู่ในหัวเอกสารเพื่อรับทุกภาพตั้งแต่ภาพแรก
export const blurScript = "document.documentElement.classList.add('lq');document.addEventListener('load',function(e){var t=e.target;if(t.tagName==='IMG'&&t.hasAttribute('data-lq'))t.removeAttribute('data-lq')},true)";

// แตะหรือชี้ลิงก์ไปหน้าร่างกาย 3D: เริ่มโหลดไฟล์หุ่นไว้ก่อน (ต้องอยู่ในไฟล์นี้ ไม่อย่างนั้นกฎความปลอดภัยของเว็บ (CSP) ไม่ให้สคริปต์ทำงาน)
export const bodyPrefetchScript = "(function(){var d=0;function w(e){if(d)return;var a=e.target&&e.target.closest&&e.target.closest('a[href^=\"/body/3d/\"]');if(!a)return;var c=navigator.connection;if(c&&c.saveData)return;d=1;var l=document.createElement('link');l.rel='prefetch';l.as='fetch';l.crossOrigin='anonymous';l.href='/models/body/body-lite.glb';document.head.appendChild(l);}document.addEventListener('pointerdown',w,{passive:true});document.addEventListener('pointerover',function(e){if(e.pointerType==='mouse')w(e);},{passive:true});})();";

// ฉากเปิดหน้าแรก: รับการแตะหรือเลื่อนครั้งแรกตั้งแต่ภาพแรกขึ้น ก่อนไฟล์สคริปต์ของหน้าจะมาถึง (เดิมการแตะช่วงนั้นหายไป ต้องแตะซ้ำ)
// จำไว้ที่ data-opening-intent แล้ว src/scenes/opening/scene.js เล่นต่อเองเมื่อพร้อม · รอเกิน 12 วินาที (โหลดไม่สำเร็จ) เลิกรับและปลดล็อกการเลื่อน ลูกค้าไม่ติดอยู่หน้านี้
export const openingTapScript = `(function(){
var sec=document.querySelector('[data-opening]'),stage=sec&&sec.querySelector('#stage'),next=sec&&sec.querySelector('#next'),root=document.documentElement;
if(!stage||!next||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
var off=new AbortController(),timer=0,y=0;
function on(el,type,fn,passive,capture){el.addEventListener(type,fn,{signal:off.signal,passive:passive,capture:!!capture})}
function start(){
if(sec.dataset.openingReady||Math.abs(sec.getBoundingClientRect().top-(parseFloat(getComputedStyle(stage).top)||0))>=30)return false;
if(!sec.dataset.openingIntent){sec.dataset.openingIntent='1';next.classList.add('wait');root.classList.add('opening-scroll-lock');
timer=setTimeout(function(){off.abort();if(sec.dataset.openingReady)return;delete sec.dataset.openingIntent;next.classList.remove('wait');root.classList.remove('opening-scroll-lock')},12000)}
return true}
function down(e){if(start()&&e.cancelable)e.preventDefault()}
on(window,'wheel',function(e){if(!e.ctrlKey&&e.deltaY>0&&!(e.target.closest&&e.target.closest('dialog,[role=dialog],header.site nav')))down(e)},false,true);
on(stage,'touchstart',function(e){y=e.touches[0]?e.touches[0].clientY:0},true);
on(stage,'touchmove',function(e){if(e.touches.length===1&&y-e.touches[0].clientY>12)down(e)},false);
on(stage,'click',function(e){if(e.target.closest('#next')||!e.target.closest('a,button,input'))start()},true);
on(window,'keydown',function(e){if([' ','PageDown','ArrowDown','End'].indexOf(e.key)>=0&&!(e.target.closest&&e.target.closest('a,button,input,textarea,select,dialog,[role=dialog]')))down(e)},false);
sec.addEventListener('opening:loaded',function(){off.abort();clearTimeout(timer)},{once:true})
})()`;

const sha = (s) => `sha256-${createHash('sha256').update(s).digest('base64')}`;
export const inlineScriptHashes = [chatTrialScript, oldJsScript, vhScript, qualityScript, heroScrubScript, unboxAnimScript, speculationRules, ordersBtnScript, acctBtnScript, favBtnScript, layLaterScript, tallScript, imgRetryScript, blurScript, bodyPrefetchScript, openingTapScript].map(sha);
