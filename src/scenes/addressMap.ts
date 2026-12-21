// แผนที่ปักหมุดที่อยู่จัดส่ง (หน้าชำระเงิน) โหลดเมื่อลูกค้ากดปุ่ม "เลือกจากแผนที่" เท่านั้น
// - แผนที่: ภาพแผนที่ OpenStreetMap (ชื่อถนน/สถานที่ภาษาไทยวาดมาจากเซิร์ฟเวอร์แล้ว ตัวอักษรไทยถูกต้อง)
// - หมุดอยู่กลางจอเสมอ ลูกค้าเลื่อนแผนที่ให้หมุดตรงบ้าน (ใช้นิ้วเดียวได้ ไม่ต้องลากหมุด)
// - ชื่อที่อยู่ของจุดนั้น: Nominatim (OpenStreetMap) ฟรี ไม่ต้องใช้คีย์ ข้อตกลงการใช้งานคือไม่เกิน 1 ครั้ง/วินาที
//   และห้ามค้นหาทุกตัวอักษรที่พิมพ์ → ค้นหาเมื่อกดค้นหาเท่านั้น และถามชื่อที่อยู่เมื่อแผนที่หยุดนิ่งแล้ว 0.8 วินาที
// - วางลิงก์ Google Maps (แบบยาวที่มีพิกัด) หรือพิกัด "13.75, 100.50" ในช่องค้นหาได้
// ส่งออกไปที่ฟอร์มผ่าน onPick: พิกัด + ส่วนประกอบที่อยู่ดิบ (ฟอร์มเอาไปจับกับฐานข้อมูลตำบลเอง)
import maplibregl from 'maplibre-gl';
import mapCss from 'maplibre-gl/dist/maplibre-gl.css?inline';
import { tx } from '@/i18n/client';

export type Picked = { lat: number; lng: number; address: Record<string, string>; name: string; display: string };
type Rev = { address?: Record<string, string>; name?: string; display_name?: string; category?: string; type?: string };

const NOM = 'https://nominatim.openstreetmap.org';
const TH = { center: [100.9, 13.4] as [number, number], zoom: 5 };
const PIN_ZOOM = 17, MIN_ZOOM_TO_PICK = 14;

function addMapCss() {
  if (document.getElementById('maplibre-css')) return;
  const st = document.createElement('style'); st.id = 'maplibre-css'; st.textContent = mapCss;
  document.head.prepend(st);
}

/** พิกัดจากลิงก์ Google Maps แบบยาว หรือข้อความ "lat, lng" (ลิงก์สั้น maps.app.goo.gl อ่านพิกัดไม่ได้จากหน้าเว็บ) */
export function coordsFromText(s: string): [lat: number, lng: number] | null {
  const t = decodeURIComponent(s.trim());
  const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{2,3}\.\d+)$/];
  for (const re of pats) {
    const m = t.match(re);
    if (m) { const lat = +m[1], lng = +m[2]; if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng]; }
  }
  return null;
}

/** ประกอบบรรทัด "บ้านเลขที่ หมู่บ้าน/อาคาร ซอย ถนน" เท่าที่แผนที่รู้ */
export function streetLine(a: Record<string, string>, name: string) {
  const road = a.road ?? '';
  const place = [name, a.building, a.amenity, a.shop, a.office, a.residential, a.neighbourhood].find((v) => v && v !== road && !/^\d/.test(v)) ?? '';
  return [a.house_number, place, road].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export function mountAddressMap(dlg: HTMLDialogElement, onPick: (p: Picked) => void) {
  addMapCss();
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => dlg.querySelector<T>(s)!;
  const stage = $('[data-am-map]');
  const out = $('[data-am-addr]');
  const hint = $('[data-am-hint]');
  const ok = $<HTMLButtonElement>('[data-am-ok]');
  const qIn = $<HTMLInputElement>('[data-am-q]');
  const list = $('[data-am-results]');
  const locBtn = $<HTMLButtonElement>('[data-am-loc]');
  const lang = document.documentElement.lang === 'en' ? 'th,en' : 'th';

  const map = new maplibregl.Map({
    container: stage,
    style: {
      version: 8,
      sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' } },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f2efe9' } }, { id: 'osm', type: 'raster', source: 'osm' }],
    },
    center: TH.center, zoom: TH.zoom, minZoom: 4, maxZoom: 19,
    maxBounds: [[90, 0], [112, 25]],
    attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false,
    pixelRatio: Math.min(devicePixelRatio || 1, 2),
    locale: { 'NavigationControl.ZoomIn': tx('ซูมเข้า', 'Zoom in'), 'NavigationControl.ZoomOut': tx('ซูมออก', 'Zoom out') },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

  // ---------- ชื่อที่อยู่ของจุดกลางจอ ----------
  let cur: Picked | null = null;
  let seq = 0, timer = 0, last = 0;
  const cache = new Map<string, Rev>();
  let ready = false;
  const setState = (text: string, r: boolean) => { out.textContent = text; ready = r; ok.disabled = !r; };
  const reverse = async (lat: number, lng: number): Promise<Rev> => {
    const k = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    if (cache.has(k)) return cache.get(k)!;
    const wait = 1100 - (Date.now() - last); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const r = await fetch(`${NOM}/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}&accept-language=${lang}`);
    if (!r.ok) throw new Error(`http_${r.status}`);
    const j = (await r.json()) as Rev; cache.set(k, j); return j;
  };
  const lookup = () => {
    clearTimeout(timer);
    const z = map.getZoom();
    if (z < MIN_ZOOM_TO_PICK) { cur = null; hint.hidden = false; setState(tx('ซูมเข้าไปให้หมุดตรงบ้านของคุณ', 'Zoom in until the pin is on your home'), false); return; }
    hint.hidden = true;
    const id = ++seq; cur = null;
    setState(tx('กำลังหาที่อยู่…', 'Finding the address…'), false);
    timer = window.setTimeout(async () => {
      const { lat, lng } = map.getCenter();
      try {
        const j = await reverse(lat, lng);
        if (id !== seq) return;
        if (!j.address || j.address.country_code !== 'th') { cur = null; setState(tx('จุดนี้อยู่นอกประเทศไทย ร้านส่งได้เฉพาะในไทย', 'This spot is outside Thailand. We only ship within Thailand.'), false); return; }
        // ชื่อจุด (อาคาร/ร้าน/หมู่บ้าน) ใช้เป็นส่วนหนึ่งของที่อยู่ได้ แต่ชื่อป้ายรถเมล์/ถนน/ห้องน้ำ ไม่ใช่
        const nm = j.category && /^(building|amenity|shop|office|landuse|place|tourism|leisure)$/.test(j.category) && !/^(toilets|bench|waste_basket|parking|atm|vending_machine|bus_stop)$/.test(j.type ?? '') ? j.name ?? '' : '';
        cur = { lat, lng, address: j.address, name: nm, display: j.display_name ?? '' };
        setState((j.display_name ?? '').replace(/,\s*(ประเทศไทย|Thailand)$/, ''), true);
      } catch {
        if (id !== seq) return;
        // ถามชื่อที่อยู่ไม่ได้ (เน็ต/บริการแผนที่ล่ม): ยังใช้พิกัดได้ ลูกค้ากรอกที่อยู่เอง
        cur = { lat, lng, address: {}, name: '', display: '' };
        setState(tx('ดึงชื่อที่อยู่ไม่ได้ตอนนี้ กดยืนยันเพื่อแนบหมุดไปกับคำสั่งซื้อ แล้วกรอกที่อยู่เอง', 'Could not look up this address right now. Confirm to attach the pin to your order and type the address yourself.'), true);
      }
    }, 800);
  };
  map.on('movestart', () => { ok.disabled = true; dlg.classList.add('moving'); });
  // ถามที่อยู่ใหม่เมื่อจุดกลางจอเปลี่ยนจริงเท่านั้น (แผนที่ปรับขนาดเองก็ส่ง moveend มาเหมือนกัน)
  let lastKey = '';
  map.on('moveend', () => {
    dlg.classList.remove('moving');
    const c = map.getCenter(); const k = `${c.lat.toFixed(6)},${c.lng.toFixed(6)},${map.getZoom().toFixed(2)}`;
    if (k === lastKey) { ok.disabled = !ready; return; }
    lastKey = k; lookup();
  });

  // ---------- ตำแหน่งปัจจุบัน ----------
  locBtn.addEventListener('click', () => {
    if (!('geolocation' in navigator)) { setState(tx('อุปกรณ์นี้หาตำแหน่งไม่ได้ ลองค้นหาชื่อสถานที่แทน', 'This device cannot share its location. Try searching instead.'), false); return; }
    locBtn.classList.add('busy'); locBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (p) => { locBtn.classList.remove('busy'); locBtn.disabled = false; map.jumpTo({ center: [p.coords.longitude, p.coords.latitude], zoom: p.coords.accuracy > 300 ? 15 : PIN_ZOOM }); },
      (e) => {
        locBtn.classList.remove('busy'); locBtn.disabled = false;
        setState(e.code === e.PERMISSION_DENIED
          ? tx('เบราว์เซอร์ไม่อนุญาตให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งให้เว็บนี้ หรือค้นหาชื่อสถานที่แทน', 'Location permission is off. Allow location for this site, or search for a place instead.')
          : tx('หาตำแหน่งไม่สำเร็จ ลองใหม่ หรือค้นหาชื่อสถานที่แทน', 'Could not find your location. Try again or search for a place.'), false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });

  // ---------- ค้นหา ----------
  const go = (lat: number, lng: number, zoom = PIN_ZOOM) => { list.replaceChildren(); list.hidden = true; map.jumpTo({ center: [lng, lat], zoom }); };
  $('[data-am-form]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = qIn.value.trim(); if (!v) return;
    const c = coordsFromText(v);
    if (c) { go(c[0], c[1]); return; }
    if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl)\//i.test(v)) {
      list.hidden = false; list.innerHTML = '';
      const li = document.createElement('li'); li.className = 'am-msg';
      li.textContent = tx('ลิงก์แบบสั้นอ่านพิกัดไม่ได้ เปิดลิงก์ใน Google Maps แล้วคัดลอกลิงก์จากแถบที่อยู่เบราว์เซอร์ (ลิงก์ยาว) หรือพิมพ์ชื่อสถานที่แทน', 'Short links do not include the location. Open it in Google Maps and copy the long link from the address bar, or type a place name.');
      list.append(li); return;
    }
    list.hidden = false; list.innerHTML = '';
    const busy = document.createElement('li'); busy.className = 'am-msg'; busy.textContent = tx('กำลังค้นหา…', 'Searching…'); list.append(busy);
    try {
      const wait = 1100 - (Date.now() - last); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      const r = await fetch(`${NOM}/search?format=jsonv2&countrycodes=th&limit=6&accept-language=${lang}&q=${encodeURIComponent(v)}`);
      const hits = (await r.json()) as { lat: string; lon: string; display_name: string; name?: string }[];
      list.replaceChildren(...(hits.length ? hits.map((h) => {
        const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button';
        const nm = document.createElement('b'); nm.textContent = h.name || h.display_name.split(',')[0];
        const sm = document.createElement('small'); sm.textContent = h.display_name.replace(/,\s*(ประเทศไทย|Thailand)$/, '');
        b.append(nm, sm); b.addEventListener('click', () => go(+h.lat, +h.lon)); li.append(b); return li;
      }) : [Object.assign(document.createElement('li'), { className: 'am-msg', textContent: tx('ไม่พบสถานที่นี้ ลองพิมพ์ชื่อหมู่บ้าน คอนโด ถนน หรือตำบล', 'No match. Try a village, condo, road or subdistrict name.') })]));
    } catch {
      list.replaceChildren(Object.assign(document.createElement('li'), { className: 'am-msg', textContent: tx('ค้นหาไม่ได้ตอนนี้ ลองเลื่อนแผนที่เอง', 'Search is unavailable right now. Try moving the map yourself.') }));
    }
  });

  ok.addEventListener('click', () => { if (cur) { onPick(cur); dlg.close(); } });

  // ---------- มือถือ: ซูมได้เฉพาะแผนที่ ไม่ให้ทั้งหน้าเว็บซูมตาม ----------
  // iPhone (Safari) จีบนิ้วตรงไหนก็ซูมทั้งหน้า (ไม่สน touch-action เสมอไป) ทำให้ปุ่มยืนยันหลุดจอ
  // ระหว่างเปิดแผนที่: กันท่าจีบของเบราว์เซอร์นอกแผนที่ (แตะสองครั้งกันด้วย touch-action ใน CSS) (แผนที่จัดการนิ้วเองผ่าน touch events จึงยังซูมได้)
  // + ล็อก viewport ชั่วคราว (กัน Safari ซูมเข้าเองตอนแตะช่องค้นหา) ปิดแผนที่แล้วคืนค่าเดิม ผู้ใช้ซูมหน้าเว็บได้ตามปกติ
  const vp = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  const vpOrig = vp?.content ?? '';
  const stop = (e: Event) => e.preventDefault();
  const multi = (e: TouchEvent) => { if (e.touches.length > 1 && !stage.contains(e.target as Node)) e.preventDefault(); };
  const lock = (on: boolean) => {
    if (vp) vp.content = on ? 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no' : vpOrig;
    const f = on ? 'addEventListener' : 'removeEventListener';
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document[f](ev, stop, { passive: false } as AddEventListenerOptions);
    document[f]('touchmove', multi as EventListener, { passive: false } as AddEventListenerOptions);
  };
  dlg.addEventListener('close', () => lock(false));

  return {
    /** เปิดแผนที่: ถ้าเคยปักหมุดไว้ ไปที่หมุดเดิม */
    open(at?: { lat: number; lng: number } | null) {
      lock(true);
      dlg.showModal();
      map.resize();
      if (at) map.jumpTo({ center: [at.lng, at.lat], zoom: PIN_ZOOM });
      lookup();
    },
  };
}
