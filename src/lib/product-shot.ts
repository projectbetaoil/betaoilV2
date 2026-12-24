// ที่อยู่ภาพ BetaOil แบบตัดขอบ (scripts/product-shots/trim.py) ใช้ทั้งแกลเลอรี (ProductHero) และคำสั่งโหลดล่วงหน้าในหัวหน้า (beta-oil.astro)
// สองที่ต้องใช้ srcset กับ sizes ชุดเดียวกัน ไม่งั้นเบราว์เซอร์โหลดภาพหลักสองไฟล์
import { v } from '@/lib/assetVersion';

export const trim = (name: string, w: number, ext: 'avif' | 'webp') => v(`/images/product/${name}-trim-${w}.${ext}`);
export const trimAvif = (name: string) => [480, 640, 800].map((w) => `${trim(name, w, 'avif')} ${w}w`).join(', ');
export const trimWebp = (name: string) => [480, 800].map((w) => `${trim(name, w, 'webp')} ${w}w`).join(', ');
/** ช่องภาพหลัก · มือถือเว้นขอบข้างละ 8% */
export const HERO_SIZES = '(min-width: 960px) 560px, 84vw';
