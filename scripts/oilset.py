# ชุดภาพบทน้ำมัน 3 ชนิด หน้าแรก: เม็ดซอฟต์เจล + สายน้ำมัน + มะกอก ดอกคาโนลา รวงข้าว
# รันจากโฟลเดอร์หลัก: python3 scripts/oilset.py (ต้องมี Pillow, numpy) แล้วใส่ตำแหน่งที่พิมพ์ออกมาใน oilSet ของ StoryTour.astro
from PIL import Image, ImageFilter, ImageChops
import numpy as np
R='design-reference/scroll-prototype/'; S='src/scenes/opening/img/'; DST='public/images/design/oilset'
o=lambda p: Image.open(p).convert('RGBA')
W,H=1200,1300
def put(cv,im,cx,cy,w,rot=0):
    h=round(im.height*w/im.width); im=im.resize((round(w),h),Image.LANCZOS).rotate(rot,Image.BICUBIC,expand=True)
    l=Image.new('RGBA',cv.size); l.paste(im,(round(cx-im.width/2),round(cy-im.height/2))); return Image.alpha_composite(cv,l)
new=lambda: Image.new('RGBA',(W,H))
# เม็ดจากภาพดีไซน์ ปรับสีให้เป็นเหลืองนวลตามเม็ดจริง
c=o(R+'capsule-single.webp'); a=np.asarray(c).astype(np.float32); rgb=a[...,:3]/255

sat=(rgb.max(-1)-rgb.min(-1))/(rgb.max(-1)+1e-4); k=np.clip((sat-.12)/.45,0,1)[...,None]
n=np.clip(rgb*np.array([1.13,1.05,1.0],np.float32)+np.array([0,.012,.13]),0,1)*k+np.clip(rgb*np.array([1.03,1.0,.95],np.float32),0,1)*(1-k)
n[...,2]=np.minimum(n[...,2],n[...,1]*.97); n[...,1]=np.minimum(n[...,1],n[...,0])
a[...,:3]=n*255; cap=Image.fromarray(a.astype(np.uint8))
m=new(); m=put(m,cap,715,545,790,24)
ring=put(new(),o(R+'swirl-b.webp'),600,815,1130,12)
# เงาของสายน้ำมันบนเม็ด
al=ring.getchannel('A'); sh=ImageChops.offset(al,-6,34).resize((W//4,H//4)).filter(ImageFilter.GaussianBlur(5)).resize((W,H))
s=Image.new('RGBA',(W,H),(120,62,0,0)); s.putalpha(ImageChops.multiply(sh.point(lambda v:int(v*.42)),m.getchannel('A'))); m=Image.alpha_composite(m,s)

# ชิ้นรอบเม็ด: ชื่อ, ไฟล์, กึ่งกลาง x, y, กว้างก่อนหมุน, หมุน
L=[('olive-b',S+'s-olive-b.webp',1000,185,300,35),('flower-b',S+'s-flower-a.webp',470,215,300,-20),
 ('olive-a',S+'s-olive-a.webp',235,1000,400,-12),('flower-a',S+'s-flower-c.webp',985,900,330,10),('rice',S+'s-rice-b.webp',590,1130,420,8),('drop',S+'s-drop.webp',395,250,60,0)]
import json
info={}
def out(n,im):   # ตัดขอบใส แล้วบอกตำแหน่งเป็น % ของกรอบ 1200x1300
    b=im.getchannel('A').point(lambda v:255*(v>6)).getbbox(); t=im.crop(b)
    t.save(f'{DST}/{n}.webp',quality=84,method=6); t.save(f'{DST}/{n}.avif',quality=64,speed=4)
    info[n]=dict(w=t.width,h=t.height,l=round(b[0]/W*100,1),t=round(b[1]/H*100,1),s=round(t.width/W*100,1))
out('gel',m); out('ring',ring)
for n,p,x,y,w,r in L: out(n,put(new(),o(p),x,y,w,r))
print(json.dumps(info,indent=0))
