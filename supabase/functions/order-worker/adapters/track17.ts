// Adapter: 17TRACK Tracking API (https://api.17track.net/en/doc) ต่อครั้งเดียวได้ทุกขนส่งที่ร้านใช้
// คิดเงินต่อเลขพัสดุที่ลงทะเบียน 1 ครั้ง ถามซ้ำกี่รอบก็ได้ · ส่งไปแค่เลขพัสดุ ไม่มีชื่อ/เบอร์/ที่อยู่ลูกค้า
import type { CourierStatus, CourierTracker, CourierUpdate, Shipment } from '../domain/types.ts';

const BASE = 'https://api.17track.net/track/v2.4';
const NOT_REGISTERED = -18019902;

// สถานะหลักของ 17TRACK → ของเรา (ไม่อยู่ในนี้ = ยังไม่มีข้อมูล เช่น NotFound, InfoReceived)
const MAP: Record<string, CourierStatus> = {
  InTransit: 'in_transit', OutForDelivery: 'out_for_delivery', AvailableForPickup: 'pickup',
  DeliveryFailure: 'failed', Exception: 'failed', Delivered: 'delivered',
};

type Reply = {
  code: number;
  data?: {
    accepted?: { number: string; track_info?: { latest_status?: { status?: string }; latest_event?: { time_utc?: string | null; time_iso?: string | null } | null } }[];
    rejected?: { number: string; error?: { code: number; message: string } }[];
  };
};

/** codes: รหัสขนส่งของ 17TRACK เช่น { "Flash Express": 123 } ไม่ใส่ = ให้ 17TRACK เดาจากรูปแบบเลข */
export function track17(key: string, codes: Record<string, number> = {}, fetcher: typeof fetch = fetch): CourierTracker {
  const call = async (path: string, list: Shipment[]): Promise<Reply> => {
    const res = await fetcher(`${BASE}/${path}`, {
      method: 'POST',
      headers: { '17token': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(list.map((s) => ({ number: s.tracking_no, ...(s.carrier && codes[s.carrier] ? { carrier: codes[s.carrier] } : {}) }))),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`17TRACK ${path} ${res.status}`);
    const r = await res.json() as Reply;
    if (r.code !== 0) throw new Error(`17TRACK ${path} code ${r.code}`);
    return r;
  };
  const register = async (list: Shipment[]) => {
    const r = await call('register', list);
    // -18019901 = เคยลงแล้ว ถือว่าสำเร็จ
    const bad = (r.data?.rejected ?? []).filter((x) => x.error?.code !== -18019901);
    if (bad.length) console.warn('17TRACK register rejected', bad.map((x) => `${x.number}: ${x.error?.code}`).join(', '));
  };
  return {
    register,
    async check(list) {
      const r = await call('gettrackinfo', list);
      const missing = new Set((r.data?.rejected ?? []).filter((x) => x.error?.code === NOT_REGISTERED).map((x) => x.number));
      if (missing.size) await register(list.filter((s) => missing.has(s.tracking_no)));
      return (r.data?.accepted ?? []).flatMap((x): CourierUpdate[] => {
        const status = MAP[x.track_info?.latest_status?.status ?? ''];
        return status ? [{ tracking_no: x.number, status, at: x.track_info?.latest_event?.time_utc ?? x.track_info?.latest_event?.time_iso ?? null }] : [];
      });
    },
  };
}
