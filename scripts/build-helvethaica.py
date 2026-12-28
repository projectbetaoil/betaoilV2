#!/usr/bin/env python3
"""สร้างไฟล์ฟอนต์เว็บ DB Helvethaica X (woff2) จากไฟล์ .zip ต้นฉบับ

  pip install fonttools brotli
  python3 scripts/build-helvethaica.py "DB HELVETHAICA X.zip" src/fonts

ฟอนต์มีลิขสิทธิ์ (Prinya R. / DB Fonts) ห้ามเอาไฟล์ฟอนต์ขึ้น repo สาธารณะ
สิ่งที่แก้จากต้นฉบับ
- ขนาด: ตัวอักษรในไฟล์เดิมเล็กมากเมื่อเทียบกับ em จึงลด unitsPerEm (4096 → UPM) ขนาด px ในเว็บใช้ค่าเดิมได้ ไม่ต้องพึ่ง size-adjust ที่ iPhone รุ่นเก่าไม่รู้จัก
- สระและวรรณยุกต์: ไฟล์เดิมไม่มีกฎภาษาไทย มีแต่ตัวสำเร็จ (PUA) ซึ่ง Safari ไม่เลือกให้ จึงใส่กฎ GSUB ให้ทุกเบราว์เซอร์วางตรงกัน
- ความสูงบรรทัดเท่า LINE Seed Sans TH เดิม · เพิ่มจุดกลาง (·) ที่ไฟล์เดิมไม่มี · ตัด hinting และของที่เว็บไม่ใช้
"""
import io, sys, zipfile
from pathlib import Path
from fontTools import subset
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

UPM = 2880
WEIGHTS = {'400': 'DB HELVETHAICA X V3.2.TTF', '700': 'DB HELVETHAICA X BD V3.2.TTF', '800': 'DB HELVETHAICA X BLK V3.2.TTF'}


def thai_rules(cmap):
    n = lambda *codes: ' '.join(cmap[c] for c in codes)
    return f"""
languagesystem DFLT dflt;
languagesystem latn dflt;
languagesystem thai dflt;
@TALL = [{n(0xE1B, 0xE1D, 0xE1F)}];
@UPPER = [{n(0xE31, 0xE34, 0xE35, 0xE36, 0xE37, 0xE47, 0xE4D)}];
@UPPER_LEFT = [{n(0xF710, 0xF701, 0xF702, 0xF703, 0xF704, 0xF712, 0xF711)}];
@BELOW = [{n(0xE38, 0xE39, 0xE3A)}];
@BELOW_LOW = [{n(0xF718, 0xF719, 0xF71A)}];
@TONE = [{n(0xE48, 0xE49, 0xE4A, 0xE4B, 0xE4C)}];
@TONE_LEFT = [{n(0xF713, 0xF714, 0xF715, 0xF716, 0xF717)}];
@TONE_LOW = [{n(0xF70A, 0xF70B, 0xF70C, 0xF70D, 0xF70E)}];
@TONE_LOW_LEFT = [{n(0xF705, 0xF706, 0xF707, 0xF708, 0xF709)}];
lookup toLeft {{ sub @TONE by @TONE_LEFT; }} toLeft;
lookup toLow {{ sub @TONE by @TONE_LOW; }} toLow;
lookup toLowLeft {{ sub @TONE by @TONE_LOW_LEFT; }} toLowLeft;
feature ccmp {{
  lookup upper {{ sub @TALL @UPPER' by @UPPER_LEFT; }} upper;
  lookup tone {{
    sub @UPPER_LEFT @TONE' lookup toLeft;
    ignore sub @UPPER @TONE';
    ignore sub @TONE' {n(0xE33)};
    sub @TALL @TONE' lookup toLowLeft;
    sub @TALL @BELOW @TONE' lookup toLowLeft;
    sub @TONE' lookup toLow;
  }} tone;
  lookup below {{
    sub [{n(0xE0E, 0xE0F)}] @BELOW' by @BELOW_LOW;
  }} below;
  lookup nobase {{
    sub [{n(0xE0D, 0xE10)}]' @BELOW by [{n(0xF70F, 0xF700)}];
  }} nobase;
}} ccmp;
"""


def build(data, out):
    f = TTFont(io.BytesIO(data))
    cmap = f.getBestCmap()
    rules = thai_rules(cmap)
    # จุดกลาง = จุด (.) ยกขึ้นกลางตัวอักษร
    dot, box = cmap[0x2E], f['glyf'][cmap[0x2E]]
    pen = TTGlyphPen(None)
    f.getGlyphSet()[dot].draw(TransformPen(pen, (1, 0, 0, 1, 0, 858 - (box.yMax + box.yMin) // 2)))
    f.setGlyphOrder(f.getGlyphOrder() + ['periodcentered.web'])
    f['glyf']['periodcentered.web'] = pen.glyph()
    f['hmtx']['periodcentered.web'] = f['hmtx'][dot]
    for t in f['cmap'].tables:
        if t.isUnicode():
            t.cmap.update({0xB7: 'periodcentered.web', 0x2212: cmap[0x2013], 0x2011: cmap[0x2D]})
    addOpenTypeFeaturesFromString(f, rules, tables=['GSUB'])
    f['head'].unitsPerEm = UPM
    up, down = round(1.14 * UPM), round(0.44 * UPM)
    f['hhea'].ascent, f['hhea'].descent, f['hhea'].lineGap = up, -down, 0
    o = f['OS/2']
    o.sTypoAscender, o.sTypoDescender, o.sTypoLineGap, o.usWinAscent, o.usWinDescent = up, -down, 0, up, down
    opt = subset.Options(hinting=False, layout_features=['ccmp', 'kern'], name_IDs=[0, 1, 2, 4, 6, 7], notdef_outline=True, flavor='woff2')
    opt.drop_tables += ['hdmx', 'VDMX', 'LTSH', 'kern', 'gasp']
    s = subset.Subsetter(opt)
    s.populate(unicodes=[c for c in f.getBestCmap() if not 0xE000 <= c < 0xF900])
    s.subset(f)
    subset.save_font(f, str(out), opt)
    print(out, out.stat().st_size)


src, dest = zipfile.ZipFile(sys.argv[1]), Path(sys.argv[2])
dest.mkdir(parents=True, exist_ok=True)
for weight, name in WEIGHTS.items():
    entry = next(e for e in src.namelist() if e.rsplit('/', 1)[-1] == name)
    build(src.read(entry), dest / f'helvethaica-{weight}.woff2')
