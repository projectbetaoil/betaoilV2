# ชุดภาพบทน้ำมัน 3 ชนิด หน้าแรก: เม็ดซอฟต์เจล + สายน้ำมัน + มะกอก ดอกคาโนลา รวงข้าว
# รันจากโฟลเดอร์หลัก: python3 scripts/oilset.py (ต้องมี Pillow, numpy, scipy) แล้วใส่ตำแหน่งที่พิมพ์ออกมาใน oilSet ของ StoryTour.astro
from PIL import Image
import numpy as np
R='design-reference/scroll-prototype/'; S='src/scenes/opening/img/'; DST='public/images/design/oilset'
o=lambda p: Image.open(p).convert('RGBA')
W,H=1200,1180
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
m=put(new(),cap,700,500,790,24)
# สายน้ำมัน: ภาพไม่หมุน แยกหยดที่ลอยอยู่ออก เหลือเส้นเดียว (หมุนและแยกหน้า/หลังเม็ดใน CSS กับ oilRing.ts)
from scipy import ndimage
src=np.asarray(o(R+'swirl-b.webp')); lab,cnt=ndimage.label(src[...,3]>40); size=np.bincount(lab.ravel()); size[0]=0; main=size.argmax()
near=ndimage.binary_dilation(lab==main,iterations=3); r=src.copy(); r[~near]=0; ring=Image.fromarray(r)
blobs=[k for k in np.argsort(size)[::-1] if k!=main and size[k]>700][:2]
def alone(k):                                                  # หยดเดี่ยว ไม่ติดเศษของชิ้นข้าง ๆ
    d=src.copy(); d[~ndimage.binary_dilation(lab==k,iterations=2)]=0
    return Image.fromarray(d[tuple(slice(max(0,q.start-3),q.stop+3) for q in ndimage.find_objects(lab)[k-1])])
drops=[alone(k) for k in blobs]
# ชิ้นรอบเม็ด: ชื่อ, ไฟล์, กึ่งกลาง x, y, กว้างก่อนหมุน, หมุน
L=[('olive-b',S+'s-olive-b.webp',990,150,290,35),('flower-b',S+'s-flower-a.webp',440,190,290,-20),
 ('olive-a',S+'s-olive-a.webp',205,900,380,-12),('flower-a',S+'s-flower-c.webp',1030,850,310,10),('rice',S+'s-rice-b.webp',620,1030,400,8)]
import json
info={}
def out(n,im):   # ตัดขอบใส แล้วบอกตำแหน่งเป็น % ของกรอบ 1200x1180
    b=im.getchannel('A').point(lambda v:255*(v>6)).getbbox(); t=im.crop(b)
    t.save(f'{DST}/{n}.webp',quality=84,method=6); t.save(f'{DST}/{n}.avif',quality=64,speed=4)
    info[n]=dict(w=t.width,h=t.height,l=round(b[0]/W*100,1),t=round(b[1]/H*100,1),s=round(t.width/W*100,1))
out('shell',m);  # แล้วรัน scripts/oilgel.mjs เพื่อสร้าง gel (เม็ดที่มีน้ำมันข้างใน) ตำแหน่งเดียวกัน
ring.save(f'{DST}/ring.webp',quality=86,method=6); ring.save(f'{DST}/ring.avif',quality=66,speed=4)
for k,d in enumerate(drops): d.save(f'{DST}/drop-{k+1}.webp',quality=90); print('drop',d.size)
for n,p,x,y,w,r in L: out(n,put(new(),o(p),x,y,w,r))
print(json.dumps(info,indent=0))
