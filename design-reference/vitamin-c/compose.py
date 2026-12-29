"""ประกอบรูปวิตามินซีในวงล้อให้เข้าชุดกับรูปอื่น: สวนส้มมีแดด + ส้มผ่าซีกมีฟองอากาศ + คลื่นน้ำมันทองด้านล่าง
ใช้: python3 compose.py <ส้มบนต้น.jpg> <ส้มผ่าซีก.jpg> <โฟลเดอร์รูปวงล้อ> <ไฟล์ผลลัพธ์.png>
ต้นฉบับ (Unsplash License):
  ส้มบนต้น  Fran Pencliffe  images.unsplash.com/photo-1764535752375-321a04ec5dc8?w=1200
  ส้มผ่าซีก  Maria Klichik   unsplash.com/photos/orange-slices-in-sparkling-water-hWQoKSYtolM กว้าง 2000
  คลื่นน้ำมัน จากรูป wheel-vitamin-e ในชุดเดียวกัน"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

TREE, CUT, DIR, OUT = sys.argv[1:5]
S = 900
rgb = lambda f: Image.open(f).convert('RGB')

# 1) ฉากหลัง: ส้มทั้งลูกบนต้น เบลอเล็กน้อยให้มีระยะ แดดอุ่นจากมุมขวาบน
bg = rgb(TREE).crop((275, 190, 985, 900)).resize((S, S), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.6))
yy, xx = np.mgrid[0:S, 0:S].astype('f4')
sun = np.exp(-(((xx - 830) / 420) ** 2 + ((yy - 30) / 330) ** 2))[..., None]
a = np.asarray(bg).astype('f4') * np.array([1.05, 1.0, .9], 'f4')
a = 255 - (255 - np.clip(a, 0, 255)) * (1 - sun * np.array([.62, .54, .30], 'f4'))
bg = Image.fromarray(np.clip(a, 0, 255).astype('u1'))

# 2) ส้มผ่าซีก: ตัดวงกลม หมุนให้ส่วนที่ขาดในภาพต้นฉบับจมอยู่ใต้คลื่นน้ำมัน
R, CX, CY, ROT = 205, 560, 545, -118   # ช่องในวงล้อเห็นแค่กลางภาพ (ราว x 250-700, y 200-700) ส้มจึงต้องเล็กพอให้เห็นใบและน้ำมัน
cx, cy, r = 650 + 870, 650 + 854, 768
src = rgb(CUT)
box = Image.new('RGB', (2 * r, 2 * r), (236, 140, 30)); box.paste(src, (r - cx, r - cy))
k = np.asarray(box).astype('f4')
blue = np.clip((k[..., 2] - k[..., 0] + 30) / 50, 0, 1)[..., None]   # ฟ้าที่ติดขอบเปลือก -> ส้ม
k = k * (1 - blue) + np.array([240, 160, 45], 'f4') * blue
k = 255 * (np.clip(k * np.array([.97, .93, .84], 'f4'), 0, 255) / 255) ** 1.12
cut = ImageEnhance.Color(Image.fromarray(k.astype('u1'))).enhance(.93)
m = Image.new('L', (2 * r, 2 * r), 0); ImageDraw.Draw(m).ellipse((8, 8, 2 * r - 8, 2 * r - 8), fill=255)
cut = cut.rotate(ROT, Image.BICUBIC).resize((2 * R, 2 * R), Image.LANCZOS)
m = m.resize((2 * R, 2 * R), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1))
sh = Image.new('L', (S, S), 0); sh.paste(m, (CX - R - 10, CY - R + 12)); sh = sh.filter(ImageFilter.GaussianBlur(22)).point(lambda v: int(v * .55))
bg.paste((40, 28, 5), (0, 0), sh); bg.paste(cut, (CX - R, CY - R), m)

# 3) คลื่นน้ำมันทองจากรูปวิตามินอี ตัดตามแนวผิวคลื่น
Y0, Y1 = 480, 400
oil = rgb(f'{DIR}/wheel-vitamin-e@3x.webp').resize((S, S), Image.LANCZOS)
edge = [(0, 511), (90, 513), (150, 530), (215, 562), (290, 600), (360, 640), (440, 685), (520, 712), (600, 720), (690, 712), (770, 684), (830, 655), (900, 630)]
m = Image.new('L', (S, S), 0); ImageDraw.Draw(m).polygon([*edge, (S, S), (0, S)], fill=255); m = m.filter(ImageFilter.GaussianBlur(3))
fit = lambda im: im.crop((0, Y0, S, S)).resize((S, S - Y1), Image.LANCZOS)
bg.paste(fit(oil), (0, Y1), fit(m))
bg.save(OUT)
