// ตัวลูกโลกรีวิว (โหลดเมื่อเลื่อนใกล้ถึงเท่านั้น ดู ReviewGlobe.astro)
// เน้นลื่นบนมือถือ:
// - ไม่ดึงแผนที่จากเซิร์ฟเวอร์นอก: ใช้รูปร่างแผ่นดินโลก + จังหวัดไทยแบบย่อ 2 ไฟล์ในเว็บเราเอง (~50 KB gzip) วาดแค่ 4 ชั้น
// - ความละเอียดภาพสูงสุด 2x, ปิด antialias, ไม่วาดซ้ำเมื่อแผนที่นิ่ง (MapLibre วาดเฉพาะตอนขยับ)
// - มือถือ: นิ้วเดียวเลื่อนหน้าเว็บตามปกติ ใช้ 2 นิ้วเลื่อน/ซูมแผนที่ (ไม่ดักการเลื่อนหน้า) แตะรูปได้ตามปกติ
// - หมุดรวมกลุ่มเมื่ออยู่ใกล้กัน คำนวณใหม่ตอนแผนที่หยุดขยับเท่านั้น
import maplibregl from 'maplibre-gl';
// CSS ของแผนที่ (~70 KB) มากับไฟล์ JS นี้ (โหลดเมื่อเลื่อนใกล้ถึง) ไม่ฝังใน HTML ทุกหน้า ทำให้หน้าแรกเล็กลง ~10 KB (gzip)
// ใส่ไว้ต้น <head> = ลำดับเดียวกับตอนที่เคยฝังใน HTML (ก่อน CSS ของเว็บ) สไตล์ที่เว็บปรับทับจึงยังชนะเหมือนเดิม
import mapCss from 'maplibre-gl/dist/maplibre-gl.css?inline';
function addMapCss() {
  if (document.getElementById('maplibre-css')) return;
  const st = document.createElement('style'); st.id = 'maplibre-css'; st.textContent = mapCss;
  document.head.prepend(st);
}
import { dprCap, isHigh, isLow } from '@/lib/quality';
import { reviewCases, reviewFilters, provinceEn, filterOf, regionName, regionOrder, ALL, reviewLevels, noReviewColor, abroad, abroadColor, SHOW_HEALTH_STORIES, SHOW_CONDITIONS, conditionLabel, symptomGroups, symptomsIn, reviewNote, type ReviewCase } from '@/data/reviewGlobe';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]!);
const IMG = '/images/reviews/';

export function mountReviewGlobe(root: HTMLElement) {
  addMapCss();
  const stage = root.querySelector<HTMLElement>('.rg-map')!;
  const card = root.querySelector<HTMLElement>('.rg-card')!;
  const story = root.querySelector<HTMLDialogElement>('.rg-story')!;
  const chips = [...root.querySelectorAll<HTMLButtonElement>('.rg-chips button')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = () => stage.clientWidth < 600;
  // มุมกล้องเริ่มต้น: ให้ประเทศไทยทั้งประเทศอยู่ในพื้นที่ใต้หัวข้อพอดี (ไม่ให้รูปไปซ้อนกับหัวข้อ) ทุกขนาดจอ
  const TH: [[number, number], [number, number]] = [[97.3, 5.6], [105.7, 20.5]];
  // เว้นที่ให้ส่วนหัว/แถบควบคุม (แต่ละแบบวางไม่เหมือนกัน) แล้วจัดให้ไทยอยู่ในพื้นที่ที่เหลือ
  const pads = () => {
    const st = stage.getBoundingClientRect(), p = { top: 30, bottom: 30, left: 30, right: 30 };
    for (const el of root.querySelectorAll<HTMLElement>('.rg-title, .rg-head, .rg-ctrl')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.height > st.height * 0.8 || r.bottom <= st.top + 1) continue; // แถบหัวข้ออยู่เหนือแผนที่ ไม่ต้องเว้นที่
      const top = r.top - st.top, bottom = r.bottom - st.top, left = r.left - st.left;
      if (r.width < st.width * 0.45 && left < st.width * 0.25) p.left = Math.max(p.left, r.right - st.left + 30);
      else if (top + r.height / 2 < st.height / 2) p.top = Math.max(p.top, bottom + 24);
      else p.bottom = Math.max(p.bottom, st.height - top + 16);
    }
    return p;
  };
  const home = () => {
    const cam = map.cameraForBounds(TH, { padding: pads() });
    return { center: cam?.center ?? [100.9, 13], zoom: Math.min(cam?.zoom ?? 5, 5.6) };
  };
  let group = ALL, open: ReviewCase[] = [], idx = 0, markers: maplibregl.Marker[] = [];
  const list = () => reviewCases.filter((c) => group === ALL || filterOf(c) === group);

  // เครื่องที่ไม่มี WebGL (เก่ามาก/ปิดไว้) หรือเครื่องระดับ low (src/lib/quality.ts): แสดงเป็นตารางรูปแทน กดดูเรื่องได้เหมือนกัน
  const gl = !isLow() && (() => { try { const c = document.createElement('canvas').getContext('webgl2'); c?.getExtension('WEBGL_lose_context')?.loseContext(); return !!c; } catch { return false; } })();
  if (!gl) return mountGrid();

  // หน้า /reviews/ แผนที่เต็มจอ (หน้าไม่เลื่อน): ลาก 1 นิ้วได้ทุกทิศ
  // หน้าแรก: แผนที่อยู่กลางหน้า ใช้ 2 นิ้วเลื่อน/ซูม เพื่อให้ปัด 1 นิ้วเลื่อนหน้าเว็บได้ตามปกติ
  const full = root.hasAttribute('data-full');
  const map = new maplibregl.Map({
    container: stage,
    style: {
      version: 8,
      projection: { type: 'globe' },
      sources: {
        land: { type: 'geojson', data: '/data/globe-land.json' },
        abroad: { type: 'geojson', data: '/data/globe-abroad.json' },
        prov: { type: 'geojson', data: '/data/globe-th.json' },
      },
      layers: [
        { id: 'sea', type: 'background', paint: { 'background-color': '#cfe3f3' } },
        { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#e6e4dd' } },
        { id: 'abroad', type: 'fill', source: 'abroad', paint: { 'fill-color': abroadColor } },
        { id: 'abroad-line', type: 'line', source: 'abroad', paint: { 'line-color': '#d9b400', 'line-width': 1.2 } },
        { id: 'prov-base', type: 'fill', source: 'prov', paint: { 'fill-color': noReviewColor } }, // ทั้งประเทศสว่างกว่าเพื่อนบ้าน เห็นไทยเต็มแผ่น
        { id: 'prov-line', type: 'line', source: 'prov', paint: { 'line-color': '#e3cf7c', 'line-width': 0.7 } },
        { id: 'prov-on', type: 'fill', source: 'prov', paint: { 'fill-color': reviewLevels[0].color } },
        { id: 'prov-on-line', type: 'line', source: 'prov', paint: { 'line-color': '#fff', 'line-width': 1.3 } },
      ],
    },
    center: [40, 28],
    zoom: 1.5,
    minZoom: 1.2, maxZoom: 10,
    attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false,
    cooperativeGestures: !full,
    renderWorldCopies: false,
    fadeDuration: 0,
    pixelRatio: dprCap(2),
    canvasContextAttributes: { antialias: false, powerPreference: 'low-power' },
    locale: {
      'CooperativeGesturesHandler.WindowsHelpText': 'กด Ctrl ค้างไว้แล้วเลื่อนลูกกลิ้ง เพื่อซูมแผนที่',
      'CooperativeGesturesHandler.MacHelpText': 'กด ⌘ ค้างไว้แล้วเลื่อน เพื่อซูมแผนที่',
      'CooperativeGesturesHandler.MobileHelpText': 'ใช้ 2 นิ้ว เพื่อเลื่อนหรือซูมแผนที่',
      'NavigationControl.ZoomIn': 'ซูมเข้า', 'NavigationControl.ZoomOut': 'ซูมออก',
    },
  });
  map.touchZoomRotate.disableRotation();
  let ctrlPanning = false;
  ctrlDragPan();

  // คอม: กด Ctrl (หรือ ⌘) ค้างแล้วคลิกลากก็เลื่อนแผนที่ได้ เหมือนลากปกติ
  // (MapLibre สงวน Ctrl+ลาก ไว้หมุนแผนที่ ซึ่งเราปิดไว้ เลยต้องทำเอง)
  function ctrlDragPan() {
    const el = map.getCanvasContainer();
    let x = 0, y = 0, id = -1, dx = 0, dy = 0, raf = 0;
    const flush = () => { raf = 0; if (dx || dy) map.panBy([dx, dy], { animate: false }); dx = dy = 0; };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault(); e.stopPropagation();
      id = e.pointerId; x = e.clientX; y = e.clientY; ctrlPanning = true;
      el.setPointerCapture(id); el.classList.add('rg-grabbing');
    }, { capture: true });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      dx += x - e.clientX; dy += y - e.clientY; x = e.clientX; y = e.clientY;
      if (!raf) raf = requestAnimationFrame(flush);
    });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; el.classList.remove('rg-grabbing'); if (raf) cancelAnimationFrame(raf); flush(); ctrlPanning = false; draw(); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => { if (e.ctrlKey) e.preventDefault(); }); // Mac: Ctrl+คลิก ไม่ต้องเด้งเมนูคลิกขวา
  }
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

  const counts = new Map<string, { th: string; n: number }>(); // ชื่อจังหวัดใน globe-th.json → จำนวนรีวิว
  function paint() {
    counts.clear();
    for (const c of list()) { const en = provinceEn[c.province]; if (en) counts.set(en, { th: c.province, n: (counts.get(en)?.n ?? 0) + 1 }); }
    const on = [...counts.keys()];
    const f: maplibregl.FilterSpecification = ['in', ['get', 'name'], ['literal', on]];
    map.setFilter('prov-on', f);
    map.setFilter('prov-on-line', f);
    // สีตามจำนวนรีวิวของจังหวัด: ยิ่งเยอะยิ่งเข้ม (ช่วงและสีอยู่ที่ reviewLevels ใช้ชุดเดียวกับคำอธิบายสี)
    const n: maplibregl.ExpressionSpecification = ['coalesce', ['get', ['get', 'name'], ['literal', Object.fromEntries([...counts].map(([k, v]) => [k, v.n]))]], 0];
    map.setPaintProperty('prov-on', 'fill-color', ['step', n, reviewLevels[0].color, ...reviewLevels.slice(1).flatMap((l) => [l.min, l.color])] as maplibregl.ExpressionSpecification);
  }

  function draw() {
    markers.forEach((m) => m.remove());
    markers = [];
    const R = small() ? 56 : 64; // ระยะรวมกลุ่ม ≥ ขนาดรูป + ขอบ เพื่อไม่ให้รูปซ้อนกัน
    const cl: { x: number; y: number; items: ReviewCase[] }[] = [];
    for (const c of list()) {
      const p = map.project([c.lng, c.lat]);
      const g = cl.find((g) => Math.hypot(g.x - p.x, g.y - p.y) < R);
      if (g) g.items.push(c); else cl.push({ x: p.x, y: p.y, items: [c] });
    }
    cl.sort((a, b) => a.y - b.y); // หมุดที่อยู่ล่างกว่าวาดทับ ตัวเลขมุมขวาบนจึงไม่โดนรูปข้างๆ บัง
    // รูปใหญ่ตามจำนวนคนในกลุ่ม (พื้นที่วงกลมโตตามจำนวน) แล้วย่อคู่ที่ชนกัน
    const [lo, hi] = small() ? [42, 60] : [40, 66];
    const size = cl.map((g) => Math.min(hi, lo + (hi - lo) * Math.sqrt((g.items.length - 1) / 28)));
    for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) {
      const over = (size[i] + size[j]) / 2 + 8 - Math.hypot(cl[i].x - cl[j].x, cl[i].y - cl[j].y);
      if (over > 0) { const k = size[i] > size[j] ? i : j; size[k] = Math.max(lo, size[k] - over * 2); }
    }
    for (const [i, g] of cl.entries()) {
      const c = g.items[0], b = document.createElement('button');
      b.type = 'button';
      b.className = 'rg-pin';
      b.style.width = b.style.height = `${Math.round(size[i])}px`;
      b.style.backgroundImage = `url(${IMG}pin/${c.id}.webp)`;
      b.setAttribute('aria-label', g.items.length > 1 ? `${g.items.length} คน: ${g.items.map((x) => x.name).join(', ')}` : `${c.name} จ.${c.province}`);
      if (g.items.length > 1) b.innerHTML = `<span>${g.items.length}</span>`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (g.items.length > 4 && map.getZoom() < 7) {
          hideCard();
          const bb = new maplibregl.LngLatBounds();
          g.items.forEach((x) => bb.extend([x.lng, x.lat]));
          map.fitBounds(bb, { padding: pads(), maxZoom: 9, duration: still ? 0 : 900 });
          return;
        }
        open = g.items; idx = 0; show();
      });
      markers.push(new maplibregl.Marker({ element: b, opacityWhenCovered: '0' }).setLngLat([c.lng, c.lat]).addTo(map));
    }
  }

  const sym = (c: ReviewCase) => { const l = conditionLabel(c); return l ? `<span class="rg-sym">${esc(l)}</span>` : ''; };
  const imgStyle = (c: ReviewCase) => `object-position:${c.pos || '50% 30%'};aspect-ratio:${c.ar || 1.5}`;

  function show() {
    const c = open[idx];
    const many = open.length > 1;
    card.innerHTML = `<div class="rg-ph"><img src="${IMG}${c.id}.webp" width="${c.w || 760}" height="${c.h || 507}" style="${imgStyle(c)}" alt="${esc(c.name)}" decoding="async">
      ${many ? `<span class="rg-count">${idx + 1} / ${open.length}<em> · ปัดเพื่อดูคนถัดไป</em></span><button type="button" class="rg-nav p" aria-label="คนก่อนหน้า">‹</button><button type="button" class="rg-nav n" aria-label="คนถัดไป">›</button>` : ''}
      <button type="button" class="rg-x" aria-label="ปิด">×</button></div>
      <div class="rg-b">${sym(c)}<h3>${esc(c.name)}</h3>
      <div class="rg-where">${c.age ? esc(c.age) + ' ปี · ' : ''}จ.${esc(c.province)}</div>
      ${SHOW_HEALTH_STORIES && c.headline ? `<p class="rg-hl">${esc(c.headline)}</p>` : !SHOW_HEALTH_STORIES && c.quote ? `<p class="rg-hl">“${esc(c.quote)}”</p>` : ''}
      ${SHOW_HEALTH_STORIES && (c.before || c.after) ? '<button type="button" class="rg-go">อ่านเรื่องเต็ม</button>' : ''}
      <p class="rg-cnote">ประสบการณ์ส่วนบุคคล ผลิตภัณฑ์เสริมอาหารไม่มีผลในการป้องกันหรือรักษาโรค</p></div>`;
    const first = card.hidden;
    card.hidden = false;
    // มือถือ: ถ้าการ์ดล้นจอ (โดนแถบปุ่มล่างบัง) เลื่อนหน้าให้เห็นการ์ดเต็มๆ
    if (first) requestAnimationFrame(() => {
      const r = card.getBoundingClientRect(), bar = 150, top = (document.querySelector<HTMLElement>('header.site')?.offsetHeight ?? 60) + 10;
      const dy = r.bottom > innerHeight - bar ? Math.min(r.bottom - (innerHeight - bar), r.top - top) : 0;
      if (dy > 0) scrollBy({ top: dy, behavior: still ? 'auto' : 'smooth' });
    });
    card.querySelector<HTMLButtonElement>('.rg-x')!.onclick = hideCard;
    card.querySelectorAll<HTMLButtonElement>('.rg-nav').forEach((n) => (n.onclick = () => step(n.classList.contains('n') ? 1 : -1)));
    const go = card.querySelector<HTMLButtonElement>('.rg-go');
    if (go) go.onclick = () => openStory(c);
    // ดึงรูปคนถัดไปไว้ก่อน กดถัดไปแล้วขึ้นทันที
    if (many) new Image().src = `${IMG}${open[(idx + 1) % open.length].id}.webp`;
  }
  function hideCard() { card.hidden = true; }
  const step = (d: number) => { if (open.length > 1) { idx = (idx + d + open.length) % open.length; show(); } };

  // มือถือ: ปัดการ์ดซ้าย-ขวาเพื่อเปลี่ยนคน ปัดลงเพื่อปิด
  let sx = 0, sy = 0;
  card.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  card.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1);
    else if (dy > 70 && Math.abs(dy) > Math.abs(dx) * 1.3 && card.scrollTop <= 0) hideCard();
  }, { passive: true });

  // หน้าต่างเรื่องเต็ม / รายชื่อ ใช้กล่องเดียวกัน · ปุ่มย้อนกลับของมือถือ = ปิด (หรือกลับไปรายชื่อ) ไม่หลุดออกจากหน้า
  const sb = story.querySelector<HTMLElement>('.rg-sb')!;
  const push = (v: string) => history.pushState({ rg: v }, '');
  function openDialog() { if (!story.open) { story.showModal(); document.documentElement.classList.add('rg-reading'); } sb.scrollTop = 0; }
  let viaList = false;
  function closeDialog() {
    const st = history.state?.rg, n = st === 'story' && viaList ? 2 : st ? 1 : 0;
    if (n) history.go(-n); else story.close();
  }
  story.addEventListener('close', () => { viaList = false; document.documentElement.classList.remove('rg-reading'); });
  addEventListener('popstate', (e) => {
    const v = (e.state as { rg?: string } | null)?.rg;
    if (v === 'list') renderList();
    else if (story.open) story.close();
  });
  story.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(); }); // ปุ่ม Esc

  // รายชื่อ: ค้นหาชื่อ/จังหวัด + เลือกกลุ่ม + แบ่งตามภาค (หัวภาคติดด้านบนตอนเลื่อน) แถวกะทัดรัด คอมแสดง 2 คอลัมน์
  let lq = '', lg = ALL, ls = ALL, lastTop = 0; // lg = ภาค, ls = หมวดอาการ (ใช้คู่กันได้)
  const norm = (t: string) => t.toLowerCase().replace(/\s+/g, '');
  function rows() {
    const q = norm(lq);
    const inArea = reviewCases.filter((c) => (lg === ALL || filterOf(c) === lg) && (!q || norm(c.name + c.province + (SHOW_CONDITIONS ? (c.condition || '') + (c.tags ?? []).join('') : '')).includes(q)));
    const l = ls === ALL ? inArea : inArea.filter((c) => symptomsIn(c, ls).length);
    // จำนวนคนในแต่ละหมวด นับตามภาคและคำค้นที่เลือกอยู่ หมวดที่ไม่มีใครกดไม่ได้
    sb.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => {
      if (b.dataset.s === ALL) return;
      const n = inArea.filter((c) => symptomsIn(c, b.dataset.s!).length).length;
      b.querySelector('small')!.textContent = String(n);
      b.disabled = !n && b.dataset.s !== ls;
    });
    // ป้ายปกติไม่ได้บอกทุกอาการ เลือกหมวดแล้วจึงต่อท้ายด้วยคำที่ตรงกับหมวด
    const label = (c: ReviewCase) => {
      const base = conditionLabel(c);
      return [base, ...symptomsIn(c, ls).filter((t) => !base.includes(t))].filter(Boolean).join(' · ');
    };
    const body = sb.querySelector<HTMLElement>('.rg-list')!;
    sb.querySelector('.rg-ln')!.textContent = `${l.length} คน`;
    if (!l.length) { body.innerHTML = '<p class="rg-empty">ไม่พบคนที่ตรงกับที่เลือก ลองเปลี่ยนภาคหรืออาการ</p>'; return; }
    body.innerHTML = regionOrder.map((r) => {
      const g = l.filter((c) => regionName(c) === r);
      return g.length ? `<section><h4>${r} <small>${g.length}</small></h4><div class="rg-rows">${g.map((c) => `<button type="button" class="rg-gi" data-id="${c.id}"><img src="${IMG}pin/${c.id}.webp" width="44" height="44" alt="" loading="lazy" decoding="async"><span><b>${esc(c.name)}</b><small>จ.${esc(c.province)}${c.age ? ' · ' + esc(c.age) + ' ปี' : ''}</small>${label(c) ? `<em>${esc(label(c))}</em>` : ''}</span></button>`).join('')}</div></section>` : '';
    }).join('') + '<p class="rg-lnote">จัดหมวดตามที่ลูกค้าเล่าไว้เอง ไม่ใช่สรรพคุณของผลิตภัณฑ์ ผลิตภัณฑ์เสริมอาหารไม่มีผลในการป้องกันหรือรักษาโรค</p>';
    body.querySelectorAll<HTMLButtonElement>('.rg-gi').forEach((b) => (b.onclick = () => openStory(reviewCases.find((c) => c.id === b.dataset.id)!, true)));
  }
  function renderList() {
    story.classList.add('is-list');
    story.setAttribute('aria-label', 'รายชื่อลูกค้าที่รีวิวทั้งหมด'); // หัวที่เห็นเป็นสโลแกน จึงบอกชื่อหน้าต่างไว้ให้โปรแกรมอ่านหน้าจอ
    sb.innerHTML = `<div class="rg-lh"><h3>ดีขึ้นทุกวัน กับ เบต้าออยล์</h3><p class="rg-ln" role="status"></p>
      <input class="rg-q" type="search" inputmode="search" placeholder="ค้นหาชื่อ จังหวัด หรืออาการ" aria-label="ค้นหาชื่อ จังหวัด หรืออาการ" value="${esc(lq)}">
      <div class="rg-lchips" role="group" aria-label="เลือกภาค"><span>ภาค</span>${reviewFilters.map((g) => `<button type="button" data-g="${esc(g)}" aria-pressed="${g === lg}">${esc(g)}</button>`).join('')}</div>
      ${SHOW_CONDITIONS ? `<div class="rg-lchips rg-lsym" role="group" aria-label="เลือกอาการที่ลูกค้าเล่า"><span>อาการ</span>${[ALL, ...symptomGroups.map((g) => g.name)].map((g) => `<button type="button" data-s="${esc(g)}" aria-pressed="${g === ls}">${esc(g)}${g === ALL ? '' : ' <small></small>'}</button>`).join('')}</div>` : ''}</div>
      <div class="rg-list"></div>`;
    const qi = sb.querySelector<HTMLInputElement>('.rg-q')!;
    requestAnimationFrame(() => sb.style.setProperty('--lh', `${sb.querySelector<HTMLElement>('.rg-lh')!.offsetHeight}px`));
    let t = 0;
    qi.addEventListener('input', () => { clearTimeout(t); t = window.setTimeout(() => { lq = qi.value; rows(); }, 120); });
    sb.querySelectorAll<HTMLButtonElement>('.rg-lchips button').forEach((b) => (b.onclick = () => {
      if (b.dataset.s) ls = b.dataset.s; else lg = b.dataset.g!;
      b.parentElement!.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      rows(); sb.scrollTop = 0;
    }));
    rows();
    openDialog();
    // แถวปุ่มเลื่อนได้บนมือถือ: เลื่อนให้เห็นปุ่มที่เลือกไว้
    sb.querySelectorAll<HTMLElement>('.rg-lchips').forEach((r) => { const on = r.querySelector<HTMLElement>('[aria-pressed="true"]'); if (on) r.scrollLeft = on.offsetLeft - r.offsetLeft - 60; });
    sb.scrollTop = lastTop; // กลับจากเรื่องเต็ม ให้อยู่ตำแหน่งเดิมในรายชื่อ
  }
  function openList() { viaList = true; lq = ''; lg = group; ls = ALL; lastTop = 0; push('list'); renderList(); }

  function openStory(c: ReviewCase, fromList = false) {
    if (fromList) lastTop = sb.scrollTop;
    push('story');
    story.classList.remove('is-list');
    story.setAttribute('aria-label', 'เรื่องเต็ม');
    sb.innerHTML = `${fromList ? '<button type="button" class="rg-back">‹ กลับไปรายชื่อ</button>' : ''}<div class="rg-ph"><img src="${IMG}${c.id}.webp" width="${c.w || 760}" height="${c.h || 507}" alt="${esc(c.name)}" decoding="async"></div>
      <div class="rg-b">${sym(c)}<h3>${esc(c.headline || c.name)}</h3>
      ${c.tags?.length ? `<div class="rg-tags">${c.tags.map((t) => `<i>${esc(t)}</i>`).join('')}</div>` : ''}
      <div class="rg-facts"><div><small>ชื่อ</small>${esc(c.name)}</div><div><small>จังหวัด</small>${esc(c.province)}</div>
      ${c.age ? `<div><small>อายุ</small>${esc(c.age)} ปี</div>` : ''}${c.job ? `<div><small>อาชีพ</small>${esc(c.job)}</div>` : ''}</div>
      ${c.before ? `<h4>ตอนที่ยังมีอาการ</h4><p>${esc(c.before)}</p>` : ''}
      ${c.after ? `<h4>ตอนนี้เป็นยังไงบ้าง</h4><p>${esc(c.after)}</p>` : ''}
      ${c.quote ? `<blockquote>“${esc(c.quote)}”</blockquote>` : ''}
      <p class="rg-note">${esc(reviewNote)}</p></div>`;
    sb.querySelector<HTMLButtonElement>('.rg-back')?.addEventListener('click', () => history.back());
    openDialog();
  }
  function bindCommon(onFilter: () => void) {
    story.querySelector<HTMLButtonElement>('.rg-sx')!.onclick = closeDialog;
    story.addEventListener('click', (e) => { if (e.target === story) closeDialog(); }); // แตะพื้นที่มืดด้านนอกเพื่อปิด
    root.querySelector<HTMLButtonElement>('.rg-listbtn')!.onclick = openList;
    chips.forEach((b) => b.addEventListener('click', () => {
      group = b.dataset.g!;
      chips.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      hideCard(); onFilter();
    }));
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !story.open) hideCard(); });
  }

  function mountGrid() {
    root.classList.add('is-grid', 'is-ready');
    const fill = () => {
      stage.innerHTML = `<div class="rg-grid">${list().map((c) => `<button type="button" class="rg-gi" data-id="${c.id}"><img src="${IMG}pin/${c.id}.webp" width="52" height="52" alt="" loading="lazy"><span>${esc(c.name)}<small>จ.${esc(c.province)}</small>${conditionLabel(c) ? `<em>${esc(conditionLabel(c))}</em>` : ''}</span></button>`).join('')}</div>`;
      stage.querySelectorAll<HTMLButtonElement>('.rg-gi').forEach((b) => (b.onclick = () => { open = [reviewCases.find((c) => c.id === b.dataset.id)!]; idx = 0; show(); }));
    };
    bindCommon(fill);
    fill();
    return null;
  }

  bindCommon(() => { paint(); draw(); map.flyTo({ ...home(), duration: still ? 0 : 1200, essential: true }); });
  map.on('click', hideCard);
  // ชี้ (คอม) หรือแตะ (มือถือ) ที่จังหวัด: บอกชื่อและจำนวนรีวิว (จังหวัดที่ยังไม่มีก็บอกตรงๆ)
  const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'rg-tip', offset: 12 });
  const tipAt = (e: maplibregl.MapMouseEvent) => {
    const f = map.getLayer('prov-base') && map.queryRenderedFeatures(e.point, { layers: ['prov-base'] })[0]?.properties;
    if (!f) { tip.remove(); return; }
    const n = counts.get(f.name)?.n, any = reviewCases.some((c) => provinceEn[c.province] === f.name);
    tip.setLngLat(e.lngLat).setHTML(`<b>${esc(f.th)}</b> ${n ? `${n} เรื่อง` : any ? 'ไม่มีรีวิวในกลุ่มนี้' : 'ยังไม่มีรีวิว'}`).addTo(map);
  };
  map.on('click', tipAt);
  if (matchMedia('(hover: hover)').matches) { // จอสัมผัสส่ง mouseout ตามหลังการแตะทันที ป้ายจะหายก่อนได้อ่าน
    map.on('mousemove', tipAt);
    map.on('mouseout', () => tip.remove());
  }
  map.on('movestart', () => tip.remove());
  map.on('moveend', () => { if (!ctrlPanning) draw(); }); // ระหว่าง Ctrl+ลาก ไม่วาดหมุดใหม่ทุกเฟรม วาดทีเดียวตอนปล่อย

  // ลูกค้าต่างประเทศ: จุดพร้อมชื่อบนแผนที่ + ปุ่มพาไปดูแต่ละประเทศ (ปุ่ม "ไทย" พากลับ)
  for (const a of abroad) {
    const el = document.createElement('div');
    el.className = 'rg-land';
    el.textContent = a.name;
    new maplibregl.Marker({ element: el, anchor: 'left', offset: [-7, 0], opacityWhenCovered: '0' }).setLngLat([a.lng, a.lat]).addTo(map);
  }
  root.querySelectorAll<HTMLButtonElement>('.rg-go-to button').forEach((b) => b.addEventListener('click', () => {
    const a = abroad.find((x) => x.name === b.dataset.to);
    hideCard();
    map.flyTo({ ...(a ? { center: [a.lng, a.lat] as [number, number], zoom: a.zoom } : home()), duration: still ? 0 : 1800, essential: true });
  }));

  let intro = false;
  const startIntro = () => {
    if (intro) return;
    intro = true;
    if (!isHigh()) { map.jumpTo(home()); return; }      // มือถือทั่วไป: ไปที่ไทยเลย ไม่หมุนโลก 3.8 วิ ซึ่งวาดทุกเฟรมและชนกับการเลื่อนต่อ
    map.flyTo({ ...home(), duration: still ? 0 : 3800, essential: true });
    // ถ้าเลื่อนผ่านไปก่อนหมุนเสร็จ: ข้ามไปท่าจบเลย ไม่หมุนวาดทุกเฟรมต่อทั้งที่มองไม่เห็น (เดิมวาดต่อจนครบ 3.8 วิ ทำให้ส่วนอื่นกระตุก)
    const away = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) return;
      away.disconnect();
      if (map.isMoving()) map.jumpTo(home());
    });
    away.observe(stage);
    map.once('moveend', () => away.disconnect());
  };
  map.once('load', () => {
    paint(); draw();
    root.classList.add('is-ready');
    // หมุนเข้าหาไทยตอนส่วนนี้เข้าจอจริงๆ (ไม่หมุนทิ้งไว้ตอนยังไม่เห็น)
    // และรอผู้ใช้หยุดเลื่อนก่อน (หมุน 3.8 วิ วาดทุกเฟรม ถ้าซ้อนกับการเลื่อนหน้า มือถือจะกระตุก)
    const afterScroll = () => {
      let t = 0;
      const arm = () => { clearTimeout(t); t = window.setTimeout(() => { removeEventListener('scroll', arm); startIntro(); }, 200); };
      addEventListener('scroll', arm, { passive: true }); arm();
    };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); afterScroll(); } }, { threshold: 0.35 });
    io.observe(stage);
  });
  return map;
}
