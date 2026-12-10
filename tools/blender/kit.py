"""平滑 3D 的建模工具：圓角方塊、圓柱、球、凹凸葉團、葉片、圓管、立體字，還有幾種植物。

整座島（build_island.py）和葉山的部屋（room.py）都用這裡的工具。原則：
- 所有尺寸用網站座標 (x, z, 高度 y)，z 向前（鏡頭那一側）
- 方塊預設有小圓角；曲面依角度平滑，硬邊保持銳利
- 同色共用一個材質；有名字的材質（window、lamp_glow、neon_* 等）網站會讓它夜晚發光
"""
import bpy, math, random
from mathutils import Vector, noise
from common import B, hex_rgba

LEAF = ["#5E9E46", "#6FB04F", "#84C25C", "#4F8B3C"]
BLOOM = ["#F29BB0", "#F7C6D0", "#FFF6EA", "#F6B8C6"]
POT, SOIL = "#C4744C", "#5A3E2B"

# ---------------------------------------------------------------- 平滑版的小工具

_mats = {}


def forget_materials():
    """清空場景（read_factory_settings）之後呼叫：快取裡的材質已經跟著被刪掉了"""
    _mats.clear()


def mat(color, name=None, rough=0.85, emission=0.0):
    """同色共用材質。有名字的（window 等）跟低多邊形那邊共用同一個，網站才認得"""
    key = name or f"{color}/{rough}"
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.get(name) if name else None
    if m is None:
        m = bpy.data.materials.new(name or f"r_{color.lstrip('#')}")
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = hex_rgba(color)
        bsdf.inputs["Roughness"].default_value = rough
        if emission:
            bsdf.inputs["Emission Color"].default_value = hex_rgba(color)
            bsdf.inputs["Emission Strength"].default_value = emission
    _mats[key] = m
    return m


def neon(color):
    """霓虹燈管。模型裡是沒點亮的玻璃管顏色（淡淡的），網站照材質名稱 neon_<色碼> 在晚上點亮、閃爍"""
    a, b = color.lstrip("#").lower(), "d9d6e0"
    muted = "".join(f"{round(int(a[i:i + 2], 16) * 0.45 + int(b[i:i + 2], 16) * 0.55):02x}" for i in (0, 2, 4))
    return mat(f"#{muted}", f"neon_{a}", rough=0.25)


def _only(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def finish(o, material, bevel=0.0, angle=35):
    """套材質、套縮放、圓角、依角度平滑（小於 angle 的稜線變圓滑）"""
    if material is not None:
        o.data.materials.append(material)
    _only(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        m = o.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = 2
        m.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return o


def box(x, z, y, sx, sz, sy, material, bevel=0.025, rot=0.0, tilt=0.0):
    """底部在高度 y 的圓角方塊；tilt 是往前（+z）倒的角度"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(x, z, y + sy / 2), rotation=(tilt, 0, rot))
    o = bpy.context.object
    o.scale = (sx, sz, sy)
    return finish(o, material, min(bevel, 0.4 * min(sx, sz, sy)))


def cyl(x, z, y, r, h, material, r2=None, verts=24, rot=(0, 0, 0), bevel=0.0):
    """底部在高度 y 的圓柱；有 r2 就是上下不同粗的錐台"""
    loc = B(x, z, y + h / 2)
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=loc, rotation=rot)
    return finish(bpy.context.object, material, bevel)


def sphere(x, z, y, r, material, scale=(1, 1, 1), rot=(0, 0, 0), seg=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=B(x, z, y), rotation=rot)
    o = bpy.context.object
    o.scale = scale
    return finish(o, material, angle=180)


def blob(x, z, y, r, material, bump=0.18, sub=2, scale=(1, 1, 1)):
    """一團葉子：凹凸不平的球"""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=B(x, z, y))
    o = bpy.context.object
    off = Vector((random.uniform(0, 99), random.uniform(0, 99), random.uniform(0, 99)))
    for v in o.data.vertices:
        v.co += v.co.normalized() * r * bump * noise.noise(v.co / r * 1.7 + off)
    o.scale = scale
    return finish(o, material, angle=180)


def leaf(x, z, y, length, material, yaw, pitch, width=0.45):
    """一片葉子：扁的橢圓球，根部在 (x, z, y)，朝 yaw 方向、仰角 pitch 伸出去"""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=0.5, location=(0, 0, 0))
    o = bpy.context.object
    o.scale = (length * width, length, 0.035)
    finish(o, material, angle=180)
    for v in o.data.vertices:  # 根部移到原點，葉尖往下垂一點
        v.co.y += length / 2
        v.co.z -= 0.25 * (v.co.y / length) ** 2 * length
    o.location = B(x, z, y)
    o.rotation_euler = (pitch, 0, yaw)
    return o


def tube(points, material, res=8, closed=False):
    """沿著一串點 [(x, z, y, 半徑)] 長出來的圓管：樹幹、樹枝、腳踏車架、霓虹燈管；closed 接成一圈"""
    cu = bpy.data.curves.new("tube", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 2
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.use_cyclic_u = closed
    sp.bezier_points.add(len(points) - 1)
    for bp, (x, z, y, r) in zip(sp.bezier_points, points):
        bp.co = B(x, z, y)
        bp.handle_left_type = bp.handle_right_type = "AUTO"
        bp.radius = r
    o = bpy.data.objects.new("tube", cu)
    bpy.context.scene.collection.objects.link(o)
    _only(o)
    bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object, material, angle=180)


def text(body, x, z, y, size, material, depth=0.02, tilt=math.pi / 2, roll=0.0):
    """立體字。預設立起來朝前；tilt 是從平躺往前立起的角度，roll 是在字面上轉（-90° 變直書）"""
    bpy.ops.object.text_add(location=B(x, z, y))
    t = bpy.context.object
    t.rotation_mode = "ZXY"  # 先在字面上轉 roll，再立起來
    t.rotation_euler = (tilt, 0, roll)
    t.data.body = body
    t.data.size = size
    t.data.extrude = depth
    t.data.align_x = "CENTER"
    t.data.align_y = "CENTER"
    bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object, material, angle=30)


def mesh_obj(verts, faces, material, solidify=0.0, angle=40):
    """直接給頂點（網站座標 (x, z, y)）與面建物件"""
    mesh = bpy.data.meshes.new("m")
    mesh.from_pydata([B(*v) for v in verts], [], faces)
    o = bpy.data.objects.new("m", mesh)
    bpy.context.scene.collection.objects.link(o)
    if solidify:
        _only(o)
        m = o.modifiers.new("solid", "SOLIDIFY")
        m.thickness = solidify
        m.offset = 0
        bpy.ops.object.modifier_apply(modifier=m.name)
    return finish(o, material, angle=angle)


def join(objs, name):
    """合併成一個物件（Three.js 端靠名字辨識）"""
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return o


def empty(name, x, z, y):
    o = bpy.data.objects.new(name, None)
    o.location = B(x, z, y)
    bpy.context.scene.collection.objects.link(o)
    return o


def set_origin(o, x, z, y):
    """把物件原點移到 (x, z, y)：網站轉動它時就是繞著這一點轉"""
    bpy.context.scene.cursor.location = B(x, z, y)
    _only(o)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return o


# ---------------------------------------------------------------- 植物

def pot(x, z, y, r, h, color=POT):
    return [cyl(x, z, y, r * 0.75, h, mat(color), r2=r, verts=20),
            cyl(x, z, y + h - 0.04, r * 1.1, 0.06, mat(color), verts=20, bevel=0.012),
            cyl(x, z, y + h - 0.01, r * 0.92, 0.02, mat(SOIL), verts=16)]


def leafy(x, z, y, size, n=7):
    """大葉子的觀葉植物：葉片從中心往四周、往上張開"""
    c = mat(random.choice(LEAF))
    return [leaf(x, z, y, size * random.uniform(0.6, 1.0), c if random.random() < 0.6 else mat(random.choice(LEAF)),
                 yaw=2 * math.pi * k / n + random.uniform(-0.3, 0.3), pitch=math.radians(random.uniform(25, 70)))
            for k in range(n)]


def bush(x, z, y, r, n=4, colors=LEAF):
    return [blob(x + random.uniform(-r, r) * 0.6, z + random.uniform(-r, r) * 0.6, y + random.uniform(0, r) * 0.5,
                 r * random.uniform(0.55, 0.85), mat(random.choice(colors)), sub=1, bump=0.25)
            for _ in range(n)]


def blooms(x, z, y, r, n=6, colors=BLOOM):
    """一叢開花的灌木：葉子團上點綴小花"""
    p = bush(x, z, y, r, n=3)
    for _ in range(n):
        a = random.uniform(0, 2 * math.pi)
        rr = random.uniform(0.2, 0.8) * r
        p.append(sphere(x + rr * math.cos(a), z + rr * math.sin(a) + r * 0.3, y + r * random.uniform(0.35, 0.7),
                        r * random.uniform(0.16, 0.24), mat(random.choice(colors)), seg=10))
    return p


def strand(x, z, y, length, step=0.11):
    """一條往下垂的藤：越往下葉子越小、微微左右擺"""
    p, k = [], 0
    while k * step < length:
        t = k * step / length
        p.append(blob(x + 0.05 * math.sin(k * 1.7), z + 0.02 * math.cos(k * 1.3), y - k * step,
                      0.1 * (1 - 0.55 * t) * random.uniform(0.85, 1.15), mat(random.choice(LEAF)), sub=1, bump=0.3))
        k += 1
    return p




# ---------------------------------------------------------------- 樹（y 是樹根所在的地面高度）

TRUNK = "#8A5A3B"
PINE = ["#3F8F5A", "#4C9E63", "#357F4E"]


def round_tree(x, z, y, s, colors):
    """圓樹：微彎的樹幹頂著三、四團葉子"""
    lean = random.uniform(-0.12, 0.12)
    parts = [tube([(x, z, y - 0.1, 0.17 * s), (x + lean * s, z, y + 0.8 * s, 0.13 * s), (x + lean * 1.5 * s, z, y + 1.5 * s, 0.09 * s)],
                  mat(TRUNK))]
    c = random.choice(colors)
    for k in range(random.randint(3, 4)):
        a = random.uniform(0, 2 * math.pi)
        rr = random.uniform(0.15, 0.5) * s
        parts.append(blob(x + lean * s + rr * math.cos(a), z + rr * math.sin(a), y + (1.5 + random.uniform(0, 0.55)) * s,
                          random.uniform(0.55, 0.78) * s, mat(random.choice([c, c, random.choice(colors)])), bump=0.16))
    return parts


def pine_tree(x, z, y, s=1.0):
    """松樹：三層裙擺微微下垂的圓錐"""
    parts = [cyl(x, z, y - 0.1, 0.12 * s, 0.7 * s, mat(TRUNK), r2=0.09 * s, verts=12)]
    for k, (r, h) in enumerate([(0.95, 1.2), (0.75, 1.0), (0.5, 0.9)]):
        o = cyl(x, z, y + (0.45 + k * 0.62) * s, r * s, h * s, mat(PINE[k % 3]), r2=0.0, verts=24)
        for v in o.data.vertices:  # 頂點座標是相對物件中心的
            v.co.z -= 0.1 * s * (math.hypot(v.co.x, v.co.y) / (r * s)) ** 2
        parts.append(o)
    return parts
