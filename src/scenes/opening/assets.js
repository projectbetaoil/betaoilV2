// @ts-nocheck
// ที่อยู่ไฟล์ภาพของฉากเปิดตัว: ให้ Vite ใส่ hash ในชื่อไฟล์ แก้ภาพแล้วลูกค้าเห็นของใหม่ทันที ไม่ติดแคช
const files = import.meta.glob('./img/*.{webp,png,mp4}', { eager: true, query: '?url', import: 'default' });
export const img = (name) => { const url = files[`./img/${name}`]; if (!url) throw new Error(`ไม่พบภาพ ${name}`); return url; };
export { default as modelsUrl } from './models.json?url';
