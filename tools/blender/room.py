"""葉山的部屋（hayama's room）與後面的大樹：平滑的一般 3D，不是低多邊形。

島的其他部分還是低多邊形；這裡的物件都放進 SMOOTH 集合，由 build_island.py
另外匯出成 island-smooth.glb（帶法線），網站用平滑著色畫它們。

房子是兩層樓的街角小店：一樓深綠色店面、條紋遮陽棚上寫 hayama's room，
二樓淡綠色牆、窗台種花，屋頂和牆角長滿植物，門口一圈盆栽。
"""
import bpy, bmesh, math, random
from mathutils import Vector, noise
from common import B, hex_rgba

SMOOTH = "smooth"  # 集合名稱

# 配色
GREEN = "#2F6A4C"       # 一樓店面
TRIM = "#24523B"        # 窗框、腰帶、屋頂收邊
DOOR = "#3B7A58"
WALL = "#D6E7CD"        # 二樓
WALL2 = "#CADFBF"
ROOF = "#B9C6B2"        # 屋頂地面
BRICKS = ["#B9D6AE", "#A2C796", "#E2EDDA"]
CREAM = "#F4ECDA"
STRIPES = ["#F3ECDC", "#A8CF98"]
INK = "#1D4632"         # 招牌字
WOOD, WOOD_D = "#9A6B45", "#7A5134"
POT, POT_D = "#C4744C", "#A95F3B"
SOIL = "#5A3E2B"
STONE, STONE2 = "#E3DCCB", "#D8CFBB"
GOLD = "#D9B45A"
LEAF = ["#5E9E46", "#6FB04F", "#84C25C", "#4F8B3C"]
TREE_LEAF = ["#9ACD4A", "#7DB33A", "#B2D867", "#669F32"]
BLOOM = ["#F29BB0", "#F7C6D0", "#FFF6EA", "#F6B8C6"]

# ---------------------------------------------------------------- 平滑版的小工具

_mats = {}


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


def _only(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def _finish(o, material, bevel=0.0, angle=35):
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
    return _finish(o, material, min(bevel, 0.4 * min(sx, sz, sy)))


def cyl(x, z, y, r, h, material, r2=None, verts=24, rot=(0, 0, 0), bevel=0.0):
    """底部在高度 y 的圓柱；有 r2 就是上下不同粗的錐台"""
    loc = B(x, z, y + h / 2)
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=loc, rotation=rot)
    return _finish(bpy.context.object, material, bevel)


def sphere(x, z, y, r, material, scale=(1, 1, 1), rot=(0, 0, 0), seg=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=B(x, z, y), rotation=rot)
    o = bpy.context.object
    o.scale = scale
    return _finish(o, material, angle=180)


def blob(x, z, y, r, material, bump=0.18, sub=2, scale=(1, 1, 1)):
    """一團葉子：凹凸不平的球"""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=B(x, z, y))
    o = bpy.context.object
    off = Vector((random.uniform(0, 99), random.uniform(0, 99), random.uniform(0, 99)))
    for v in o.data.vertices:
        v.co += v.co.normalized() * r * bump * noise.noise(v.co / r * 1.7 + off)
    o.scale = scale
    return _finish(o, material, angle=180)


def leaf(x, z, y, length, material, yaw, pitch, width=0.45):
    """一片葉子：扁的橢圓球，根部在 (x, z, y)，朝 yaw 方向、仰角 pitch 伸出去"""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=0.5, location=(0, 0, 0))
    o = bpy.context.object
    o.scale = (length * width, length, 0.035)
    _finish(o, material, angle=180)
    for v in o.data.vertices:  # 根部移到原點，葉尖往下垂一點
        v.co.y += length / 2
        v.co.z -= 0.25 * (v.co.y / length) ** 2 * length
    o.location = B(x, z, y)
    o.rotation_euler = (pitch, 0, yaw)
    return o


def tube(points, material, res=8):
    """沿著一串點 [(x, z, y, 半徑)] 長出來的圓管：樹幹、樹枝、腳踏車架"""
    cu = bpy.data.curves.new("tube", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 2
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(points) - 1)
    for bp, (x, z, y, r) in zip(sp.bezier_points, points):
        bp.co = B(x, z, y)
        bp.handle_left_type = bp.handle_right_type = "AUTO"
        bp.radius = r
    o = bpy.data.objects.new("tube", cu)
    bpy.context.scene.collection.objects.link(o)
    _only(o)
    bpy.ops.object.convert(target="MESH")
    return _finish(bpy.context.object, material, angle=180)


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
    return _finish(bpy.context.object, material, angle=30)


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
    return _finish(o, material, angle=angle)


def join(objs, name):
    """合併成一個物件，放進 SMOOTH 集合"""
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
    coll = bpy.data.collections.get(SMOOTH)
    if coll is None:
        coll = bpy.data.collections.new(SMOOTH)
        bpy.context.scene.collection.children.link(coll)
    for c in list(o.users_collection):
        c.objects.unlink(o)
    coll.objects.link(o)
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


# ---------------------------------------------------------------- 房子

W, D = 3.8, 2.6     # 寬、深
GF = 1.9            # 一樓高
LT, RT = 4.3, 3.7   # 左棟、右棟的屋頂高度


def _parapet(cx, cz, y0, w, d, t=0.14, h=0.2):
    """平屋頂四周一圈矮牆"""
    return [box(cx, cz + s * (d - t) / 2, y0, w, t, h, mat(TRIM), bevel=0.03) for s in (-1, 1)] + \
           [box(cx + s * (w - t) / 2, cz, y0, t, d - 2 * t + 0.02, h, mat(TRIM), bevel=0.03) for s in (-1, 1)]


def _window(cx, fz, y0, w, h, curtains):
    p = [box(cx, fz, y0 - 0.07, w + 0.14, 0.08, h + 0.14, mat(TRIM)),
         box(cx, fz + 0.03, y0, w, 0.04, h, mat("#BFE3F2", "window"), bevel=0.0),
         box(cx, fz + 0.06, y0, 0.06, 0.04, h, mat(TRIM)),
         box(cx, fz + 0.08, y0 - 0.12, w + 0.26, 0.16, 0.06, mat(CREAM))]
    if curtains:
        for s in (-1, 1):
            p.append(box(cx + s * (w / 2 - 0.13), fz + 0.07, y0 + 0.06, 0.2, 0.03, h - 0.1, mat("#F8F1E2"), bevel=0.012))
    return p


def _door(cx, fz, y0):
    return [box(cx, fz, y0, 0.78, 0.08, 1.36, mat(TRIM)),
            box(cx, fz + 0.03, y0, 0.64, 0.06, 1.28, mat(DOOR)),
            box(cx, fz + 0.065, y0 + 0.7, 0.42, 0.02, 0.46, mat("#F1E4C4", "window_warm"), bevel=0.0),
            box(cx, fz + 0.065, y0 + 0.12, 0.46, 0.02, 0.4, mat(TRIM), bevel=0.008),
            cyl(cx + 0.22, fz + 0.1, y0 + 0.55, 0.022, 0.22, mat(GOLD, rough=0.35), verts=10)]


def _awning(x0, x1, fz, ytop, out, drop, n):
    """條紋遮陽棚：每條從牆面圓弧地彎下來，下緣是半圓的荷葉邊"""
    p = []
    sw = (x1 - x0) / n
    steps = 10
    prof = [(fz + out * math.sin(t * math.pi / 2), ytop - drop * (1 - math.cos(t * math.pi / 2)))
            for t in (k / steps for k in range(steps + 1))]
    for k in range(n):
        xa, xb = x0 + k * sw, x0 + (k + 1) * sw
        verts = [(xa, zz, yy) for zz, yy in prof] + [(xb, zz, yy) for zz, yy in prof]
        faces = [(i, i + 1, steps + 2 + i, steps + 1 + i) for i in range(steps)]
        m = mat(STRIPES[k % 2])
        p.append(mesh_obj(verts, faces, m, solidify=0.03))
        # 荷葉邊：前緣往下的半圓
        fzf, yb = prof[-1]
        xm, rr = (xa + xb) / 2, sw / 2
        arc = [(xm + rr * math.cos(math.pi * j / 10), fzf, yb - rr * 0.9 * math.sin(math.pi * j / 10)) for j in range(11)]
        p.append(mesh_obj(arc, [tuple(range(11))], m, solidify=0.03))
    return p, prof


def build_room(x, z, y):
    """葉山的部屋。回傳 (房子, 標籤位置)"""
    fz = z + D / 2              # 左棟、一樓的正面
    fzr = fz - 0.1              # 右棟往後退一點
    xl, xr = x - 0.85, x + 1.05  # 左棟（寬 2.1）、右棟（寬 1.7）的中心
    U = y + GF + 0.14           # 二樓牆面的起點
    p = []

    # 主體
    p += [box(x, z, y - 0.02, W + 0.16, D + 0.16, 0.16, mat(STONE), bevel=0.03),
          box(x, z, y + 0.14, W, D, GF - 0.14, mat(GREEN), bevel=0.02),
          box(x, z, y + GF, W + 0.14, D + 0.14, 0.14, mat(TRIM), bevel=0.03),
          box(xl, z, U, 2.1, D, y + LT - U, mat(WALL), bevel=0.02),
          box(xr, z - 0.05, U, 1.7, D - 0.1, y + RT - U, mat(WALL2), bevel=0.02),
          box(xl, z, y + LT, 2.1, D, 0.04, mat(ROOF), bevel=0.0),
          box(xr, z - 0.05, y + RT, 1.7, D - 0.1, 0.04, mat(ROOF), bevel=0.0)]
    p += _parapet(xl, z, y + LT, 2.24, D + 0.14)
    p += _parapet(xr, z - 0.05, y + RT, 1.84, D + 0.04)
    # 牆上露出來的磚
    for k, (bx, by, f) in enumerate([(xl - 0.82, 1.7, fz), (xl - 0.55, 1.7, fz), (xl - 0.69, 1.84, fz),
                                     (xl - 0.82, 1.98, fz), (xl + 0.62, 1.92, fz), (xl + 0.86, 1.92, fz),
                                     (xl + 0.74, 2.05, fz), (xr - 0.6, 1.3, fzr), (xr - 0.33, 1.3, fzr),
                                     (xr + 0.62, 0.1, fzr), (xr + 0.62, 0.24, fzr)]):
        p.append(box(bx, f + 0.01, U + by, 0.25, 0.05, 0.11, mat(BRICKS[k % 3]), bevel=0.015))

    # 二樓：窗、窗台、壁燈
    p += _window(xl, fz, U + 0.45, 1.15, 0.95, curtains=True)
    p += _window(xr, fzr, U + 0.42, 1.0, 0.78, curtains=False)
    p += [box(xl, fz + 0.17, U + 0.3, 1.5, 0.32, 0.05, mat(WOOD), bevel=0.012)]
    for s in (-1, 1):
        p.append(box(xl + s * 0.6, fz + 0.1, U + 0.13, 0.05, 0.18, 0.17, mat(TRIM), bevel=0.01))
    for k, px in enumerate((xl - 0.55, xl - 0.05, xl + 0.45)):
        p += pot(px, fz + 0.17, U + 0.35, 0.11, 0.17)
        p += blooms(px, fz + 0.17, U + 0.52, 0.16, n=4) if k != 1 else leafy(px, fz + 0.17, U + 0.5, 0.28, n=6)
    p.append(box(xr, fzr + 0.2, U + 0.05, 1.45, 0.38, 0.3, mat(WOOD), bevel=0.02))
    p += blooms(xr - 0.45, fzr + 0.2, U + 0.35, 0.22, n=6)
    p += bush(xr + 0.05, fzr + 0.2, U + 0.35, 0.24, n=4)
    p += blooms(xr + 0.5, fzr + 0.2, U + 0.35, 0.22, n=5, colors=["#FFF6EA", "#F7EFD8"])
    lx, ly = x - 0.05, U + 1.0
    p += [box(lx, fz + 0.06, ly + 0.25, 0.04, 0.16, 0.04, mat(TRIM)),
          cyl(lx, fz + 0.16, ly + 0.2, 0.1, 0.08, mat(TRIM), r2=0.03, verts=16),
          sphere(lx, fz + 0.16, ly + 0.1, 0.08, mat("#FFE9A8", "lamp_glow", emission=0.2), seg=14)]

    # 一樓：兩扇門、中間的展示櫥窗、門邊的小燈
    for cx in (x - 1.3, x + 1.3):
        p += _door(cx, fz, y + 0.14)
    sx = x - 0.05
    p += [box(sx, fz, y + 0.42, 1.36, 0.08, 1.02, mat(TRIM)),
          box(sx, fz + 0.03, y + 0.48, 1.24, 0.04, 0.9, mat("#F1E4C4", "window_warm"), bevel=0.0),
          box(sx, fz + 0.09, y + 0.36, 1.5, 0.2, 0.07, mat(CREAM)),
          box(sx, fz + 0.07, y + 0.86, 1.18, 0.07, 0.035, mat(WOOD), bevel=0.01)]
    for k in range(3):  # 架上三個蛋糕罩
        cx = sx - 0.38 + k * 0.38
        p += [cyl(cx, fz + 0.08, y + 0.895, 0.02, 0.07, mat(WOOD_D), verts=10),
              cyl(cx, fz + 0.08, y + 0.965, 0.12, 0.02, mat(WOOD_D), verts=16),
              sphere(cx, fz + 0.08, y + 0.985, 0.1, mat("#FFF8EC", rough=0.3), scale=(1, 1, 0.8), seg=16)]
    for k in range(3):  # 下層的麵包籃
        cx = sx - 0.38 + k * 0.38
        p.append(box(cx, fz + 0.08, y + 0.5, 0.3, 0.1, 0.12, mat("#C99A62"), bevel=0.02))
        for j in (-1, 0, 1):
            p.append(sphere(cx + j * 0.08, fz + 0.09, y + 0.63, 0.05, mat("#E0A85C"), scale=(1, 1, 0.75), seg=10))
    p += [box(x - 1.82, fz + 0.03, y + 1.15, 0.04, 0.1, 0.04, mat(TRIM)),
          sphere(x - 1.82, fz + 0.1, y + 1.12, 0.07, mat("#FFE9A8", "lamp_glow", emission=0.2), seg=12)]

    # 遮陽棚與招牌字
    ax0, ax1, out, drop = x - W / 2 - 0.1, x + W / 2 + 0.1, 0.55, 0.4
    aw, prof = _awning(ax0, ax1, fz + 0.02, y + GF, out, drop, 12)
    p += aw
    t = 0.55
    tz, ty = fz + 0.02 + out * math.sin(t * math.pi / 2), y + GF - drop * (1 - math.cos(t * math.pi / 2))
    slope = math.atan2(drop * math.sin(t * math.pi / 2), out * math.cos(t * math.pi / 2))
    nz, ny = math.sin(slope), math.cos(slope)  # 棚面朝外的法線
    p.append(text("hayama's room", x, tz + nz * 0.04, ty + ny * 0.04, 0.3, mat(INK), tilt=slope))

    # 右邊的直立招牌
    sgx, sgz = x + W / 2 + 0.38, fz - 0.35
    p += [box(x + W / 2 + 0.2, sgz, y + 3.38, 0.42, 0.05, 0.05, mat(TRIM), bevel=0.01),
          box(sgx, sgz - 0.01, y + 1.94, 0.46, 0.06, 1.42, mat(CREAM), bevel=0.03),
          box(sgx, sgz, y + 2.0, 0.38, 0.08, 1.3, mat(GREEN), bevel=0.03),
          text("hayama's room", sgx, sgz + 0.05, y + 2.65, 0.17, mat(CREAM), roll=-math.pi / 2)]
    for s in (-1, 1):
        p.append(cyl(sgx + s * 0.15, sgz, y + 3.36, 0.012, 0.04, mat(TRIM), verts=6))

    # 屋頂：右棟冷氣、天線；左棟花槽，藤蔓垂下來
    p += [box(xr + 0.3, z - 0.4, y + RT + 0.16, 0.62, 0.45, 0.32, mat("#E6ECE3")),
          cyl(xr + 0.3, z - 0.4 + 0.23, y + RT + 0.32, 0.11, 0.02, mat("#9AA89A"), verts=16, rot=(math.pi / 2, 0, 0)),
          cyl(xr - 0.55, z - 0.6, y + RT + 0.16, 0.02, 0.9, mat("#6E7B70"), verts=8),
          box(xl, fz - 0.28, y + LT + 0.16, 1.9, 0.36, 0.24, mat(WOOD), bevel=0.02)]
    for k in range(6):
        p += bush(xl - 0.8 + k * 0.32, fz - 0.25, y + LT + 0.45, 0.24, n=2)
    for k in range(9):
        sx_ = xl - 0.95 + k * 0.24 + random.uniform(-0.05, 0.05)
        p += strand(sx_, fz + 0.1, y + LT + 0.1, random.uniform(0.3, 0.75))
    # 左邊牆角：從地上爬到屋頂的長春藤
    for k in range(16):
        t = k / 15
        cy = y + 0.3 + t * (LT - 0.2)
        cx = x - W / 2 - 0.04 + 0.12 * math.sin(k * 1.3)
        p.append(blob(cx, fz - 0.05 - 0.25 * math.sin(k * 0.7), cy, random.uniform(0.18, 0.26), mat(random.choice(LEAF)),
                      sub=1, bump=0.3))
        if k % 3 == 0:
            p.append(blob(cx + 0.15, fz + 0.04, cy + 0.08, 0.13, mat(random.choice(LEAF)), sub=1, bump=0.3))

    # 遮陽棚上面：一排綠，兩端垂到棚外
    for k in range(10):
        px = ax0 + 0.25 + k * (ax1 - ax0 - 0.5) / 9
        p += bush(px, fz + 0.12, y + GF + 0.1, 0.2, n=2)
    for px in (ax0 + 0.1, ax0 + 0.3, ax0 + 0.5, ax1 - 0.5, ax1 - 0.3, ax1 - 0.1):
        p += strand(px, prof[-1][0] + 0.06, prof[-1][1] - 0.02, random.uniform(0.3, 0.6))

    # 左邊牆上掛的吊籃
    hx, hz, hy = x - W / 2 - 0.35, fz - 0.6, y + 2.6
    p += [box(x - W / 2 - 0.15, hz, hy + 0.7, 0.36, 0.04, 0.04, mat(TRIM), bevel=0.01),
          cyl(hx, hz, hy + 0.2, 0.008, 0.5, mat("#6E5A44"), verts=6),
          sphere(hx, hz, hy + 0.15, 0.2, mat("#B98552"), scale=(1, 1, 0.6), seg=16)]
    p += bush(hx, hz, hy + 0.25, 0.2, n=3)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        p += strand(hx + 0.16 * math.cos(a), hz + 0.16 * math.sin(a), hy + 0.1, random.uniform(0.35, 0.6))

    # 門口的石板
    for k in range(7):
        p.append(box(x - 1.95 + k * 0.65, fz + 0.5, y - 0.03, 0.6, 0.78, 0.07, mat(STONE if k % 2 else STONE2), bevel=0.02))
    # 黑板立牌
    bx, bz = x - W / 2 - 0.35, fz + 0.45
    p += [box(bx, bz, y + 0.05, 0.6, 0.07, 0.8, mat(WOOD), tilt=-0.18),
          box(bx, bz + 0.03, y + 0.1, 0.5, 0.05, 0.68, mat("#284A3B"), tilt=-0.18, bevel=0.01),
          box(bx, bz - 0.25, y + 0.05, 0.56, 0.05, 0.78, mat(WOOD), tilt=0.25)]
    for k, w in enumerate((0.34, 0.26, 0.3)):
        p.append(box(bx, bz + 0.12 - k * 0.025, y + 0.58 - k * 0.14, w, 0.02, 0.035, mat("#EFEBDD"), tilt=-0.18, bevel=0.0))
    # 櫥窗前的小板凳和一盆粉紅花
    stx, stz = x - 0.05, fz + 0.4
    p.append(box(stx, stz, y + 0.4, 0.5, 0.3, 0.05, mat(WOOD), bevel=0.015))
    for s1 in (-1, 1):
        for s2 in (-1, 1):
            p.append(box(stx + s1 * 0.2, stz + s2 * 0.1, y, 0.05, 0.05, 0.4, mat(WOOD_D), bevel=0.01))
    p += pot(stx, stz, y + 0.45, 0.12, 0.14)
    p += blooms(stx, stz, y + 0.65, 0.2, n=7)
    # 一圈盆栽（大葉子）
    for px, pzz, r, sz in [(x - 1.85, fz + 0.3, 0.17, 0.75), (x - 0.78, fz + 0.32, 0.14, 0.55),
                           (x + 0.72, fz + 0.32, 0.15, 0.6), (x + 1.95, fz + 0.35, 0.2, 0.85),
                           (x - 2.4, fz + 0.75, 0.13, 0.5), (x + 0.45, fz + 0.75, 0.11, 0.4),
                           (x - 0.55, fz + 0.75, 0.12, 0.45)]:
        h = r * 1.6
        p += pot(px, pzz, y, r, h)
        p += leafy(px, pzz, y + h, sz, n=8)
    # 右邊：木桶、木箱
    brx, brz = x + W / 2 + 0.45, fz + 0.05
    p += [cyl(brx, brz, y, 0.3, 0.32, mat(WOOD), r2=0.34, verts=24),
          cyl(brx, brz, y + 0.32, 0.34, 0.32, mat(WOOD), r2=0.3, verts=24)]
    for hy in (0.12, 0.52):
        p.append(cyl(brx, brz, y + hy, 0.335, 0.05, mat("#5B4A3A", rough=0.5), verts=24))
    p += pot(brx, brz, y + 0.64, 0.12, 0.16)
    p += leafy(brx, brz, y + 0.8, 0.4, n=7)
    p += [box(brx + 0.05, fz - 0.6, y, 0.5, 0.4, 0.34, mat("#C9A16E"), bevel=0.02),
          box(brx + 0.05, fz - 0.6, y + 0.34, 0.46, 0.38, 0.3, mat("#BE9562"), bevel=0.02)]
    # 右邊牆腳的花圃
    p.append(box(x + W / 2 + 0.3, z - 0.55, y - 0.02, 0.45, 1.3, 0.1, mat(SOIL), bevel=0.02))
    for k in range(3):
        p += blooms(x + W / 2 + 0.3, z - 1.05 + k * 0.5, y + 0.15, 0.24, n=5)

    # 腳踏車（車身朝前後，靠在左邊）
    p += _bike(x - W / 2 - 0.7, z + 0.35, y)
    # 信箱
    mx, mz = x + W / 2 + 0.85, fz - 0.4
    p += [box(mx, mz, y, 0.08, 0.08, 0.85, mat(WOOD_D), bevel=0.01),
          box(mx, mz, y + 0.85, 0.3, 0.42, 0.26, mat("#7B4DFF"), bevel=0.06)]

    return join(p, "bld_blog"), (x, z, y + LT + 1.4)


def _bike(x, z, y):
    frame, tire = mat("#7B4DFF", rough=0.45), mat("#1B2733", rough=0.7)
    p = []
    for dz in (-0.42, 0.42):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.3, minor_radius=0.04, major_segments=28, minor_segments=8,
                                         location=B(x, z + dz, y + 0.34), rotation=(0, math.pi / 2, 0))
        p.append(_finish(bpy.context.object, tire, angle=180))
        p.append(cyl(x, z + dz, y + 0.34, 0.035, 0.08, mat("#C7CDD3", rough=0.3), verts=12, rot=(0, math.pi / 2, 0)))
    p += [tube([(x, z - 0.42, y + 0.34, 0.025), (x, z - 0.05, y + 0.36, 0.025), (x, z + 0.25, y + 0.66, 0.025),
                (x, z + 0.42, y + 0.34, 0.022)], frame),
          tube([(x, z - 0.05, y + 0.36, 0.025), (x, z - 0.12, y + 0.72, 0.025)], frame),
          tube([(x, z - 0.12, y + 0.72, 0.024), (x, z + 0.25, y + 0.68, 0.024)], frame),
          tube([(x, z + 0.25, y + 0.66, 0.022), (x, z + 0.3, y + 0.86, 0.022)], frame),
          tube([(x - 0.22, z + 0.3, y + 0.88, 0.02), (x, z + 0.32, y + 0.86, 0.02), (x + 0.22, z + 0.3, y + 0.88, 0.02)],
               mat("#2B2F36", rough=0.5)),
          sphere(x, z - 0.14, y + 0.76, 0.08, mat("#3B2F2A"), scale=(0.7, 1.4, 0.4), seg=12),
          box(x, z + 0.45, y + 0.68, 0.28, 0.2, 0.14, mat("#B98552"), bevel=0.02)]  # 前面的籃子
    return p


# ---------------------------------------------------------------- 大樹

def build_big_tree(x, z, y):
    """房子後面的大樹：彎曲的樹幹分成幾根大枝，枝頭各一團茂密的樹冠。原點在樹根，網站讓它跟著風輕晃"""
    bark = mat("#7A5236")
    p = [tube([(x, z, y - 0.2, 0.45), (x + 0.15, z - 0.1, y + 1.4, 0.34), (x + 0.55, z + 0.15, y + 2.8, 0.28),
               (x + 0.9, z + 0.3, y + 3.6, 0.22)], bark, res=10)]
    for a in (0.3, 1.9, 3.4, 4.9):  # 樹根
        p.append(tube([(x, z, y + 0.5, 0.2), (x + 0.55 * math.cos(a), z + 0.55 * math.sin(a), y + 0.02, 0.07)], bark))
    crowns = [(-1.7, -0.6, 4.9, 1.25), (0.2, -1.3, 5.7, 1.35), (1.9, 0.5, 5.6, 1.3), (3.0, 1.6, 4.7, 1.0),
              (0.6, 0.9, 6.3, 1.2), (-0.7, 0.6, 5.4, 1.0)]
    for cx, cz, cy, r in crowns:
        mid = (x + 0.6 + cx * 0.45, z + 0.15 + cz * 0.45, y + 3.6 + (cy - 3.6) * 0.45, 0.13)
        p.append(tube([(x + 0.7, z + 0.2, y + 3.0, 0.2), mid, (x + cx * 0.9, z + cz * 0.9, y + cy - r * 0.4, 0.06)], bark))
    for cx, cz, cy, r in crowns:
        for k in range(6):
            a, e = random.uniform(0, 2 * math.pi), random.uniform(-0.3, 0.9)
            d = r * random.uniform(0.3, 0.85)
            dark = e < 0.1
            p.append(blob(x + cx + d * math.cos(a) * math.cos(e), z + cz + d * math.sin(a) * math.cos(e),
                          y + cy + d * math.sin(e) * 0.7, r * random.uniform(0.5, 0.72),
                          mat(TREE_LEAF[3] if dark else random.choice(TREE_LEAF[:3])), bump=0.2, sub=3))
    tree = join(p, "bigtree")
    bpy.context.scene.cursor.location = B(x, z, y)
    _only(tree)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return tree
