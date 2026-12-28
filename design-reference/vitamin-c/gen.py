import numpy as np
from PIL import Image, ImageFilter, ImageDraw
rng=np.random.default_rng(7); S=960
y,x=np.mgrid[0:S,0:S].astype(np.float32)
# background: warm golden backlight
bg=np.zeros((S,S,3),np.float32)
d=np.hypot(x-S*0.55,y-S*0.45)/S
for c,(a,b) in enumerate([(255,252),(236,205),(150,95)]): bg[...,c]=a+(b-a)*np.clip(d*1.4,0,1)
img=bg.copy()
def slice_(cx,cy,R,rot,alpha=1.0):
    global img
    dx,dy=x-cx,y-cy; r=np.hypot(dx,dy)/R; th=(np.arctan2(dy,dx)+rot)%(2*np.pi)
    n=11; seg=th/(2*np.pi)*n; fs=seg-np.floor(seg)
    # radial vesicle texture
    noise=Image.fromarray((rng.random((S//6,S//6))*255).astype(np.uint8)).resize((S,S),Image.BICUBIC)
    nz=np.array(noise.filter(ImageFilter.GaussianBlur(2)),np.float32)/255
    ves=0.5+0.5*np.sin(r*90+nz*6)*np.sin(fs*np.pi*5+nz*4)
    flesh=np.stack([255+0*r, 150+60*(1-r)+25*ves, 20+40*(1-r)*ves],-1)
    # membranes between segments and the core
    memb=np.exp(-((np.minimum(fs,1-fs))*R*r/(5+14*r))**2)*(r<0.86)
    core=np.exp(-(r/0.09)**2)
    pith=((r>0.86)&(r<0.93)).astype(np.float32)
    rind=((r>=0.93)&(r<1.0)).astype(np.float32)
    col=flesh*(1-memb[...,None]*0.75)+np.array([255,236,190])*memb[...,None]*0.75
    col=col*(1-core[...,None])+np.array([255,240,200])*core[...,None]
    col=np.where(pith[...,None]>0,np.array([255,232,180]),col)
    col=np.where(rind[...,None]>0,np.array([238,120,12])*(0.85+0.15*nz[...,None]),col)
    # backlit glow: brighter center
    col=col*(0.92+0.18*(1-r[...,None]))
    m=(r<1.0).astype(np.float32); m=np.array(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5)),np.float32)/255*alpha
    img=img*(1-m[...,None])+np.clip(col,0,255)*m[...,None]
slice_(S*0.30,S*0.62,S*0.52,0.3)
slice_(S*0.88,S*0.18,S*0.42,1.1,0.97)
im=Image.fromarray(np.clip(img,0,255).astype(np.uint8)).convert('RGBA')
# bubbles
lay=Image.new('RGBA',(S,S),(0,0,0,0)); dr=ImageDraw.Draw(lay)
for _ in range(170):
    rr=float(rng.choice([rng.uniform(4,12),rng.uniform(12,30),rng.uniform(30,52)],p=[.6,.32,.08]))
    bx,by=rng.uniform(0,S),rng.uniform(0,S)
    dr.ellipse([bx-rr,by-rr,bx+rr,by+rr],fill=(255,250,225,40),outline=(255,255,240,200),width=max(1,int(rr/7)))
    dr.ellipse([bx-rr*0.55,by-rr*0.6,bx-rr*0.15,by-rr*0.2],fill=(255,255,255,210))
    dr.arc([bx-rr*0.9,by-rr*0.9,bx+rr*0.9,by+rr*0.9],20,110,fill=(150,70,0,110),width=max(1,int(rr/9)))
lay=lay.filter(ImageFilter.GaussianBlur(0.8))
im.alpha_composite(lay)
im=im.convert('RGB').filter(ImageFilter.UnsharpMask(2,60,2))
im.save('/tmp/vc/vc.png')
im.resize((240,240),Image.LANCZOS).save('/tmp/vc/vc240.png')
