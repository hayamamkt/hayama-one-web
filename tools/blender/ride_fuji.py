"""富士山島：島中間一座富士山，環山公路繞一圈，東北邊岔出一條爬上五合目的碎石山路，東南邊有一條海岸公路；
西邊有湖（湖裡站著一座鳥居）和湖畔的小村，南邊碼頭旁一個小村子、紅色鳥居，東南的山腳一座五重塔。
騎完環山公路一圈三分多鐘，繞去海岸公路、爬上五合目要四分鐘左右。

物件：terrain、roads、lake、dock、mob_boat、torii、lake_torii、pagoda、hut、village；
樹、花、石頭在 fuji.plants.glb（GPU instancing）
"""
import math, random
from mathutils import Vector, noise
from kit import box, cyl, join, mat, pine_tree, round_tree, set_origin, sphere, tube
from harbor import build_boat, build_dock
from ride_kit import (COLORS, GRASS_FROM, LEVEL_GRASS, Island, Spacing, clear_scene, dock_for, ellipse, export,
                      flat_water, flower_templates, house, inland, mix, polar_coast, rock_templates, scatter, shore,
                      smoothstep, tree_templates)

K = 1.3                     # 第二次放大：水平尺寸再乘這麼多（一圈從兩分鐘拉到三分多鐘）；高度只放大一點
ISLAND_R = (170.0 * K, 156.0 * K)   # 島的半徑（x, z）
FUJI = (0.0, -20.0 * K)     # 富士山山頂
FUJI_H, FUJI_R = 60.0, 105.0 * K
CRATER = 7.0 * K            # 火口半徑
LAKE = (-132.0 * K, -20.0 * K, 15.0 * K, 26.0 * K)  # 湖：中心、半徑（x, z）
LAKE_Y = 1.0
SNOW_Y = 44.0
RING_R = 100.0 * K             # 環山公路離山頂多遠

coast_r, coast_dist, OUTLINE = polar_coast(ISLAND_R, [(0.05, 3, 0.7), (0.035, 5, 2.1), (0.02, 11, 0.4)])
DOCK = dock_for(coast_r)


def fuji_h(x, z):
    """富士山：下凹的圓錐，越往山腳越平緩；山頂有個淺淺的火口；再加一圈寬寬的山麓"""
    r = math.hypot(x - FUJI[0], z - FUJI[1])
    a = math.atan2(z - FUJI[1], x - FUJI[0])
    rr = r * (1 + 0.03 * math.sin(4 * a + 1) + 0.02 * math.sin(7 * a))  # 不要太完美的圓
    lip = FUJI_H * (1 - CRATER / FUJI_R) ** 1.8
    if rr < CRATER:
        h = lip - 3.5 * (1 - (rr / CRATER) ** 2)
    else:
        h = FUJI_H * max(0.0, 1 - rr / FUJI_R) ** 1.8
    return h + 4.0 * math.exp(-(r / (120 * K)) ** 2)


def lake_e(x, z):
    """湖的橢圓距離：< 1 在湖裡"""
    return math.hypot((x - LAKE[0]) / LAKE[2], (z - LAKE[1]) / LAKE[3])


def natural(x, z):
    """還沒鋪路的地面高度"""
    s = coast_dist(x, z)
    if s < GRASS_FROM:
        return shore(s)
    h = shore(s) + fuji_h(x, z) * inland(s, 20)
    h += 0.9 * noise.noise(Vector((x * 0.04 / K, z * 0.04 / K, 3.0))) * inland(s, 6)
    e = lake_e(x, z)
    if e < 1.25:  # 湖：往下挖，湖岸一圈沙
        h = h + (LAKE_Y - 0.9 - h) * smoothstep((1.25 - e) / 0.3)
    return h


# ---------------------------------------------------------------- 路網

def ring_pt(t, r=RING_R):
    """環山公路上的點：t 是從南邊（+z）往東繞的角度"""
    rr = r + K * (7.5 * math.sin(3 * t + 0.8) + 3.4 * math.sin(5 * t + 2.0))
    return FUJI[0] + rr * math.sin(t), FUJI[1] + rr * math.cos(t)


def arc(t0, t1, r=RING_R):
    n = max(3, int(abs(t1 - t0) * r / 12))
    return [ring_pt(t0 + (t1 - t0) * k / n, r) for k in range(n + 1)]


D = math.radians
NODES = {"south": ring_pt(0.0), "e1": ring_pt(D(52)), "e2": ring_pt(D(140))}
DOCK_END = (DOCK[0], DOCK[2] - 1.0)
# 五合目山路：從環山公路岔出去，之字形爬上山腰，繞過五合目的小屋再下來
MOUNTAIN = [NODES["e1"]] + [ring_pt(D(a), r * K) for a, r in ((60, 88), (68, 74), (80, 61), (92, 50), (104, 47),
                                                               (116, 53), (126, 66), (134, 84))] + [NODES["e2"]]
# 海岸公路：從南邊的路口往東南的海邊繞出去，沿著海岸再接回環山公路
SHORE = [NODES["south"]] + [(x * K, z * K) for x, z in ((28, 110), (70, 120), (112, 95), (135, 62), (118, 44))] + [NODES["e1"]]
EDGES = [
    # id、兩端路口、種類（路寬與顏色）、名稱（網站岔路按鈕的字）、控制點
    ("pier", "dock", "south", "road", "harbor",
     [DOCK_END, (DOCK[0], DOCK[1] - 0.5), (DOCK[0] - 2.0, DOCK[1] - 14.0), (2.5, 112.0 * K), NODES["south"]]),
    ("east", "south", "e1", "road", "ring", arc(0, D(52))),
    ("shore", "south", "e1", "road", "coast", SHORE),
    ("cape", "e1", "e2", "road", "ring", arc(D(52), D(140))),
    ("fifth", "e1", "e2", "trail", "mountain", MOUNTAIN),
    ("lake", "e2", "south", "road", "lake", arc(D(140), D(360))),
]


# ---------------------------------------------------------------- 地形顏色

def terrain_color(isl):
    col = COLORS

    def color(x, z, y):
        n = noise.noise(Vector((x * 0.1, z * 0.1, 2.0)))
        if y < 0.05:
            return col["deep"]
        if lake_e(x, z) < 1.0 and y < LAKE_Y:
            return col["lakebed"]
        if y < LEVEL_GRASS - 0.25 and coast_dist(x, z) < GRASS_FROM + 1.0:  # 沙灘只在海邊，內陸的低窪處還是草地
            return mix(col["sand"], col["sand2"], 0.5 + 0.5 * n)
        green = isl.shoulder(x, z, mix(col["grass"], col["grass2"], 0.5 + 0.5 * n), col["shoulder"])
        if y < 7:
            return green
        a = math.atan2(z - FUJI[1], x - FUJI[0])
        forest = mix(col["forest"], col["forest2"], 0.5 + 0.5 * n)
        rock = mix(col["rock"], col["rock2"], 0.5 + 0.5 * noise.noise(Vector((x * 0.2, z * 0.2, 5.0))))
        c = mix(green, forest, smoothstep((y - 7) / 4))
        c = mix(c, rock, smoothstep((y - 17) / 6))
        # 積雪：邊緣鋸齒狀，順著山溝往下流成一條條
        gully = max(0.0, math.sin(a * 13 + 0.5 * math.sin(a * 5))) ** 6
        line = SNOW_Y + 2.2 * math.sin(a * 7) + 1.5 * noise.noise(Vector((x * 0.15, z * 0.15, 9.0))) - 8.0 * gully
        snow = mix(col["snow"], col["snow2"], 0.5 + 0.5 * n)
        return mix(c, snow, smoothstep((y - line + 1.2) / 2.6))  # 格子 1.6 寬：交界放寬才不會一階一階

    return color


# ---------------------------------------------------------------- 地標

def build_torii(x, z, y, name="torii", span=4.6, h=4.6, base=0.45, turn=0.0):
    """紅色鳥居：兩根柱子、上面微微翹起的笠木、底下的貫。正面朝南北；turn 是繞自己中心轉幾弧度"""
    red, black = mat("#E0452F", rough=0.6), mat("#2B2B2B", rough=0.6)
    p = []
    for s in (-1, 1):
        p += [cyl(x + s * span / 2, z, y - 1.2, 0.22, h + 1.2, red, r2=0.19, verts=20),
              cyl(x + s * span / 2, z, y - 1.2, 0.3, 1.2 + base, black, verts=20)]
    p.append(box(x, z, y + h - 0.95, span + 0.9, 0.28, 0.28, red, bevel=0.04))   # 貫
    p.append(box(x, z, y + h - 0.95 + 0.28, 0.3, 0.26, 0.6, red, bevel=0.03))    # 中間的額束
    top = [(x + t * (span / 2 + 1.0), z, y + h + 0.1 + 0.18 * abs(t) ** 3, 0.17) for t in (-1, -0.6, -0.2, 0.2, 0.6, 1)]
    p += [tube(top, red, res=6), tube([(px, pz, py + 0.2, 0.15) for px, pz, py, _ in top], black, res=6)]
    o = join(p, name)
    if turn:
        set_origin(o, x, z, y)
        o.rotation_euler[2] = turn
    return o


def build_pagoda(x, z, y):
    """五重塔：朱紅色的塔身一層層縮小，深色的寬屋簷，頂上金色的相輪"""
    body, roof, gold = mat("#C8472F", rough=0.7), mat("#4E5566", rough=0.7), mat("#D9B44A", rough=0.4)
    p = [box(x, z, y - 0.6, 5.4, 5.4, 1.0, mat("#CFC6B4"), bevel=0.05)]
    yy = y + 0.4
    for k in range(5):
        w = 3.6 - k * 0.45
        hh = 1.55 - k * 0.09
        p.append(box(x, z, yy, w, w, hh, body, bevel=0.03))
        for dz in (-1, 1):  # 白色的窗框
            p.append(box(x, z + dz * w / 2, yy + hh * 0.3, w * 0.5, 0.05, hh * 0.45, mat("#F7F4EE"), bevel=0.01))
        yy += hh
        rw = w + 2.2
        p.append(box(x, z, yy - 0.05, rw, rw, 0.28, roof, bevel=0.1))
        p.append(box(x, z, yy + 0.18, rw - 1.3, rw - 1.3, 0.26, roof, bevel=0.08))
        yy += 0.45
    p.append(cyl(x, z, yy, 0.08, 3.0, gold, verts=10))
    for k in range(6):
        p.append(cyl(x, z, yy + 0.6 + k * 0.33, 0.25, 0.07, gold, verts=14))
    p.append(sphere(x, z, yy + 3.05, 0.2, gold, seg=12))
    return join(p, "pagoda")


def build_hut(x, z, y):
    """五合目的小屋：木頭小屋、紅色屋頂，門口一張長椅"""
    p = [box(x, z, y - 0.6, 3.0, 2.2, 0.7, mat("#8A6A4F"), bevel=0.04)]
    p += house(x, z, y, 2.6, 1.8, 1.6, 0.0, "#B98E5E", "#C0473A")
    p.append(box(x, z + 1.5, y + 0.35, 1.4, 0.4, 0.08, mat("#A0703F"), bevel=0.02))
    for s in (-0.55, 0.55):
        p.append(box(x + s, z + 1.5, y, 0.08, 0.35, 0.36, mat("#5E4A3A"), bevel=0.01))
    return join(p, "hut")


# ---------------------------------------------------------------- 組裝

def build():
    clear_scene()
    random.seed(20261211)
    isl = Island(natural, coast_dist, DOCK, NODES, EDGES)
    isl.check()
    h = isl.height
    isl.build_terrain(terrain_color(isl), 196.0 * K, 180.0 * K, step=1.6)
    isl.build_roads()
    flat_water(ellipse(LAKE[0], LAKE[1], LAKE[2] * 1.12, LAKE[3] * 1.12), LAKE_Y)
    _, dock_lamp = build_dock(*DOCK)
    boat = (DOCK[0] + 2.3, DOCK[2] - 1.6)
    build_boat(*boat)
    torii = (DOCK[0] - 0.3, DOCK[1] - 16.0)
    build_torii(*torii, h(*torii))
    lake_torii = (LAKE[0] + LAKE[2] * 0.55, LAKE[1] + 6.0)  # 湖裡站著的鳥居，跟箱根一樣
    build_torii(*lake_torii, LAKE_Y - 0.3, name="lake_torii", base=0.6, turn=math.pi / 2)  # 正面朝湖岸的公路
    pagoda = ring_pt(D(30), RING_R + 14)
    build_pagoda(*pagoda, h(*pagoda))
    hut = ring_pt(D(104), 40.0 * K)
    build_hut(*hut, h(*hut))

    # 小村子：碼頭那條路兩旁，和湖畔
    houses = []
    for k in range(8):
        side = -1 if k % 2 else 1
        houses.append((side * random.uniform(6.0, 13.0), DOCK[1] - 8.0 - k * 4.5, random.uniform(2.2, 2.8),
                       random.uniform(1.8, 2.2), random.uniform(1.4, 1.8), random.uniform(-0.3, 0.3)))
    for k in range(7):
        a = D(235 + k * 12)  # 湖的北岸
        x, z = LAKE[0] + (LAKE[2] + 9) * math.cos(a), LAKE[1] + (LAKE[3] + 9) * math.sin(a)
        houses.append((x, z, 2.4, 2.0, 1.6, a))
    village = []
    isl.blocked = []
    for hx, hz, w, d, hh, rot in houses:
        if not isl.free(hx, hz, math.hypot(w, d) / 2, lambda x, z: lake_e(x, z) < 1.2, shore_gap=2.0):
            continue
        village += house(hx, hz, h(hx, hz), w, d, hh, rot, random.choice(["#F2EBDD", "#EFE3CF", "#F7F4EE"]),
                         random.choice(["#4A5366", "#5B4A44", "#3F4D5C"]))
        isl.blocked.append((hx, hz, math.hypot(w, d) / 2 + 0.8))
    join(village, "village")
    isl.blocked += [(*pagoda, 4.5), (*hut, 2.4), (*torii, 3.4), (*boat, 2.0)]

    # 打卡點（明信片）：鳥居後面就是富士山；沿著環山公路看五重塔；湖裡的鳥居；從五合目往下看樹海和海
    isl.spot("torii", (torii[0], h(*torii) + 3.5, torii[1]), (torii[0], torii[1] + 11.0), parts=["torii"])
    isl.spot("pagoda", (pagoda[0], h(*pagoda) + 5.0, pagoda[1]), ring_pt(D(30)), cam=ring_pt(D(26.5), RING_R - 5),
             up=2.6, aim=0.55, parts=["pagoda"])
    isl.spot("lake_torii", (lake_torii[0], LAKE_Y + 3.0, lake_torii[1]), lake_torii, up=3.2, aim=0.6,
             parts=["lake_torii"])
    at5 = ring_pt(D(104), 47 * K)
    below = ring_pt(D(104), 125 * K)  # 五合目往下看：山腳的樹海和海
    isl.spot("station", (below[0], 2.0, below[1]), at5, back=7.0, side=2.5, up=2.4, aim=0.15)

    def free(x, z, r):
        return isl.free(x, z, r, wet=lambda x, z: lake_e(x, z) < 1.3)

    # 樹：櫻花在五重塔和湖邊，山腳一大片松樹林（樹海），平地上零星的圓樹
    blossom = tree_templates(4, lambda: round_tree(0, 0, 0, 1.0, ["#F4B6C8", "#F7C9D6", "#EFA3BA"]))
    pines = tree_templates(5, lambda: pine_tree(0, 0, 0, 1.0))
    rounds = tree_templates(5, lambda: round_tree(0, 0, 0, 1.0, ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]))
    trees, room = [], Spacing()

    def plant(tpl, x, z, s, r=1.0):
        room.add(x, z, r)
        trees.append((tpl, x, z, h(x, z), s, random.uniform(0, 2 * math.pi)))

    for cx, cz, n, rr in ((*pagoda, 14, 13.0), (LAKE[0] + 8, LAKE[1] - 4, 20, 30.0), (-8.0, DOCK[1] - 12, 6, 8.0)):
        placed = 0
        for _ in range(n * 10):
            if placed >= n:
                break
            a, d = random.uniform(0, 2 * math.pi), random.uniform(4.0, rr)
            x, z = cx + d * math.cos(a), cz + d * math.sin(a)
            if free(x, z, 1.0) and room.ok(x, z, 1.0):
                plant(random.choice(blossom), x, z, random.uniform(1.0, 1.4))
                placed += 1
    for _ in range(42000):
        if len(trees) >= 3600:
            break
        x, z = random.uniform(-175 * K, 175 * K), random.uniform(-160 * K, 150 * K)
        y = h(x, z)
        if y > 18 or not free(x, z, 0.9) or not room.ok(x, z, 1.0):
            continue
        r = math.hypot(x - FUJI[0], z - FUJI[1])
        forest = 0.5 + 0.5 * noise.noise(Vector((x * 0.03 / K, z * 0.03 / K, 4.0)))  # 樹林一塊一塊的
        if r < RING_R + 8 and random.random() < 0.3 + 0.7 * forest or random.random() < 0.08 * forest:
            plant(random.choice(pines), x, z, random.uniform(0.9, 1.5))
        elif random.random() < 0.12:
            plant(random.choice(rounds), x, z, random.uniform(0.85, 1.25))

    # 沙灘上的石頭、山腳和草地上的花
    rocks = rock_templates(["#B9B4AA", "#A39E95"])
    stones = []
    for _ in range(160):
        a = random.uniform(0, 2 * math.pi)
        r = coast_r(a) + random.uniform(-2.5, 0.6)
        x, z = r * math.cos(a), r * math.sin(a)
        if abs(x - DOCK[0]) < 4 and z > 0:
            continue
        stones.append((random.choice(rocks), x, z, h(x, z), random.uniform(0.3, 0.8), random.uniform(0, 2 * math.pi)))
    flowers = flower_templates(["#F7A1B5", "#FFE27A", "#FFFFFF", "#C9A8FF"])
    blooms = []
    for _ in range(14000):
        if len(blooms) >= 2800:
            break
        x, z = random.uniform(-170 * K, 170 * K), random.uniform(-155 * K, 150 * K)
        y = h(x, z)
        if y < 7 and free(x, z, 0.05):
            blooms.append((random.choice(flowers), x, z, y, random.uniform(0.9, 1.3), random.uniform(0, 6.3)))
    scatter(trees + stones + blooms, "plant")

    export("fuji")
    isl.write_json("fuji", OUTLINE, boat, [dock_lamp])
