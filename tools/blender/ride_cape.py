"""燈塔岬：東西長長的島。南岸是沙灘和小漁村，往北慢慢爬上一片草原台地，北邊一刀切下去是白色斷崖；
東邊的岬角上一座紅白燈塔（頂上的燈會轉），台地上有一群羊在吃草。

路網（梯子形）：碼頭上來的漁村是三岔路口，左邊沿南岸往西、右邊往燈塔、中間爬上台地；
台地北端的岔路沿著斷崖往東或往西，兩端再繞過岬角接回南岸。

騎完一圈（南岸、岬角、斷崖步道）三分多鐘。

物件：terrain、roads、dock、mob_boat、lighthouse、spin_y_beacon（燈塔的燈）、village、umbrellas、sea_stacks；
羊、樹、花、石頭在 cape.plants.glb（GPU instancing）
"""
import math, random
from mathutils import Vector, noise
from common import hex_rgba
import bpy
from kit import blob, box, cyl, join, mat, pine_tree, round_tree, set_origin, sphere
from harbor import build_boat, build_dock
from ride_kit import (COLORS, GRASS_FROM, LEVEL_GRASS, Island, Spacing, clear_scene, dock_for, export, flower_templates, grow,
                      house, inland, mix, polar_coast, rock_templates, scatter, shore, smoothstep, template, tree_templates)

S = 3.6   # 第一版的島太小（一圈不到一分鐘），整座島的水平尺寸放大這麼多倍（一圈三分多鐘）；高度另外調


def P(x, z):
    """第一版的座標 → 放大後的座標"""
    return (x * S, z * S)


ISLAND_R = P(64.0, 30.0)
LIGHTHOUSE = P(52.0, -1.0)
PLATEAU_H = 12.0
CLIFF_W = 4.5   # 斷崖從海邊爬到台地頂端的水平距離

coast_r, coast_dist, OUTLINE = polar_coast(ISLAND_R, [(0.03, 3, 1.2), (0.02, 5, 0.3), (0.012, 9, 2.0)])
DOCK = dock_for(coast_r)


def plateau(x, z):
    """台地：越往北越高，東西兩端放低；東邊岬角多一個小丘放燈塔"""
    north = smoothstep((6 * S - z) / (26 * S))
    taper = smoothstep((58 * S - abs(x)) / (16 * S))
    knoll = 4.0 * math.exp(-(math.hypot(x - LIGHTHOUSE[0], z - LIGHTHOUSE[1]) / (7 * S)) ** 2)
    return PLATEAU_H * north * taper + knoll


def cliffness(x, z):
    """北岸是斷崖（1），南岸、東西兩端是沙灘（0）"""
    return smoothstep((-z - 4 * S) / (10 * S))


def natural(x, z):
    s = coast_dist(x, z)
    p = plateau(x, z)
    gentle = shore(s) + (p + 0.8 * noise.noise(Vector((x * 0.04, z * 0.04, 7.0)))) * inland(s, 24)
    if s < 0:  # 斷崖底下：一下子就變深
        steep = max(-2.6, -0.6 + 2.5 * s)
    else:      # 斷崖：CLIFF_W 之內從海邊爬到台地的高度
        steep = 0.2 + (LEVEL_GRASS - 0.2 + p) * smoothstep(s / CLIFF_W)
    return mix((gentle,), (steep,), cliffness(x, z))[0]


# ---------------------------------------------------------------- 路網

DOCK_END = (DOCK[0], DOCK[2] - 1.0)
NODES = {
    "town": P(0.0, 17.0),     # 漁村：碼頭上來的三岔路口
    "east": P(46.0, 8.0),
    "west": P(-48.0, 6.0),
    "north": P(0.0, -22.0),   # 台地北端，斷崖邊
    "ne": P(44.0, -14.0),
    "nw": P(-46.0, -13.0),
}
EDGES = [
    ("pier", "dock", "town", "road", "harbor",
     [DOCK_END, (DOCK[0], DOCK[1] - 0.5), (DOCK[0] + 1.5, DOCK[1] - 12.0), NODES["town"]]),
    ("shore_w", "town", "west", "road", "coast",
     [NODES["town"], P(-12.0, 20.0), P(-20.0, 18.0), P(-26.0, 19.5), P(-33.0, 17.5), P(-38.0, 14.0),
      NODES["west"]]),
    ("shore_e", "town", "east", "road", "lighthouse",
     [NODES["town"], P(12.0, 20.5), P(19.0, 18.5), P(26.0, 19.5), P(32.0, 16.0), P(38.0, 10.5), NODES["east"]]),
    ("meadow", "town", "north", "trail", "meadow",
     [NODES["town"], P(0.3, 8.0), P(-2.5, -1.0), P(1.5, -10.0), P(-1.0, -17.0), NODES["north"]]),
    ("cape_e", "east", "ne", "road", "lighthouse",
     [NODES["east"], P(54.0, 5.5), P(58.5, -1.0), P(56.0, -8.0), NODES["ne"]]),
    ("cliff_e", "north", "ne", "trail", "cliff",
     [NODES["north"], P(10.0, -25.0), P(16.0, -27.0), P(22.0, -24.0), P(28.0, -21.0), P(34.0, -19.0), NODES["ne"]]),
    ("cliff_w", "north", "nw", "trail", "cliff",
     [NODES["north"], P(-12.0, -24.5), P(-18.0, -23.0), P(-24.0, -23.5), P(-30.0, -21.0), P(-36.0, -18.5),
      NODES["nw"]]),
    ("cape_w", "nw", "west", "road", "coast",
     [NODES["nw"], P(-54.0, -7.0), P(-55.0, 0.0), NODES["west"]]),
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
        n = noise.noise(Vector((x * 0.1, z * 0.1, 2.0)))
        if y < 0.05:
            return col["deep"]
        g = steepness(x, z)
        chalk = mix(*CHALK, 0.5 + 0.5 * noise.noise(Vector((x * 0.3, y * 0.6, z * 0.3))))
        if y < LEVEL_GRASS - 0.25 and g < 0.8 and coast_dist(x, z) < GRASS_FROM + 1.0:  # 沙灘只在海邊
            return mix(col["sand"], col["sand2"], 0.5 + 0.5 * n)
        green = mix(col["grass"], col["grass2"], 0.5 + 0.5 * n)
        green = mix(green, mix(*MEADOW, 0.5 + 0.5 * n), smoothstep((y - 4.0) / 5.0))  # 台地上的草黃一點
        green = isl.shoulder(x, z, green, col["shoulder"])
        return mix(green, chalk, smoothstep((g - 1.0) / 0.6))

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


def sheep_template():
    """一隻羊（在原點、頭朝 +z）：白色毛球身體、深色的頭和腿"""
    wool, face = mat("#F4F1EA", rough=0.95), mat("#3B3634", rough=0.7)
    p = [blob(0, 0, 0.55, 0.42, wool, bump=0.22, scale=(1.0, 1.35, 0.85)),
         sphere(0, 0.5, 0.62, 0.17, face, scale=(0.85, 1.25, 0.9), seg=10)]
    for dx, dz in ((-0.18, -0.28), (0.18, -0.28), (-0.18, 0.28), (0.18, 0.28)):
        p.append(cyl(dx, dz, -0.05, 0.05, 0.4, face, verts=6))
    return template(p)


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
    isl.build_terrain(terrain_color(isl), ISLAND_R[0] * 1.12, ISLAND_R[1] * 1.2, step=1.4)
    isl.build_roads(trail="#C7B48C")
    _, dock_lamp = build_dock(*DOCK)
    boat = (DOCK[0] + 2.3, DOCK[2] - 1.6)
    build_boat(*boat)
    # 燈塔：模型照原本的比例做好，再整個放大，從遠遠的地方就看得到
    ly = h(*LIGHTHOUSE)
    bx, by, bz = build_lighthouse(*LIGHTHOUSE, ly)
    g = 1.8
    grow(bpy.data.objects["lighthouse"], LIGHTHOUSE[0], LIGHTHOUSE[1], ly, g)
    beacon = grow(bpy.data.objects["spin_y_beacon"], LIGHTHOUSE[0], LIGHTHOUSE[1], ly, g)
    by = ly + (by - ly) * g
    set_origin(beacon, bx, bz, by)
    keeper = (LIGHTHOUSE[0] - 7.0, LIGHTHOUSE[1] + 5.0)

    # 漁村：碼頭兩邊的白牆藍屋頂，加上燈塔守的小屋
    houses = []
    for k in range(12):
        side = -1 if k % 2 else 1
        houses.append((side * random.uniform(6.0, 20.0), NODES["town"][1] + random.uniform(4.0, 16.0),
                       random.uniform(2.0, 2.8), random.uniform(1.7, 2.1), random.uniform(1.4, 1.8),
                       random.uniform(-0.3, 0.3)))
    village = []
    isl.blocked = [(*LIGHTHOUSE, 5.0), (*keeper, 2.6), (*boat, 2.0)]
    for hx, hz, w, d, hh, rot in houses:
        r = math.hypot(w, d) / 2
        if not isl.free(hx, hz, r, shore_gap=4.0):
            continue
        village += house(hx, hz, h(hx, hz), w, d, hh, rot, random.choice(["#F7F4EE", "#F2EBDD"]),
                         random.choice(["#3F6FA8", "#4F86B8", "#2F5C8C"]))
        isl.blocked.append((hx, hz, r + 0.8))
    village += house(*keeper, h(*keeper), 2.6, 2.0, 1.7, 0.5, "#F7F4EE", "#D9473A")
    join(village, "village")

    # 打卡點（明信片）：燈塔；斷崖步道；漁村裡的路
    isl.spot("lighthouse", (LIGHTHOUSE[0], ly + 6.0, LIGHTHOUSE[1]), LIGHTHOUSE, back=12.0, up=2.6, aim=0.5,
             parts=["lighthouse", "spin_y_beacon"])
    # 台地很寬，從步道上看不到崖下：步道在這裡彎到崖邊，從海上用望遠鏡頭拍騎在崖頂的腳踏車，底下是白色的崖壁
    base = P(16.0, -29.0)
    isl.spot("cliff", (base[0], 0.0, base[1]), P(16.0, -27.0), cam=P(27.0, -36.0), up=3.0, aim=0.25, fov=28)
    lane = P(-6.0, 19.0)  # 漁村西半邊
    isl.spot("village", (lane[0], h(*lane) + 2.0, lane[1]), P(9.0, 20.5), aim=0.4)

    room = Spacing()
    plants = []

    def put(tpl, x, z, s, r, yaw=None):
        room.add(x, z, r)
        plants.append((tpl, x, z, h(x, z), s, random.uniform(0, 2 * math.pi) if yaw is None else yaw))

    # 台地上的羊：一群一群
    sheep = [sheep_template()]
    for _ in range(14):
        cx, cz = random.uniform(-150, 150), random.uniform(-60, -5)
        for _ in range(random.randint(3, 7)):
            x, z = cx + random.uniform(-7, 7), cz + random.uniform(-6, 6)
            if isl.free(x, z, 0.6, shore_gap=8.0) and room.ok(x, z, 0.8):
                put(sheep[0], x, z, random.uniform(0.9, 1.1), 0.8)

    # 南岸沙灘的陽傘：漁村的兩邊
    umbrellas = []
    for a in (math.radians(d) for d in range(60, 121, 2)):
        r = coast_r(a) - 1.4
        x, z = r * math.cos(a), r * math.sin(a)
        if abs(x - DOCK[0]) > 5 and random.random() < 0.5:
            umbrellas.append((x, z, h(x, z), random.choice(["#F25C4A", "#4FB3A9", "#FFD45C", "#7B4DFF"])))
    build_umbrellas(umbrellas)

    # 斷崖底下的海蝕柱
    stacks = []
    for _ in range(15):
        a = math.atan2(-ISLAND_R[1], random.uniform(-150, 150))
        r = coast_r(a) + random.uniform(3.0, 22.0)
        x, z = r * math.cos(a), r * math.sin(a)
        stacks.append(blob(x, z, -1.5, random.uniform(1.4, 2.8), mat(random.choice(["#E3DACA", "#CFC5B2"])), bump=0.2,
                           scale=(1.0, 1.0, random.uniform(2.0, 3.6))))
    join(stacks, "sea_stacks")

    # 樹：南岸的圓樹林、兩端被海風吹歪的松樹；北邊的台地留給草原和羊
    rounds = tree_templates(5, lambda: round_tree(0, 0, 0, 1.0, ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]))
    pines = tree_templates(4, lambda: pine_tree(0, 0, 0, 1.0))
    count = 0
    for _ in range(32000):
        if count >= 1700:
            break
        x, z = random.uniform(-ISLAND_R[0], ISLAND_R[0]), random.uniform(-ISLAND_R[1], ISLAND_R[1])
        if not isl.free(x, z, 0.9) or not room.ok(x, z, 1.1):
            continue
        grove = 0.5 + 0.5 * noise.noise(Vector((x * 0.025, z * 0.025, 4.0)))  # 樹林一塊一塊的
        if z > 2 * S and random.random() < grove * 0.9:
            put(random.choice(rounds), x, z, random.uniform(0.85, 1.25), 1.1)
            count += 1
        elif z < 2 * S and abs(x) > 30 * S and random.random() < 0.3:
            put(random.choice(pines), x, z, random.uniform(0.8, 1.2), 1.1)
            count += 1

    # 南岸沙灘上的石頭、台地上的小花：藍、白、黃
    rocks = rock_templates(["#B9B4AA", "#A39E95"])
    for _ in range(120):
        a = random.uniform(math.radians(15), math.radians(165))
        r = coast_r(a) + random.uniform(-2.5, 0.4)
        x, z = r * math.cos(a), r * math.sin(a)
        if abs(x - DOCK[0]) > 4:
            plants.append((random.choice(rocks), x, z, h(x, z), random.uniform(0.3, 0.7), random.uniform(0, 6.3)))
    flowers = flower_templates(["#8FB8F2", "#FFFFFF", "#FFE27A", "#B9A8FF"], height=0.28, r=0.07)
    for _ in range(2500):
        x, z = random.uniform(-ISLAND_R[0], ISLAND_R[0]), random.uniform(-ISLAND_R[1], ISLAND_R[1])
        if isl.free(x, z, 0.05):
            plants.append((random.choice(flowers), x, z, h(x, z), random.uniform(0.9, 1.3), random.uniform(0, 6.3)))
    scatter(plants, "plant")

    export("cape")
    isl.write_json("cape", OUTLINE, boat, [dock_lamp, (bx, by, bz)])
