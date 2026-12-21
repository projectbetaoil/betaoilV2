// โดเมนของงานในคิว: รูปร่างข้อมูลที่ฐานข้อมูลส่งมา (claim_jobs) และผลลัพธ์ของงาน
// ไม่ผูกกับ Supabase, LINE หรือ HTTP: ทดสอบได้ด้วย node ล้วน

export type OrderSnapshot = {
  order_no: string;
  status: string;
  channel: string;
  lang: string;
  customer_name: string;
  phone: string;
  province: string;
  payment_method: string;
  payment_status: string;
  promo_code: string | null;
  total: number;
  carrier: string | null;
  tracking_no: string | null;
  note: string | null;
  items: { label: string; qty: number }[] | null;
};

export type DomainEvent = { id: number; type: string; payload: Record<string, unknown>; at: string };
export type Job = { id: number; handler: string; attempts: number; event: DomainEvent; order: OrderSnapshot | null };

/** done = สำเร็จ · skipped = ยังไม่ได้ตั้งค่าช่องทางนี้ (ไม่ลองซ้ำ) · retry = ล้มชั่วคราว ลองใหม่ทีหลัง */
export type JobResult = { result: 'done' | 'skipped' | 'retry'; error?: string };

/** ช่องทางแจ้งแอดมิน (LINE, webhook ฯลฯ) */
export interface Notifier {
  readonly name: string;
  send(text: string, dedupeKey: string): Promise<void>;
}

/** ระบบติดตามพัสดุของขนส่ง (ยังไม่มีตัวจริง: เพิ่มเมื่อได้ API ของขนส่ง) */
export interface CourierTracker {
  supports(carrier: string): boolean;
  /** คืนสถานะล่าสุดของพัสดุ เช่น 'delivered' หรือ null ถ้ายังไม่ถึง */
  latest(trackingNo: string): Promise<'delivered' | 'in_transit' | null>;
}
