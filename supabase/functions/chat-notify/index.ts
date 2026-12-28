// Edge Function: chat-notify · เลิกใช้แล้ว: เนื้อหาแชตห้ามเข้ากลุ่มแชตของทีมงาน (กลุ่มนั้นรับเฉพาะออเดอร์)
// ยังต้อง deploy ไว้ เพราะหน้าเว็บรุ่นเก่าที่ลูกค้าเปิดค้างยังเรียกอยู่: รับแล้วทิ้ง ไม่อ่าน ไม่จด ไม่ส่งต่อ
const SITES = ['https://betaoil-v2.vercel.app', 'https://projectbetaoil-com.vercel.app', 'https://www.betaoil.com', 'https://betaoil.com'];

Deno.serve((req) => {
  const origin = req.headers.get('origin') ?? '';
  if (!SITES.includes(origin)) return new Response('forbidden', { status: 403 });
  const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };
  return req.method === 'OPTIONS' ? new Response(null, { status: 204, headers }) : Response.json({ ok: true }, { headers });
});
