# ตัดเมล็ดข้าวจริงจากภาพ black-rice@3x มาเรียงเป็นแผ่นเดียว 4 ช่อง ช่องละ 104 px (ใช้ในฉากเปปไทด์ StoryTour.astro)
# รัน: pip install pillow numpy scipy แล้ว python3 design-reference/rice-grains/build.py
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

DIR = Path(__file__).resolve().parents[2] / 'public/images/design/story'
CELL = 104
# จุดกึ่งกลางของเมล็ดในภาพต้นทาง: เมล็ดเต็ม 3 แบบ + เมล็ดผ่าครึ่งเห็นเนื้อขาว
SEEDS = [(220, 84), (303, 489), (447, 60), (485, 382)]

src = Image.open(DIR / 'black-rice@3x.webp').convert('RGBA')
labels, _ = ndimage.label(np.array(src)[..., 3] > 60)
sheet = Image.new('RGBA', (CELL * len(SEEDS), CELL))
for n, (x, y) in enumerate(SEEDS):
    mask = labels == labels[y, x]
    assert labels[y, x] and mask.sum() < 6000, f'ไม่พบเมล็ดที่ {x},{y}'
    grown = ndimage.binary_dilation(mask, iterations=2)      # เก็บขอบนุ่มรอบเมล็ด
    px = np.array(src)
    px[..., 3] = np.where(grown, px[..., 3], 0)
    yy, xx = np.nonzero(mask)
    angle = np.degrees(0.5 * np.arctan2(2 * np.cov(xx, yy)[0, 1], np.var(xx) - np.var(yy)))
    cy, cx = int(yy.mean()), int(xx.mean())
    h = 80
    crop = Image.fromarray(px).crop((cx - h, cy - h, cx + h, cy + h)).rotate(angle, Image.BICUBIC)
    crop = crop.crop(crop.getbbox())
    k = min(1, (CELL - 4) / crop.width)
    crop = crop.resize((round(crop.width * k), round(crop.height * k)), Image.LANCZOS)
    sheet.paste(crop, (n * CELL + (CELL - crop.width) // 2, (CELL - crop.height) // 2))
sheet.save(DIR / 'rice-grains.webp', quality=86, method=6)
print(sheet.size, (DIR / 'rice-grains.webp').stat().st_size)
