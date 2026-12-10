"""葉山的遊戲島：用 Blender 程式化建模，匯出成網站用的 glTF。

    blender -b --factory-startup --python tools/blender/build_island.py

產出：
- public/models/island.glb   整座島（地形、建築、植物、小物件），平滑的一般 3D，gltfpack 壓縮過
- public/models/island.json  小地圖與 3D 場景要用的資料（海岸線、小路、建築與路燈位置）

座標：Blender 的 X 向右、-Y 向「後方」、Z 向上；匯出 glTF 後在 Three.js 變成 X 向右、Z 向前、Y 向上。
本檔內的 2D 位置一律寫成 (x, z)，z 向前（鏡頭那一側），建立物件時再換成 Blender 的 (x, -z, y)。
建模工具在 kit.py，葉山的部屋在 room.py，Breakout Fever Forever 電玩館和機器人在 arcade.py。

物件命名規則（Three.js 端靠名字辨識）：
- bld_<id>       可以點的建築（id 與網站的 BuildingId 相同）
- bld_<id>_*     同一棟建築的其他部分（例如會轉的骰子）
- anchor_<id>    標籤要掛的位置（空物件）
- mob_*          會動的小東西（史萊姆等島民另外放在 public/models/mobs/，見 build_mobs.py）
- sunflower_<n>  向日葵（花盤是子物件）、bigtree 大樹：網站讓它們跟著風擺
- bld_breakout_walker  電玩館旁的機器人身體（原點在髖部），網站讓它呼吸、左右看
- 材質 window / window_warm / lamp_glow / robot_eye* 夜晚會發光；neon_<色碼> 是霓虹，白天不亮、晚上點亮並閃爍
"""
import bpy, bmesh, json, math, random, pathlib, subprocess, sys
from mathutils import Vector, noise

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from common import B, hex_rgba  # noqa: E402
from kit import blob, box, bush, cyl, empty, finish, join, leaf, mat, mesh_obj, set_origin, sphere, text, tube  # noqa: E402
import arcade  # noqa: E402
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
ROOM_FRONT = (-9.4, 6.4)  # 葉山的部屋門口；往前直走就是碼頭
DOCK_FROM, DOCK_TO = 10.4, 15.6  # 碼頭從沙灘（z）一直伸到海上

PATHS = [
    [PLAZA, (3.8, 3.6), (6.6, 7.2)],            # 機庫門口
    [PLAZA, (-1.6, 6.5), (-1.0, 11.5)],         # 往前面的沙灘
    [(-1.46, 7.7), (-5.2, 8.5), (ROOM_FRONT[0], 8.6)],  # 從沙灘的路岔出去，繞到葉山的部屋前面
    [ROOM_FRONT, (ROOM_FRONT[0], DOCK_FROM + 0.6)],     # 店門口的走道，直通碼頭
    [PLAZA, (0.0, -2.9)],                       # 階梯下
    [(0.0, -4.8), (-2.4, -5.8), (-4.6, -6.3)],  # 電玩館
    [(0.0, -4.8), (2.4, -5.9), (4.6, -6.5)],    # 希戟羅之塔
    [PLAZA, (4.6, 0.2), (7.6, -0.6)],           # 施工中
    [PLAZA, (-4.5, 2.6), (-5.8, 0.4)],          # 稻草人的田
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
    for k in range(3):  # 第一階頂面要比黑洞（頂面 +0.22）高一點，同高會 z-fighting 閃爍
        p.append(box(dx, dz + 0.25 - k * 0.2, dy + 0.15 - k * 0.07, 1.0, 0.2, 0.1, mat("#5F584F", rough=0.95), bevel=0.02))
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
    """廣場中央的骰子雕像、長椅；往上層的階梯"""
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
    return join(p, "plaza")


def build_dock(x, z0, z1):
    """葉山的部屋前面的木棧碼頭：從沙灘筆直伸進海裡，末端加寬成平台，掛兩個救生圈、一盞燈。回傳末端位置"""
    planks = [mat(c) for c in ("#C49A6C", "#B98E5E", "#CFA676")]
    post = mat("#8A5A3B")
    p = []
    n = round((z1 - z0) / 0.34)
    for k in range(n + 1):
        cz = z0 + k * (z1 - z0) / n
        wide = cz > z1 - 1.4  # 末端的平台寬一點
        p.append(box(x + random.uniform(-0.03, 0.03), cz, 0.42, 2.6 if wide else 1.5, 0.3, 0.1, random.choice(planks),
                     rot=random.uniform(-0.02, 0.02), bevel=0.025))
    for s in (-1, 1):  # 兩側的梁
        p.append(box(x + s * 0.62, (z0 + z1) / 2, 0.3, 0.12, z1 - z0, 0.12, post, bevel=0.03))
    for cz in (z0 + 1.2, z0 + 2.8, z1 - 1.3, z1):  # 樁：頭露出板子一截
        half = 1.2 if cz > z1 - 1.4 else 0.7
        for s in (-1, 1):
            p.append(cyl(x + s * half, cz, -1.6, 0.11, 2.3, post, verts=14, bevel=0.03))
            p.append(cyl(x + s * half, cz, 0.68, 0.13, 0.05, mat("#6F4630"), verts=14, bevel=0.02))
    # 救生圈掛在末端兩根樁上
    for s in (-1, 1):
        ring = tube([(x + s * 1.31, z1 - 0.28 * math.cos(a), 0.26 + 0.28 * math.sin(a), 0.06)
                     for a in (2 * math.pi * k / 20 for k in range(21))], mat("#F25C4A" if s < 0 else "#F7F4EE"), res=8)
        p.append(ring)
    # 小燈柱
    pole = mat("#3A3F4A", rough=0.45)
    p += [cyl(x - 1.15, z1 - 1.3, 0.47, 0.04, 1.35, pole, verts=10),
          sphere(x - 1.15, z1 - 1.3, 1.92, 0.13, mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2), seg=14),
          cyl(x - 1.15, z1 - 1.3, 2.02, 0.16, 0.08, pole, r2=0.04, verts=14)]
    return join(p, "dock"), (x - 1.15, 1.92, z1 - 1.3)


def build_boat(x, z):
    """碼頭邊的小帆船（暫定造型）：木頭船身、白色腰線、一根桅杆和三角帆。原點在水線中央，網站讓它上下晃、左右搖"""
    L, W, H = 3.0, 1.15, 0.62  # 長、寬、船舷高
    RISE = 0.15   # 整艘船往上浮的高度：船舷離水面夠高，海浪加上船身晃動才不會淹進船艙
    FLOOR = 0.12  # 船艙底板的高度（抬高前），把船艙裡穿進來的海面蓋掉
    secs, ring = 16, 12
    verts, faces = [], []
    for i in range(secs + 1):
        t = i / secs * 2 - 1                      # -1 船尾、+1 船頭（朝 +z）
        half = W / 2 * (1 - max(0.0, t) ** 2.2) ** 0.6 * (0.9 if t < -0.85 else 1)
        lift = 0.18 * max(0.0, t) ** 3            # 船頭翹起來
        for j in range(ring + 1):
            a = math.pi * j / ring                # 斷面：半圓從左舷繞過船底到右舷
            verts.append((x - math.cos(a) * max(half, 0.01), z + t * L / 2, 0.25 + lift - math.sin(a) * H * (0.4 + 0.6 * half / (W / 2))))
    for i in range(secs):
        for j in range(ring):
            a, b = i * (ring + 1) + j, (i + 1) * (ring + 1) + j
            faces.append((a, b, b + 1, a + 1))
    stern = [j for j in range(ring + 1)]          # 船尾封板
    faces.append(tuple(reversed(stern)))
    p = [mesh_obj(verts, faces, mat("#B5683F"), solidify=0.05, angle=60)]
    # 船艙底板：每個斷面找出船殼在 FLOOR 高度的左右兩點，連成一塊平的木板（往內縮一點，不要穿出船殼）
    fv = []
    for i in range(secs + 1):
        t = i / secs * 2 - 1
        half = W / 2 * (1 - max(0.0, t) ** 2.2) ** 0.6 * (0.9 if t < -0.85 else 1)
        depth = H * (0.4 + 0.6 * half / (W / 2))
        a = math.asin(min(1.0, (0.25 + 0.18 * max(0.0, t) ** 3 - FLOOR) / depth))
        w = max(0.0, math.cos(a) * half - 0.06)
        fv += [(x - w, z + t * L / 2, FLOOR), (x + w, z + t * L / 2, FLOOR)]
    p.append(mesh_obj(fv, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(secs)], mat("#C9A27A", rough=0.9),
                      solidify=0.03))
    p += [tube([(x - s * (W / 2 * (1 - max(0.0, t) ** 2.2) ** 0.6 * (0.9 if t < -0.85 else 1) + 0.01), z + t * L / 2,
                 0.2 + 0.18 * max(0.0, t) ** 3, 0.045) for t in (k / 10 * 2 - 1 for k in range(11))], mat("#F7F4EE"))
          for s in (-1, 1)]                       # 白色腰線
    p += [box(x, z - 0.4, 0.17, W * 0.85, 0.32, 0.06, mat("#D9B07A"), bevel=0.02),  # 座板
          box(x, z + 0.5, 0.17, W * 0.8, 0.3, 0.06, mat("#D9B07A"), bevel=0.02)]
    # 桅杆、帆桁、三角帆、旗：主帆往右後方張開（不要甩到碼頭上）（吃風的樣子），從鏡頭看得到整面帆
    mx, mz = x, z + 0.25
    wood = mat("#8A5A3B")
    swing = 0.75                                  # 帆桁往外甩的角度
    bx, bz = mx + 1.35 * math.sin(swing), mz - 1.35 * math.cos(swing)
    p += [cyl(mx, mz, -0.1, 0.045, 3.0, wood, verts=12),
          tube([(mx, mz, 0.8, 0.035), (bx, bz, 0.8, 0.03)], wood)]
    belly = (mx + bx) / 2 + 0.12, (mz + bz) / 2 + 0.1  # 帆中間鼓起來一點
    p.append(mesh_obj([(mx, mz, 2.8), (mx, mz, 0.86), (bx, bz, 0.84), (belly[0], belly[1], 1.5)],
                      [(0, 1, 3), (1, 2, 3)], mat("#FFF8EC", rough=0.7), solidify=0.03, angle=80))
    p.append(mesh_obj([(mx, mz + 0.06, 2.6), (mx, mz + 0.06, 0.95), (x - 0.4, z + 1.25, 0.62)],
                      [(0, 1, 2)], mat("#9FD3C7", rough=0.7), solidify=0.03))
    p.append(mesh_obj([(mx, mz, 3.0), (mx, mz, 2.74), (mx + 0.35, mz - 0.35, 2.87)], [(0, 1, 2)],
                      mat("#7B4DFF", rough=0.5), solidify=0.03))
    boat = join(p, "mob_boat")
    boat.location.z += RISE                       # Blender 的上方是 z
    return set_origin(boat, x, z, 0.0)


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
# 向日葵圍住葉山的部屋：沿著房子外圍一圈（x0, z0, x1, z1），門口的走道（小路）自動空出來
SUNFLOWER_RING = (-12.9, 2.0, -5.8, 7.3)
SUNFLOWER_GAP = (0.5, 1.1)  # 相鄰兩株的間距範圍：忽疏忽密，像自己長出來的
SUNFLOWER_MIN = 0.5         # 任兩株至少隔這麼遠，花盤才不會撞在一起
SUNFLOWER_JITTER = 0.25     # 偏離圍籬線多遠
# 向日葵用自己的亂數：調整它們時，島上其他東西（樹、灌木…）的隨機結果不會跟著洗牌
sun_rng = random.Random(20261210)


def sunflower_spots():
    """沿著圍籬一圈、間距隨機地取點，偶爾旁邊多長一株湊成一小叢；
    碰到小路、大樹樹幹、太靠沙灘或離別株太近就跳過。回傳 [(x, z, 高度)]"""
    x0, z0, x1, z1 = SUNFLOWER_RING
    corners = [(x0, z1), (x0, z0), (x1, z0), (x1, z1)]  # 從左前角繞到右前角，前面那一邊最後補
    corners.append(corners[0])
    spots = []

    def plant(x, z):
        if path_dist((x, z)) < 0.9 or math.hypot(x - BIG_TREE[0], z - BIG_TREE[1]) < 0.8 * BIG_TREE_SCALE \
                or signed_dist((x, z), OUTLINE) - GRASS_FROM < 0.7:  # 小路、大樹樹幹、沙灘邊都跳過
            return
        if any(math.hypot(x - sx, z - sz) < SUNFLOWER_MIN for sx, sz, _ in spots):
            return
        front = z > z1 - 0.5
        # 前排矮，才看得到店面；偶爾冒出一株特別矮或特別高的
        lo, hi = (0.8, 1.35) if front else (1.2, 2.1)
        h = sun_rng.uniform(lo, hi) * sun_rng.choice((1.0, 1.0, 1.0, 0.75, 1.15))
        spots.append((x, z, h))

    for (ax, az), (bx, bz) in zip(corners, corners[1:]):
        L = math.hypot(bx - ax, bz - az)
        t = sun_rng.uniform(0, SUNFLOWER_GAP[1])
        while t < L:
            x = ax + (bx - ax) * t / L + sun_rng.uniform(-SUNFLOWER_JITTER, SUNFLOWER_JITTER)
            z = az + (bz - az) * t / L + sun_rng.uniform(-SUNFLOWER_JITTER, SUNFLOWER_JITTER)
            plant(x, z)
            if sun_rng.random() < 0.25:  # 旁邊多長一株
                a = sun_rng.uniform(0, 2 * math.pi)
                plant(x + 0.55 * math.cos(a), z + 0.55 * math.sin(a))
            t += sun_rng.uniform(*SUNFLOWER_GAP)
    return spots


def build_sunflower(i, x, z, h):
    """一株向日葵（原點在莖的底部），花盤是它的子物件，網站讓莖擺、花盤點頭。
    每株的歪斜、葉子、花盤大小和朝向都不一樣"""
    r = sun_rng
    stem_m, leaf_m = mat("#4F9447"), mat("#63AA55")
    petal_m, seed_m = mat("#FFC93C", "sunflower_petal", rough=0.6), mat("#6B3F1F", rough=0.95)
    y0 = ground(x, z)
    lx, lz = r.uniform(-0.15, 0.15), r.uniform(-0.1, 0.15)  # 莖往哪邊歪
    tx, tz = x + lx, z + lz
    stem = [tube([(x, z, y0 - 0.05, 0.05), (x + lx * 0.3 + r.uniform(-0.04, 0.04), z + lz * 0.3, y0 + h * 0.5, 0.042),
                  (tx, tz, y0 + h, 0.035)], stem_m)]
    n_leaf = r.choice((2, 2, 3))
    for k in range(n_leaf):
        f = 0.3 + k * 0.5 / n_leaf + r.uniform(-0.05, 0.05)
        stem.append(leaf(x + lx * f, z + lz * f, y0 + h * f, r.uniform(0.26, 0.38), leaf_m,
                         yaw=r.uniform(0, 2 * math.pi), pitch=r.uniform(0.25, 0.5)))
    stem = set_origin(join(stem, f"sunflower_{i}"), x, z, y0)
    # 花盤：大致朝前（+z），褐色圓盤＋兩圈黃色花瓣
    s = r.uniform(0.8, 1.15)
    hy = y0 + h + 0.05
    disc = cyl(tx, tz, hy, 0.2 * s, 0.08, seed_m, verts=24, rot=(math.pi / 2, 0, 0), bevel=0.03)
    disc.location = B(tx, tz, hy)
    petals = []
    for ring, (n, rr, off) in enumerate(((12, 0.3, 0.0), (12, 0.27, math.pi / 12))):
        for k in range(n):
            a = 2 * math.pi * k / n + off
            petals.append(sphere(tx + math.cos(a) * rr * s, tz - 0.01 - ring * 0.02, hy + math.sin(a) * rr * s, 0.5 * s,
                                 petal_m, scale=(0.1, 0.025, 0.24), rot=(0, -a + math.pi / 2, 0), seg=7))
    head = join([disc] + petals, f"sunflower_{i}_head")
    head.rotation_euler = (math.radians(r.uniform(-35, -5)), 0, math.radians(r.uniform(-35, 35)))
    head.parent = stem
    head.matrix_parent_inverse = stem.matrix_world.inverted()
    return stem


def build_gull():
    """海鷗：身體一個物件，兩片翅膀是它的子物件（原點在肩膀），網站讓翅膀繞著肩膀上下拍"""
    white, grey = mat("#FFFFFF", rough=0.6), mat("#DDE3EA", rough=0.6)
    body = join([sphere(0, 0, 0, 0.5, white, scale=(0.22, 0.6, 0.2), seg=16),
                 sphere(0, -0.33, 0.05, 0.1, white, seg=12),
                 cyl(0, -0.48, 0.0, 0.035, 0.12, mat("#FFB347", rough=0.5), r2=0.0, verts=10, rot=(-math.pi / 2, 0, 0)),
                 sphere(0, 0.3, 0.02, 0.5, white, scale=(0.16, 0.22, 0.05), seg=12)], "mob_gull")  # 尾巴
    for s, side in ((-1, "l"), (1, "r")):
        # 翅膀從身體裡面長出來（內側埋進身體），翅尖灰一點
        wing = join([sphere(s * 0.45, 0.02, 0.06, 0.5, white, scale=(0.85, 0.28, 0.035), seg=16),
                     sphere(s * 0.74, 0.04, 0.063, 0.5, grey, scale=(0.18, 0.15, 0.03), seg=12)], f"mob_gull_wing_{side}")
        set_origin(wing, s * 0.08, 0.0, 0.06)
        wing.parent = body
        wing.matrix_parent_inverse = body.matrix_world.inverted()
    return body


def build_lamps(blocked):
    """沿著小路每隔一段放路燈（路的一邊被擋住就放另一邊），回傳位置給網站夜晚點燈用"""
    lamps, positions = [], []
    pole, glow = mat("#3A3F4A", rough=0.45), mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2)

    def ok(x, z):
        return all(math.hypot(x - px, z - pz) > 2.2 for px, pz in positions) and \
            all(math.hypot(x - bx, z - bz) > br for bx, bz, br in blocked) and \
            math.hypot(x - PLAZA[0], z - PLAZA[1]) > PLAZA_R - 0.3

    for path in PATHS:
        for a, b in zip(path, path[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            nx, nz = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
            for k in range(1, math.ceil(L / 3.4)):
                t = k * 3.4 / L
                cx, cz = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                spot = next(((cx + nx * s, cz + nz * s) for s in (1, -1) if ok(cx + nx * s, cz + nz * s)), None)
                if not spot:
                    continue
                x, z = spot
                y = ground(x, z)
                lamps += [cyl(x, z, y - 0.05, 0.12, 0.2, pole, r2=0.08, verts=16),
                          cyl(x, z, y, 0.05, 1.85, pole, verts=12),
                          sphere(x, z, y + 2.0, 0.17, glow, seg=16),
                          cyl(x, z, y + 2.13, 0.2, 0.1, pole, r2=0.05, verts=16)]
                positions.append((x, z))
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
    "breakout": [(0, 0, 3.6, 3.2), (-2.25, 0.6, 0.6, 0.6), (2.55, 0.4, 1.2, 1.6)],  # 樓、瓦斯桶、機器人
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
}
EDGE_MARGIN = 1.2  # 離崖邊、沙灘至少這麼遠
BIG_TREE_SCALE = 1.45  # 大樹整棵放大的倍數
BIG_TREE = (-11.2, 1.5, 3.4 * BIG_TREE_SCALE)  # 葉山的部屋後面的大樹：x, z, 樹冠半徑（樹冠底下不種別的樹）

# 史萊姆散步的路線：繞著廣場外圍一大圈（閉合曲線的控制點），沿途不種樹、不放路燈
SLIME_LOOP = [(-3.6, -1.6), (-3.0, -2.9), (-1.7, -1.9), (1.7, -1.9), (3.2, -2.9), (4.9, -1.6), (4.1, 1.2), (3.8, 4.4),
              (3.2, 7.6), (1.2, 9.6), (-0.8, 9.6), (-1.4, 7.6), (-1.4, 5.2), (-3.4, 4.4), (-3.7, 1.4)]
SLIME_ROOM = 0.8  # 史萊姆有一個身體寬：路線兩邊要留這麼多空間


def slime_walk(step=0.4):
    """把控制點連成平滑的閉合曲線（Catmull-Rom），每隔約 step 取一點"""
    pts, n = [], len(SLIME_LOOP)
    for i in range(n):
        p0, p1, p2, p3 = (SLIME_LOOP[(i + k) % n] for k in (-1, 0, 1, 2))
        seg = max(2, round(math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step))
        for k in range(seg):
            t = k / seg
            pts.append(tuple(0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
                                    + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3) for c in (0, 1)))
    return pts


def check_footprints():
    """建築要完整坐在同一層地上、離邊緣有餘裕，看起來才不會像要掉下去；向日葵、史萊姆的路也一併檢查"""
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
    for i, (x, z, _) in enumerate(SUNFLOWERS):
        if signed_dist((x, z), OUTLINE) - GRASS_FROM < 0.6 or signed_dist((x, z), TERRACE) > -1.0:
            problems.append(f"向日葵 {i} ({x:.2f}, {z:.2f}) 太靠邊")
    for x, z in SLIME_PATH:
        if signed_dist((x, z), OUTLINE) - GRASS_FROM < 0.5 or signed_dist((x, z), TERRACE) > -0.9:
            problems.append(f"史萊姆的路 ({x:.2f}, {z:.2f}) 太靠邊")
        boxes = [(bid, SPOTS[bid][0] + ox, SPOTS[bid][1] + oz, w, d) for bid, parts in FOOTPRINTS.items()
                 for ox, oz, w, d in parts] + [(gid, *g) for gid, g in GARDENS.items()] + [("stairs", 0, -3.9, 2.2, 2.0)]
        for what, bx, bz, w, d in boxes:
            if abs(x - bx) < w / 2 + SLIME_ROOM and abs(z - bz) < d / 2 + SLIME_ROOM:
                problems.append(f"史萊姆的路 ({x:.2f}, {z:.2f}) 撞到 {what}")
    if problems:
        raise SystemExit("擺放有問題：\n" + "\n".join(problems))


SUNFLOWERS = sunflower_spots()
SLIME_PATH = slime_walk()
check_footprints()
anchors = {}
RING = {"breakout": 3.2, "sigiroll": 2.3, "lot": 3.0, "blog": 3.0, "ninmei": 3.0, "news": 1.6}  # 選取圈半徑
_, anchors["breakout"], neon_light = arcade.build_arcade(*SPOTS["breakout"], ground(*SPOTS["breakout"]))
_, anchors["sigiroll"] = build_tower(*SPOTS["sigiroll"])
_, anchors["lot"] = build_lot(*SPOTS["lot"])
_, anchors["blog"] = room.build_room(*SPOTS["blog"], ground(*SPOTS["blog"]))
room.build_big_tree(BIG_TREE[0], BIG_TREE[1], ground(*BIG_TREE[:2]), BIG_TREE_SCALE)
_, anchors["ninmei"] = build_hangar(*SPOTS["ninmei"])
_, anchors["news"] = build_board(*SPOTS["news"])
build_plaza()
_, dock_lamp = build_dock(ROOM_FRONT[0], DOCK_FROM, DOCK_TO)
build_boat(ROOM_FRONT[0] + 2.3, DOCK_TO - 1.6)
_, scarecrow_at = build_field(*FIELD)
for i, (x, z, h) in enumerate(SUNFLOWERS):
    build_sunflower(i, x, z, h)
build_gull()

# 不能種樹、放路燈的地方：每棟建築佔的地（外接圓再加一點）、稻草人的田、向日葵、史萊姆的路、階梯、大樹
blocked = [(SPOTS[bid][0] + ox, SPOTS[bid][1] + oz, math.hypot(w, d) / 2 + 0.6)
           for bid, parts in FOOTPRINTS.items() for ox, oz, w, d in parts] + [
    (gx, gz, math.hypot(w, d) / 2 + 0.4) for gx, gz, w, d in GARDENS.values()] + [
    (x, z, 0.5) for x, z, _ in SUNFLOWERS] + [(0, -4, 1.6), BIG_TREE]
_, lamp_positions = build_lamps(blocked + [(x, z, SLIME_ROOM) for x, z in SLIME_PATH])
lamp_positions.append(tuple(round(v, 2) for v in dock_lamp))
build_nature(blocked + [(x, z, SLIME_ROOM + 0.3) for x, z in SLIME_PATH] + [(x, z, 0.8) for x, _, z in lamp_positions])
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
    "dock": [ROOM_FRONT[0], DOCK_TO],
    "slimeWalk": [[r2(x), r2(z)] for x, z in SLIME_PATH],
    "scarecrow": [r2(scarecrow_at[0]), r2(scarecrow_at[2]), r2(scarecrow_at[1])],
    "neonLight": [r2(neon_light[0]), r2(neon_light[1]), r2(neon_light[2])],
}
(OUT_DIR / "island.json").write_text(json.dumps(data, ensure_ascii=False))
print("ISLAND BUILT", {o.name: len(o.data.polygons) for o in SCENE.objects
                       if o.type == "MESH" and not o.name.startswith("sunflower")})
