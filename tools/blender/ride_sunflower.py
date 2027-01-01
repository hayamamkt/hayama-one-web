"""向日葵島：緩緩起伏的丘陵，一片片向日葵花田（每一朵都朝南，對著海、對著陽光），
紅色穀倉和穀倉塔、一捆捆乾草，丘頂上一座白色風車，葉片一直轉。西邊有個小池塘。

路網：碼頭上來的廣場是三岔路口，左邊是花田間的泥土小路、中間直直爬上風車、右邊經過農場；
三條路最後都在丘頂會合。

騎完一圈（花田小路、農場路）三分多鐘。

物件：terrain、roads、lake（池塘）、dock、mob_boat、windmill、spin_z_windmill（風車葉片）、barn、village、hay；
向日葵、樹、花、石頭在 sunflower.plants.glb（GPU instancing）
"""
import bpy, math, random
from mathutils import Vector, noise
from common import hex_rgba
from kit import box, cyl, join, mat, mesh_obj, set_origin, sphere, tube
from harbor import build_boat, build_dock
from ride_green import Greenery, grass_mask, shop_spot
from ride_kit import (COLORS, GRASS_FROM, LEVEL_GRASS, Island, clear_scene, dock_for, ellipse, export, flat_water,
                      grow, house, inland, mix, polar_coast, rock_templates, shore, smoothstep, template)

S = 4.3   # 第一版的島太小（一圈不到一分鐘），整座島的水平尺寸放大這麼多倍（一圈三分多鐘）；丘陵的高度另外調


def P(x, z):
    """第一版的座標 → 放大後的座標"""
    return (x * S, z * S)


ISLAND_R = P(47.0, 43.0)
HILL = P(0.0, -12.0)
POND = (*P(-17.0, 3.0), 4.5 * S, 3.2 * S)   # 池塘：中心、半徑（x, z）
WINDMILL = P(6.0, -15.0)
BARN = P(26.0, 5.0)
# 花田：中心、半寬（x）、半深（z）、轉角
FIELDS = [(*P(cx, cz), hw * S, hd * S, rot) for cx, cz, hw, hd, rot in
          [(-13.0, 15.0, 6.5, 3.6, 0.15), (12.0, 15.5, 6.0, 3.4, -0.1), (-17.0, -7.0, 6.0, 4.0, 0.35),
           (17.0, -6.0, 5.0, 3.2, -0.3), (30.0, 24.0, 4.0, 2.6, -0.5)]]
ROW = 1.3   # 花田一排排的間距

coast_r, coast_dist, OUTLINE = polar_coast(ISLAND_R, [(0.04, 2, 0.5), (0.03, 5, 1.7), (0.015, 9, 0.9)])
DOCK = dock_for(coast_r)


def hills(x, z):
    """丘陵：中間一座大的（風車在上面），東北、西北各一座小的，再加一點起伏"""
    def bump(cx, cz, h, r):
        return h * math.exp(-(math.hypot(x - cx, z - cz) / r) ** 2)
    return (bump(*HILL, 11.0, 20.0 * S) + bump(*P(-27.0, -17.0), 4.5, 12.0 * S) + bump(*P(28.0, -14.0), 4.0, 12.0 * S)
            + 1.2 * noise.noise(Vector((x * 0.025, z * 0.025, 11.0))))


def base(x, z):
    s = coast_dist(x, z)
    if s < GRASS_FROM:
        return shore(s)
    return shore(s) + hills(x, z) * inland(s, 20)


def pond_e(x, z):
    return math.hypot((x - POND[0]) / POND[2], (z - POND[1]) / POND[3])


# 池塘的水面：比池邊最低的地方再低一點，才不會浮在半空中
POND_Y = min(base(POND[0] + 1.25 * POND[2] * math.cos(a), POND[1] + 1.25 * POND[3] * math.sin(a))
             for a in (2 * math.pi * k / 24 for k in range(24))) - 0.15


def natural(x, z):
    h = base(x, z)
    e = pond_e(x, z)
    if e < 1.25:
        h = h + (POND_Y - 0.7 - h) * smoothstep((1.25 - e) / 0.3)
    return h


def in_field(x, z, margin=0.0):
    """在哪塊花田裡（回傳花田，不在就 None）"""
    for f in FIELDS:
        cx, cz, hw, hd, rot = f
        c, s = math.cos(rot), math.sin(rot)
        dx, dz = x - cx, z - cz
        u, v = dx * c - dz * s, dx * s + dz * c
        if abs(u) < hw + margin and abs(v) < hd + margin:
            return f
    return None


# ---------------------------------------------------------------- 路網

DOCK_END = (DOCK[0], DOCK[2] - 1.0)
NODES = {"square": P(0.0, 22.0), "hill": P(0.0, -8.0)}
EDGES = [
    ("pier", "dock", "square", "road", "harbor",
     # 中途多一個點：控制點的間距一短一長（12 接 85），曲線會在碼頭出來的地方折出一個 Z 字
     [DOCK_END, (DOCK[0], DOCK[1] - 0.5), (DOCK[0] - 1.5, DOCK[1] - 12.0), (DOCK[0] - 1.2, DOCK[1] - 40.0),
      NODES["square"]]),
    ("field", "square", "hill", "trail", "field",
     [NODES["square"], P(-12.0, 24.5), P(-20.0, 22.5), P(-26.0, 18.0), P(-31.0, 11.0), P(-33.0, 4.0),
      P(-32.0, -3.0), P(-30.0, -10.0), P(-24.0, -15.5), P(-17.0, -18.0), NODES["hill"]]),
    ("windmill", "square", "hill", "road", "windmill",
     [NODES["square"], P(3.0, 13.0), P(-2.0, 4.0), P(2.0, -2.0), NODES["hill"]]),
    ("farm", "hill", "square", "road", "farm",
     [NODES["hill"], P(16.0, -17.0), P(24.0, -14.5), P(30.0, -9.0), P(33.0, -1.0), P(33.0, 6.0), P(30.0, 13.0),
      P(25.0, 19.0), P(18.0, 22.5), P(11.0, 24.5), NODES["square"]]),
]


# ---------------------------------------------------------------- 地形顏色

SOIL = (hex_rgba("#A98559"), hex_rgba("#8E6E48"))
MEADOW = (hex_rgba("#9CCB6A"), hex_rgba("#B3D477"))


def terrain_color(isl):
    col = COLORS

    def color(x, z, y):
        n = noise.noise(Vector((x * 0.1, z * 0.1, 2.0)))
        if y < 0.05:
            return col["deep"]
        if pond_e(x, z) < 1.0 and y < POND_Y:
            return col["lakebed"]
        if y < LEVEL_GRASS - 0.25 and coast_dist(x, z) < GRASS_FROM + 1.0:  # 沙灘只在海邊，內陸的低窪處還是草地
            return mix(col["sand"], col["sand2"], 0.5 + 0.5 * n)
        green = mix(*MEADOW, 0.5 + 0.5 * n)
        f = in_field(x, z, 0.6)
        if f:  # 花田：一排排的土
            cx, cz, _, _, rot = f
            v = (x - cx) * math.sin(rot) + (z - cz) * math.cos(rot)
            stripe = 0.5 + 0.5 * math.cos(2 * math.pi * v / ROW)
            green = mix(green, mix(*SOIL, stripe), 0.55 if in_field(x, z) else 0.25)
        return isl.shoulder(x, z, green, col["shoulder"])

    return color


# ---------------------------------------------------------------- 地標

def build_windmill(x, z, y):
    """白色的荷蘭風車：八角形的塔身往上漸細、深色的帽子，正面（朝南）四片葉子。
    葉片另外是一個物件（spin_z_windmill），原點在軸心，網站讓它繞著 z 軸轉"""
    white, dark = mat("#F2EBDD", rough=0.7), mat("#5B4A44", rough=0.6)
    H = 6.0
    p = [cyl(x, z, y - 0.5, 2.1, 0.8, mat("#BDB6A8"), verts=8, bevel=0.05),
         cyl(x, z, y + 0.3, 1.7, H, white, r2=1.05, verts=8),
         cyl(x, z, y + 0.3 + H, 1.25, 1.3, dark, r2=0.15, verts=8),
         box(x, z + 1.62, y + 0.3, 0.8, 0.2, 1.4, mat("#8A5A3B"), bevel=0.03)]       # 門
    for k, wy in enumerate((2.6, 4.4)):  # 窗
        p.append(box(x, z + 1.48 - 0.25 * k, y + wy, 0.5, 0.12, 0.6, mat("#BFE3F2", "window", rough=0.2), bevel=0.02))
    hub = (x, z + 1.35, y + H + 0.5)
    p.append(cyl(x, z + 0.6, hub[2] - 0.12, 0.16, 0.9, dark, verts=10, rot=(math.pi / 2, 0, 0)))  # 軸
    join(p, "windmill")

    hx, hz, hy = hub
    sail = mat("#FFF6EA", rough=0.8)
    wood = mat("#8A5A3B", rough=0.7)
    b = [sphere(hx, hz, hy, 0.28, dark, seg=12)]
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        b.append(tube([(hx, hz + 0.05, hy, 0.07), (hx + 3.8 * c, hz + 0.05, hy + 3.8 * s, 0.05)], wood, res=6))
        # 帆：葉梁一側的一片布，上面幾道橫木
        r0, r1, w = 0.7, 3.6, 0.7
        quad = [(hx + r * c - o * s, hz + 0.12, hy + r * s + o * c) for r, o in ((r0, 0.08), (r1, 0.08), (r1, w), (r0, w))]
        b.append(mesh_obj(quad, [(0, 1, 2, 3)], sail, solidify=0.04, angle=30))
        for r in (1.2, 2.0, 2.8):
            b.append(tube([(hx + r * c - 0.05 * s, hz + 0.16, hy + r * s + 0.05 * c, 0.025),
                           (hx + r * c - (w + 0.05) * s, hz + 0.16, hy + r * s + (w + 0.05) * c, 0.025)], wood, res=4))
    set_origin(join(b, "spin_z_windmill"), hx, hz, hy)


def build_barn(x, z, y):
    """紅色穀倉：腰折的大屋頂、白色的門框和交叉的門板，旁邊一座穀倉塔"""
    red, white, roof = mat("#B8473A", rough=0.75), mat("#F7F4EE", rough=0.6), mat("#5B4A44", rough=0.7)
    W, D, H = 6.0, 4.6, 2.8
    p = [box(x, z, y - 0.3, W, D, H + 0.3, red, bevel=0.04)]
    # 屋頂：斷面是五個點的折線（兩段坡），沿 z 拉長；前後的山牆也是紅色
    prof = [(-W / 2 - 0.25, H - 0.1), (-W / 2 * 0.62, H + 1.45), (0.0, H + 2.15), (W / 2 * 0.62, H + 1.45),
            (W / 2 + 0.25, H - 0.1)]
    v, f = [], []
    for dz in (-D / 2 - 0.3, D / 2 + 0.3):
        v += [(x + px, z + dz, y + py) for px, py in prof]
    for i in range(4):
        f.append((i, i + 1, i + 6, i + 5))
    p.append(mesh_obj(v, f, roof, solidify=0.12, angle=20))
    for dz in (-D / 2, D / 2):
        gable = [(x + px * 0.97, z + dz, y + min(py, H + 2.05)) for px, py in prof[1:4]] + [(x + W / 2, z + dz, y + H),
                                                                                         (x - W / 2, z + dz, y + H)]
        p.append(mesh_obj(gable, [(4, 0, 1, 2, 3)], red, solidify=0.06, angle=20))
    # 門：白框、交叉的門板
    dz = z + D / 2 + 0.04
    p += [box(x, dz, y, 2.4, 0.08, 2.2, white, bevel=0.02), box(x, dz + 0.03, y + 0.08, 2.1, 0.08, 2.0, red, bevel=0.01),
          tube([(x - 1.0, dz + 0.1, y + 0.15, 0.06), (x + 1.0, dz + 0.1, y + 2.0, 0.06)], white, res=6),
          tube([(x + 1.0, dz + 0.1, y + 0.15, 0.06), (x - 1.0, dz + 0.1, y + 2.0, 0.06)], white, res=6),
          box(x, dz, y + H + 0.6, 0.9, 0.1, 0.8, mat("#BFE3F2", "window", rough=0.2), bevel=0.02)]  # 閣樓的窗
    # 穀倉塔
    sx, sz = x + W / 2 + 1.5, z - 0.6
    p += [cyl(sx, sz, y - 0.3, 1.15, 6.6, mat("#D8D2C6", rough=0.6), verts=24),
          sphere(sx, sz, y + 6.3, 1.18, mat("#8E9AA6", rough=0.4), scale=(1, 1, 0.7), seg=20)]
    for k in range(4):
        p.append(cyl(sx, sz, y + 1.2 + k * 1.4, 1.17, 0.1, mat("#A59F94"), verts=24))
    return join(p, "barn")


def sunflower_template(seed):
    """一朵向日葵（在原點，朝 +z）：跟本島的（sunflower.ts）同一個樣子的省面版，兩圈尖花瓣、深褐花盤、四片葉子。
    花田裡有幾千朵，一朵只用一百多個三角形；之後用 scatter 種下去"""
    rnd = random.Random(seed)
    stem, leaf = mat("#4F8F3A", rough=0.8), mat("#4E8B3A", rough=0.8)
    top, r = 1.45, 0.34
    p = [cyl(0, 0, 0, 0.032, top, stem, verts=4)]
    for ring, (n, length, z, color) in enumerate(((11, r, 0.03, "#E8920F"), (11, r * 0.92, 0.055, "#FFBE22"))):
        v, f = [], []
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * ring) / n + rnd.uniform(-0.08, 0.08)
            c, s, w = math.cos(a), math.sin(a), 0.062
            root, mid, tip = 0.1, length * 0.62, length * rnd.uniform(0.94, 1.08)
            i = len(v)
            v += [(root * c, z, top + root * s), (mid * c - w * s, z + 0.015, top + mid * s + w * c),
                  (tip * c, z - 0.03, top + tip * s), (mid * c + w * s, z + 0.015, top + mid * s - w * c)]
            f.append((i, i + 1, i + 2, i + 3))
        p.append(mesh_obj(v, f, mat(color, "sunflower_petal" if ring else "sunflower_petal_back", rough=0.6)))
    p.append(cyl(0, 0.03, top, 0.155, 0.05, mat("#5A3418", rough=0.95), r2=0.12, verts=9, rot=(math.pi / 2, 0, 0)))
    for k, y in enumerate((0.45, 0.7, 0.92, 1.1)):  # 互生的葉子，越上面越小
        a, size = 2.4 * k + rnd.uniform(-0.4, 0.4), 0.34 - 0.05 * k
        c, s = math.cos(a), math.sin(a)
        v = [(0.02 * c, 0.02 * s, y), (0.5 * size * c - 0.4 * size * s, 0.5 * size * s + 0.4 * size * c, y + 0.07),
             (size * c, size * s, y - 0.03), (0.5 * size * c + 0.4 * size * s, 0.5 * size * s - 0.4 * size * c, y + 0.07)]
        p.append(mesh_obj(v, [(0, 1, 2, 3)], leaf))
    return template(p)


# ---------------------------------------------------------------- 組裝

def build():
    clear_scene()
    random.seed(20261213)
    isl = Island(natural, coast_dist, DOCK, NODES, EDGES)
    isl.check()
    h = isl.height
    shop = shop_spot(isl)
    isl.build_terrain(terrain_color(isl), ISLAND_R[0] * 1.15, ISLAND_R[1] * 1.18, step=1.4)
    isl.build_roads(trail="#C9A779")
    flat_water(ellipse(POND[0], POND[1], POND[2] * 1.12, POND[3] * 1.12, n=40), POND_Y)
    _, dock_lamp = build_dock(*DOCK)
    boat = (DOCK[0] + 2.3, DOCK[2] - 1.6)
    build_boat(*boat)
    # 風車和穀倉照原本的比例做好再放大：島變大了，要從遠處就看得到
    wy = h(*WINDMILL)
    build_windmill(*WINDMILL, wy)
    g = 1.7
    grow(bpy.data.objects["windmill"], *WINDMILL, wy, g)
    blades = bpy.data.objects["spin_z_windmill"]
    hub = blades.matrix_world.translation.copy()  # Blender 座標
    grow(blades, *WINDMILL, wy, g)
    set_origin(blades, WINDMILL[0] + (hub.x - WINDMILL[0]) * g, WINDMILL[1] + (-hub.y - WINDMILL[1]) * g,
               wy + (hub.z - wy) * g)
    by = h(*BARN)
    grow(build_barn(*BARN, by), *BARN, by, 1.3)

    # 廣場邊的人家
    village = []
    isl.blocked += [(*WINDMILL, 5.5), (BARN[0] + 1.5, BARN[1], 8.0), (*boat, 2.0)]
    for _ in range(40):
        if len(isl.blocked) >= 5 + 10:
            break
        hx = random.uniform(-24, 24)
        hz = NODES["square"][1] + random.uniform(3.0, 18.0)
        w, d, hh = random.uniform(2.2, 2.8), random.uniform(1.8, 2.1), random.uniform(1.4, 1.8)
        r = math.hypot(w, d) / 2
        if not isl.free(hx, hz, r, shore_gap=4.0):
            continue
        village += house(hx, hz, h(hx, hz), w, d, hh, random.uniform(-0.3, 0.3),
                         random.choice(["#FFF6EA", "#F7EBD3"]), random.choice(["#3E8E86", "#D9813A", "#4F86B8"]))
        isl.blocked.append((hx, hz, r + 0.8))
    join(village, "village")
    bare = [(x, z, r - 0.9) for x, z, r in isl.blocked]  # 屋子底下不長草

    # 打卡點（明信片）：風車；從南邊低低地看花田（向日葵都朝南）；紅色穀倉
    isl.spot("windmill", (WINDMILL[0], wy + 6.0, WINDMILL[1]), WINDMILL, back=12.0, up=2.6, aim=0.5,
             parts=["windmill", "spin_z_windmill"])
    field = P(-13.0, 15.0)
    isl.spot("field", (field[0], h(*field) + 1.0, field[1]), P(-12.0, 24.5), back=5.0, up=1.8, aim=0.7, clear=False)
    isl.spot("barn", (BARN[0], by + 4.0, BARN[1]), P(33.0, 4.0), back=8.0, up=2.6, aim=0.55, parts=["barn"])

    def wet(x, z):
        return pond_e(x, z) < 1.4

    green = Greenery(isl, wet)

    # 向日葵：花田裡一排排種，每朵都朝南（偶爾歪一點）
    sunflower = [sunflower_template(seed) for seed in range(3)]
    k = 0
    for cx, cz, hw, hd, rot in FIELDS:
        c, s = math.cos(rot), math.sin(rot)
        v = -hd + ROW / 2
        while v < hd:
            u = -hw + 0.5
            while u < hw:
                ju, jv = u + random.uniform(-0.2, 0.2), v + random.uniform(-0.15, 0.15)
                x, z = cx + ju * c + jv * s, cz - ju * s + jv * c
                if isl.free(x, z, 0.1, wet, shore_gap=2.5) and random.random() < 0.93:
                    green.put(sunflower[k % 3], x, z, random.uniform(0.95, 1.3), random.uniform(-0.35, 0.35), sink=0.05)
                    green.room.add(x, z, 0.3)
                    k += 1
                u += 0.85
            v += ROW

    # 乾草捆：穀倉旁邊的草地上
    hay = []
    gold = mat("#E2C065", rough=0.9)
    for _ in range(300):
        if len(hay) >= 24:
            break
        x, z = BARN[0] + random.uniform(-25, 25), BARN[1] + random.uniform(8, 32)
        if isl.free(x, z, 0.8, wet) and green.room.ok(x, z, 1.4):
            green.room.add(x, z, 1.0)
            hay.append(cyl(x, z, h(x, z) - 0.05, 0.55, 1.1, gold, verts=20, rot=(0, math.pi / 2, random.uniform(0, math.pi)),
                           bevel=0.06))
    join(hay, "hay")

    # 樹：沿著海邊、池塘邊一圈，內陸零星幾棵；丘頂留給風車；沙灘邊幾叢棕櫚
    count = 0
    for _ in range(32000):
        if count >= 950:
            break
        x, z = random.uniform(-ISLAND_R[0], ISLAND_R[0]), random.uniform(-ISLAND_R[1], ISLAND_R[1])
        if h(x, z) > 9.0:
            continue
        edge = coast_dist(x, z) < 30 or pond_e(x, z) < 2.2
        grove = 0.5 + 0.5 * noise.noise(Vector((x * 0.03, z * 0.03, 4.0)))
        if random.random() < (0.8 if edge else 0.25) * grove:
            kind = "blossom" if random.random() < 0.05 else random.choice(("leafy", "birch", "birch"))
            count += green.tree(kind, x, z, random.uniform(0.8, 1.3), gap=1.6)
    green.palms(coast_r, DOCK, 70)

    # 沙灘上的石頭、路邊的灌木和花（花田裡不種）
    rocks = rock_templates(["#B9B4AA", "#A39E95"])
    for _ in range(120):
        a = random.uniform(0, 2 * math.pi)
        r = coast_r(a) + random.uniform(-2.5, 0.6)
        x, z = r * math.cos(a), r * math.sin(a)
        if abs(x - DOCK[0]) > 4 or z < 0:
            green.put(random.choice(rocks), x, z, random.uniform(0.3, 0.7))
    green.meadow(280, 380, skip=lambda x, z: in_field(x, z, 0.8))
    green.done()

    export("sunflower")
    isl.write_json("sunflower", OUTLINE, boat, [dock_lamp], shop=shop, scenery={"trees": green.trees},
                   grass=grass_mask(isl, "sunflower", bare, lambda x, z: wet(x, z) or bool(in_field(x, z, 0.4))))
