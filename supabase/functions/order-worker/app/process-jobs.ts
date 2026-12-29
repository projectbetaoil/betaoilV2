// Use case: หยิบงานจากคิว → ส่งให้ handler ตามชื่อ → บันทึกผล
// ไม่รู้ว่าข้างนอกคือ Supabase หรือ LINE: รับของที่ต้องใช้ผ่านพารามิเตอร์ (dependency injection)
import type { CourierTracker, Job, JobResult, Notifier, PayNow } from '../domain/types.ts';
import { adminMessage, retryKey, webCard } from '../domain/messages.ts';

export type JobStore = {
  claim(limit: number): Promise<Job[]>;
  finish(id: number, r: JobResult): Promise<void>;
  /** สถานะเงินล่าสุด อ่านก่อนส่งทุกข้อความของออเดอร์ที่จ่ายออนไลน์ */
  payNow(orderNo: string): Promise<PayNow>;
  /** ลิงก์ชั่วคราวสำหรับเปิดรูปสลิป (bucket ส่วนตัว) */
  slipUrl(path: string): Promise<string>;
};
export type Deps = { store: JobStore; notifiers: Notifier[]; courier: CourierTracker | null; adminUrl: string };
type Handler = (job: Job, d: Deps) => Promise<JobResult>;

const handlers: Record<string, Handler> = {
  async notify_admin(job, d) {
    const text = adminMessage(job, d.adminUrl, job.order && webCard(job.order) ? await d.store.payNow(job.order.order_no) : null);
    if (!text) return { result: 'skipped', error: `no message for ${job.event.type}` };
    if (!d.notifiers.length) return { result: 'skipped', error: 'no notifier configured' };
    const path = job.event.type === 'payment.slip_uploaded' ? String(job.event.payload.path ?? job.order?.slip_path ?? '') : '';
    const image = path ? await d.store.slipUrl(path) : undefined;
    const errors: string[] = [];
    for (const n of d.notifiers) {
      try { await n.send(text, retryKey(job.id), image); } catch (e) { errors.push(`${n.name}: ${(e as Error).message}`); }
    }
    // ส่งได้อย่างน้อย 1 ช่องทาง = สำเร็จ (ไม่ส่งซ้ำช่องที่สำเร็จแล้ว)
    return errors.length === d.notifiers.length ? { result: 'retry', error: errors.join('; ') } : { result: 'done', error: errors.join('; ') || undefined };
  },
  async track_shipment(job, d) {
    const o = job.order;
    if (!o?.tracking_no) return { result: 'skipped', error: 'no tracking' };
    if (!d.courier) return { result: 'skipped', error: 'no courier API configured' };
    await d.courier.register([{ order_no: o.order_no, carrier: o.carrier, tracking_no: o.tracking_no }]);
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
