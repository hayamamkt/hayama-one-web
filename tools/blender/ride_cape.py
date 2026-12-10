"""燈塔岬：東西長長的島。南岸是沙灘和小漁村，往北慢慢爬上一片草原台地，北邊一刀切下去是白色斷崖；
東邊的岬角上一座紅白燈塔（頂上的燈會轉），台地上有一群羊在吃草。

路網（梯子形）：碼頭上來的漁村是三岔路口，左邊沿南岸往西、右邊往燈塔、中間爬上台地；
台地北端的岔路沿著斷崖往東或往西，兩端再繞過岬角接回南岸。

物件：terrain、roads、dock、mob_boat、lighthouse、spin_y_beacon（燈塔的燈）、village、sheep、umbrellas、
trees、props
"""
import math, random
from mathutils import Vector, noise
from common import hex_rgba
from kit import blob, box, cyl, join, mat, pine_tree, round_tree, set_origin, sphere
from harbor import build_boat, build_dock
from ride_kit import (COLORS, GRASS_FROM, LEVEL_GRASS, Island, clear_scene, dock_for, export, house, inland, mix,
                      polar_coast, shore, smoothstep)

ISLAND_R = (64.0, 30.0)
LIGHTHOUSE = (52.0, -1.0)
PLATEAU_H = 5.5

coast_r, coast_dist, OUTLINE = polar_coast(ISLAND_R, [(0.03, 3, 1.2), (0.02, 5, 0.3), (0.012, 9, 2.0)])
DOCK = dock_for(coast_r)


def plateau(x, z):
    """台地：越往北越高，東西兩端放低；東邊岬角多一個小丘放燈塔"""
    north = smoothstep((6 - z) / 26)
    taper = smoothstep((58 - abs(x)) / 16)
    knoll = 2.6 * math.exp(-(math.hypot(x - LIGHTHOUSE[0], z - LIGHTHOUSE[1]) / 7) ** 2)
    return PLATEAU_H * north * taper + knoll


def cliffness(x, z):
    """北岸是斷崖（1），南岸、東西兩端是沙灘（0）"""
    return smoothstep((-z - 4) / 10)


def natural(x, z):
    s = coast_dist(x, z)
    p = plateau(x, z)
    gentle = shore(s) + (p + 0.4 * noise.noise(Vector((x * 0.1, z * 0.1, 7.0)))) * inland(s, 10)
    if s < 0:  # 斷崖底下：一下子就變深
        steep = max(-2.6, -0.6 + 2.5 * s)
    else:      # 斷崖：2.4 之內從海邊爬到台地的高度
        steep = 0.2 + (LEVEL_GRASS - 0.2 + p) * smoothstep(s / 2.4)
    return mix((gentle,), (steep,), cliffness(x, z))[0]


# ---------------------------------------------------------------- 路網

DOCK_END = (DOCK[0], DOCK[2] - 1.0)
NODES = {
    "town": (0.0, 17.0),     # 漁村：碼頭上來的三岔路口
    "east": (46.0, 8.0),
    "west": (-48.0, 6.0),
    "north": (0.0, -22.0),   # 台地北端，斷崖邊
    "ne": (44.0, -14.0),
    "nw": (-46.0, -13.0),
}
EDGES = [
    ("pier", "dock", "town", "road", "harbor", [DOCK_END, (DOCK[0], DOCK[1] - 0.5), (0.5, 22.0), NODES["town"]]),
    ("shore_w", "town", "west", "road", "coast",
     [NODES["town"], (-12.0, 20.0), (-26.0, 19.0), (-38.0, 14.0), NODES["west"]]),
    ("shore_e", "town", "east", "road", "lighthouse",
     [NODES["town"], (12.0, 20.5), (26.0, 19.5), (38.0, 10.5), NODES["east"]]),
    ("meadow", "town", "north", "trail", "meadow",
     [NODES["town"], (0.3, 8.0), (-2.5, -1.0), (1.5, -10.0), (-1.0, -17.0), NODES["north"]]),
    ("cape_e", "east", "ne", "road", "lighthouse",
     [NODES["east"], (54.0, 5.5), (58.5, -1.0), (56.0, -8.0), NODES["ne"]]),
    ("cliff_e", "north", "ne", "trail", "cliff",
     [NODES["north"], (10.0, -24.5), (22.0, -22.5), (34.0, -19.0), NODES["ne"]]),
    ("cliff_w", "north", "nw", "trail", "cliff",
     [NODES["north"], (-12.0, -24.5), (-24.0, -22.5), (-36.0, -18.5), NODES["nw"]]),
    ("cape_w", "nw", "west", "road", "coast",
     [NODES["nw"], (-54.0, -7.0), (-55.0, 0.0), NODES["west"]]),
]


# ---------------------------------------------------------------- 地形顏色

CHALK = (hex_rgba("#EDE6D6"), hex_rgba("#D2C8B4"))
MEADOW = (hex_rgba("#A9CB72"), hex_rgba("#98BE62"))


def terrain_color(isl):
    col = COLORS

    def steepness(x, z, e=0.3):
        dx = natural(x + e, z) - natural(x - e, z)
        dz = natural(x, z + e) - natural(x, z - e)
        return math.hypot(dx, dz) / (2 * e)

    def color(x, z, y):
        n = noise.noise(Vector((x * 0.3, z * 0.3, 2.0)))
        if y < 0.05:
            return col["deep"]
        g = steepness(x, z)
        chalk = mix(*CHALK, 0.5 + 0.5 * noise.noise(Vector((x * 0.5, y * 0.8, z * 0.5))))
        if y < LEVEL_GRASS - 0.25 and g < 0.8:
            return mix(col["sand"], col["sand2"], 0.5 + 0.5 * n)
        green = mix(col["grass"], col["grass2"], 0.5 + 0.5 * n)
        green = mix(green, mix(*MEADOW, 0.5 + 0.5 * n), smoothstep((y - 2.5) / 2.5))  # 台地上的草黃一點
        green = isl.shoulder(x, z, green, col["shoulder"])
        return mix(green, chalk, smoothstep((g - 0.9) / 0.6))

    return color


# ---------------------------------------------------------------- 地標

def build_lighthouse(x, z, y):
    """紅白相間的燈塔：往上漸細的塔身、一圈欄杆的瞭望台、玻璃燈室、紅色圓頂。
    頂上的燈另外是一個物件（spin_y_beacon），網站讓它一直轉"""
    white, red = mat("#F7F4EE", rough=0.6), mat("#D9473A", rough=0.55)
    dark = mat("#3A3F4A", rough=0.45)
    H = 7.5
    p = [cyl(x, z, y - 0.4, 2.0, 0.7, mat("#BDB6A8"), verts=24, bevel=0.05)]
    for k in range(5):  # 五段紅白相間，往上越來越細
        r0 = 1.25 - 0.45 * k / 5
        r1 = 1.25 - 0.45 * (k + 1) / 5
        p.append(cyl(x, z, y + 0.3 + k * H / 5, r0, H / 5, red if k % 2 else white, r2=r1, verts=28))
    top = y + 0.3 + H
    p += [cyl(x, z, top, 1.25, 0.18, dark, verts=28, bevel=0.03),                     # 瞭望台
          cyl(x, z, top + 0.18, 0.62, 1.1, mat("#BFE3F2", "window", rough=0.2), verts=16),  # 燈室的玻璃
          cyl(x, z, top + 1.28, 0.78, 0.12, dark, verts=20),
          sphere(x, z, top + 1.38, 0.62, red, scale=(1, 1, 0.75), seg=16),
          sphere(x, z, top + 1.9, 0.12, dark, seg=10)]
    for k in range(16):  # 欄杆
        a = 2 * math.pi * k / 16
        p.append(cyl(x + 1.15 * math.cos(a), z + 1.15 * math.sin(a), top + 0.18, 0.03, 0.5, dark, verts=6))
    p.append(cyl(x, z, top + 0.66, 1.17, 0.05, dark, verts=28))
    for k in range(3):  # 塔身的小窗
        p.append(box(x, z + 1.12 - 0.07 * k, y + 1.6 + k * 2.1, 0.3, 0.08, 0.45, mat("#BFE3F2", "window", rough=0.2),
                     bevel=0.02))
    join(p, "lighthouse")
    # 會轉的燈：一前一後兩面發光的燈罩
    glow = mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2)
    cy = top + 0.7
    beacon = [cyl(x, z, cy - 0.25, 0.12, 0.5, dark, verts=10)]
    for s in (-1, 1):
        beacon.append(box(x, z + s * 0.28, cy - 0.2, 0.34, 0.14, 0.4, glow, bevel=0.04))
    set_origin(join(beacon, "spin_y_beacon"), x, z, cy)
    return (x, top + 0.7, z)


def build_sheep(spots):
    """台地上吃草的羊：白色毛球身體、深色的頭和腿"""
    wool, face = mat("#F4F1EA", rough=0.95), mat("#3B3634", rough=0.7)
    p = []
    for x, z, y, yaw in spots:
        c, s = math.cos(yaw), math.sin(yaw)
        p.append(blob(x, z, y + 0.55, 0.42, wool, bump=0.22, scale=(1.0, 1.35, 0.85)))
        p.append(sphere(x + 0.5 * s, z + 0.5 * c, y + 0.62, 0.17, face, scale=(0.85, 1.25, 0.9), seg=10))
        for dx, dz in ((-0.18, -0.28), (0.18, -0.28), (-0.18, 0.28), (0.18, 0.28)):
            p.append(cyl(x + dx * c + dz * s, z - dx * s + dz * c, y - 0.05, 0.05, 0.4, face, verts=6))
    return join(p, "sheep")


def build_umbrellas(spots):
    """沙灘上的陽傘和毛巾"""
    pole = mat("#F7F4EE", rough=0.5)
    p = []
    for x, z, y, color in spots:
        p += [cyl(x, z, y - 0.1, 0.035, 1.9, pole, verts=8),
              cyl(x, z, y + 1.55, 0.95, 0.4, mat(color, rough=0.6), r2=0.05, verts=16),
              box(x + 0.6, z + 0.4, y, 0.7, 1.4, 0.03, mat(random.choice(["#FFF6EA", "#7FD1C7", "#F7C6D0"])),
                  rot=random.uniform(-0.4, 0.4), bevel=0.01)]
    return join(p, "umbrellas")


# ---------------------------------------------------------------- 組裝

def build():
    clear_scene()
    random.seed(20261212)
    isl = Island(natural, coast_dist, DOCK, NODES, EDGES)
    isl.check()
    h = isl.height
    isl.build_terrain(terrain_color(isl), 70.8, 35.4)
    isl.build_roads(trail="#C7B48C")
    _, dock_lamp = build_dock(*DOCK)
    boat = (DOCK[0] + 2.3, DOCK[2] - 1.6)
    build_boat(*boat)
    beacon = build_lighthouse(*LIGHTHOUSE, h(*LIGHTHOUSE))
    keeper = (LIGHTHOUSE[0] - 4.2, LIGHTHOUSE[1] + 2.6)

    # 漁村：碼頭兩邊的白牆藍屋頂，加上燈塔守的小屋
    houses = [(-5.2, 22.0, 2.4, 2.0, 1.6, 0.1), (-9.0, 24.6, 2.6, 2.1, 1.7, -0.15), (-6.0, 26.4, 2.0, 1.7, 1.4, 0.2),
              (5.4, 22.6, 2.6, 2.0, 1.7, -0.1), (9.4, 24.0, 2.2, 1.9, 1.5, 0.2), (13.0, 23.6, 2.0, 1.8, 1.4, -0.1)]
    village = []
    for hx, hz, w, d, hh, rot in houses:
        village += house(hx, hz, h(hx, hz), w, d, hh, rot, random.choice(["#F7F4EE", "#F2EBDD"]),
                         random.choice(["#3F6FA8", "#4F86B8", "#2F5C8C"]))
    village += house(*keeper, h(*keeper), 2.6, 2.0, 1.7, 0.5, "#F7F4EE", "#D9473A")
    join(village, "village")
    isl.blocked = [(hx, hz, math.hypot(w, d) / 2 + 0.8) for hx, hz, w, d, *_ in houses]
    isl.blocked += [(*LIGHTHOUSE, 3.0), (*keeper, 2.4), (*boat, 2.0)]

    # 台地上的羊：三三兩兩
    sheep = []
    for cx, cz in ((-18.0, -10.0), (14.0, -8.0), (30.0, -12.0), (-34.0, -8.0)):
        for _ in range(30):
            if sum(1 for s in sheep if math.hypot(s[0] - cx, s[1] - cz) < 7) >= 4:
                break
            x, z = cx + random.uniform(-6, 6), cz + random.uniform(-5, 5)
            if isl.free(x, z, 0.6) and all(math.hypot(x - s[0], z - s[1]) > 1.6 for s in sheep):
                sheep.append((x, z, h(x, z), random.uniform(0, 2 * math.pi)))
    build_sheep(sheep)
    isl.blocked += [(x, z, 0.9) for x, z, *_ in sheep]

    # 南岸沙灘的陽傘：漁村的西邊
    umbrellas = []
    for a in (math.radians(d) for d in range(100, 140, 5)):
        r = coast_r(a) - 1.2
        x, z = r * math.cos(a), r * math.sin(a)
        if abs(x - DOCK[0]) > 4 and random.random() < 0.75:
            umbrellas.append((x, z, h(x, z), random.choice(["#F25C4A", "#4FB3A9", "#FFD45C", "#7B4DFF"])))
    build_umbrellas(umbrellas)

    # 樹：南岸的圓樹、台地邊上被海風吹歪的松樹，北邊的台地留給草原和羊
    trees, spots = [], []
    leaf = ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]
    tries = 0
    while len(spots) < 120 and tries < 6000:
        tries += 1
        x, z = random.uniform(-62, 62), random.uniform(-28, 26)
        y = h(x, z)
        if not isl.free(x, z, 0.9) or any(math.hypot(x - a, z - b) < 2.2 for a, b in spots):
            continue
        if z > 2 and random.random() < 0.6:
            spots.append((x, z))
            trees += round_tree(x, z, y, random.uniform(0.85, 1.2), leaf)
        elif z < 2 and abs(x) > 30 and random.random() < 0.35:
            spots.append((x, z))
            trees += pine_tree(x, z, y, random.uniform(0.8, 1.2))
    join(trees, "trees")

    props = []
    for _ in range(9):  # 斷崖底下的海蝕柱
        a = math.atan2(-ISLAND_R[1], random.uniform(-40, 40))
        r = coast_r(a) + random.uniform(2.5, 6.0)
        px, pz = r * math.cos(a), r * math.sin(a)
        props.append(blob(px, pz, -1.0, random.uniform(0.8, 1.4), mat(random.choice(["#E3DACA", "#CFC5B2"])), bump=0.2,
                          scale=(1.0, 1.0, random.uniform(2.0, 3.2))))
    for _ in range(30):  # 南岸沙灘上的石頭
        a = random.uniform(math.radians(15), math.radians(165))
        r = coast_r(a) + random.uniform(-2.0, 0.4)
        x, z = r * math.cos(a), r * math.sin(a)
        if abs(x - DOCK[0]) < 3:
            continue
        props.append(blob(x, z, h(x, z) + 0.08, random.uniform(0.3, 0.7), mat(random.choice(["#B9B4AA", "#A39E95"])),
                          bump=0.25, scale=(1.2, 1, 0.65)))
    for _ in range(260):  # 台地上的小花：藍、白、黃
        x, z = random.uniform(-58, 58), random.uniform(-26, 22)
        y = h(x, z)
        if isl.free(x, z, 0.05):
            props.append(cyl(x, z, y - 0.05, 0.02, 0.28, mat("#5E9E55"), verts=6))
            props.append(sphere(x, z, y + 0.25, 0.07, mat(random.choice(["#8FB8F2", "#FFFFFF", "#FFE27A", "#B9A8FF"])),
                                scale=(1, 1, 0.7), seg=10))
    join(props, "props")

    export("cape")
    isl.write_json("cape", OUTLINE, boat, [dock_lamp, beacon])
