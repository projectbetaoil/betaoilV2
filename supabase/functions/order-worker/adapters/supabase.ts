// Adapter: คิวงานในฐานข้อมูล (เรียก RPC claim_jobs / finish_job ด้วย service role)
import type { JobStore } from '../app/process-jobs.ts';
import type { ShipmentStore } from '../app/check-shipments.ts';

/** ความลับที่เก็บใน Vault (worker_settings) ไม่มี = undefined */
export type Settings = { lark_order_webhook_url?: string; lark_webhook_url?: string; order_worker_secret?: string; lark_app_id?: string; lark_app_secret?: string };

/** ลิงก์รูปสลิปในกลุ่มใช้ได้ 30 วัน */
const SLIP_URL_SECONDS = 30 * 24 * 3600;

export function supabaseStore(url: string, serviceKey: string): JobStore & ShipmentStore & { settings(): Promise<Settings> } {
  const rpc = async (fn: string, body: unknown) => {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${fn} ${res.status}: ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  };
  return {
    settings: () => rpc('worker_settings', {}),
    claim: (limit) => rpc('claim_jobs', { p_limit: limit }),
    finish: async (id, r) => { await rpc('finish_job', { p_id: id, p_result: r.result, p_error: r.error ?? null }); },
    payNow: (no) => rpc('pay_now', { p_order_no: no }),
    async slipUrl(path) {
      const res = await fetch(`${url}/storage/v1/object/sign/payment-slips/${path.split('/').map(encodeURIComponent).join('/')}`, {
        method: 'POST',
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: SLIP_URL_SECONDS }),
      });
      if (!res.ok) throw new Error(`sign slip ${res.status}`);
      return `${url}/storage/v1${(await res.json() as { signedURL: string }).signedURL}`;
    },
    claimShipments: (limit) => rpc('claim_shipments', { p_limit: limit }),
    courierUpdate: (no, u) => rpc('courier_update', { p_order_no: no, p_tracking_no: u.tracking_no, p_status: u.status, p_at: u.at }),
  };
}
