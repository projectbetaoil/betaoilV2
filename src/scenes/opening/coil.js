// @ts-nocheck
// สายน้ำมันที่ค่อยๆ บิดเป็นเกลียวขณะไหลลง: เริ่มจากสายตรงที่ตกจากเม็ด วงกว้างขึ้นทีละน้อย แกนเบนเข้ากลางจอ แล้ววงแคบลงกลับเป็นสายเดียว
const CX = 520, CY = 690;                                // จุดกลางเดียวกับ flow.js
const io = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// x0 = แนวที่สายตกลงมา, height = ความสูงทั้งเกลียว, R = รัศมีวงกว้างสุด, turns = จำนวนรอบ (พิกเซลของภาพเกลียว)
export const swirl = (height, R, turns = 2, x0 = 886) => Array.from({ length: 49 }, (_, k) => {
  const f = k / 48, a = f * turns * 2 * Math.PI, r = R * io(f / .5) * (1 - .8 * io((f - .62) / .38)), front = Math.sin(a) * r / R;
  return [x0 + (CX - x0) * io(f / .72) + r * Math.cos(a), CY + (f - .5) * height + .24 * r * Math.sin(a), 28 + 5 * io(f / .4) + 5 * front];
});
// เส้นเวลาที่ลื่นต่อเนื่อง: ผ่านทุกจุด [เวลา, ค่า] ไม่ถอยหลัง ไม่หยุดกลางทาง · v0 = ความเร็วตอนเข้าจุดแรก
export const glide = (t, K, v0) => {
  const n = K.length - 1, d = K.slice(1).map(([a, b], i) => (b - K[i][1]) / (a - K[i][0]));
  const m = K.map((_, i) => i === 0 ? Math.min(v0, 3 * d[0]) : i === n ? d[n - 1] : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  const i = Math.min(n - 1, Math.max(0, K.findLastIndex(([a]) => t >= a))), h = K[i + 1][0] - K[i][0], x = Math.min(1, (t - K[i][0]) / h);
  return K[i][1] * (1 + 2 * x) * (1 - x) ** 2 + h * m[i] * x * (1 - x) ** 2 + K[i + 1][1] * x * x * (3 - 2 * x) - h * m[i + 1] * x * x * (1 - x);
};
