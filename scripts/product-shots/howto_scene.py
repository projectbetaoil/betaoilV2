# ฉากโต๊ะข้างเตียง: กล่อง แผง แคปซูล (โมเดลสินค้าจริง) + แก้วน้ำ เรนเดอร์ด้วย Blender Cycles
# ใช้: python howto_scene.py <ไฟล์ออก.png> [เปอร์เซ็นต์ขนาด] [samples]     (pip install bpy)
import bpy, bmesh, math, sys, os
from mathutils import Vector
out = os.path.abspath(sys.argv[1]); pct = int(sys.argv[2]) if len(sys.argv) > 2 else 100; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 96
ROOT = os.environ.get('SITE_ROOT') or os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def mat(name, color, rough=.5, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m
def load(n):
    bpy.ops.import_scene.gltf(filepath=f'{ROOT}/public/models/betaoil-{n}.glb')
    o = bpy.context.selected_objects[0]; o.rotation_mode = 'XYZ'; o.location = (0, 0, 0); o.rotation_euler = (0, 0, 0)
    return o
def lathe(name, prof, m, seg=160):
    bm = bmesh.new(); vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    es = [bm.edges.new((a, b)) for a, b in zip(vs, vs[1:])]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=seg, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o); me.materials.append(m)
    return o
def curve(pts, n=10):  # มนมุมด้วย Catmull-Rom
    P = [pts[0]] + pts + [pts[-1]]; r = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(n):
            t = k / n
            r.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return r + [pts[-1]]

# ---- โต๊ะไม้โอ๊ค + ผนัง ----
wood = mat('oak', (.5, .32, .17), .42); nt = wood.node_tree; N = nt.nodes; L = nt.links; B = N['Principled BSDF']
tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.5, 6, 1); mp.inputs['Rotation'].default_value = (0, 0, .05)
n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 2.2; n1.inputs['Detail'].default_value = 9; n1.inputs['Distortion'].default_value = 1.4
n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 16; n2.inputs['Detail'].default_value = 5
mx = N.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = .25
cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .36; cr.color_ramp.elements[0].color = (.30, .165, .075, 1); cr.color_ramp.elements[1].position = .86; cr.color_ramp.elements[1].color = (.60, .39, .21, 1)
bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .06; bp.inputs['Distance'].default_value = .02
L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], n1.inputs['Vector']); L.new(mp.outputs[0], n2.inputs['Vector'])
L.new(n2.outputs[0], mx.inputs[0]); L.new(n1.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], cr.inputs[0]); L.new(cr.outputs[0], B.inputs['Base Color'])
L.new(mx.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], B.inputs['Normal'])
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -.1)); t = bpy.context.object; t.scale = (12, 6.4, .2); bpy.ops.object.transform_apply(location=False, scale=True)
bv = t.modifiers.new('b', 'BEVEL'); bv.width = .03; bv.segments = 4; t.data.materials.append(wood)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 4.2, 4), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(mat('wall', (.80, .69, .54), .95))

# ---- สินค้าจริง ----
box = load('box'); box.rotation_euler = (0, 0, math.radians(-11)); box.scale = (1.0,) * 3; box.location = (-.52, .74, .357)
bl = load('blister'); bl.scale = (.88,) * 3
bl.rotation_euler = (math.radians(17), math.pi, math.radians(9)); bl.location = (.27, .10, 1)
gel = load('softgel'); gel.scale = (.185,) * 3; gel.rotation_euler = (0, 0, math.radians(24)); gel.location = (-.40, -.40, 1)
bpy.context.view_layer.update()
def rest(o, z):
    o.location.z += z - min((o.matrix_world @ v.co).z for v in o.data.vertices); bpy.context.view_layer.update()
rest(box, .0); rest(bl, .0)

def tint(o, i, **kw):
    b = o.data.materials[i].node_tree.nodes['Principled BSDF']
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
AMBER = (.93, .56, .07, 1)
tint(gel, 0, Base_Color=AMBER, Roughness=.16, Subsurface_Weight=.25, Subsurface_Scale=.05); tint(gel, 1, Base_Color=(.62, .32, .04, 1), Roughness=.2)
tint(bl, 2, Base_Color=AMBER); tint(bl, 3, Alpha=.10, Roughness=.03)

# หน้าแผง: ใช้ภาพแผงคมชัดชุดเดียวกับฉากแกะกล่อง (ลาย EXP อ่านได้) แทนลายเดิมในโมเดล · กลับหัวเพราะหมุนแผง 180°
import tempfile
from PIL import Image
im = Image.open(f'{ROOT}/public/images/design/unbox/blister-y@3x.webp').convert('RGBA'); bg = Image.new('RGBA', im.size, (150, 150, 152, 255)); bg.alpha_composite(im)
from PIL import ImageDraw, ImageFilter  # ลบเม็ดที่อยู่ในภาพออก (ในโมเดลมีเม็ด 3D จริงอยู่แล้ว ไม่งั้นเห็นซ้อนสองเม็ด)
mk = Image.new('L', im.size, 0); dr = ImageDraw.Draw(mk)
for cx in (.289, .713):
    for row in range(5):
        x, y = cx * im.width, (.121 + .177 * row) * im.height; dr.ellipse((x - 92, y - 60, x + 92, y + 60), fill=255)
bg.paste((168, 168, 170, 255), (0, 0), mk.filter(ImageFilter.GaussianBlur(4)))
tex = os.path.join(tempfile.mkdtemp(), 'front.png'); bg.convert('RGB').point(lambda v: min(255, int(255 * (v / 255) ** .72))).rotate(180).resize((1160, 2000), Image.LANCZOS).save(tex)
for n in bl.data.materials[0].node_tree.nodes:
    if n.type == 'TEX_IMAGE': n.image = bpy.data.images.load(tex)

# จานเซรามิกเล็กรองแคปซูล
cer = mat('ceramic', (.86, .81, .72), .28, Coat_Weight=.4)
dish = lathe('dish', curve([(0, .02), (.17, .02), (.255, .045), (.30, .085), (.312, .088), (.312, .076), (.265, .028), (.19, 0), (0, 0)]), cer)
dish.location = (-.40, -.40, 0); rest(gel, .021)

# แก้วน้ำ: เนื้อแก้ว + น้ำ (ซ้อนเข้าเนื้อแก้วเล็กน้อยเพื่อให้หักเหแสงถูก)
glass = mat('glass', (1, 1, 1), 0, Transmission_Weight=1, IOR=1.47)
water = mat('water', (.985, .995, 1), 0, Transmission_Weight=1, IOR=1.33)
Rb, Rt, H, w = .285, .335, 1.18, .016
ri = lambda z: Rb + (Rt - Rb) * z / H - w
gprof = [(0, .055), (ri(.055) - .06, .055), (ri(.07) - .015, .066), (ri(.1), .1)] + [(ri(z), z) for z in (.3, .6, .9, 1.1)] + [(ri(H) + .001, H - .006), (ri(H) + w / 2, H), (ri(H) + w - .001, H - .006)] + [(ri(z) + w, z) for z in (.9, .6, .3, .06)] + [(Rb - .012, .012), (Rb - .04, 0), (0, 0)]
gl = lathe('glass', gprof, glass)
lvl = .86; e = .003
wprof = [(0, .055 - e), (ri(.055) - .06, .055 - e), (ri(.07) - .015 + e, .066), (ri(.1) + e, .1)] + [(ri(z) + e, z) for z in (.3, .6, lvl)] + [(ri(lvl) - .012, lvl - .010), (ri(lvl) - .04, lvl - .014), (0, lvl - .014)]
wt = lathe('water', wprof, water)
for o in (gl, wt): o.location = (1.0, .02, 0)

# โคมไฟลูกแก้วขุ่นด้านหลัง (เบลอ)
def emit(c, s):
    m = bpy.data.materials.new('e'); m.use_nodes = True; n = m.node_tree.nodes; n.clear()
    a = n.new('ShaderNodeEmission'); a.inputs[0].default_value = (*c, 1); a.inputs[1].default_value = s; q = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(a.outputs[0], q.inputs[0]); return m
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=.5, location=(1.5, 2.5, 1.30)); bpy.context.object.data.materials.append(emit((1, .80, .52), 2.6)); bpy.ops.object.shade_smooth()
lathe('base', [(0, .86), (.17, .86), (.17, .8), (.05, .77), (.05, .06), (.30, .05), (.30, 0), (0, 0)], mat('brass', (.62, .42, .17), .3, Metallic=1)).location = (1.5, 2.5, 0)

# ---- แสง ----
def area(loc, tgt, size, power, col):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = power; d.color = col
    o = bpy.data.objects.new('a', d); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
area((-2.6, -2.2, 3.4), (0, 0, .4), 1.1, 175, (1, .90, .77))     # ไฟหลัก อุ่น
area((3.2, 1.6, 2.4), (.6, 0, .5), 1.0, 85, (1, .84, .62))      # ขอบแสงให้แก้วและแผง
area((1.2, -4.5, 1.8), (0, 0, .4), 3.0, 22, (.93, .95, 1))      # ไฟเติม
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (1, .9, .78, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .30

wn = W.node_tree; lp = wn.nodes.new('ShaderNodeLightPath'); mr = wn.nodes.new('ShaderNodeMapRange')  # แก้วสะท้อนห้องสว่างขึ้น ขอบแก้วจะไม่ดำ
mr.inputs['To Min'].default_value = 1.05; mr.inputs['To Max'].default_value = .30
wn.links.new(lp.outputs['Is Diffuse Ray'], mr.inputs['Value']); wn.links.new(mr.outputs[0], wn.nodes['Background'].inputs[1])

# ---- กล้อง 5:4 ----
c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); S.collection.objects.link(co); S.camera = co
co.location = (.38, -5.8, 1.95); tgt = Vector((.125, .1, .585)); co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
c.lens = 65; c.dof.use_dof = True; c.dof.focus_distance = (Vector((.1, -.05, .5)) - co.location).length; c.dof.aperture_fstop = .95
S.render.engine = 'CYCLES'; S.cycles.samples = spp; S.cycles.use_denoising = True; S.cycles.max_bounces = 14; S.cycles.transmission_bounces = 12; S.cycles.caustics_refractive = True; S.cycles.blur_glossy = .6; S.cycles.sample_clamp_indirect = 6
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = 1400, 1120, pct
S.view_settings.view_transform = 'Khronos PBR Neutral'; S.view_settings.exposure = .2
S.render.image_settings.file_format = 'PNG'; S.render.filepath = out
bpy.ops.render.render(write_still=True)
