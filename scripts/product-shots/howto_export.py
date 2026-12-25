# ย่อภาพฉากวิธีทาน (จาก howto_scene.py) เป็นไฟล์บนเว็บ: public/images/product/howto-scene-{640,960,1400}.{avif,webp}
# ใช้: python3 scripts/product-shots/howto_export.py <ภาพเรนเดอร์.png>
import sys, os
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'images', 'product')
im = Image.open(sys.argv[1]).convert('RGB')
for w in (640, 960, 1400):
    r = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS)
    r.save(f'{root}/howto-scene-{w}.avif', quality=62, speed=4)
    r.save(f'{root}/howto-scene-{w}.webp', quality=80, method=6)
