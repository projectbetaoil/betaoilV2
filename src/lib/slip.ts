// เตรียมรูปสลิปก่อนส่ง: ย่อและแปลงเป็น JPEG ในเครื่องลูกค้า (รูป HEIC จาก iPhone กลุ่ม Lark เปิดไม่ได้ และรูปจากกล้องใหญ่เกิน 5 MB)
import { RpcError } from '@/lib/backend';

const MAX_SIDE = 2000;
const MAX_BYTES = 5 * 1024 * 1024; // ตรงกับ bucket payment-slips

export async function slipImage(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // PNG โปร่งใสไม่กลายเป็นพื้นดำ
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const out = await new Promise<Blob | null>((r) => { c.toBlob(r, 'image/jpeg', .88); });
    if (out && out.size <= MAX_BYTES) return out;
  } catch { /* เบราว์เซอร์เปิดไฟล์นี้ไม่ได้ */ }
  throw new RpcError('bad_image', 0);
}
