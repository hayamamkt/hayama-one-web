"""葉山的遊戲島：用 Blender 程式化建模，匯出成網站用的 glTF。

    blender -b --factory-startup --python tools/blender/build_island.py

產出：
- public/models/island.glb   整座島（地形、建築、植物、小物件、島民）
- public/models/island.json  小地圖與 3D 場景要用的資料（海岸線、小路、建築與路燈位置）

座標：Blender 的 X 向右、-Y 向「後方」、Z 向上；匯出 glTF 後在 Three.js 變成 X 向右、Z 向前、Y 向上。
本檔內的 2D 位置一律寫成 (x, z)，z 向前（鏡頭那一側），建立物件時再換成 Blender 的 (x, -z, y)。

物件命名規則（Three.js 端靠名字辨識）：
- bld_<id>       可以點的建築（id 與網站的 BuildingId 相同）
- bld_<id>_*     同一棟建築的其他部分（例如會轉的骰子）
- anchor_<id>    標籤要掛的位置（空物件）
- mob_*          會動的小東西（史萊姆等島民另外放在 public/models/mobs/，見 build_mobs.py）
- 材質 window / lamp_glow / neon_* 夜晚會發光
"""
import bpy, bmesh, json, math, random, pathlib
from mathutils import Vector

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "public" / "models"
random.seed(20261209)

# ---------------------------------------------------------------- 基本工具

bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene
_mats = {}


def hex_rgba(h):
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, 1.0)


def mat(color, name=None, emission=0.0):
    """同色共用一個材質；有名字的材質（window 等）給 Three.js 辨識"""
    key = name or color
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(name or f"c_{color.lstrip('#')}")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Roughness"].default_value = 1.0
    if emission:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(color)
        bsdf.inputs["Emission Strength"].default_value = emission
    _mats[key] = m
    return m


def B(x, z, y=0.0):
    """網站座標 (x, z, 高度 y) → Blender 座標"""
    return (x, -z, y)


def finish(obj, material):
    if material is not None:
        obj.data.materials.append(material)
    return obj


def cube(x, z, y, sx, sz, sy, material, rot=0.0):
    """底部在高度 y 的方塊，sx/sz/sy 是完整尺寸"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(x, z, y + sy / 2), rotation=(0, 0, rot))
    o = bpy.context.object
    o.scale = (sx, sz, sy)
    return finish(o, material)


def cyl(x, z, y, r, h, material, verts=8, r2=None, rot=(0, 0, 0)):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=B(x, z, y + h / 2), rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=B(x, z, y + h / 2), rotation=rot)
    return finish(bpy.context.object, material)


def cone(x, z, y, r, h, material, verts=6):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=0, depth=h, location=B(x, z, y + h / 2))
    return finish(bpy.context.object, material)


def ico(x, z, y, r, material, sub=1, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=B(x, z, y))
    o = bpy.context.object
    o.scale = scale
    return finish(o, material)


def text3d(body, x, z, y, size, material, depth=0.06, rot_y=0.0):
    bpy.ops.object.text_add(location=B(x, z, y), rotation=(math.pi / 2, 0, rot_y))
    t = bpy.context.object
    t.data.body = body
    t.data.size = size
    t.data.extrude = depth
    t.data.align_x = "CENTER"
    t.data.align_y = "CENTER"
    bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object, material)


def join(objs, name):
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    o.data.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return o


def empty(name, x, z, y):
    o = bpy.data.objects.new(name, None)
    o.location = B(x, z, y)
    SCENE.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- 島的形狀與高度

def outline_radius(a):
    return 1 + 0.07 * math.sin(3 * a + 0.4) + 0.05 * math.sin(5 * a + 1.3) + 0.03 * math.sin(9 * a + 2.0)


ISLAND_RX, ISLAND_RZ, ISLAND_CZ = 16.5, 15.0, -1.2  # 後半部留多一點地，高台才不會貼著海岸


def outline_point(a):
    r = outline_radius(a)
    return ISLAND_RX * r * math.cos(a), ISLAND_CZ + ISLAND_RZ * r * math.sin(a)


OUTLINE = [outline_point(2 * math.pi * k / 72) for k in range(72)]
TERRACE = [(0.0 + 10.6 * (1 + 0.05 * math.sin(4 * a)) * math.cos(a), -8.7 + 4.4 * (1 + 0.06 * math.sin(3 * a + 1)) * math.sin(a))
           for a in (2 * math.pi * k / 48 for k in range(48))]

LEVEL_BEACH = 0.35
LEVEL_GRASS = 1.1
LEVEL_TERRACE = 3.0
PLAZA = (0.0, 2.0)
PLAZA_R = 3.6

# 小路（折線），之後也拿來放路燈
PATHS = [
    [PLAZA, (-4.5, 2.6), (-8.2, 3.2)],          # 葉山的部屋
    [PLAZA, (3.8, 3.6), (6.6, 7.2)],            # 機庫門口
    [(3.8, 3.6), (6.8, 8.0), (9.6, 9.6)],       # 碼頭
    [PLAZA, (-1.6, 6.5), (-1.0, 11.5)],         # 往前面的沙灘
    [PLAZA, (0.0, -2.9)],                       # 階梯下
    [(0.0, -4.8), (-2.4, -5.8), (-4.6, -6.3)],  # 電玩館
    [(0.0, -4.8), (2.4, -5.9), (4.6, -6.5)],    # 希戟羅之塔
    [PLAZA, (4.6, 0.2), (7.6, -0.6)],           # 施工中
    [(-4.5, 2.6), (-5.8, 0.4)],                 # 稻草人的田
]


def seg_dist(p, a, b):
    ax, az = a
    bx, bz = b
    px, pz = p
    dx, dz = bx - ax, bz - az
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz or 1)))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def signed_dist(p, poly):
    """多邊形內為正、外為負"""
    d = min(seg_dist(p, poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly)))
    inside = False
    x, z = p
    for i in range(len(poly)):
        x1, z1 = poly[i]
        x2, z2 = poly[(i + 1) % len(poly)]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            inside = not inside
    return d if inside else -d


def path_dist(p):
    return min(seg_dist(p, a, b) for path in PATHS for a, b in zip(path, path[1:]))


def height(x, z, noise=0.0):
    s = signed_dist((x, z), OUTLINE)
    if s < 0:
        return max(-2.4, LEVEL_BEACH + 0.55 * s)
    if s < 2.2:
        return LEVEL_BEACH + 0.12 * s
    h = LEVEL_GRASS + noise
    t = signed_dist((x, z), TERRACE)
    if t > 0:
        h = LEVEL_GRASS + (LEVEL_TERRACE - LEVEL_GRASS) * min(1.0, t / 0.45)
    return h


def ground(x, z):
    """建築、樹要放的地面高度（不含雜訊）"""
    return height(x, z)


# ---------------------------------------------------------------- 地形

def build_terrain():
    step, half = 0.5, 20.0
    n = int(2 * half / step) + 1
    mesh = bpy.data.meshes.new("terrain")
    bm = bmesh.new()
    grid = []
    for r in range(n):
        row = []
        for c in range(n):
            x = -half + c * step
            z = -half + r * step
            edge = r in (0, n - 1) or c in (0, n - 1)
            if not edge:
                x += random.uniform(-0.14, 0.14)
                z += random.uniform(-0.14, 0.14)
            y = height(x, z, random.uniform(-0.05, 0.05))
            row.append(bm.verts.new(B(x, z, y)))
        grid.append(row)
    for r in range(n - 1):
        for c in range(n - 1):
            a, b, cc, d = grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]
            if max(v.co.z for v in (a, b, cc, d)) < -2.3:
                continue
            if (r + c) % 2:
                bm.faces.new((a, b, cc)); bm.faces.new((a, cc, d))
            else:
                bm.faces.new((a, b, d)); bm.faces.new((b, cc, d))
    # 網站只畫正面：每個面都要朝上
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    # 依位置與坡度上色（每個面一個顏色，低多邊形的關鍵）
    color = bm.loops.layers.float_color.new("Col")
    palette = {
        "deep": "#C9B07C", "sand": "#EEDCAB", "sand2": "#E7D29C",
        "cliff": "#C98652", "cliff2": "#B5733F",
        "grass": ["#8CC56F", "#86BE69", "#93CB76", "#8AC36C"],
        "terrace": ["#86BF6B", "#7FB864", "#8CC470"],
        "path": "#E8CD98", "plaza": "#D9A074", "plaza2": "#CC9068",
    }
    for f in bm.faces:
        ys = [v.co.z for v in f.verts]
        cx = sum(v.co.x for v in f.verts) / 3
        cz = -sum(v.co.y for v in f.verts) / 3
        avg, slope = sum(ys) / 3, max(ys) - min(ys)
        if avg < 0.05:
            key = palette["deep"]
        elif slope > 0.45 and avg > 0.6:
            key = random.choice([palette["cliff"], palette["cliff2"]])
        elif avg < LEVEL_GRASS - 0.25:
            key = random.choice([palette["sand"], palette["sand2"]])
        else:
            pd = math.hypot(cx - PLAZA[0], cz - PLAZA[1])
            if pd < PLAZA_R:
                key = palette["plaza"] if int(pd / 0.9) % 2 == 0 else palette["plaza2"]
            elif path_dist((cx, cz)) < 0.75:
                key = palette["path"]
            elif avg > LEVEL_TERRACE - 0.1:
                key = random.choice(palette["terrace"])
            else:
                key = random.choice(palette["grass"])
        rgba = hex_rgba(key)
        for loop in f.loops:
            loop[color] = rgba
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("terrain", mesh)
    SCENE.collection.objects.link(obj)
    m = bpy.data.materials.new("terrain")
    m.use_nodes = True
    nodes = m.node_tree.nodes
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    m.node_tree.links.new(attr.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    obj.data.materials.append(m)
    return obj


# ---------------------------------------------------------------- 植物與小物件

LEAF = ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]
BLOSSOM = ["#E9B7C8", "#D9A6E6", "#F2C9B8"]  # 粉色、淡紫：呼應希戟羅紫
TRUNK = "#8A5A3B"
PINE = ["#3F8F5A", "#4C9E63"]


def round_tree(x, z, s=1.0, colors=LEAF):
    y = ground(x, z)
    parts = [cyl(x, z, y, 0.16 * s, 1.3 * s, mat(TRUNK), verts=5, r2=0.1 * s)]
    c = random.choice(colors)
    for k in range(random.randint(3, 5)):
        a = random.uniform(0, 2 * math.pi)
        rr = random.uniform(0.15, 0.55) * s
        parts.append(ico(x + rr * math.cos(a), z + rr * math.sin(a), y + (1.45 + random.uniform(0, 0.6)) * s,
                         random.uniform(0.55, 0.8) * s, mat(random.choice([c, c, random.choice(colors)]))))
    return parts


def pine_tree(x, z, s=1.0):
    y = ground(x, z)
    parts = [cyl(x, z, y, 0.12 * s, 0.6 * s, mat(TRUNK), verts=5)]
    for k, (r, h) in enumerate([(0.95, 1.2), (0.75, 1.0), (0.5, 0.9)]):
        parts.append(cone(x, z, y + (0.45 + k * 0.62) * s, r * s, h * s, mat(PINE[k % 2]), verts=7))
    return parts


def build_nature(blocked):
    def free(x, z, r):
        if signed_dist((x, z), OUTLINE) < 2.8 or path_dist((x, z)) < 1.2 + r:
            return False
        if math.hypot(x - PLAZA[0], z - PLAZA[1]) < PLAZA_R + 1:
            return False
        t = signed_dist((x, z), TERRACE)
        if -1.0 < t < 0.9:  # 崖邊不種
            return False
        return all(math.hypot(x - bx, z - bz) > br + r for bx, bz, br in blocked)

    trees, spots = [], []
    tries = 0
    while len(spots) < 78 and tries < 6000:
        tries += 1
        x, z = random.uniform(-16, 16), random.uniform(-17, 14)
        if free(x, z, 1.0) and all(math.hypot(x - a, z - b) > 1.7 for a, b in spots):
            spots.append((x, z))
            back = z < -7
            roll = random.random()
            s = random.uniform(0.85, 1.25)
            if back and roll < 0.6 or roll < 0.22:
                trees += pine_tree(x, z, s)
            elif roll < 0.36:
                trees += round_tree(x, z, s, BLOSSOM)
            else:
                trees += round_tree(x, z, s)
    blocked += [(x, z, 1.0) for x, z in spots]

    props = []
    # 灌木
    for _ in range(40):
        x, z = random.uniform(-15, 15), random.uniform(-16, 13)
        if free(x, z, 0.4):
            props.append(ico(x, z, ground(x, z) + 0.2, random.uniform(0.35, 0.55), mat(random.choice(["#5FA866", "#6DB46E"])),
                             sub=1, scale=(1, 1, 0.7)))
    # 花
    for _ in range(170):
        x, z = random.uniform(-15, 15), random.uniform(-16, 13)
        if free(x, z, 0.05):
            y = ground(x, z)
            props.append(cyl(x, z, y, 0.025, 0.28, mat("#5E9E55"), verts=4))
            props.append(ico(x, z, y + 0.3, 0.09, mat(random.choice(["#F7A1B5", "#FFE27A", "#FFFFFF", "#C9A8FF"])), sub=0))
    # 沙灘上的石頭
    for k in range(26):
        a = random.uniform(0, 2 * math.pi)
        r = random.uniform(-1.6, 0.8)
        px, pz = OUTLINE[int(a / (2 * math.pi) * len(OUTLINE)) % len(OUTLINE)]
        ox, oz = px, pz - ISLAND_CZ  # 從島中心往外
        L = math.hypot(ox, oz)
        x, z = px + ox / L * r, pz + oz / L * r
        props.append(ico(x, z, ground(x, z) + 0.1, random.uniform(0.25, 0.6), mat(random.choice(["#B9B4AA", "#A39E95"])),
                         sub=0, scale=(1.2, 1, 0.7)))
    return join(trees, "trees"), join(props, "props")


# ---------------------------------------------------------------- 建築

def build_arcade(x, z):
    """霓虹電玩館：奶油色外牆、粉紅屋簷，四面都有一圈打磚塊磚帶；只有招牌是深色，霓虹才亮"""
    y = ground(x, z)
    w, d, h = 4.2, 3.2, 3.0
    wall, trim, pink = mat("#FFF1DC"), mat("#3B3360"), mat("#FF5FA2", "neon_pink", 3.0)
    p = [cube(x, z, y, w + 0.2, d + 0.2, 0.3, trim),                  # 牆腳
         cube(x, z, y + 0.3, w, d, h - 0.3, wall),
         cube(x, z, y + h, w + 0.4, d + 0.4, 0.28, pink),              # 粉紅屋簷
         cube(x, z, y + h + 0.28, w + 0.1, d + 0.1, 0.12, mat("#F6DCE8")),  # 淡粉紅屋頂
         cube(x - 0.7, z + d / 2 + 0.02, y + 0.3, 1.4, 0.06, 1.8, mat("#BFE3F2", "window")),
         cube(x + 0.9, z + d / 2 + 0.02, y + 0.3, 1.0, 0.06, 1.6, mat("#3B3360"))]
    # 磚帶：兩排彩色磚繞四面一圈（固定的配色順序，不吃亂數）
    bricks = ["#FF5FA2", "#FF8A3D", "#60C8FF", "#FFE45E", "#7B4DFF"]
    bw, bh = 0.5, 0.26
    for row, by in enumerate((y + 2.05, y + 2.37)):
        for side in ("front", "back", "left", "right"):
            span = w if side in ("front", "back") else d
            n = int(span / (bw + 0.06))
            for k in range(n):
                t = -span / 2 + (k + 0.5) * span / n + (0.14 if row % 2 else 0)
                if abs(t) > span / 2 - bw / 2:
                    continue
                c = (k + row * 2 + len(side)) % len(bricks)
                m = mat(bricks[c], f"neon_brick{c}", 1.2)
                if side == "front" and abs(t) < 1.6:
                    continue  # 正面留給招牌和門
                if side in ("front", "back"):
                    zz = z + (d / 2 + 0.03) * (1 if side == "front" else -1)
                    p.append(cube(x + t, zz, by, bw, 0.06, bh, m))
                else:
                    xx = x + (w / 2 + 0.03) * (1 if side == "right" else -1)
                    p.append(cube(xx, z + t, by, 0.06, bw, bh, m))
    # 招牌：深色底板＋FEVER 霓虹字（從屋簷往上立）
    p += [cube(x, z + 0.9, y + h + 0.4, 3.4, 0.25, 1.1, mat("#1E1838")),
          cube(x, z + 0.9, y + h + 0.4, 3.6, 0.2, 0.08, pink),
          text3d("FEVER", x, z + 1.06, y + h + 0.95, 0.75, pink, depth=0.05)]
    # 屋頂上的板子和球
    p.append(cube(x - 0.3, z - 0.7, y + h + 0.4, 1.6, 0.3, 0.22, mat("#F7F4EE")))
    p.append(ico(x + 0.9, z - 0.4, y + h + 0.85, 0.22, mat("#FFF3C4", "neon_ball", 2.0), sub=1))
    return join(p, "bld_breakout"), (x, z, y + 5.3)


def build_tower(x, z):
    """希戟羅之塔：八角石塔、紫色符號窗，塔頂漂浮一顆 D20（另外一個物件，網站會讓它轉）"""
    y = ground(x, z)
    stone, stone2, purple = mat("#7A6C9A"), mat("#5B4E78"), mat("#7B4DFF", "window_sigil", 1.5)
    p = [cyl(x, z, y, 1.75, 0.6, stone2, verts=8),
         cyl(x, z, y + 0.6, 1.45, 6.2, stone, verts=8, r2=1.15),
         cyl(x, z, y + 2.6, 1.42, 0.22, stone2, verts=8),
         cyl(x, z, y + 4.6, 1.3, 0.22, stone2, verts=8),
         cyl(x, z, y + 6.8, 1.55, 0.4, stone2, verts=8),
         cyl(x, z, y + 7.2, 1.25, 0.25, stone2, verts=8)]
    # 城垛
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        p.append(cube(x + 1.35 * math.cos(a), z + 1.35 * math.sin(a), y + 7.2, 0.4, 0.4, 0.45, stone))
    # 符號窗（面向前方與右方）
    for k, yy in enumerate([1.4, 3.4, 5.4]):
        p.append(cube(x + 0.0, z + 1.3, y + yy, 0.42, 0.12, 0.8, purple))
        p.append(cube(x + 1.3, z + 0.0, y + yy + 0.5, 0.12, 0.42, 0.8, purple))
    p.append(cube(x, z + 1.5, y + 0.6, 0.9, 0.1, 1.5, mat("#2A1F3D")))
    tower = join(p, "bld_sigiroll")
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=0, radius=0.95, location=B(x, z, y + 9.0))
    dice = finish(bpy.context.object, mat("#9A7BFF", "dice", 0.4))
    dice.name = "bld_sigiroll_dice"
    return tower, (x, z, y + 10.4)


def build_hangar(x, z):
    """任命：半圓頂機庫、發射台上的像素風火箭、旁邊的地牢入口"""
    y = ground(x, z)
    p = []
    # 半圓頂：沿著 z 方向的半個圓柱，兩端用扇形封起來
    seg, r, half = 8, 2.0, 2.2
    arc = [(r * math.cos(math.pi * k / seg), r * math.sin(math.pi * k / seg)) for k in range(seg + 1)]
    verts = [B(x + ax, z + dz, y + ay) for dz in (-half, half) for ax, ay in arc]
    n = seg + 1
    faces = [(k, k + 1, n + k + 1, n + k) for k in range(seg)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    mesh = bpy.data.meshes.new("hangar")
    mesh.from_pydata(verts, [], faces)
    shell = bpy.data.objects.new("hangar", mesh)
    SCENE.collection.objects.link(shell)
    p.append(finish(shell, mat("#AEB5BD")))
    p.append(cube(x, z + 2.21, y, 2.2, 0.06, 1.3, mat("#1B2733")))
    for k in range(3):
        p.append(cube(x - 0.6 + k * 0.6, z + 2.23, y + 1.45, 0.4, 0.04, 0.18, mat("#BFE3F2", "window")))
    p.append(cube(x, z, y, 4.6, 4.6, 0.1, mat("#8F98A2")))
    # 火箭
    _, (ox, oz, _, _), (gx, gz, _, _) = FOOTPRINTS["ninmei"]  # 機庫、火箭、地牢入口
    rx, rz = x + ox, z + oz
    p += [cyl(rx, rz, y, 1.1, 0.25, mat("#6B7480"), verts=8),
          cyl(rx, rz, y + 0.25, 0.42, 2.6, mat("#E9EEF3"), verts=8),
          cone(rx, rz, y + 2.85, 0.42, 0.9, mat("#FF8A3D"), verts=8),
          cyl(rx, rz + 0.43, y + 1.6, 0.16, 0.05, mat("#5DA9FF", "window"), verts=8, rot=(math.pi / 2, 0, 0))]
    for k in range(4):
        a = k * math.pi / 2
        p.append(cube(rx + 0.45 * math.cos(a), rz + 0.45 * math.sin(a), y + 0.25, 0.1, 0.5, 0.8, mat("#5DA9FF"), rot=-a))
    # 地牢入口：石框＋黑洞
    dx, dz = x + gx, z + gz
    dy = ground(dx, dz)
    p += [cube(dx, dz, dy, 1.6, 1.3, 0.2, mat("#7D756C")), cube(dx, dz, dy + 0.05, 1.1, 0.8, 0.17, mat("#120E0C"))]
    return join(p, "bld_ninmei"), (x + 0.6, z, y + 3.4)


def build_house(x, z):
    """葉山的部屋：小木屋、紅瓦屋頂、煙囪、門口的腳踏車與信箱"""
    y = ground(x, z)
    p = [cube(x, z, y, 3.0, 2.6, 1.9, mat("#F2EBDD")),
         cube(x, z, y, 3.2, 2.8, 0.25, mat("#B9A88E"))]
    # 屋頂：三角柱
    mesh = bpy.data.meshes.new("roof")
    w, d, h = 1.75, 1.6, 1.5
    pts = [(-w, -d, 0), (w, -d, 0), (0, -d, h), (-w, d, 0), (w, d, 0), (0, d, h)]
    mesh.from_pydata(pts, [], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)])
    roof = bpy.data.objects.new("roof", mesh)
    SCENE.collection.objects.link(roof)
    roof.location = B(x, z, y + 1.9)
    roof.rotation_euler = (0, 0, math.pi / 2)
    p.append(finish(roof, mat("#D9734E")))
    p += [cube(x + 0.8, z - 0.5, y + 2.4, 0.4, 0.4, 1.0, mat("#9C5A3C")),
          cube(x - 0.6, z + 1.31, y, 0.7, 0.06, 1.3, mat("#8A5A3B")),
          cube(x + 0.7, z + 1.32, y + 0.7, 0.7, 0.06, 0.6, mat("#BFE3F2", "window")),
          cube(x + 1.51, z, y + 0.7, 0.06, 0.8, 0.6, mat("#BFE3F2", "window"))]
    # 腳踏車
    bx, bz = x - 2.0, z + 0.2
    by = ground(bx, bz)
    for off in (-0.35, 0.35):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.04, major_segments=12, minor_segments=4,
                                         location=B(bx + off, bz, by + 0.3), rotation=(math.pi / 2, 0, 0))
        p.append(finish(bpy.context.object, mat("#1B2733")))
    p += [cube(bx, bz, by + 0.48, 0.75, 0.06, 0.06, mat("#7B4DFF")),
          cube(bx - 0.1, bz, by + 0.3, 0.06, 0.06, 0.4, mat("#7B4DFF"))]
    # 信箱
    p += [cube(x - 1.9, z + 1.7, ground(x - 1.9, z + 1.7), 0.08, 0.08, 0.8, mat("#8A5A3B")),
          cube(x - 1.9, z + 1.7, ground(x - 1.9, z + 1.7) + 0.8, 0.3, 0.45, 0.28, mat("#7B4DFF"))]
    return join(p, "bld_blog"), (x, z, y + 4.2)


def build_lot(x, z):
    """施工中：圍籬、木頭鷹架、問號看板（還沒公開的下一個）"""
    y = ground(x, z)
    dirt, orange, wood = mat("#CDB892"), mat("#F2A33B"), mat("#B98E5E")
    p = [cube(x, z, y, 4.2, 3.6, 0.06, dirt)]
    for k in range(8):
        t = k / 7
        for (fx, fz) in [(x - 2.1 + 4.2 * t, z + 1.8), (x - 2.1 + 4.2 * t, z - 1.8)]:
            p.append(cube(fx, fz, y, 0.1, 0.1, 0.7, orange))
    for fz in (z + 1.8, z - 1.8):
        p.append(cube(x, fz, y + 0.5, 4.2, 0.06, 0.08, orange))
    for fx in (x - 2.1, x + 2.1):
        p.append(cube(fx, z, y + 0.5, 0.06, 3.6, 0.08, orange))
    # 鷹架
    for (sx, sz) in [(-1.0, -0.8), (1.0, -0.8), (-1.0, 0.6), (1.0, 0.6)]:
        p.append(cube(x + sx, z + sz, y, 0.12, 0.12, 2.6, wood))
    for hy in (1.3, 2.5):
        p.append(cube(x, z - 0.8, y + hy, 2.1, 0.1, 0.1, wood))
        p.append(cube(x, z + 0.6, y + hy, 2.1, 0.1, 0.1, wood))
    # 問號看板
    p += [cube(x + 1.6, z + 1.2, y, 0.1, 0.1, 1.6, mat("#7F5530")),
          cube(x + 1.6, z + 1.22, y + 1.5, 1.0, 0.08, 0.7, mat("#FFD23F", "sign_yellow")),
          text3d("?", x + 1.6, z + 1.29, y + 1.85, 0.6, mat("#1B2733"), depth=0.03)]
    return join(p, "bld_lot"), (x, z, y + 3.4)


def build_board(x, z):
    """公告欄：小屋頂、木板、貼著的紙"""
    y = ground(x, z)
    wood = mat("#A0703F")
    p = [cube(x - 0.9, z, y, 0.14, 0.14, 2.0, mat("#7F5530")),
         cube(x + 0.9, z, y, 0.14, 0.14, 2.0, mat("#7F5530")),
         cube(x, z, y + 0.8, 2.0, 0.12, 1.1, wood),
         cube(x, z, y + 2.0, 2.3, 0.6, 0.12, mat("#D9734E")),
         cube(x - 0.45, z + 0.07, y + 1.15, 0.55, 0.03, 0.6, mat("#F7F4EE")),
         cube(x + 0.25, z + 0.07, y + 1.0, 0.45, 0.03, 0.55, mat("#FFE27A")),
         cube(x + 0.65, z + 0.07, y + 1.35, 0.35, 0.03, 0.4, mat("#C9A8FF"))]
    return join(p, "bld_news"), (x, z, y + 2.9)


def build_plaza():
    """廣場中央的骰子雕像、長椅；階梯；碼頭和小船；稻草人的田"""
    y = ground(*PLAZA)
    p = [cyl(PLAZA[0], PLAZA[1], y, 1.3, 0.35, mat("#E7DCCB"), verts=8),
         cyl(PLAZA[0], PLAZA[1], y + 0.35, 0.9, 0.5, mat("#D8CDBA"), verts=8)]
    die = cube(PLAZA[0], PLAZA[1], y + 0.85, 1.1, 1.1, 1.1, mat("#F7F4EE"), rot=math.pi / 4)
    p.append(die)
    p.append(cube(PLAZA[0] + 0.39, PLAZA[1] + 0.39, y + 1.2, 0.18, 0.18, 0.06, mat("#7B4DFF"), rot=math.pi / 4))
    for a in (0.3, 2.4, 4.4):
        bx, bz = PLAZA[0] + 2.7 * math.cos(a), PLAZA[1] + 2.7 * math.sin(a)
        p += [cube(bx, bz, y, 1.2, 0.4, 0.4, mat("#A0703F"), rot=-a + math.pi / 2)]
    # 階梯（往上層）
    steps = 7
    z0, z1 = -3.1, -4.75
    for k in range(steps):
        t = k / steps
        p.append(cube(0, z0 + (z1 - z0) * t, LEVEL_GRASS - 0.1, 1.8, abs(z1 - z0) / steps + 0.02,
                      (LEVEL_TERRACE - LEVEL_GRASS) * (k + 1) / steps + 0.1, mat("#DCD5C6")))
    # 碼頭
    a = 0.62
    px, pz = outline_point(a)
    L = math.hypot(px, pz - ISLAND_CZ)
    ux, uz = px / L, (pz - ISLAND_CZ) / L
    rot = -math.atan2(uz, ux)
    for k in range(10):
        cx, cz = px - ux * 1.2 + ux * k * 0.6, pz - uz * 1.2 + uz * k * 0.6
        p.append(cube(cx, cz, 0.25, 0.5, 1.6, 0.12, mat(random.choice(["#C49A6C", "#B98E5E"])), rot=rot))
    for k in (2, 5, 9):
        for side in (-0.75, 0.75):
            cx = px - ux * 1.2 + ux * k * 0.6 - uz * side
            cz = pz - uz * 1.2 + uz * k * 0.6 + ux * side
            p.append(cyl(cx, cz, -1.0, 0.1, 1.5, mat("#8A5A3B"), verts=6))
    dock = join(p, "plaza")
    # 小船（另外一個物件，網站讓它上下晃）
    bxx, bzz = px + ux * 5.0 + uz * 1.6, pz + uz * 5.0 - ux * 1.6
    hull = cube(bxx, bzz, -0.15, 1.0, 2.2, 0.45, mat("#F7F4EE"), rot=rot)
    rim = cube(bxx, bzz, 0.3, 1.1, 2.3, 0.08, mat("#7B4DFF"), rot=rot)
    boat = join([hull, rim], "mob_boat")
    return dock, boat, (px, pz)


def build_field(x, z):
    """稻草人的田（希戟羅第一關的老朋友）。回傳稻草人要站的位置"""
    y = ground(x, z)
    p = [cube(x, z, y, 3.4, 2.4, 0.12, mat("#9A6A45"))]
    for r in range(3):
        for c in range(5):
            p.append(cone(x - 1.3 + c * 0.65, z - 0.75 + r * 0.75, y + 0.1, 0.18, 0.5, mat("#6DB46E"), verts=5))
    # 稻草人本人是美術做的模型（public/models/mobs/scarecrow.glb），網站會放在田的後面
    return join(p, "field"), (x + 0.2, z - 1.6, y)


FIELD = (-6.4, -1.2)  # 稻草人的田
SUNFLOWER_PATCH = (-8.2, 7.0, 2.6, 1.4)  # 葉山的部屋右前方：中心 x, z、寬、深（花朝前，從鏡頭看得到；再往左就到沙灘了）


def build_sunflowers(cx, cz, w, d):
    """一片向日葵。每一株是一個物件（原點在莖的底部），花盤是它的子物件，網站讓莖擺、花盤點頭"""
    stem_m, leaf_m = mat("#4F9447"), mat("#63AA55")
    petal_m, seed_m = mat("#FFC93C", "sunflower_petal"), mat("#6B3F1F")
    y0 = ground(cx, cz)
    flowers = []
    cols, rows = max(1, round(w / 0.62)), max(1, round(d / 0.48))  # 花盤直徑約 0.6，不要擠在一起
    for r in range(rows):
        for c in range(cols):
            x = cx - w / 2 + (c + 0.5) * w / cols + random.uniform(-0.18, 0.18)
            z = cz - d / 2 + (r + 0.5) * d / rows + random.uniform(-0.15, 0.15)
            h = random.uniform(1.4, 2.0) - r * 0.12  # 後排高、前排矮，從前面看才不會擋住
            i = len(flowers)
            stem = cyl(x, z, y0, 0.05, h, stem_m, verts=5)
            leaves = [ico(x + sx * 0.22, z, y0 + h * (0.35 + k * 0.2), 0.2, leaf_m, sub=0, scale=(1.4, 0.35, 0.6))
                      for k, sx in enumerate((-1, 1))]
            stem = join([stem] + leaves, f"sunflower_{i}")
            bpy.context.scene.cursor.location = B(x, z, y0)
            bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
            # 花盤：朝前（+z），褐色圓盤＋一圈黃色花瓣
            hy = y0 + h + 0.05
            disc = cyl(x, z, hy - 0.04, 0.2, 0.08, seed_m, verts=10, rot=(math.pi / 2, 0, 0))
            disc.location = B(x, z, hy)
            petals = []
            for k in range(12):
                a = 2 * math.pi * k / 12
                bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.09, radius2=0, depth=0.26,
                                                location=B(x + math.cos(a) * 0.3, z - 0.01, hy + math.sin(a) * 0.3),
                                                rotation=(0, -a + math.pi / 2, 0))
                o = finish(bpy.context.object, petal_m)
                o.scale = (1, 0.35, 1)
                petals.append(o)
            head = join([disc] + petals, f"sunflower_{i}_head")
            head.rotation_euler = (math.radians(random.uniform(-25, -10)), 0, math.radians(random.uniform(-15, 15)))
            head.parent = stem
            head.matrix_parent_inverse = stem.matrix_world.inverted()
            flowers.append(stem)
    return flowers


def build_gull():
    mesh = bpy.data.meshes.new("gull")
    mesh.from_pydata([(0, 0.35, 0), (0, -0.3, 0), (-0.9, 0, 0.12), (0.9, 0, 0.12), (0, 0.5, 0.02)], [],
                     [(0, 1, 2), (1, 0, 3), (0, 4, 1), (2, 1, 0), (3, 0, 1), (1, 4, 0)])  # 薄片：正反兩面都要
    o = bpy.data.objects.new("mob_gull", mesh)
    SCENE.collection.objects.link(o)
    o.data.materials.append(mat("#FFFFFF"))
    return o


def build_lamps(blocked):
    """沿著小路每隔一段放路燈，回傳位置給網站夜晚點燈用"""
    lamps, positions = [], []
    for path in PATHS:
        for a, b in zip(path, path[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            nx, nz = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
            k = 1
            while k * 3.4 < L:
                t = k * 3.4 / L
                x = a[0] + (b[0] - a[0]) * t + nx * 1.0
                z = a[1] + (b[1] - a[1]) * t + nz * 1.0
                if all(math.hypot(x - px, z - pz) > 2.2 for px, pz in positions) and \
                        all(math.hypot(x - bx, z - bz) > br for bx, bz, br in blocked) and \
                        math.hypot(x - PLAZA[0], z - PLAZA[1]) > PLAZA_R - 0.3:
                    y = ground(x, z)
                    lamps += [cyl(x, z, y, 0.07, 1.9, mat("#3A3F4A"), verts=6),
                              ico(x, z, y + 2.0, 0.18, mat("#FFE9A8", "lamp_glow", 0.2), sub=1)]
                    positions.append((x, z))
                k += 1
    return join(lamps, "lamps"), [(round(x, 2), round(ground(x, z) + 2.0, 2), round(z, 2)) for x, z in positions]


# ---------------------------------------------------------------- 組裝

terrain = build_terrain()
SPOTS = {
    "breakout": (-5.0, -8.6),
    "sigiroll": (5.0, -8.7),
    "lot": (8.4, -1.4),
    "blog": (-9.4, 4.2),
    "ninmei": (7.4, 3.8),
    "news": (-3.6, 6.6),
}


# 每棟建築佔的地（寬, 深），加上旁邊的附屬物（x 偏移, z 偏移, 寬, 深）
FOOTPRINTS = {
    "breakout": [(0, 0, 4.4, 3.4)],
    "sigiroll": [(0, 0, 3.5, 3.5)],
    "lot": [(0, 0, 4.2, 3.6)],
    "blog": [(0, 0, 3.2, 2.8), (-2.0, 0.2, 1.0, 0.4)],
    "ninmei": [(0, 0, 4.6, 4.6), (3.4, -1.6, 2.2, 2.2), (2.8, 1.1, 1.6, 1.3)],
    "news": [(0, 0, 2.3, 0.6)],
}
ON_TERRACE = {"breakout", "sigiroll"}
# 不是建築、但也要好好坐在草地上的東西：(x, z, 寬, 深)
GARDENS = {
    "field": (*FIELD, 3.4, 2.4),
    "scarecrow": (FIELD[0] + 0.2, FIELD[1] - 1.6, 1.8, 0.8),
    "sunflowers": SUNFLOWER_PATCH,
}
EDGE_MARGIN = 1.2  # 離崖邊、沙灘至少這麼遠


def check_footprints():
    """建築要完整坐在同一層地上，離邊緣有餘裕，看起來才不會像要掉下去"""
    problems = []
    items = [(bid, SPOTS[bid], parts) for bid, parts in FOOTPRINTS.items()]
    items += [(gid, (gx, gz), [(0, 0, w, d)]) for gid, (gx, gz, w, d) in GARDENS.items()]
    for bid, (bx, bz), parts in items:
        for ox, oz, w, d in parts:
            for sx in (-0.5, 0.5):
                for sz in (-0.5, 0.5):
                    c = (bx + ox + sx * w, bz + oz + sz * d)
                    t = signed_dist(c, TERRACE)
                    coast = signed_dist(c, OUTLINE) - 2.2  # 草地從離岸 2.2 開始
                    if bid in ON_TERRACE:
                        ok = t >= EDGE_MARGIN
                    else:
                        ok = t <= -EDGE_MARGIN and coast >= EDGE_MARGIN
                    if not ok:
                        problems.append(f"{bid} 角落 {tuple(round(v, 2) for v in c)}：離高台 {t:.2f}、離沙灘 {coast:.2f}")
    if problems:
        raise SystemExit("建築太靠近邊緣：\n" + "\n".join(problems))


check_footprints()
anchors = {}
RING = {"breakout": 3.2, "sigiroll": 2.3, "lot": 3.0, "blog": 2.6, "ninmei": 3.0, "news": 1.6}  # 選取圈半徑
_, anchors["breakout"] = build_arcade(*SPOTS["breakout"])
_, anchors["sigiroll"] = build_tower(*SPOTS["sigiroll"])
_, anchors["lot"] = build_lot(*SPOTS["lot"])
_, anchors["blog"] = build_house(*SPOTS["blog"])
_, anchors["ninmei"] = build_hangar(*SPOTS["ninmei"])
_, anchors["news"] = build_board(*SPOTS["news"])
_, boat, dock_at = build_plaza()
_, scarecrow_at = build_field(*FIELD)
build_sunflowers(*SUNFLOWER_PATCH)
build_gull()

# 不能種樹、放路燈的地方：每棟建築佔的地（外接圓再加一點）、稻草人的田、階梯
blocked = [(SPOTS[bid][0] + ox, SPOTS[bid][1] + oz, math.hypot(w, d) / 2 + 0.6)
           for bid, parts in FOOTPRINTS.items() for ox, oz, w, d in parts] + [
    (gx, gz, math.hypot(w, d) / 2 + 0.4) for gx, gz, w, d in GARDENS.values()] + [(0, -4, 1.6)]
_, lamp_positions = build_lamps(blocked)
build_nature(blocked + [(x, z, 0.8) for x, _, z in lamp_positions])
for bid, (x, z, y) in anchors.items():
    empty(f"anchor_{bid}", x, z, y)

OUT_DIR.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(OUT_DIR / "island.glb"),
    export_format="GLB",
    export_normals=False,       # 網站用 flatShading，自己算法線，檔案小很多
    export_texcoords=False,
    export_apply=True,
    export_yup=True,
    export_extras=False,
    # 不用 Draco：gzip 後只差十幾 KB，解碼器卻要 250 KB
)

r2 = lambda v: round(v, 2)
data = {
    "outline": [[r2(x), r2(z)] for x, z in OUTLINE],
    "terrace": [[r2(x), r2(z)] for x, z in TERRACE],
    "paths": [[[r2(x), r2(z)] for x, z in p] for p in PATHS],
    "plaza": {"x": PLAZA[0], "z": PLAZA[1], "r": PLAZA_R},
    "buildings": {k: {"x": r2(x), "z": r2(z), "y": r2(ground(x, z)), "r": RING[k]} for k, (x, z) in SPOTS.items()},
    "anchors": {k: [r2(x), r2(y), r2(z)] for k, (x, z, y) in anchors.items()},
    "lamps": lamp_positions,
    "dock": [r2(dock_at[0]), r2(dock_at[1])],
    "slimeHome": [PLAZA[0], PLAZA[1]],
    "scarecrow": [r2(scarecrow_at[0]), r2(scarecrow_at[2]), r2(scarecrow_at[1])],
}
(OUT_DIR / "island.json").write_text(json.dumps(data, ensure_ascii=False))
print("ISLAND BUILT", {o.name: len(o.data.polygons) for o in SCENE.objects if o.type == "MESH"})
