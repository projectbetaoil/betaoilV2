// Use case: หยิบงานจากคิว → ส่งให้ handler ตามชื่อ → บันทึกผล
// ไม่รู้ว่าข้างนอกคือ Supabase หรือ LINE: รับของที่ต้องใช้ผ่านพารามิเตอร์ (dependency injection)
import type { CourierTracker, Job, JobResult, Notifier } from '../domain/types.ts';
import { adminMessage, retryKey } from '../domain/messages.ts';

export type JobStore = {
  claim(limit: number): Promise<Job[]>;
  finish(id: number, r: JobResult): Promise<void>;
};
export type Deps = { store: JobStore; notifiers: Notifier[]; couriers: CourierTracker[]; adminUrl: string };
type Handler = (job: Job, d: Deps) => Promise<JobResult>;

const handlers: Record<string, Handler> = {
  async notify_admin(job, d) {
    const text = adminMessage(job, d.adminUrl);
    if (!text) return { result: 'skipped', error: `no message for ${job.event.type}` };
    if (!d.notifiers.length) return { result: 'skipped', error: 'no notifier configured' };
    const errors: string[] = [];
    for (const n of d.notifiers) {
      try { await n.send(text, retryKey(job.id)); } catch (e) { errors.push(`${n.name}: ${(e as Error).message}`); }
    }
    // ส่งได้อย่างน้อย 1 ช่องทาง = สำเร็จ (ไม่ส่งซ้ำช่องที่สำเร็จแล้ว)
    return errors.length === d.notifiers.length ? { result: 'retry', error: errors.join('; ') } : { result: 'done', error: errors.join('; ') || undefined };
  },
  async track_shipment(job, d) {
    const o = job.order;
    if (!o?.carrier || !o.tracking_no) return { result: 'skipped', error: 'no carrier/tracking' };
    const c = d.couriers.find((x) => x.supports(o.carrier!));
    if (!c) return { result: 'skipped', error: `no tracker for ${o.carrier}` };
    await c.latest(o.tracking_no); // TODO เมื่อมี API ขนส่ง: ถ้า delivered ให้เรียก RPC เปลี่ยนสถานะ
    return { result: 'done' };
  },
};

export async function processJobs(d: Deps, limit = 20): Promise<{ claimed: number; done: number; skipped: number; retry: number }> {
  const jobs = await d.store.claim(limit);
  const stat = { claimed: jobs.length, done: 0, skipped: 0, retry: 0 };
  for (const job of jobs) {
    let r: JobResult;
    const h = handlers[job.handler];
    try {
      r = h ? await h(job, d) : { result: 'skipped', error: `unknown handler ${job.handler}` };
    } catch (e) {
      r = { result: 'retry', error: (e as Error).message };
    }
    stat[r.result]++;
    await d.store.finish(job.id, r);
  }
  return stat;
}
