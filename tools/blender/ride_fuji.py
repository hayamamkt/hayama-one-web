"""富士山島：島中間一座富士山，環山公路繞一圈，東北邊岔出一條五合目的碎石山路；
西邊有湖，南邊碼頭旁一個小村子、紅色鳥居，東南的山腳一座五重塔。

物件：terrain、roads、lake、dock、mob_boat、torii、pagoda、hut、village、trees、props
"""
import math, random
from mathutils import Vector, noise
from kit import blob, box, cyl, join, mat, pine_tree, round_tree, sphere, tube
from harbor import build_boat, build_dock
from ride_kit import (COLORS, GRASS_FROM, LEVEL_GRASS, Island, clear_scene, ellipse, export, flat_water, house, inland,
                      mix, polar_coast, shore, smoothstep)

ISLAND_R = (50.0, 46.0)   # 島的半徑（x, z）
FUJI = (0.0, -6.0)        # 富士山山頂
FUJI_H, FUJI_R = 28.0, 31.0
CRATER = 2.6              # 火口半徑
LAKE = (-39.0, -8.0, 6.0, 9.5)  # 湖：中心、半徑（x, z）
LAKE_Y = 1.0
DOCK = (0.0, 40.5, 47.5)  # 碼頭：x、岸上那一端、海上那一端
SNOW_Y = 20.0

coast_r, coast_dist, OUTLINE = polar_coast(ISLAND_R, [(0.05, 3, 0.7), (0.035, 5, 2.1), (0.02, 11, 0.4)])


def fuji_h(x, z):
    """富士山：下凹的圓錐，越往山腳越平緩；山頂有個淺淺的火口；再加一圈寬寬的山麓"""
    r = math.hypot(x - FUJI[0], z - FUJI[1])
    a = math.atan2(z - FUJI[1], x - FUJI[0])
    rr = r * (1 + 0.03 * math.sin(4 * a + 1) + 0.02 * math.sin(7 * a))  # 不要太完美的圓
    lip = FUJI_H * (1 - CRATER / FUJI_R) ** 1.8
    if rr < CRATER:
        h = lip - 1.6 * (1 - (rr / CRATER) ** 2)
    else:
        h = FUJI_H * max(0.0, 1 - rr / FUJI_R) ** 1.8
    return h + 2.2 * math.exp(-(r / 36) ** 2)


def lake_e(x, z):
    """湖的橢圓距離：< 1 在湖裡"""
    return math.hypot((x - LAKE[0]) / LAKE[2], (z - LAKE[1]) / LAKE[3])


def natural(x, z):
    """還沒鋪路的地面高度"""
    s = coast_dist(x, z)
    if s < GRASS_FROM:
        return shore(s)
    h = shore(s) + fuji_h(x, z) * inland(s, 8)
    h += 0.35 * noise.noise(Vector((x * 0.12, z * 0.12, 3.0))) * inland(s, 3)
    e = lake_e(x, z)
    if e < 1.25:  # 湖：往下挖，湖岸一圈沙
        h = h + (LAKE_Y - 0.7 - h) * smoothstep((1.25 - e) / 0.3)
    return h


# ---------------------------------------------------------------- 路網

def ring_pt(t, r=30.0):
    """環山公路上的點：t 是從南邊（+z）往東繞的角度"""
    rr = r + 2.2 * math.sin(3 * t + 0.8) + 1.0 * math.sin(5 * t + 2.0)
    return FUJI[0] + rr * math.sin(t), FUJI[1] + rr * math.cos(t)


def arc(t0, t1, r=30.0, n=None):
    n = n or max(3, int(abs(t1 - t0) * r / 4))
    return [ring_pt(t0 + (t1 - t0) * k / n, r) for k in range(n + 1)]


D = math.radians
NODES = {"south": ring_pt(0.0), "e1": ring_pt(D(52)), "e2": ring_pt(D(140))}
DOCK_END = (DOCK[0], DOCK[2] - 1.0)
# 五合目支線：從環山公路岔出去，繞上山腰再下來
MOUNTAIN = [NODES["e1"], ring_pt(D(62), 27.5), ring_pt(D(76), 22.0), ring_pt(D(96), 19.5), ring_pt(D(116), 21.5),
            ring_pt(D(130), 27.0), NODES["e2"]]
EDGES = [
    # id、兩端路口、種類（路寬與顏色）、名稱（網站岔路按鈕的字）、控制點
    ("pier", "dock", "south", "road", "harbor",
     [DOCK_END, (DOCK[0], DOCK[1] - 0.5), (DOCK[0] - 0.6, 33.0), (0.4, 28.0), NODES["south"]]),
    ("east", "south", "e1", "road", "coast", arc(0, D(52))),
    ("cape", "e1", "e2", "road", "coast", arc(D(52), D(140))),
    ("fifth", "e1", "e2", "trail", "mountain", MOUNTAIN),
    ("lake", "e2", "south", "road", "lake", arc(D(140), D(360))),
]


# ---------------------------------------------------------------- 地形顏色

def terrain_color(isl):
    col = COLORS

    def color(x, z, y):
        n = noise.noise(Vector((x * 0.3, z * 0.3, 2.0)))
        if y < 0.05:
            return col["deep"]
        if lake_e(x, z) < 1.0 and y < LAKE_Y:
            return col["lakebed"]
        if y < LEVEL_GRASS - 0.25:
            return mix(col["sand"], col["sand2"], 0.5 + 0.5 * n)
        green = isl.shoulder(x, z, mix(col["grass"], col["grass2"], 0.5 + 0.5 * n), col["shoulder"])
        if y < 5:
            return green
        a = math.atan2(z - FUJI[1], x - FUJI[0])
        forest = mix(col["forest"], col["forest2"], 0.5 + 0.5 * n)
        rock = mix(col["rock"], col["rock2"], 0.5 + 0.5 * noise.noise(Vector((x * 0.6, z * 0.6, 5.0))))
        c = mix(green, forest, smoothstep((y - 5) / 3))
        c = mix(c, rock, smoothstep((y - 9.5) / 3))
        # 積雪：邊緣鋸齒狀，順著山溝往下流成一條條
        gully = max(0.0, math.sin(a * 13 + 0.5 * math.sin(a * 5))) ** 6
        line = SNOW_Y + 1.2 * math.sin(a * 7) + 0.8 * noise.noise(Vector((x * 0.4, z * 0.4, 9.0))) - 4.5 * gully
        snow = mix(col["snow"], col["snow2"], 0.5 + 0.5 * n)
        return mix(c, snow, smoothstep((y - line + 0.6) / 1.4))  # 格子 0.6 寬：交界放寬才不會一階一階

    return color


# ---------------------------------------------------------------- 地標

def build_torii(x, z, y, span=4.6, h=4.6):
    """紅色鳥居：兩根柱子、上面微微翹起的笠木、底下的貫"""
    red, black = mat("#E0452F", rough=0.6), mat("#2B2B2B", rough=0.6)
    p = []
    for s in (-1, 1):
        p += [cyl(x + s * span / 2, z, y - 0.2, 0.22, h + 0.2, red, r2=0.19, verts=20),
              cyl(x + s * span / 2, z, y - 0.2, 0.3, 0.45, black, verts=20)]
    p.append(box(x, z, y + h - 0.95, span + 0.9, 0.28, 0.28, red, bevel=0.04))   # 貫
    p.append(box(x, z, y + h - 0.95 + 0.28, 0.3, 0.26, 0.6, red, bevel=0.03))    # 中間的額束
    top = [(x + t * (span / 2 + 1.0), z, y + h + 0.1 + 0.18 * abs(t) ** 3, 0.17) for t in (-1, -0.6, -0.2, 0.2, 0.6, 1)]
    p += [tube(top, red, res=6), tube([(px, pz, py + 0.2, 0.15) for px, pz, py, _ in top], black, res=6)]
    return join(p, "torii")


def build_pagoda(x, z, y):
    """五重塔：朱紅色的塔身一層層縮小，深色的寬屋簷，頂上金色的相輪"""
    body, roof, gold = mat("#C8472F", rough=0.7), mat("#4E5566", rough=0.7), mat("#D9B44A", rough=0.4)
    p = [box(x, z, y - 0.2, 3.6, 3.6, 0.6, mat("#CFC6B4"), bevel=0.05)]
    yy = y + 0.4
    for k in range(5):
        w = 2.4 - k * 0.3
        hh = 1.05 - k * 0.06
        p.append(box(x, z, yy, w, w, hh, body, bevel=0.03))
        for dz in (-1, 1):  # 白色的窗框
            p.append(box(x, z + dz * w / 2, yy + hh * 0.3, w * 0.5, 0.05, hh * 0.45, mat("#F7F4EE"), bevel=0.01))
        yy += hh
        rw = w + 1.5
        p.append(box(x, z, yy - 0.05, rw, rw, 0.2, roof, bevel=0.08))
        p.append(box(x, z, yy + 0.12, rw - 0.9, rw - 0.9, 0.18, roof, bevel=0.06))
        yy += 0.3
    p.append(cyl(x, z, yy, 0.06, 2.0, gold, verts=10))
    for k in range(6):
        p.append(cyl(x, z, yy + 0.4 + k * 0.22, 0.17, 0.05, gold, verts=14))
    p.append(sphere(x, z, yy + 2.05, 0.14, gold, seg=12))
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
    isl.build_terrain(terrain_color(isl), 58.8, 54.0)
    isl.build_roads()
    flat_water(ellipse(LAKE[0], LAKE[1], LAKE[2] * 1.12, LAKE[3] * 1.12), LAKE_Y)
    _, dock_lamp = build_dock(*DOCK)
    boat = (DOCK[0] + 2.3, DOCK[2] - 1.6)
    build_boat(*boat)
    build_torii(DOCK[0] - 0.3, 35.0, h(DOCK[0] - 0.3, 35.0))
    pagoda = ring_pt(D(30), 37.5)
    build_pagoda(*pagoda, h(*pagoda))
    hut = ring_pt(D(96), 16.4)
    build_hut(*hut, h(*hut))

    # 南邊的小村子：碼頭那條路兩旁
    village = []
    houses = [(-5.0, 30.5, 2.4, 2.0, 1.6, 0.1, "#F2EBDD"), (-8.6, 33.2, 2.8, 2.2, 1.8, -0.2, "#EFE3CF"),
              (-6.2, 37.0, 2.2, 1.9, 1.5, 0.3, "#F7F4EE"), (5.4, 31.0, 2.6, 2.0, 1.7, -0.15, "#F7F4EE"),
              (8.8, 34.6, 2.4, 2.2, 1.6, 0.25, "#F2EBDD"), (4.8, 37.4, 2.0, 1.8, 1.4, 0.05, "#EFE3CF")]
    for hx, hz, w, d, hh, rot, wall in houses:
        village += house(hx, hz, h(hx, hz), w, d, hh, rot, wall, random.choice(["#4A5366", "#5B4A44", "#3F4D5C"]))
    join(village, "village")

    isl.blocked = [(hx, hz, math.hypot(w, d) / 2 + 0.8) for hx, hz, w, d, *_ in houses]
    isl.blocked += [(*pagoda, 3.2), (*hut, 2.4), (DOCK[0], 35.0, 3.4), (*boat, 2.0)]

    def free(x, z, r):
        return isl.free(x, z, r, wet=lambda x, z: lake_e(x, z) < 1.3)

    trees, spots = [], []
    blossom = ["#F4B6C8", "#F7C9D6", "#EFA3BA"]
    leaf = ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]
    # 櫻花：五重塔和湖邊
    for cx, cz, n, rr in ((*pagoda, 9, 5.5), (LAKE[0] + 4, LAKE[1] - 2, 8, 9.0), (-4.0, 26.0, 3, 3.5)):
        for _ in range(n * 8):
            if sum(1 for s in spots if math.hypot(s[0] - cx, s[1] - cz) < rr + 1) >= n:
                break
            a, d = random.uniform(0, 2 * math.pi), random.uniform(2.5, rr)
            x, z = cx + d * math.cos(a), cz + d * math.sin(a)
            if free(x, z, 1.0) and all(math.hypot(x - a2, z - b2) > 2.0 for a2, b2 in spots):
                spots.append((x, z))
                trees += round_tree(x, z, h(x, z), random.uniform(1.0, 1.3), blossom)
    # 山腳的松樹林（樹海），和平地上零星的圓樹
    tries = 0
    while len(spots) < 230 and tries < 9000:
        tries += 1
        x, z = random.uniform(-50, 50), random.uniform(-46, 44)
        y = h(x, z)
        if y > 9.5 or not free(x, z, 0.9) or any(math.hypot(x - a, z - b) < 2.0 for a, b in spots):
            continue
        r = math.hypot(x - FUJI[0], z - FUJI[1])
        if r < 30 and random.random() < 0.85 or random.random() < 0.35:
            spots.append((x, z))
            trees += pine_tree(x, z, y, random.uniform(0.9, 1.4))
        elif random.random() < 0.5:
            spots.append((x, z))
            trees += round_tree(x, z, y, random.uniform(0.85, 1.2), leaf)
    join(trees, "trees")

    props = []
    for _ in range(36):  # 沙灘上的石頭
        a = random.uniform(0, 2 * math.pi)
        r = coast_r(a) + random.uniform(-2.0, 0.6)
        x, z = r * math.cos(a), r * math.sin(a)
        if abs(x - DOCK[0]) < 3 and z > 30:
            continue
        props.append(blob(x, z, h(x, z) + 0.08, random.uniform(0.3, 0.75), mat(random.choice(["#B9B4AA", "#A39E95"])),
                          bump=0.25, scale=(1.2, 1, 0.65)))
    for _ in range(220):  # 花
        x, z = random.uniform(-48, 48), random.uniform(-44, 42)
        y = h(x, z)
        if y < 5 and free(x, z, 0.05):
            props.append(cyl(x, z, y - 0.05, 0.02, 0.33, mat("#5E9E55"), verts=6))
            props.append(sphere(x, z, y + 0.3, 0.08, mat(random.choice(["#F7A1B5", "#FFE27A", "#FFFFFF", "#C9A8FF"])),
                                scale=(1, 1, 0.7), seg=10))
    join(props, "props")

    export("fuji")
    isl.write_json("fuji", OUTLINE, boat, [dock_lamp])
