# ภาพตัดขอบโปร่งใสออก (ภาพ hero วางของไว้ไม่ตรงกลาง บางภาพอยู่ล่าง บางภาพอยู่บน)
# ใช้ในแกลเลอรีหน้าสินค้าและการ์ดเลือกชุด: แสดงแบบ contain จึงเห็นครบทุกกล่องและอยู่กลางกรอบเสมอ
# ใช้: python3 scripts/product-shots/trim.py (หลัง compose.py) → public/images/product/{name}-trim-{132,240,480,800}.webp + {name}-trim-{480,640,800}.avif
import os, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DST = os.path.join(ROOT, 'public', 'images', 'product')
NAMES = ['box-1', 'box-3', 'pack-4', 'pack-8', 'pack-15', 'pack-24', 'pouch', 'blister', 'softgel']
for n in NAMES:
    if len(sys.argv) > 1 and n not in sys.argv[1:]: continue
    im = Image.open(os.path.join(DST, f'{n}-hero-1000.webp')).convert('RGBA')
    x0, y0, x1, y1 = im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
    p = round(max(x1 - x0, y1 - y0) * .03)  # ขอบเผื่อ 3% ให้เงาไม่ชนขอบ
    c = im.crop((max(0, x0 - p), max(0, y0 - p), min(1000, x1 + p), min(1000, y1 + p)))
    for w in (800, 640, 480, 240, 132):
        r = c.resize((w, round(c.height * w / c.width)), Image.LANCZOS) if c.width > w else c
        if w != 640: r.save(os.path.join(DST, f'{n}-trim-{w}.webp'), quality=86, method=6)
        # 50 = เล็กลงราว 1 ใน 3 จาก 64 มองไม่เห็นความต่าง (ภาพแรกเป็นภาพหลักของหน้าสินค้า ยิ่งเล็กยิ่งขึ้นเร็ว)
        if w > 240: r.save(os.path.join(DST, f'{n}-trim-{w}.avif'), quality=50)
    print(n, c.size)
