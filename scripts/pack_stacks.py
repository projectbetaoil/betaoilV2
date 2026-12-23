# ภาพชุดของสินค้าอื่น (ไม่ใช่ BetaOil): เรียงกล่องจริงของสินค้านั้นเป็นกองแบบเดียวกับภาพชุด BetaOil
# (4 = 2x2, 8 = 4-3-1, 15 = 5-4-3-2-1, 24 = 7-6-5-4-2 ...) แถวหลังเล็กลงเล็กน้อยให้ดูลึก พื้นหลังโปร่งใส
# ใช้: python3 scripts/pack_stacks.py → public/images/products/<slug>/pack-<n>.webp แล้วใส่ packImages ใน products.ts
import os, re, sys
from PIL import Image, ImageFilter, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = open(os.path.join(ROOT, 'src/data/products.ts'), encoding='utf8').read()
# ภาพสินค้าที่มีกล่องคู่กับหลอด: ใช้เฉพาะส่วนกล่อง (สัดส่วนกว้าง)
CROP = {'beta-care-cream': .47}
ROWS = {2: [2], 3: [2, 1], 4: [2, 2], 6: [3, 2, 1], 8: [4, 3, 1], 9: [4, 3, 2], 15: [5, 4, 3, 2, 1], 24: [7, 6, 5, 4, 2], 25: [7, 6, 5, 4, 3]}

def cutout(im):
    """กล่องบนพื้นขาว: ลบพื้นขาวที่ต่อจากขอบภาพออก"""
    im = im.convert('RGBA')
    if im.getchannel('A').getextrema()[0] < 250: return im
    m = Image.new('L', im.size, 0)
    g = im.convert('L'); px = g.load(); W, H = im.size
    seen = bytearray(W * H); st = [(x, y) for x in (0, W - 1) for y in range(H)] + [(x, y) for y in (0, H - 1) for x in range(W)]
    mp = m.load()
    while st:
        x, y = st.pop()
        if x < 0 or y < 0 or x >= W or y >= H or seen[y * W + x]: continue
        seen[y * W + x] = 1
        if px[x, y] < 238: continue
        mp[x, y] = 255; st += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    a = Image.eval(m.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1)), lambda v: 255 - v)
    im.putalpha(a); return im

def stack(box, n, W=1000):
    rows = ROWS.get(n)
    if not rows: return None
    box = box.crop(box.getchannel('A').getbbox())
    wide = rows[0]
    bw = W * .9 / (wide * .96 + .04)          # กว้างกล่องแถวล่าง (ซ้อนกันเล็กน้อย 4%)
    out = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    y = W * .92; tiles = []
    for r, k in enumerate(rows):
        s = .97 ** r                            # แถวหลังเล็กลงเล็กน้อย
        w = bw * s; h = w * box.height / box.width
        step = w * .96; x0 = W / 2 - (step * (k - 1) + w) / 2 + (r % 2) * w * .04
        tiles.append([(x0 + i * step, y - h, w, h) for i in range(k)])
        y -= h * .86                            # แถวบนวางเหลื่อมขึ้นไป (เห็นขอบบนกล่องแถวล่าง)
    top = min(t[1] for row in tiles for t in row)
    dy = max(0, top - W * .06) * 0 + (W * .06 - top if top < W * .06 else 0)
    sh = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(sh)
    for row in tiles:
        for x, yy, w, h in row: d.rectangle((x + w * .04, yy + dy + h * .1, x + w * 1.02, yy + dy + h * 1.03), fill=(60, 40, 20, 70))
    out.alpha_composite(sh.filter(ImageFilter.GaussianBlur(W / 90)))
    for row in reversed(tiles):                 # วาดแถวหลังก่อน แถวหน้าทับ
        for x, yy, w, h in reversed(row):
            t = box.resize((round(w), round(h)), Image.LANCZOS)
            out.alpha_composite(t, (round(x), round(yy + dy)))
    return out.crop(out.getchannel('A').getbbox())

def products():
    for m in re.finditer(r"\n  \{\n    slug: '([^']+)'(.*?)\n  \},?", DATA, re.S):
        slug, body = m.group(1), m.group(2)
        if slug in ('beta-oil', 'product-b'): continue
        yield slug, sorted({int(b) for b in re.findall(r'boxes: (\d+)', body) if int(b) > 1})

if __name__ == '__main__':
    dst = sys.argv[1] if len(sys.argv) > 1 else None
    for slug, ns in products():
        src = os.path.join(ROOT, f'public/images/products/{slug}/box.webp')
        if not ns or not os.path.exists(src): continue
        box = cutout(Image.open(src))
        if slug in CROP: box = box.crop((0, 0, round(box.width * CROP[slug]), box.height))
        for n in ns:
            im = stack(box, n)
            if im is None: print('skip', slug, n); continue
            if im.width > 900: im = im.resize((900, round(im.height * 900 / im.width)), Image.LANCZOS)
            p = os.path.join(dst or os.path.join(ROOT, 'public/images/products', slug), f'{slug}-pack-{n}.webp' if dst else f'pack-{n}.webp')
            im.save(p, quality=82, method=6); print(slug, n, im.size)
