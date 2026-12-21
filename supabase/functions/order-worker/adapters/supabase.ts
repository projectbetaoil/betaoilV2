// Adapter: คิวงานในฐานข้อมูล (เรียก RPC claim_jobs / finish_job ด้วย service role)
import type { JobStore } from '../app/process-jobs.ts';

export function supabaseStore(url: string, serviceKey: string): JobStore {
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
    claim: (limit) => rpc('claim_jobs', { p_limit: limit }),
    finish: async (id, r) => { await rpc('finish_job', { p_id: id, p_result: r.result, p_error: r.error ?? null }); },
  };
}
