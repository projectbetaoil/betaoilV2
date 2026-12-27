# สร้างภาพสายน้ำมันสีทอง (public/images/design/flow/oil-stream*.webp) ที่ใช้ในฉากเส้นเลือดหน้าแรก ขั้น 4–5
# ภาพต่อกันได้ไม่มีรอยต่อในแนวนอน (เลื่อนวนได้) · รัน: python3 scripts/oil-stream.py (ต้องมี numpy scipy pillow)
# แสงเงาคำนวณจากความหนาของน้ำมัน: ตรงหนาสีอำพันเข้ม ด้านล่างมีแสงทะลุ (แบบน้ำผึ้ง/น้ำมัน) จุดสะท้อนแสงสีขาว
import numpy as np
from PIL import Image
rng=np.random.default_rng(7)
W,H=2048,256
x=np.arange(W)[None,:].astype(np.float32); y=np.arange(H)[:,None].astype(np.float32)
def cl(xx): return H/2 + 16*np.sin(2*np.pi*xx/W*2) + 8*np.sin(2*np.pi*xx/W*5+1.3)
f=np.zeros((H,W),np.float32)
# continuous core
r0=34+6*np.sin(2*np.pi*x/W*3+0.5)
f+=np.exp(-((y-cl(x))/r0)**2)*1.0
# blobs (wrap periodic)
for _ in range(70):
    bx=rng.uniform(0,W); r=rng.uniform(14,40); by=cl(bx)+rng.normal(0,14)
    for off in (-W,0,W):
        dx=x-(bx+off); 
        m=np.abs(dx)<r*4
        if not m.any(): continue
        f+=np.exp(-((dx/r)**2+((y-by)/r)**2))*rng.uniform(.6,1.0)
t=0.45; h=np.sqrt(np.clip(f-t,0,None)); h/=np.percentile(h[h>0],99); h=np.clip(h,0,1.15)
# smooth h a bit
from scipy.ndimage import gaussian_filter
hs=gaussian_filter(h,2.0,mode=('nearest','wrap'))
gy,gx=np.gradient(hs*45)
n=np.dstack([-gx,-gy,np.ones_like(gx)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
L=np.array([-0.4,-0.7,0.6]); L/=np.linalg.norm(L)
V=np.array([0,0,1.0]); Hh=(L+V); Hh/=np.linalg.norm(Hh)
diff=np.clip((n*L).sum(2),0,1)
spec=np.clip((n*Hh).sum(2),0,1)**60
spec2=np.clip((n*Hh).sum(2),0,1)**12*0.35
fres=(1-n[...,2])**2
# honey-like: dark amber where thick, light passes through at the lower part (transmission glow)
thick=np.clip(hs,0,1)
deep=np.array([185,105,0.]); mid=np.array([248,182,28.]); glow=np.array([255,215,90.])
c=deep*thick[...,None]+mid*(1-thick[...,None])
trans=np.clip(n[...,1],0,1)**1.5   # normals facing down = lower half lit from within
c=c*(0.6+0.5*diff[...,None]) + glow*trans[...,None]*0.55
c=c+np.array([255,240,200.])*fres[...,None]*0.35
c=c+255*(spec[...,None]*1.1+spec2[...,None])
c=np.clip(c,0,255)
mask=(f>t).astype(np.float32)
edge=gaussian_filter(mask,1.0,mode=('nearest','wrap'))
a=np.clip(edge*(0.5+0.3*thick+0.6*spec+0.35*fres),0,0.97)
img=np.dstack([c,a*255]).astype(np.uint8)
Image.fromarray(img,'RGBA').save('public/images/design/flow/oil-stream.webp',quality=88,method=6)
Image.open('public/images/design/flow/oil-stream.webp').resize((1024,128),Image.LANCZOS).save('public/images/design/flow/oil-stream-sm.webp',quality=88,method=6)
