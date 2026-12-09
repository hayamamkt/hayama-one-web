"""葉山的遊戲島：用 Blender 程式化建模，匯出成網站用的 glTF。

    blender -b --factory-startup --python tools/blender/build_island.py

產出：
- public/models/island.glb   整座島（地形、建築、植物、小物件），平滑的一般 3D，gltfpack 壓縮過
- public/models/island.json  小地圖與 3D 場景要用的資料（海岸線、小路、建築與路燈位置）

座標：Blender 的 X 向右、-Y 向「後方」、Z 向上；匯出 glTF 後在 Three.js 變成 X 向右、Z 向前、Y 向上。
本檔內的 2D 位置一律寫成 (x, z)，z 向前（鏡頭那一側），建立物件時再換成 Blender 的 (x, -z, y)。
建模工具在 kit.py，葉山的部屋在 room.py。

物件命名規則（Three.js 端靠名字辨識）：
- bld_<id>       可以點的建築（id 與網站的 BuildingId 相同）
- bld_<id>_*     同一棟建築的其他部分（例如會轉的骰子）
- anchor_<id>    標籤要掛的位置（空物件）
- mob_*          會動的小東西（史萊姆等島民另外放在 public/models/mobs/，見 build_mobs.py）
- sunflower_<n>  向日葵（花盤是子物件）、bigtree 大樹：網站讓它們跟著風擺
- 材質 window / window_warm / lamp_glow / neon_* 等夜晚會發光
"""
import bpy, bmesh, json, math, random, pathlib, subprocess, sys
from mathutils import Vector, noise

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from common import B, hex_rgba  # noqa: E402
from kit import blob, box, bush, cyl, empty, finish, join, leaf, mat, mesh_obj, sphere, text, tube  # noqa: E402
import room  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "public" / "models"
random.seed(20261209)

bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene


def smoothstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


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
GRASS_FROM = 2.2   # 離海岸線多遠開始是草地
PLAZA = (0.0, 2.0)
PLAZA_R = 3.6

# 小路（折線），之後也拿來放路燈
PATHS = [
    [PLAZA, (-4.5, 2.6), (-6.6, 4.4), (-7.6, 6.0)],  # 葉山的部屋（走到店門口）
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


def height(x, z, bumps=False):
    """地面高度。bumps：草地上加一點平緩的起伏（只給地形網格用，建築放在不含起伏的 ground 上）"""
    s = signed_dist((x, z), OUTLINE)
    if s < 0:
        return max(-2.4, LEVEL_BEACH + 0.55 * s)
    beach = LEVEL_BEACH + 0.12 * min(s, GRASS_FROM)
    if s < GRASS_FROM:
        return beach
    h = beach + (LEVEL_GRASS - beach) * smoothstep((s - GRASS_FROM) / 0.35)  # 沙灘到草地的小土坡
    t = signed_dist((x, z), TERRACE)
    if bumps:  # 崖邊附近不起伏，才會跟崖壁接得剛好
        h += 0.06 * noise.noise(Vector((x * 0.35, z * 0.35, 0.5))) * smoothstep((s - GRASS_FROM) / 0.8) \
            * smoothstep((abs(t) - 0.6) / 0.6)
    if t > 0:  # 上層高台；崖面由 build_cliff 的岩壁蓋住
        h += (LEVEL_TERRACE - LEVEL_GRASS) * smoothstep(t / 0.3)
    return h


def ground(x, z):
    """建築、樹要放的地面高度（不含起伏）"""
    return height(x, z)


# ---------------------------------------------------------------- 地形

TERRAIN_COLORS = {k: hex_rgba(v) for k, v in {
    "deep": "#C9B07C", "sand": "#EEDCAB", "sand2": "#E5CF98", "cliff": "#C98652", "cliff2": "#A96A3A",
    "grass": "#8CC56F", "grass2": "#7BB862", "terrace": "#86BF6B", "terrace2": "#74AE5C",
    "path": "#E8CD98", "plaza": "#D9A074", "plaza2": "#CC9068"}.items()}


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(4))


def terrain_color(x, z, y, slope):
    """每個頂點的顏色；相鄰頂點的顏色在面上漸變，所以交界都是柔的"""
    c = TERRAIN_COLORS
    n = noise.noise(Vector((x * 0.45, z * 0.45, 2.0)))
    if y < 0.05:
        return c["deep"]
    if slope > 1.4 and y > 0.5:  # 岩壁後面、平常看不到的斜面
        return c["cliff2"]
    if y < LEVEL_GRASS - 0.3:
        return mix(c["sand"], c["sand2"], 0.5 + 0.5 * n)
    if y > LEVEL_TERRACE - 0.15:
        return mix(c["terrace"], c["terrace2"], 0.5 + 0.5 * n)
    green = mix(c["grass"], c["grass2"], 0.5 + 0.5 * n)
    pd = math.hypot(x - PLAZA[0], z - PLAZA[1])
    if pd < PLAZA_R + 0.3:
        ring = c["plaza"] if int(pd / 0.9) % 2 == 0 else c["plaza2"]
        return mix(ring, green, smoothstep((pd - PLAZA_R) / 0.3))
    return mix(c["path"], green, smoothstep((path_dist((x, z)) - 0.55) / 0.35))


def build_terrain():
    step, half = 0.25, 20.0
    n = int(2 * half / step) + 1
    hs = [[height(-half + c * step, -half + r * step, bumps=True) for c in range(n)] for r in range(n)]
    mesh = bpy.data.meshes.new("terrain")
    bm = bmesh.new()
    grid = [[bm.verts.new(B(-half + c * step, -half + r * step, hs[r][c])) for c in range(n)] for r in range(n)]
    for r in range(n - 1):
        for c in range(n - 1):
            quad = (grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c])
            if max(v.co.z for v in quad) >= -2.3:
                bm.faces.new(quad)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    for f in bm.faces:  # 網站只畫正面：每個面都要朝上
        if f.normal.z < 0:
            f.normal_flip()
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    attr = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for v in mesh.vertices:
        x, z, y = v.co.x, -v.co.y, v.co.z
        c, r = round((x + half) / step), round((z + half) / step)
        gx = (hs[r][min(c + 1, n - 1)] - hs[r][max(c - 1, 0)]) / (2 * step)
        gz = (hs[min(r + 1, n - 1)][c] - hs[max(r - 1, 0)][c]) / (2 * step)
        attr.data[v.index].color = terrain_color(x, z, y, math.hypot(gx, gz))
    obj = bpy.data.objects.new("terrain", mesh)
    SCENE.collection.objects.link(obj)
    m = bpy.data.materials.new("terrain")
    m.use_nodes = True
    nodes = m.node_tree.nodes
    vc = nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    m.node_tree.links.new(vc.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    obj.data.materials.append(m)
    return obj


STAIRS = (-1.2, 1.2, -5.0, -2.8)  # 階梯佔的範圍（x0, x1, z0, z1），崖壁在這裡開口


def build_cliff():
    """上層高台的岩壁：沿著高台邊緣一圈直立的岩面，有一層層的岩層和凹凸，頂上一圈草皮蓋住地形的台階"""
    cx, cz = 0.0, -8.7  # 高台中心
    ring = []
    for k in range(240):  # 沿著邊緣重新取樣
        a = 2 * math.pi * k / 240
        ring.append((cx + 10.6 * (1 + 0.05 * math.sin(4 * a)) * math.cos(a), cz + 4.4 * (1 + 0.06 * math.sin(3 * a + 1)) * math.sin(a)))
    # 斷面：從外側崖腳往上，到頂再往內收成草皮（t 是往內多深、y 是高度、g 是不是草）
    prof = [(-0.05, LEVEL_GRASS - 0.2, 0), (-0.1, LEVEL_GRASS + 0.3, 0), (-0.04, LEVEL_GRASS + 0.75, 0),
            (-0.09, LEVEL_GRASS + 1.2, 0), (-0.03, LEVEL_GRASS + 1.6, 0), (-0.02, LEVEL_TERRACE - 0.08, 0),
            (0.05, LEVEL_TERRACE + 0.03, 1), (0.5, LEVEL_TERRACE + 0.02, 1)]
    strata = [hex_rgba(h) for h in ("#C98652", "#B5733F", "#D59866", "#BE7A47")]
    green = TERRAIN_COLORS["terrace"]
    verts, cols, faces = [], [], []
    n = len(ring)
    for i, (x, z) in enumerate(ring):
        px, pz = ring[(i - 1) % n]
        qx, qz = ring[(i + 1) % n]
        tx, tz = qx - px, qz - pz
        L = math.hypot(tx, tz)
        nx, nz = tz / L, -tx / L  # 往外的法線（邊緣是逆時針）
        if (x - cx) * nx + (z - cz) * nz < 0:
            nx, nz = -nx, -nz
        for t, y, g in prof:
            bulge = 0 if g else 0.12 * noise.noise(Vector((x * 0.9, z * 0.9, y * 1.3)))
            verts.append((x + nx * (bulge - t), z + nz * (bulge - t), y))
            if g:
                cols.append(green)
            else:
                band = int((y - LEVEL_GRASS + 0.25 * noise.noise(Vector((x * 0.5, z * 0.5, 7.0)))) / 0.38)
                cols.append(strata[band % len(strata)])
    m = len(prof)
    for i in range(n):
        x0, z0 = ring[i]
        x1, z1 = ring[(i + 1) % n]
        if any(STAIRS[0] < xx < STAIRS[1] and STAIRS[2] < zz < STAIRS[3] for xx, zz in ((x0, z0), (x1, z1))):
            continue  # 階梯的位置留空
        j = (i + 1) % n
        faces += [(i * m + r, j * m + r, j * m + r + 1, i * m + r + 1) for r in range(m - 1)]
    o = mesh_obj(verts, faces, None, angle=50)
    attr = o.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for k, c in enumerate(cols):
        attr.data[k].color = c
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50))
    o.data.materials.append(bpy.data.materials["terrain"])
    # 面朝外：用頂點順序決定；方向反了就翻過來
    o.data.update()
    sample = o.data.polygons[0]
    outward = Vector((sample.center.x - cx, sample.center.y + cz, 0))
    if sample.normal.dot(outward) < 0:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode="OBJECT")
    o.name = o.data.name = "cliff"
    return o


# ---------------------------------------------------------------- 植物與小物件

LEAF = ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]
BLOSSOM = ["#E9B7C8", "#D9A6E6", "#F2C9B8"]  # 粉色、淡紫：呼應希戟羅紫
TRUNK = "#8A5A3B"
PINE = ["#3F8F5A", "#4C9E63", "#357F4E"]


def round_tree(x, z, s=1.0, colors=LEAF):
    y = ground(x, z)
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


def pine_tree(x, z, s=1.0):
    """松樹：三層裙擺微微下垂的圓錐"""
    y = ground(x, z)
    parts = [cyl(x, z, y - 0.1, 0.12 * s, 0.7 * s, mat(TRUNK), r2=0.09 * s, verts=12)]
    for k, (r, h) in enumerate([(0.95, 1.2), (0.75, 1.0), (0.5, 0.9)]):
        o = cyl(x, z, y + (0.45 + k * 0.62) * s, r * s, h * s, mat(PINE[k % 3]), r2=0.0, verts=24)
        for v in o.data.vertices:  # 頂點座標是相對物件中心的
            v.co.z -= 0.1 * s * (math.hypot(v.co.x, v.co.y) / (r * s)) ** 2
        parts.append(o)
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
            props += bush(x, z, ground(x, z) + 0.15, random.uniform(0.4, 0.6), n=3, colors=["#5FA866", "#6DB46E", "#7CC07A"])
    # 花
    for _ in range(170):
        x, z = random.uniform(-15, 15), random.uniform(-16, 13)
        if free(x, z, 0.05):
            y = ground(x, z)
            props.append(cyl(x, z, y - 0.05, 0.02, 0.33, mat("#5E9E55"), verts=6))
            props.append(sphere(x, z, y + 0.3, 0.08, mat(random.choice(["#F7A1B5", "#FFE27A", "#FFFFFF", "#C9A8FF"])),
                                scale=(1, 1, 0.7), seg=10))
    # 沙灘上的石頭
    for k in range(26):
        a = random.uniform(0, 2 * math.pi)
        r = random.uniform(-1.6, 0.8)
        px, pz = OUTLINE[int(a / (2 * math.pi) * len(OUTLINE)) % len(OUTLINE)]
        ox, oz = px, pz - ISLAND_CZ  # 從島中心往外
        L = math.hypot(ox, oz)
        x, z = px + ox / L * r, pz + oz / L * r
        props.append(blob(x, z, ground(x, z) + 0.08, random.uniform(0.25, 0.6), mat(random.choice(["#B9B4AA", "#A39E95"])),
                          bump=0.25, scale=(1.2, 1, 0.65)))
    return join(trees, "trees"), join(props, "props")


# ---------------------------------------------------------------- 建築

def build_arcade(x, z):
    """霓虹電玩館：奶油色外牆、粉紅屋簷，四面都有一圈打磚塊磚帶；只有招牌是深色，霓虹才亮"""
    y = ground(x, z)
    w, d, h = 4.2, 3.2, 3.0
    wall, trim, pink = mat("#FFF1DC"), mat("#3B3360"), mat("#FF5FA2", "neon_pink", rough=0.4, emission=3.0)
    p = [box(x, z, y - 0.05, w + 0.2, d + 0.2, 0.35, trim, bevel=0.05),         # 牆腳
         box(x, z, y + 0.3, w, d, h - 0.3, wall, bevel=0.04),
         box(x, z, y + h, w + 0.4, d + 0.4, 0.28, pink, bevel=0.08),           # 粉紅屋簷
         box(x, z, y + h + 0.28, w + 0.1, d + 0.1, 0.12, mat("#F6DCE8"), bevel=0.04),  # 淡粉紅屋頂
         box(x - 0.7, z + d / 2, y + 0.3, 1.5, 0.08, 1.9, trim),               # 櫥窗框
         box(x - 0.7, z + d / 2 + 0.03, y + 0.35, 1.36, 0.04, 1.76, mat("#BFE3F2", "window", rough=0.2), bevel=0.0),
         box(x + 0.9, z + d / 2, y + 0.3, 1.1, 0.1, 1.7, trim),                # 門
         cyl(x + 1.3, z + d / 2 + 0.08, y + 0.95, 0.03, 0.3, mat("#FFD166", rough=0.3), verts=10)]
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
                m = mat(bricks[c], f"neon_brick{c}", rough=0.5, emission=1.2)
                if side == "front" and abs(t) < 1.6:
                    continue  # 正面留給招牌和門
                if side in ("front", "back"):
                    zz = z + (d / 2 + 0.03) * (1 if side == "front" else -1)
                    p.append(box(x + t, zz, by, bw, 0.08, bh, m, bevel=0.03))
                else:
                    xx = x + (w / 2 + 0.03) * (1 if side == "right" else -1)
                    p.append(box(xx, z + t, by, 0.08, bw, bh, m, bevel=0.03))
    # 招牌：深色底板＋FEVER 霓虹字（從屋簷往上立）
    p += [box(x, z + 0.9, y + h + 0.4, 3.4, 0.25, 1.1, mat("#1E1838"), bevel=0.06),
          box(x, z + 0.9, y + h + 0.4, 3.6, 0.2, 0.1, pink, bevel=0.03),
          text("FEVER", x, z + 1.04, y + h + 0.95, 0.75, pink, depth=0.05)]
    # 屋頂上的板子和球
    p.append(box(x - 0.3, z - 0.7, y + h + 0.4, 1.6, 0.3, 0.22, mat("#F7F4EE"), bevel=0.05))
    p.append(sphere(x + 0.9, z - 0.4, y + h + 0.85, 0.22, mat("#FFF3C4", "neon_ball", rough=0.3, emission=2.0)))
    return join(p, "bld_breakout"), (x, z, y + 5.3)


def build_tower(x, z):
    """希戟羅之塔：圓石塔、紫色拱形符號窗，塔頂漂浮一顆 D20（另外一個物件，網站會讓它轉）"""
    y = ground(x, z)
    stone, stone2 = mat("#7A6C9A", rough=0.9), mat("#5B4E78", rough=0.9)
    purple = mat("#7B4DFF", "window_sigil", rough=0.35, emission=1.5)
    dark = mat("#2A1F3D")

    def r_at(h):  # 塔身半徑由 1.45 收到 1.15
        return 1.45 - 0.3 * (h - 0.6) / 6.2

    p = [cyl(x, z, y - 0.1, 1.75, 0.7, stone2, verts=48, bevel=0.06),
         cyl(x, z, y + 0.6, 1.45, 6.2, stone, r2=1.15, verts=48),
         cyl(x, z, y + 2.55, r_at(2.6) + 0.07, 0.22, stone2, verts=48, bevel=0.04),
         cyl(x, z, y + 4.55, r_at(4.6) + 0.07, 0.22, stone2, verts=48, bevel=0.04),
         cyl(x, z, y + 6.8, 1.55, 0.4, stone2, verts=48, bevel=0.06),
         cyl(x, z, y + 7.2, 1.25, 0.25, stone2, verts=48, bevel=0.04)]
    # 塔身上錯落的石塊（只放在看得到的前面和右邊）
    for k in range(22):
        a, h = random.uniform(-0.3, math.pi / 2 + 0.6), random.uniform(1.0, 6.4)
        r = r_at(h) + 0.01
        p.append(box(x + r * math.sin(a), z + r * math.cos(a), y + h, 0.36, 0.06, 0.18,
                     mat(random.choice(["#8A7CAA", "#6C5F8C"]), rough=0.9), rot=-a, bevel=0.025))
    # 城垛
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        p.append(box(x + 1.35 * math.cos(a), z + 1.35 * math.sin(a), y + 7.4, 0.42, 0.42, 0.45, stone,
                     rot=-a, bevel=0.06))
    # 符號窗（面向前方與右方）：石框＋拱頂
    for yy in (1.4, 3.4, 5.4):
        for dx, dz, rot in ((0, 1, 0.0), (1, 0, math.pi / 2)):
            hh = yy + (0.5 if dx else 0)
            r = r_at(hh + 0.4)
            wx, wz = x + dx * r, z + dz * r
            p += [box(wx, wz, y + hh - 0.06, 0.58, 0.14, 0.9, stone2, rot=rot, bevel=0.04),
                  box(wx + dx * 0.04, wz + dz * 0.04, y + hh, 0.42, 0.1, 0.72, purple, rot=rot, bevel=0.03),
                  cyl(wx + dx * 0.04, wz + dz * 0.04, y + hh + 0.72 - 0.05, 0.21, 0.1, purple, verts=20,
                      rot=(math.pi / 2, 0, rot))]
    # 拱門
    dr = r_at(1.2)
    p += [box(x, z + dr, y + 0.55, 1.1, 0.16, 1.55, stone2, bevel=0.05),
          box(x, z + dr + 0.04, y + 0.6, 0.86, 0.14, 1.25, dark),
          cyl(x, z + dr + 0.04, y + 1.85 - 0.07, 0.43, 0.14, dark, verts=24, rot=(math.pi / 2, 0, 0))]
    tower = join(p, "bld_sigiroll")
    # D20：正二十面體，邊角磨圓
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.95, location=B(x, z, y + 9.0))
    dice = finish(bpy.context.object, mat("#9A7BFF", "dice", rough=0.35, emission=0.4), bevel=0.07, angle=30)
    dice.name = "bld_sigiroll_dice"
    return tower, (x, z, y + 10.4)


def build_hangar(x, z):
    """任命：半圓頂機庫、發射台上的火箭、旁邊的地牢入口"""
    y = ground(x, z)
    p = []
    seg, r, half = 40, 2.0, 2.2
    arc = [(r * math.cos(math.pi * k / seg), r * math.sin(math.pi * k / seg)) for k in range(seg + 1)]
    n = seg + 1
    verts = [(x + ax, z + dz, y + ay) for dz in (-half, half) for ax, ay in arc]
    p.append(mesh_obj(verts, [(k, k + 1, n + k + 1, n + k) for k in range(seg)], mat("#B7BEC6", rough=0.55),
                      solidify=0.08, angle=60))
    for dz in (-half, half):  # 兩端的牆
        p.append(mesh_obj([(x + ax, z + dz, y + ay) for ax, ay in arc], [tuple(range(n))], mat("#A3ABB4", rough=0.6),
                          solidify=0.06))
    for dz in (-half + 0.05, -0.75, 0.75, half - 0.05):  # 肋條
        p.append(tube([(x + (r + 0.04) * math.cos(math.pi * k / 12), z + dz, y + (r + 0.04) * math.sin(math.pi * k / 12), 0.06)
                       for k in range(13)], mat("#8F98A2", rough=0.5)))
    p += [box(x, z + half + 0.02, y, 2.3, 0.1, 1.35, mat("#1B2733"), bevel=0.04),
          box(x, z + half + 0.04, y + 1.35, 2.5, 0.12, 0.1, mat("#8F98A2"), bevel=0.03)]
    for k in range(3):
        p.append(box(x - 0.6 + k * 0.6, z + half + 0.05, y + 1.5, 0.42, 0.04, 0.2, mat("#BFE3F2", "window", rough=0.2),
                     bevel=0.02))
    p.append(box(x, z, y - 0.05, 4.6, 4.6, 0.15, mat("#8F98A2", rough=0.7), bevel=0.05))
    # 火箭
    _, (ox, oz, _, _), (gx, gz, _, _) = FOOTPRINTS["ninmei"]  # 機庫、火箭、地牢入口
    rx, rz = x + ox, z + oz
    body, accent = mat("#E9EEF3", rough=0.4), mat("#FF8A3D", rough=0.45)
    p += [cyl(rx, rz, y - 0.05, 1.1, 0.3, mat("#6B7480", rough=0.6), verts=40, bevel=0.05),
          cyl(rx, rz, y + 0.1, 0.3, 0.2, mat("#55606C", rough=0.5), r2=0.4, verts=24),
          cyl(rx, rz, y + 0.25, 0.42, 2.6, body, verts=32),
          cyl(rx, rz, y + 1.0, 0.43, 0.18, accent, verts=32),
          sphere(rx, rz, y + 2.85, 0.42, accent, scale=(1, 1, 2.0), seg=32),
          cyl(rx, rz + 0.41, y + 1.55, 0.16, 0.06, mat("#5DA9FF", "window", rough=0.2), verts=20,
              rot=(math.pi / 2, 0, 0), bevel=0.02)]
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        p.append(box(rx + 0.5 * math.cos(a), rz + 0.5 * math.sin(a), y + 0.25, 0.08, 0.5, 0.8, mat("#5DA9FF", rough=0.45),
                     rot=-a + math.pi / 2, bevel=0.03))
    # 地牢入口：石框＋往下的階梯＋黑洞
    dx, dz = x + gx, z + gz
    dy = ground(dx, dz)
    p += [box(dx, dz, dy - 0.05, 1.6, 1.3, 0.25, mat("#7D756C", rough=0.95), bevel=0.06),
          box(dx, dz, dy + 0.02, 1.1, 0.8, 0.2, mat("#120E0C"), bevel=0.02)]
    for k in range(3):
        p.append(box(dx, dz + 0.25 - k * 0.2, dy + 0.12 - k * 0.07, 1.0, 0.2, 0.1, mat("#5F584F", rough=0.95), bevel=0.02))
    return join(p, "bld_ninmei"), (x + 0.6, z, y + 3.4)


def build_lot(x, z):
    """施工中：圍籬、木頭鷹架、問號看板（還沒公開的下一個）"""
    y = ground(x, z)
    dirt, orange, wood = mat("#CDB892", rough=1.0), mat("#F2A33B", rough=0.6), mat("#B98E5E")
    p = [box(x, z, y - 0.05, 4.2, 3.6, 0.1, dirt, bevel=0.04)]
    for k in range(8):
        t = k / 7
        for fx, fz in [(x - 2.1 + 4.2 * t, z + 1.8), (x - 2.1 + 4.2 * t, z - 1.8)]:
            p.append(box(fx, fz, y, 0.12, 0.12, 0.75, orange, bevel=0.03))
            p.append(sphere(fx, fz, y + 0.78, 0.07, orange, seg=10))
    for fz in (z + 1.8, z - 1.8):
        p.append(box(x, fz, y + 0.48, 4.2, 0.06, 0.1, orange, bevel=0.02))
    for fx in (x - 2.1, x + 2.1):
        p.append(box(fx, z, y + 0.48, 0.06, 3.6, 0.1, orange, bevel=0.02))
    # 鷹架
    for sx, sz in [(-1.0, -0.8), (1.0, -0.8), (-1.0, 0.6), (1.0, 0.6)]:
        p.append(box(x + sx, z + sz, y, 0.14, 0.14, 2.6, wood, bevel=0.03))
    for hy in (1.3, 2.5):
        p.append(box(x, z - 0.8, y + hy, 2.2, 0.12, 0.12, wood, bevel=0.03))
        p.append(box(x, z + 0.6, y + hy, 2.2, 0.12, 0.12, wood, bevel=0.03))
        p.append(box(x, z - 0.1, y + hy + 0.12, 2.1, 1.5, 0.06, mat("#C9A16E"), bevel=0.02))  # 踏板
    # 一疊磚、一桶油漆
    for k in range(3):
        p.append(box(x - 1.5, z + 1.0, y + k * 0.16, 0.6, 0.3, 0.15, mat("#C46A4A"), bevel=0.03))
    p.append(cyl(x - 0.6, z + 1.2, y, 0.18, 0.32, mat("#60C8FF", rough=0.4), verts=20, bevel=0.02))
    # 問號看板
    p += [box(x + 1.6, z + 1.2, y, 0.1, 0.1, 1.6, mat("#7F5530"), bevel=0.02),
          box(x + 1.6, z + 1.22, y + 1.5, 1.0, 0.08, 0.7, mat("#FFD23F", "sign_yellow"), bevel=0.04),
          text("?", x + 1.6, z + 1.28, y + 1.85, 0.6, mat("#1B2733"), depth=0.03)]
    return join(p, "bld_lot"), (x, z, y + 3.4)


def build_board(x, z):
    """公告欄：小屋頂、木板、貼著的紙"""
    y = ground(x, z)
    post, wood = mat("#7F5530"), mat("#A0703F")
    p = [box(x - 0.9, z, y - 0.05, 0.14, 0.14, 2.05, post, bevel=0.03),
         box(x + 0.9, z, y - 0.05, 0.14, 0.14, 2.05, post, bevel=0.03),
         box(x, z, y + 0.8, 2.0, 0.12, 1.1, wood, bevel=0.03),
         box(x, z, y + 1.98, 2.3, 0.6, 0.14, mat("#D9734E"), bevel=0.05),
         box(x - 0.45, z + 0.07, y + 1.15, 0.55, 0.02, 0.6, mat("#F7F4EE"), bevel=0.0),
         box(x + 0.25, z + 0.07, y + 1.0, 0.45, 0.02, 0.55, mat("#FFE27A"), bevel=0.0),
         box(x + 0.65, z + 0.07, y + 1.35, 0.35, 0.02, 0.4, mat("#C9A8FF"), bevel=0.0)]
    for px, py in ((x - 0.45, y + 1.7), (x + 0.25, y + 1.5), (x + 0.65, y + 1.7)):  # 圖釘
        p.append(sphere(px, z + 0.09, py, 0.03, mat("#FF5FA2", rough=0.4), seg=8))
    return join(p, "bld_news"), (x, z, y + 2.9)


def build_plaza():
    """廣場中央的骰子雕像、長椅；階梯；碼頭和小船"""
    y = ground(*PLAZA)
    px0, pz0 = PLAZA
    p = [cyl(px0, pz0, y - 0.05, 1.3, 0.4, mat("#E7DCCB"), verts=48, bevel=0.06),
         cyl(px0, pz0, y + 0.35, 0.9, 0.5, mat("#D8CDBA"), verts=48, bevel=0.06),
         box(px0, pz0, y + 0.85, 1.1, 1.1, 1.1, mat("#F7F4EE", rough=0.5), rot=math.pi / 4, bevel=0.12)]
    p.append(box(px0 + 0.39, pz0 + 0.39, y + 1.92, 0.2, 0.2, 0.05, mat("#7B4DFF", rough=0.4), rot=math.pi / 4, bevel=0.02))
    for a in (0.3, 2.4, 4.4):
        bx, bz = px0 + 2.7 * math.cos(a), pz0 + 2.7 * math.sin(a)
        rot = -a + math.pi / 2
        p.append(box(bx, bz, y + 0.32, 1.3, 0.42, 0.1, mat("#A0703F"), rot=rot, bevel=0.03))
        for s in (-0.5, 0.5):
            p.append(box(bx + s * math.cos(rot), bz - s * math.sin(rot), y - 0.05, 0.1, 0.36, 0.38, mat("#5E4A3A"),
                         rot=rot, bevel=0.02))
    # 階梯（往上層），兩邊有矮牆
    steps = 7
    z0, z1 = -3.1, -4.75
    for k in range(steps):
        t = k / steps
        p.append(box(0, z0 + (z1 - z0) * t, LEVEL_GRASS - 0.15, 1.8, abs(z1 - z0) / steps + 0.02,
                     (LEVEL_TERRACE - LEVEL_GRASS) * (k + 1) / steps + 0.15, mat("#DCD5C6"), bevel=0.03))
    for s in (-1, 1):
        p.append(box(s * 1.0, (z0 + z1) / 2 - 0.1, LEVEL_GRASS - 0.15, 0.2, abs(z1 - z0) + 0.3,
                     LEVEL_TERRACE - LEVEL_GRASS + 0.3, mat("#CFC6B4"), bevel=0.04))
    # 碼頭
    a = 0.62
    px, pz = outline_point(a)
    L = math.hypot(px, pz - ISLAND_CZ)
    ux, uz = px / L, (pz - ISLAND_CZ) / L
    rot = -math.atan2(uz, ux)
    for k in range(10):
        cx, cz = px - ux * 1.2 + ux * k * 0.6, pz - uz * 1.2 + uz * k * 0.6
        p.append(box(cx, cz, 0.25, 0.52, 1.6, 0.12, mat(random.choice(["#C49A6C", "#B98E5E"])), rot=rot, bevel=0.03))
    for k in (2, 5, 9):
        for side in (-0.75, 0.75):
            cx = px - ux * 1.2 + ux * k * 0.6 - uz * side
            cz = pz - uz * 1.2 + uz * k * 0.6 + ux * side
            p.append(cyl(cx, cz, -1.0, 0.1, 1.55, mat("#8A5A3B"), verts=14, bevel=0.03))
    dock = join(p, "plaza")
    # 小船（另外一個物件，網站讓它上下晃）
    bxx, bzz = px + ux * 5.0 + uz * 1.6, pz + uz * 5.0 - ux * 1.6
    hull = box(bxx, bzz, -0.15, 1.0, 2.2, 0.5, mat("#F7F4EE", rough=0.5), rot=rot, bevel=0.22)
    rim = box(bxx, bzz, 0.3, 1.08, 2.28, 0.09, mat("#7B4DFF", rough=0.45), rot=rot, bevel=0.04)
    seat = box(bxx, bzz, 0.2, 0.9, 0.25, 0.06, mat("#B98E5E"), rot=rot, bevel=0.02)
    boat = join([hull, rim, seat], "mob_boat")
    return dock, boat, (px, pz)


def build_field(x, z):
    """稻草人的田（希戟羅第一關的老朋友）。回傳稻草人要站的位置"""
    y = ground(x, z)
    p = [box(x, z, y - 0.05, 3.4, 2.4, 0.17, mat("#9A6A45", rough=1.0), bevel=0.06)]
    for r in range(3):
        cz = z - 0.75 + r * 0.75
        p.append(box(x, cz, y + 0.1, 3.2, 0.32, 0.06, mat("#7E5536", rough=1.0), bevel=0.03))  # 田壟
        for c in range(5):
            cx = x - 1.3 + c * 0.65
            for k in range(4):
                p.append(leaf(cx, cz, y + 0.14, 0.32, mat(random.choice(["#6DB46E", "#5FA866"])),
                              yaw=k * math.pi / 2 + random.uniform(-0.3, 0.3), pitch=math.radians(55)))
    # 稻草人本人是美術做的模型（public/models/mobs/scarecrow.glb），網站會放在田的後面
    return join(p, "field"), (x + 0.2, z - 1.6, y)


FIELD = (-6.4, -1.2)  # 稻草人的田
SUNFLOWER_PATCH = (-5.6, 6.9, 1.8, 1.2)  # 葉山的部屋右邊：中心 x, z、寬、深（花朝前，從鏡頭看得到；不擋店面）


def build_sunflowers(cx, cz, w, d):
    """一片向日葵。每一株是一個物件（原點在莖的底部），花盤是它的子物件，網站讓莖擺、花盤點頭"""
    stem_m, leaf_m = mat("#4F9447"), mat("#63AA55")
    petal_m, seed_m = mat("#FFC93C", "sunflower_petal", rough=0.6), mat("#6B3F1F", rough=0.95)
    y0 = ground(cx, cz)
    flowers = []
    cols, rows = max(1, round(w / 0.62)), max(1, round(d / 0.48))  # 花盤直徑約 0.6，不要擠在一起
    for r in range(rows):
        for c in range(cols):
            x = cx - w / 2 + (c + 0.5) * w / cols + random.uniform(-0.18, 0.18)
            z = cz - d / 2 + (r + 0.5) * d / rows + random.uniform(-0.15, 0.15)
            h = random.uniform(1.4, 2.0) - r * 0.12  # 後排高、前排矮，從前面看才不會擋住
            i = len(flowers)
            stem = [tube([(x, z, y0 - 0.05, 0.05), (x + 0.03, z, y0 + h * 0.5, 0.042), (x, z + 0.03, y0 + h, 0.035)], stem_m)]
            stem += [leaf(x, z, y0 + h * (0.35 + k * 0.2), 0.42, leaf_m, yaw=math.pi / 2 + sx * math.pi / 2, pitch=0.35)
                     for k, sx in enumerate((-1, 1))]
            stem = join(stem, f"sunflower_{i}")
            bpy.context.scene.cursor.location = B(x, z, y0)
            bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
            # 花盤：朝前（+z），褐色圓盤＋兩圈黃色花瓣
            hy = y0 + h + 0.05
            disc = cyl(x, z, hy, 0.2, 0.08, seed_m, verts=28, rot=(math.pi / 2, 0, 0), bevel=0.03)
            disc.location = B(x, z, hy)
            petals = []
            for ring, (n, rr, off) in enumerate(((14, 0.3, 0.0), (14, 0.27, math.pi / 14))):
                for k in range(n):
                    a = 2 * math.pi * k / n + off
                    petals.append(sphere(x + math.cos(a) * rr, z - 0.01 - ring * 0.02, hy + math.sin(a) * rr, 0.5, petal_m,
                                         scale=(0.09, 0.025, 0.24), rot=(0, -a + math.pi / 2, 0), seg=10))
            head = join([disc] + petals, f"sunflower_{i}_head")
            head.rotation_euler = (math.radians(random.uniform(-25, -10)), 0, math.radians(random.uniform(-15, 15)))
            head.parent = stem
            head.matrix_parent_inverse = stem.matrix_world.inverted()
            flowers.append(stem)
    return flowers


def build_gull():
    """海鷗：身體＋往上揚的翅膀（網站上下壓扁它當作拍翅膀）"""
    white = mat("#FFFFFF", rough=0.6)
    p = [sphere(0, 0, 0, 0.5, white, scale=(0.22, 0.6, 0.2), seg=16),
         sphere(0, -0.33, 0.05, 0.1, white, seg=12),
         cyl(0, -0.48, 0.0, 0.035, 0.12, mat("#FFB347", rough=0.5), r2=0.0, verts=10, rot=(-math.pi / 2, 0, 0))]
    for s in (-1, 1):
        p.append(sphere(s * 0.48, 0.02, 0.1, 0.5, white, scale=(0.9, 0.32, 0.04), rot=(0, s * 0.25, 0), seg=16))
    return join(p, "mob_gull")


def build_lamps(blocked):
    """沿著小路每隔一段放路燈，回傳位置給網站夜晚點燈用"""
    lamps, positions = [], []
    pole, glow = mat("#3A3F4A", rough=0.45), mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2)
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
                    lamps += [cyl(x, z, y - 0.05, 0.12, 0.2, pole, r2=0.08, verts=16),
                              cyl(x, z, y, 0.05, 1.85, pole, verts=12),
                              sphere(x, z, y + 2.0, 0.17, glow, seg=16),
                              cyl(x, z, y + 2.13, 0.2, 0.1, pole, r2=0.05, verts=16)]
                    positions.append((x, z))
                k += 1
    return join(lamps, "lamps"), [(round(x, 2), round(ground(x, z) + 2.0, 2), round(z, 2)) for x, z in positions]


# ---------------------------------------------------------------- 組裝

terrain = build_terrain()
build_cliff()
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
    "blog": [(0, 0, 4.6, 2.8), (0, 1.75, 4.8, 0.8), (-2.6, 0.35, 0.5, 1.2), (2.75, 0.9, 0.4, 0.5)],  # 房子含招牌、門口、腳踏車、信箱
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
BIG_TREE = (-11.2, 1.5, 3.4)  # 葉山的部屋後面的大樹：x, z, 樹冠半徑（樹冠底下不種別的樹）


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
                    coast = signed_dist(c, OUTLINE) - GRASS_FROM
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
RING = {"breakout": 3.2, "sigiroll": 2.3, "lot": 3.0, "blog": 3.0, "ninmei": 3.0, "news": 1.6}  # 選取圈半徑
_, anchors["breakout"] = build_arcade(*SPOTS["breakout"])
_, anchors["sigiroll"] = build_tower(*SPOTS["sigiroll"])
_, anchors["lot"] = build_lot(*SPOTS["lot"])
_, anchors["blog"] = room.build_room(*SPOTS["blog"], ground(*SPOTS["blog"]))
room.build_big_tree(BIG_TREE[0], BIG_TREE[1], ground(*BIG_TREE[:2]))
_, anchors["ninmei"] = build_hangar(*SPOTS["ninmei"])
_, anchors["news"] = build_board(*SPOTS["news"])
_, boat, dock_at = build_plaza()
_, scarecrow_at = build_field(*FIELD)
build_sunflowers(*SUNFLOWER_PATCH)
build_gull()

# 不能種樹、放路燈的地方：每棟建築佔的地（外接圓再加一點）、稻草人的田、階梯、大樹
blocked = [(SPOTS[bid][0] + ox, SPOTS[bid][1] + oz, math.hypot(w, d) / 2 + 0.6)
           for bid, parts in FOOTPRINTS.items() for ox, oz, w, d in parts] + [
    (gx, gz, math.hypot(w, d) / 2 + 0.4) for gx, gz, w, d in GARDENS.values()] + [(0, -4, 1.6), BIG_TREE]
_, lamp_positions = build_lamps(blocked)
build_nature(blocked + [(x, z, 0.8) for x, _, z in lamp_positions])
for bid, (x, z, y) in anchors.items():
    empty(f"anchor_{bid}", x, z, y)

# 匯出：帶法線（平滑著色要用），再用 gltfpack 量化＋meshopt 壓縮（網站用 MeshoptDecoder 解開）
OUT_DIR.mkdir(parents=True, exist_ok=True)
raw = OUT_DIR / "island.raw.glb"
bpy.ops.export_scene.gltf(
    filepath=str(raw),
    export_format="GLB",
    export_normals=True,
    export_texcoords=False,
    export_apply=True,
    export_yup=True,
    export_extras=False,
)
subprocess.run(["npx", "--no-install", "gltfpack", "-i", str(raw), "-o", str(OUT_DIR / "island.glb"), "-cc", "-kn", "-km"],
               cwd=ROOT, check=True)
raw.unlink()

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
print("ISLAND BUILT", {o.name: len(o.data.polygons) for o in SCENE.objects
                       if o.type == "MESH" and not o.name.startswith("sunflower")})
