# ประกอบภาพกองกล่องของส่วน "เลือกจำนวนกล่อง" (หลัง shop_packs.cjs): วัตถุดิบบนฉลากโผล่หลังกอง + กล่อง 3D → ตัดขอบ
# ใช้: python3 scripts/product-shots/shop_packs.py → public/images/product/shop-stack-{1,4,8,15,24}-{480,800}.{webp,avif}
import os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
SRC = os.environ.get('OUT', '/tmp/product-shots')
OILS = os.path.join(ROOT, 'public/images/design/oils')
DST = os.path.join(ROOT, 'public/images/product')
# (ภาพ, จุดกึ่งกลางแนวนอน, แนวตั้ง, ความกว้าง, หมุนองศา) เป็นสัดส่วนของกองกล่อง
ART = {
    1: [('olive-oil', .62, .02, .62, 0)],
    4: [('olive-oil', .62, .02, .62, 0)],
    8: [('olive-oil', .62, .02, .60, 0)],
    15: [('olive-oil', .62, .02, .54, 0)],
    24: [('olive-oil', .62, .02, .48, 0)],
}

def bbox(im, th): return im.getchannel('A').point(lambda v: 255 if v > th else 0).getbbox()

for n, art in ART.items():
    boxes = Image.open(f'{SRC}/shop-{n}.png').convert('RGBA')
    x0, y0, x1, y1 = bbox(boxes, 120)  # เฉพาะตัวกล่อง ไม่นับเงา
    w, h, m = x1 - x0, y1 - y0, boxes.width // 2
    c = Image.new('RGBA', (boxes.width + 2 * m, boxes.height + 2 * m))
    for name, fx, fy, fw, rot in art:
        s = Image.open(f'{OILS}/{name}@3x.webp').convert('RGBA')
        s = s.resize((int(w * fw), int(w * fw * s.height / s.width)), Image.LANCZOS).rotate(rot, Image.BICUBIC, expand=True)
        c.alpha_composite(s, (int(m + x0 + fx * w - s.width / 2), int(m + y0 + fy * h - s.height / 2)))
    c.alpha_composite(boxes, (m, m))
    b = bbox(c, 60)
    # ขวาตัดชิดตัวกล่อง: ภาพวางชนขอบขวาของการ์ด เงาจึงวิ่งออกนอกการ์ดพอดี
    c = c.crop((b[0], b[1], m + x1 + int(w * .05), min(b[3] + 12, c.height)))
    for tw in (480, 800):
        r = c.resize((tw, round(c.height * tw / c.width)), Image.LANCZOS)
        r.save(f'{DST}/shop-stack-{n}-{tw}.webp', quality=86, method=6)
        r.save(f'{DST}/shop-stack-{n}-{tw}.avif', quality=58)
    print(n, r.size)
