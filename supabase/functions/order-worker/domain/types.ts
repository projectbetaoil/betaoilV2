// โดเมนของงานในคิว: รูปร่างข้อมูลที่ฐานข้อมูลส่งมา (claim_jobs) และผลลัพธ์ของงาน
// ไม่ผูกกับ Supabase, LINE หรือ HTTP: ทดสอบได้ด้วย node ล้วน

export type OrderSnapshot = {
  order_no: string;
  status: string;
  channel: string;
  lang: string;
  customer_name: string;
  phone: string;
  address_line: string;
  subdistrict: string;
  district: string;
  province: string;
  postcode: string;
  created_at: string;
  slip_path: string | null;
  payment_method: string;
  payment_status: string;
  promo_code: string | null;
  total: number;
  carrier: string | null;
  tracking_no: string | null;
  note: string | null;
  items: { label: string; qty: number }[] | null;
};

/** สถานะเงินล่าสุดของออเดอร์ที่จ่ายออนไลน์ในเว็บ (pay_now) · state = null คือยังไม่เคยเปิดหน้าจ่ายเงิน */
export type PayNow = { status: string; payment_status: string; refund_status: string | null; state: string | null; reason: string | null;
  /** ยอดที่ Payso ยืนยัน · null = ไม่รู้ ห้ามใช้ยอดออเดอร์แทน */ received?: number | null };

export type DomainEvent = { id: number; type: string; payload: Record<string, unknown>; at: string };
export type Job = { id: number; handler: string; attempts: number; event: DomainEvent; order: OrderSnapshot | null };

/** done = สำเร็จ · skipped = ยังไม่ได้ตั้งค่าช่องทางนี้ (ไม่ลองซ้ำ) · retry = ล้มชั่วคราว ลองใหม่ทีหลัง */
export type JobResult = { result: 'done' | 'skipped' | 'retry'; error?: string };

/** ช่องทางแจ้งแอดมิน (LINE, webhook ฯลฯ) · imageUrl = รูปสลิป (ลิงก์ชั่วคราว) */
export interface Notifier {
  readonly name: string;
  send(text: string, dedupeKey: string, imageUrl?: string): Promise<void>;
}

export type CourierStatus = 'in_transit' | 'out_for_delivery' | 'pickup' | 'failed' | 'delivered';
export type Shipment = { order_no: string; carrier: string | null; tracking_no: string };
export type CourierUpdate = { tracking_no: string; status: CourierStatus; at: string | null };

/** ระบบถามสถานะพัสดุ (ตัวจริง: adapters/track17.ts รวมทุกขนส่งในที่เดียว) */
export interface CourierTracker {
  /** ลงทะเบียนเลขพัสดุใหม่ (เรียกซ้ำได้) */
  register(list: Shipment[]): Promise<void>;
  /** สถานะล่าสุด เฉพาะเลขที่ขนส่งมีข้อมูลแล้ว · เลขที่ยังไม่ลงทะเบียนจะลงให้เอง */
  check(list: Shipment[]): Promise<CourierUpdate[]>;
}
