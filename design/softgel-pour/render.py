# เรนเดอร์ภาพ public/images/design/story/softgel-pour (บทน้ำมัน 3 ชนิด หน้าแรก) ด้วย Blender Cycles พื้นโปร่ง
# ติดตั้ง: pip install bpy==5.3.1 scikit-image scipy (Python 3.13)
# ลองเร็ว:  python render.py 540 600 24 out.png full .045
# ภาพจริง:  python render.py 1400 1560 100 out.png full .024   (ราว 10 นาทีบน CPU 4 คอร์)
# แล้วย่อเป็น softgel-pour.{avif,webp} กว้าง 900 และ softgel-pour@3x กว้าง 1350
# สีพื้นที่เห็นผ่านเม็ดใส = E[...,:3] ด้านล่าง ตั้งให้ใกล้สีพื้นบท #fffaf0
import bpy, numpy as np, sys, math
from skimage.measure import marching_cubes
from mathutils import Vector
W,H,SPP,OUT=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
MODE=sys.argv[5] if len(sys.argv)>5 else 'full'
RES=float(sys.argv[6]) if len(sys.argv)>6 else .03
rng=np.random.default_rng(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
# view plane x,z ; y is depth (camera at -y)
C=np.array([1.15,0,.75]); AX=np.array([1.5,1.42,2.35]); TILT=math.radians(-24)
ct,st=math.cos(TILT),math.sin(TILT)
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def local(X,Y,Z):
    x,y,z=X-C[0],Y,Z-C[2]
    return ct*x+st*z, y, -st*x+ct*z
def ell(p,s=1.):
    x,y,z=p; a=AX*s
    k0=np.sqrt((x/a[0])**2+(y/a[1])**2+(z/a[2])**2)+1e-6
    k1=np.sqrt((x/a[0]**2)**2+(y/a[1]**2)**2+(z/a[2]**2)**2)+1e-6
    return k0*(k0-1)/k1
def world(l):  # local z axis -> world
    x,y,z=l; return np.array([ct*x-st*z+C[0],y,st*x+ct*z+C[2]])
def cat(P,n):
    P=np.array(P,float); P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); o=[]
    for i in range(1,len(P)-2):
        t=np.linspace(0,1,n,endpoint=False)[:,None]
        a,b,c,d=P[i-1],P[i],P[i+1],P[i+2]
        o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t**2+(3*b-a-3*c+d)*t**3))
    return np.vstack(o+[P[-2][None]])
tip=world((0,0,-AX[2]))
ins=world((.1,0,-AX[2]*.45))
O=lambda *v: tip+np.array(v)
spine=cat([ins,O(.14,0,.45),O(-.10,-.02,-.12),O(-.55,-.15,-.78),O(-1.35,-.25,-1.22),O(-2.25,-.05,-1.02),O(-2.85,.2,-.45),O(-3.35,.1,-.10),O(-3.80,-.05,-.32)],40)
N=len(spine); T=np.linspace(0,1,N)
tan=np.gradient(spine,axis=0); tan/=np.linalg.norm(tan,axis=1)[:,None]
up=np.array([0,1.,0]); s1=np.cross(tan,up); s1/=np.linalg.norm(s1,axis=1)[:,None]; s2=np.cross(tan,s1)
def grid(lo,hi,h):
    ax=[(lo[i]+h*np.arange(int((hi[i]-lo[i])/h)+2)).astype(np.float32) for i in range(3)]
    return np.meshgrid(*ax,indexing='ij')
def tube(G,P,r,k=.1):
    d=np.full(G[0].shape,9.,np.float32)
    for i in range(len(P)-1):
        a,b=P[i],P[i+1]; ba=b-a; L=ba@ba
        px,py,pz=[G[j]-a[j] for j in range(3)]
        t=np.clip((px*ba[0]+py*ba[1]+pz*ba[2])/L,0,1)
        q=np.sqrt((px-ba[0]*t)**2+(py-ba[1]*t)**2+(pz-ba[2]*t)**2)-(r[i]+(r[i+1]-r[i])*t)
        d=np.minimum(d,q)
    return d
def drop(G,c,r,e=(1,1,1)):
    return (np.sqrt(sum(((G[j]-c[j])/e[j])**2 for j in range(3)))-r)
def mesh(name,F,lo,h,mat,sm=10):
    v,f,_,_=marching_cubes(F,0,spacing=(h,)*3); v=v+lo
    me=bpy.data.meshes.new(name); me.from_pydata(v.tolist(),[],f[:,::-1].tolist()); me.update()
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); me.materials.append(mat)
    m=o.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=sm
    # ensure outward normals
    import bmesh; b=bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(me); b.free()
    return o
def glass(name,ior,col,dens,rough=0.):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; n.nodes.clear()
    o=n.nodes.new('ShaderNodeOutputMaterial'); g=n.nodes.new('ShaderNodeBsdfGlass')
    g.inputs['IOR'].default_value=ior; g.inputs['Roughness'].default_value=rough; g.inputs['Color'].default_value=(1,1,1,1)
    n.links.new(g.outputs[0],o.inputs['Surface'])
    if dens:
        a=n.nodes.new('ShaderNodeVolumeAbsorption'); a.inputs['Color'].default_value=(*col,1); a.inputs['Density'].default_value=dens
        n.links.new(a.outputs[0],o.inputs['Volume'])
    return m
shell=glass('shell',1.36,(1.,.86,.55),.10)
COL=np.array([(1.,.80,.05),(.74,.80,.05),(.98,.60,.03)])
TINT=np.array([(1.,.93,.55),(.80,.90,.38),(1.,.70,.28)])
def oil(k,d,ior=1.44): return glass(f'oil{k}-{d:.2f}',ior,COL[k],d)
def tinted(d,ior=1.44):
    m=glass('tint%.2f'%d,ior,(1.,.76,.04),d); n=m.node_tree; g=[q for q in n.nodes if q.type=='BSDF_GLASS'][0]
    v=n.nodes.new('ShaderNodeVertexColor'); v.layer_name='tint'; n.links.new(v.outputs[0],g.inputs['Color']); return m
def paint(o,W):   # W(verts)->weights Nx3
    me=o.data; v=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',v); w=W(v.reshape(-1,3)); w=w/w.sum(1,keepdims=True)
    c=np.ones((len(w),4),np.float32); c[:,:3]=w@TINT
    at=me.color_attributes.new('tint','FLOAT_COLOR','POINT'); at.data.foreach_set('color',c.ravel())
from scipy.spatial import cKDTree
def near(S,sig):
    tr=[cKDTree(P) for P,_ in S]
    return lambda v: np.exp(-np.stack([(t.query(v)[0]-r_.mean())for t,(_,r_) in zip(tr,S)],1)/sig)+1e-4
h=RES
# ---- interior oils: wavy layers, inside the shell, joined to the strands
lo,hi=C-2.6,C+2.6; lo=np.array([tip[0]-4.1,-1.75,tip[2]-2.45]); hi=np.array([C[0]+2.1,1.75,C[2]+2.6])
G=grid(lo,hi,h); p=local(*G); inner=ell(p,.90)
x,y,z=p
tw=.95*z+.4; x,y=x*np.cos(tw)-y*np.sin(tw),x*np.sin(tw)+y*np.cos(tw)
fill=z-.55+.42*x+.20*np.sin(2.3*x+.7)+.15*np.sin(2.9*y+1.1*x)+.07*np.sin(5*x-3*y)
drops={0:[],1:[],2:[]}
for i in range(34):
    while 1:
        q=rng.uniform(-1,1,3)
        if q@q<.72 and q[2]>.12: break
    drops[i%3].append((world(q*AX*.86),rng.uniform(.05,.20)*(1 if i%4 else 1.35)))
# outside droplets
out=[(0,[-1.75,-.3,-.25],.16),(2,[-2.35,-.1,.30],.09),(1,[-.45,0,-1.75],.09),(0,[-2.05,-.2,-1.75],.13),(2,[-3.75,0,.35],.11),(1,[-2.75,0,-1.6],.075),(0,[-1.2,-.1,.25],.06)]
F=np.maximum(fill*.8,inner)
TR=cKDTree(spine)
def frame(v):
    i=TR.query(v,workers=4)[1]; t=T[i]; d=v-spine[i]
    ph=1.25+2.5*t+1.0*np.sin(t*5.0)
    e1=s1[i]*np.cos(ph)[:,None]+s2[i]*np.sin(ph)[:,None]; e2=-s1[i]*np.sin(ph)[:,None]+s2[i]*np.cos(ph)[:,None]
    return t,(d*e1).sum(1),(d*e2).sum(1),(d*tan[i]).sum(1)
def ribbon(v):
    t,A,B,D=frame(v)
    g=np.clip((t-.16)/.22,0,1); g=g*g*(3-2*g); tp=np.clip((1.0-t)/.62,0,1)
    wd=(.27+.30*g)*(.07+.93*tp**.9)*(1+.16*np.sin(17*t+1)+.08*np.sin(31*t))
    q=np.clip(A/wd,-1.3,1.3)
    th=(.27*(1-g)+g*(.095+.075*q*q+.055*np.cos(6.2*q+8*t)+.02*np.sin(23*t+2*q)))*(.30+.70*tp)
    B=B-g*tp*.07*np.sin(3.4*q+13*t)
    r=np.sqrt((A/wd)**2+(B/th)**2+(D/.1)**2*(np.abs(D)>.02))
    return (r-1)*np.minimum(th,wd)
sh=G[0].shape; V=np.stack([g.ravel() for g in G],1); m=V[:,2]<tip[2]+1.3
R_=np.full(len(V),2.,np.float32)
if MODE=='full': R_[m]=ribbon(V[m]).astype(np.float32)
R_=R_.reshape(sh); b=smin(F,R_,.14)
if MODE=='full':
    for pts,r0,r1,bead in [([O(-1.05,-.2,-1.35),O(-1.22,-.2,-1.62),O(-1.24,-.2,-1.86),O(-1.20,-.2,-2.08)],.16,.03,.125),
                           ([O(-2.25,0,-.9),O(-2.75,-.15,-1.02),O(-3.10,-.2,-1.0),O(-3.36,-.2,-1.14)],.15,.03,.095)]:
        P=cat(pts,8); r=r1+(r0-r1)*(1-np.linspace(0,1,len(P)))**1.6
        b=smin(b,tube(G,P,r),.16); b=smin(b,drop(G,P[-1],bead,(1,1,1.15)),.10)
    b=smin(b,drop(G,O(-3.86,-.05,-.36),.085),.09)
for k in range(3):
    for c0,r in drops[k][:8]:
        if r>.07: b=smin(b,drop(G,c0,r),.05)
full=b
def swirl(k):
    t=np.linspace(0,1,60); a=k*2.09+t*4.6; R=.62*np.sin(np.pi*np.clip(t*.93+.07,0,1))**.8+.08
    L=np.stack([R*np.cos(a)*1.25,R*np.sin(a)*1.1,.75-t*2.45+.25*np.cos(a)],1)
    P=np.array([world(q) for q in L]); r=.05+.20*np.sin(np.pi*t)**1.2*(1+.3*np.sin(9*t+k)); return P,r
SW=[swirl(k) for k in range(3)]
o=mesh('liq',full.astype(np.float32),lo,h,tinted(.55),8); ws=near(SW,.35); 
nk=tip[2]-.02
def Wt(v):
    t,A,_,_=frame(v); g=np.clip((1.0-t)/.62,0,1); q=A/((.57)*(.07+.93*g))
    wo=np.stack([np.exp(-(q/.42)**2),np.exp(-((q-.95)/.5)**2),np.exp(-((q+.95)/.5)**2)],1)+1e-3
    wo/=wo.sum(1,keepdims=True); wi=ws(v); wi/=wi.sum(1,keepdims=True)
    f=np.clip((v[:,2]-nk+.5)/.7,0,1)[:,None]; f=np.where(v[:,0:1]<tip[0]-1.2,0,f); return wi*f+wo*(1-f)
paint(o,Wt)
at=o.data.color_attributes['tint']; n_=len(o.data.vertices); c=np.empty(n_*4,np.float32); at.data.foreach_get('color',c); c=c.reshape(-1,4)
v=np.empty(n_*3,np.float32); o.data.vertices.foreach_get('co',v); v=v.reshape(-1,3); f=np.clip((nk+.1-v[:,2])/.5,0,1)[:,None]; f=np.where(v[:,0:1]<tip[0]-1.2,1,f)
c[:,:3]*=(1-f)+f*np.array([1.,.88,.46]); at.data.foreach_set('color',c.ravel())
for k in range(3):
    F=np.maximum(tube(G,*SW[k]),np.maximum(inner+.10,fill*.8+.10))
    mesh(f'sw{k}',F.astype(np.float32),lo,h,oil(k,3.2,1.10),10)
# ---- shell with stretched neck
F=ell(p)
sx,sy,sz=p; F=F-.022*np.exp(-((sy*.8+sx*.6)/.035)**2)
F=F+.018*np.sin(2.1*x+1.7*z)*np.sin(2.3*y+z)
if MODE=='full':
    F=smin(F,tube(G,spine[30:78:3],np.linspace(.60,.40,16)),.36)
mesh('shell',F.astype(np.float32),lo,h,shell,8)
if MODE=='full':
    for k,c,r in out:
        c=np.array(tip)+np.array(c)+np.array([0,0,0]); a=c-r*1.5; b=c+r*1.5; hh=r/14; g=grid(a,b,hh)
        mesh('d',drop(g,c,r,(1,1,1.08)).astype(np.float32),a,hh,oil(k,2.0/r),2)
# ---- studio env
w_=bpy.data.worlds.new('w'); sc.world=w_; w_.use_nodes=True
EH,EW=512,1024; E=np.ones((EH,EW,4),np.float32); E[...,:3]=[.985,.945,.86]
th=(np.arange(EW)+.5)/EW*2*np.pi; el=((np.arange(EH)+.5)/EH-.5)*np.pi
TH,EL=np.meshgrid(th,el)
dx,dy,dz=np.cos(EL)*np.cos(TH),np.cos(EL)*np.sin(TH),np.sin(EL)   # generic; mapped below
def patch(az,elv,wa,he,val,soft=.06):
    da=np.abs((np.degrees(TH)-(az-90)+180)%360-180); de=np.abs(np.degrees(EL)-elv)
    s=lambda d,w:1/(1+np.exp((d-w)/(soft*60)))
    m=(s(da,wa)*s(de,he))[...,None]; E[...,:3]=E[...,:3]*(1-m)+np.array(val)*m
BACK=float(180)
# az 180 = image centre. In blender equirect centre looks along +Y... wait: centre = -Y? handled by rotation test
patch(180,0,0,0,[1,1,1])
patch(75,10,16,55,[.10,.07,.05]); patch(285,5,14,50,[.12,.08,.05]); patch(180,-75,180,16,[.30,.19,.09])
patch(20,38,26,20,[7,6.8,6.3],.03); patch(325,20,8,34,[5,4.9,4.6],.03); patch(180,78,180,11,[2.2,2.1,2.0])
patch(0,0,75,60,[.45,.40,.33],.25)
patch(8,42,34,5,[16,15.5,14.5],.02); patch(335,8,4,30,[15,14.5,13.5],.02); patch(48,0,3,26,[9,8.7,8],.02); patch(0,-38,30,3,[4,3.6,2.8],.02)
patch(128,0,5,60,[.16,.11,.06]); patch(236,0,6,60,[.14,.10,.06])
im=bpy.data.images.new('env',EW,EH,float_buffer=True); im.pixels.foreach_set(E.ravel())
n=w_.node_tree; e=n.nodes.new('ShaderNodeTexEnvironment'); e.image=im
co=n.nodes.new('ShaderNodeTexCoord'); mp=n.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,0)
n.links.new(co.outputs['Generated'],mp.inputs[0]); n.links.new(mp.outputs[0],e.inputs[0]); n.links.new(e.outputs[0],n.nodes['Background'].inputs[0])
# ---- camera
cam=bpy.data.cameras.new('c'); co_=bpy.data.objects.new('c',cam); sc.collection.objects.link(co_); sc.camera=co_
cam.lens=85; cam.sensor_width=36; cam.sensor_fit='HORIZONTAL'
cx,cz=float(sys.argv[7]) if len(sys.argv)>7 else -.55, float(sys.argv[8]) if len(sys.argv)>8 else -.35
width=float(sys.argv[9]) if len(sys.argv)>9 else 7.2
co_.location=(cx,-width*85/36,cz); co_.rotation_euler=(math.pi/2,0,0)
sc.render.engine='CYCLES'; c=sc.cycles; c.samples=SPP; c.use_denoising=True; c.device='CPU'
c.max_bounces=28; c.transmission_bounces=28; c.glossy_bounces=8; c.volume_bounces=0; c.use_adaptive_sampling=True; c.adaptive_threshold=.02
c.sample_clamp_indirect=6; c.film_transparent_glass=False
sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'
sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=OUT; bpy.ops.render.render(write_still=True)
