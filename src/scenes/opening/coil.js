// @ts-nocheck
// จอตั้ง: เกลียวของตัวเอง ห่วงกว้างเกือบเต็มจอ เตี้ยกว่าของจอกว้าง ห่วงล่างแคบลงแล้วรวบเป็นสายเดียว · pitch = ระยะห่างระหว่างห่วง
const CX = 520, CY = 690;                                // จุดกลางเดียวกับ flow.js
export const TALL = pitch => {
  const turns = 2.25, P = [], n = 40;
  for (let k = 0; k <= n; k++) {
    const f = k / n, a = f * turns * 2 * Math.PI, R = 366 * (1 - .22 * f) * (1 - Math.max(0, (f - .8) / .2) ** 2 * .45), front = Math.sin(a);
    P.push([CX + R * Math.cos(a), pitch * a / (2 * Math.PI) + 62 * front * (1 - .3 * f), 31 + 10 * front]);
  }
  const mid = (P[0][1] + P[n][1]) / 2; return P.map(([x, y, w]) => [x, y - mid + CY, w]);
};
