"""出海騎車：小帆船開到的島，和借你騎的腳踏車。用 Blender 程式化建模，匯出成網站用的 glTF。

    blender -b --factory-startup --python tools/blender/build_ride.py   （或 npm run ride）

產出（public/models/ride/）：
- bike.glb    腳踏車和騎士。每座島共用
- fuji.glb    富士山島：地形、道路、碼頭、地標、植物，gltfpack 壓縮過
- fuji.json   網站要用的資料：海岸線（畫海）、路網（騎車）、船停的位置

座標規則同 build_island.py：本檔的 2D 位置寫成 (x, z)，z 向前（南邊，碼頭那一側），高度 y。

路網：nodes 是路口（含碼頭），edges 是兩個路口之間的一段路，pts 是沿路每 0.5 取一點 [x, y, z]。
網站只讓腳踏車沿著 pts 走；到了有兩條以上去路的路口，讓騎的人選左或右。

物件命名（Three.js 端靠名字辨識）：
- mob_boat                  停在碼頭邊的小帆船（開場從海上開進來）
- bike_frame / bike_crank   車身、曲柄（原點在五通，網站讓它轉）
- bike_wheel_f / bike_wheel_r  前後輪（原點在輪軸）
- rider_body                騎士的上半身
- rider_thigh_l/r、rider_shin_l/r  大腿、小腿（原點在髖、膝，朝正下方），網站依踏板位置擺角度
- 材質 window / lamp_glow 晚上發光，lake 是湖水
"""
import bpy, bmesh, json, math, random, pathlib, subprocess, sys
from mathutils import Vector, noise

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from common import B, hex_rgba  # noqa: E402
from kit import (blob, box, cyl, finish, forget_materials, join, mat, mesh_obj, pine_tree, round_tree, set_origin,  # noqa: E402
                 sphere, tube)
from harbor import build_boat, build_dock  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "public" / "models" / "ride"
random.seed(20261211)

LEVEL_BEACH = 0.35
LEVEL_GRASS = 1.1
GRASS_FROM = 2.4


def smoothstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(len(a)))


def seg_dist(p, a, b):
    (px, pz), (ax, az), (bx, bz) = p, a, b
    dx, dz = bx - ax, bz - az
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz or 1)))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    forget_materials()


def export(name):
    """匯出目前場景：帶法線，用 gltfpack 量化＋meshopt 壓縮（網站用 MeshoptDecoder 解開）"""
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw = OUT_DIR / f"{name}.raw.glb"
    bpy.ops.export_scene.gltf(filepath=str(raw), export_format="GLB", export_normals=True, export_texcoords=False,
                              export_apply=True, export_yup=True, export_extras=False)
    subprocess.run(["npx", "--no-install", "gltfpack", "-i", str(raw), "-o", str(OUT_DIR / f"{name}.glb"), "-cc", "-kn",
                    "-km"], cwd=ROOT, check=True)
    raw.unlink()
    print("BUILT", name, {o.name: len(o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH"})


# ================================================================ 腳踏車與騎士

WHEEL_R = 0.34
WHEELBASE = 0.5          # 輪軸離車身中心多遠（前後各一）
CRANK = (0.36, -0.04)    # 五通（曲柄中心）的 (高度 y, z)
CRANK_ARM = 0.17
HIP = (0.11, 0.98, -0.14)  # 髖關節 (x, y, z)；左右各一
THIGH, SHIN = 0.44, 0.46   # 大腿、小腿長（小腿含鞋）


def build_bike():
    """借你騎的腳踏車（跟葉山的部屋門口那台同款：紫色車架、前面有籃子），和戴紫色安全帽的騎士。
    車頭朝 +z，原點在兩輪中間的地面"""
    frame, tire = mat("#7B4DFF", rough=0.45), mat("#1B2733", rough=0.7)
    metal, dark = mat("#C7CDD3", rough=0.3), mat("#2B2F36", rough=0.5)
    wy = WHEEL_R
    cy, cz = CRANK
    seat = (0.0, 0.93, -0.2)
    head = (0.0, 0.88, 0.3)   # 車頭管頂端
    # 車身：後下叉、座管、上管、下管、前叉、龍頭、座墊、籃子、擋泥板
    p = [tube([(0, -WHEELBASE, wy, 0.025), (0, cz, cy, 0.03)], frame),
         tube([(0, cz, cy, 0.032), (0, seat[2] + 0.02, seat[1] - 0.06, 0.03)], frame),
         tube([(0, seat[2] + 0.02, seat[1] - 0.12, 0.024), (0, -WHEELBASE, wy, 0.022)], frame),
         tube([(0, seat[2] + 0.03, seat[1] - 0.16, 0.03), (0, head[2] - 0.03, head[1] - 0.06, 0.03)], frame),
         tube([(0, cz, cy, 0.034), (0, head[2] - 0.04, head[1] - 0.18, 0.032)], frame),
         tube([(0, head[2] - 0.02, head[1], 0.03), (0, WHEELBASE, wy, 0.022)], frame),
         tube([(0, head[2] - 0.02, head[1], 0.022), (0, head[2] - 0.04, head[1] + 0.12, 0.022)], metal),
         tube([(-0.26, head[2] - 0.12, head[1] + 0.14, 0.02), (-0.1, head[2] - 0.04, head[1] + 0.13, 0.02),
               (0.1, head[2] - 0.04, head[1] + 0.13, 0.02), (0.26, head[2] - 0.12, head[1] + 0.14, 0.02)], dark),
         sphere(0, seat[2], seat[1], 0.09, mat("#3B2F2A"), scale=(0.75, 1.5, 0.45), seg=12),
         box(0, WHEELBASE + 0.02, head[1] - 0.12, 0.36, 0.26, 0.2, mat("#B98552"), bevel=0.03)]
    for wz in (-WHEELBASE, WHEELBASE):  # 擋泥板：沿著輪胎上緣的弧
        p.append(tube([(0, wz + 0.42 * math.cos(a), wy + 0.42 * math.sin(a), 0.03)
                       for a in (math.radians(d) for d in range(30, 151, 20))], metal, res=6))
    # 車頭燈：晚上網站在這裡放一盞往前照的燈
    p.append(sphere(0, head[2] + 0.1, head[1] - 0.06, 0.06, mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2), seg=12))
    join(p, "bike_frame")

    for wz, name in ((WHEELBASE, "bike_wheel_f"), (-WHEELBASE, "bike_wheel_r")):
        w = []
        bpy.ops.mesh.primitive_torus_add(major_radius=WHEEL_R - 0.03, minor_radius=0.035, major_segments=32,
                                         minor_segments=8, location=B(0, wz, wy), rotation=(0, math.pi / 2, 0))
        w.append(finish(bpy.context.object, tire, angle=180))
        w.append(cyl(0, wz, wy, 0.04, 0.1, metal, verts=12, rot=(0, math.pi / 2, 0)))
        for k in range(4):  # 四根粗輻條：輪子轉的時候才看得出來
            a = k * math.pi / 4
            w.append(tube([(0, wz - 0.29 * math.sin(a), wy - 0.29 * math.cos(a), 0.008),
                           (0, wz + 0.29 * math.sin(a), wy + 0.29 * math.cos(a), 0.008)], metal, res=4))
        set_origin(join(w, name), 0, wz, wy)

    c = [cyl(0.05, cz, cy, 0.11, 0.02, metal, verts=24, rot=(0, math.pi / 2, 0))]  # 大齒盤
    for s in (-1, 1):  # 左右曲柄方向相反；踏板一直保持水平就不做了
        x = 0.1 * s
        c += [tube([(x, cz, cy, 0.018), (x, cz, cy - s * CRANK_ARM, 0.018)], dark),
              box(x + 0.04 * s, cz, cy - s * CRANK_ARM - 0.015, 0.1, 0.07, 0.03, dark, bevel=0.01)]
    set_origin(join(c, "bike_crank"), 0, cz, cy)


def build_rider():
    """騎士：大頭的 Q 版，紫色安全帽、湖水綠上衣、深色短褲。上半身一個物件，腿四截（網站擺角度）"""
    skin, shirt, shorts = mat("#F2C7A5", rough=0.7), mat("#4FB3A9", rough=0.75), mat("#2E3440", rough=0.8)
    helmet, shoe = mat("#7B4DFF", rough=0.4), mat("#F7F4EE", rough=0.6)
    hx, hy, hz = HIP
    shoulder = (0.0, 1.42, 0.02)
    p = [sphere(0, hz + 0.02, hy + 0.04, 0.2, shorts, scale=(1.0, 0.8, 0.6), seg=16),           # 屁股
         tube([(0, hz + 0.01, hy + 0.02, 0.15), (0, -0.04, 1.22, 0.16), (0, shoulder[2], shoulder[1], 0.13)], shirt, res=10),
         sphere(0, 0.12, 1.74, 0.25, skin, seg=24),                                              # 頭
         sphere(0, 0.1, 1.79, 0.27, helmet, scale=(1.0, 1.08, 0.82), seg=24),                   # 安全帽
         box(0, 0.33, 1.81, 0.28, 0.12, 0.04, helmet, bevel=0.015, tilt=-0.25)]                  # 帽簷
    for s in (-1, 1):  # 眼睛、手臂、手
        p.append(sphere(0.085 * s, 0.355, 1.72, 0.03, mat("#2B2F36"), scale=(0.8, 0.5, 1.2), seg=8))
        grip = (0.24 * s, 0.5, 1.07)
        p += [tube([(0.17 * s, shoulder[2], shoulder[1] - 0.03, 0.06), (0.22 * s, 0.26, 1.2, 0.05), (grip[0], grip[1] - 0.04,
                                                                                                 grip[2] + 0.02, 0.045)], skin),
              sphere(0.17 * s, shoulder[2], shoulder[1] - 0.02, 0.075, shirt, seg=12),
              sphere(grip[0], grip[1], grip[2] + 0.01, 0.05, skin, seg=10)]
    join(p, "rider_body")
    for s, side in ((-1, "l"), (1, "r")):
        x = hx * s
        thigh = join([tube([(x, hz, hy, 0.085), (x, hz, hy - THIGH, 0.07)], shorts)], f"rider_thigh_{side}")
        set_origin(thigh, x, hz, hy)
        shin = join([tube([(x, hz, hy - THIGH, 0.06), (x, hz, hy - THIGH - SHIN + 0.06, 0.045)], skin),
                     box(x, hz + 0.05, hy - THIGH - SHIN, 0.1, 0.22, 0.08, shoe, bevel=0.03)], f"rider_shin_{side}")
        set_origin(shin, x, hz, hy - THIGH)


clear_scene()
build_bike()
build_rider()
export("bike")


# ================================================================ 富士山島

clear_scene()
SCENE = bpy.context.scene
ISLAND_R = (50.0, 46.0)   # 島的半徑（x, z）
FUJI = (0.0, -6.0)        # 富士山山頂
FUJI_H, FUJI_R = 28.0, 31.0
CRATER = 2.6              # 火口半徑
LAKE = (-39.0, -8.0, 6.0, 9.5)  # 湖：中心、半徑（x, z）
DOCK_X, DOCK_FROM, DOCK_TO = 0.0, 40.5, 47.5


def coast_r(a):
    """海岸線：橢圓加一點起伏。a 是從島中心看的角度（atan2(z, x)）"""
    w = 1 + 0.05 * math.sin(3 * a + 0.7) + 0.035 * math.sin(5 * a + 2.1) + 0.02 * math.sin(11 * a + 0.4)
    c, s = math.cos(a), math.sin(a)
    return w / math.sqrt((c / ISLAND_R[0]) ** 2 + (s / ISLAND_R[1]) ** 2)


def coast_dist(x, z):
    """離海岸多遠：島內為正（近似值，島夠圓就夠準）"""
    return coast_r(math.atan2(z, x)) - math.hypot(x, z)


OUTLINE = [(coast_r(a) * math.cos(a), coast_r(a) * math.sin(a)) for a in (2 * math.pi * k / 120 for k in range(120))]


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


LAKE_Y = 1.0


def natural(x, z):
    """還沒鋪路的地面高度"""
    s = coast_dist(x, z)
    if s < 0:
        return max(-2.6, LEVEL_BEACH + 0.5 * s)
    beach = LEVEL_BEACH + 0.12 * min(s, GRASS_FROM)
    if s < GRASS_FROM:
        return beach
    h = beach + (LEVEL_GRASS - beach) * smoothstep((s - GRASS_FROM) / 0.4)
    h += fuji_h(x, z) * smoothstep((s - GRASS_FROM) / 8)
    h += 0.35 * noise.noise(Vector((x * 0.12, z * 0.12, 3.0))) * smoothstep((s - GRASS_FROM) / 3)
    e = lake_e(x, z)
    if e < 1.25:  # 湖：往下挖，湖岸一圈沙
        h = h + (LAKE_Y - 0.7 - h) * smoothstep((1.25 - e) / 0.3)
    return h


# ---------------------------------------------------------------- 路網

ROAD_W = {"road": 2.6, "trail": 2.0}


def ring_pt(t, r=30.0):
    """環山公路上的點：t 是從南邊（+z）往東繞的角度"""
    rr = r + 2.2 * math.sin(3 * t + 0.8) + 1.0 * math.sin(5 * t + 2.0)
    return FUJI[0] + rr * math.sin(t), FUJI[1] + rr * math.cos(t)


def catmull(ctrl, step=0.5):
    """控制點連成平滑曲線（端點固定），每隔約 step 取一點"""
    pts = []
    n = len(ctrl)
    for i in range(n - 1):
        p0, p1, p2, p3 = ctrl[max(i - 1, 0)], ctrl[i], ctrl[i + 1], ctrl[min(i + 2, n - 1)]
        seg = max(2, round(math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step))
        for k in range(seg):
            t = k / seg
            pts.append(tuple(0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
                                    + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3) for c in (0, 1)))
    pts.append(ctrl[-1])
    return resample(pts, step)


def resample(pts, step):
    out, acc = [pts[0]], 0.0
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        while acc + L >= step:
            t = (step - acc) / L
            a = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            out.append(a)
            acc = 0.0
        acc += L
    if math.hypot(out[-1][0] - pts[-1][0], out[-1][1] - pts[-1][1]) > step * 0.3:
        out.append(pts[-1])
    else:
        out[-1] = pts[-1]
    return out


def arc(t0, t1, r=30.0, n=None):
    n = n or max(3, int(abs(t1 - t0) * r / 4))
    return [ring_pt(t0 + (t1 - t0) * k / n, r) for k in range(n + 1)]


D = math.radians
NODES = {
    "dock": (DOCK_X, DOCK_TO - 1.0),
    "south": ring_pt(0.0),
    "e1": ring_pt(D(52)),
    "e2": ring_pt(D(140)),
}
# 五合目支線：從環山公路岔出去，繞上山腰再下來
MOUNTAIN = [NODES["e1"], ring_pt(D(62), 27.5), ring_pt(D(76), 22.0), ring_pt(D(96), 19.5), ring_pt(D(116), 21.5),
            ring_pt(D(130), 27.0), NODES["e2"]]
EDGES = [
    # id、兩端路口、種類（路寬與顏色）、名稱（網站岔路按鈕的字）、控制點
    ("pier", "dock", "south", "road", "harbor",
     [NODES["dock"], (DOCK_X, DOCK_FROM - 0.5), (DOCK_X - 0.6, 33.0), (0.4, 28.0), NODES["south"]]),
    ("east", "south", "e1", "road", "coast", arc(0, D(52))),
    ("cape", "e1", "e2", "road", "coast", arc(D(52), D(140))),
    ("fifth", "e1", "e2", "trail", "mountain", MOUNTAIN),
    ("lake", "e2", "south", "road", "lake", arc(D(140), D(360))),
]


def edge_points():
    out = {}
    for eid, a, b, kind, _, ctrl in EDGES:
        ctrl = list(ctrl)
        ctrl[0], ctrl[-1] = NODES[a], NODES[b]
        out[eid] = catmull(ctrl)
    return out


EDGE_XZ = edge_points()


def smooth_heights(xz, ys, window):
    """沿路把高度做移動平均，騎起來才不會一顛一顛；兩端固定（路口要接得起來）"""
    n = len(ys)
    out = []
    for i in range(n):
        k = min(window, i, n - 1 - i)
        out.append(sum(ys[i - k:i + k + 1]) / (2 * k + 1))
    return out


MAX_GRADE = 0.28  # 最陡的坡：每前進 1 最多爬升這麼多


def limit_grade(ys, step=0.5):
    """坡度限制：從頭往後、再從尾往前各掃一遍，每一步的高低差壓在 MAX_GRADE 以內（兩端的路口高度不動）"""
    g = MAX_GRADE * step
    out = list(ys)
    for i in range(1, len(out) - 1):
        out[i] = min(max(out[i], out[i - 1] - g), out[i - 1] + g)
    for i in range(len(out) - 2, 0, -1):
        out[i] = min(max(out[i], out[i + 1] - g), out[i + 1] + g)
    return out


def on_dock(x, z):
    return abs(x - DOCK_X) < 1.0 and z > DOCK_FROM + 0.8


ROAD = {}  # eid -> [(x, y, z)]
NODE_Y = {nid: (0.52 if nid == "dock" else natural(*p) + 0.1) for nid, p in NODES.items()}
for eid, a, b, kind, _, _ in EDGES:
    xz = EDGE_XZ[eid]
    ys = [0.52 if on_dock(x, z) else max(natural(x, z), LEVEL_GRASS - 0.2) for x, z in xz]
    ys = smooth_heights(xz, ys, 10)
    n = len(ys)
    for i in range(n):  # 兩端漸漸接到路口的高度
        f = smoothstep(1 - min(i, n - 1 - i) / 12)
        end = NODE_Y[a] if i < n / 2 else NODE_Y[b]
        ys[i] = ys[i] + (end - ys[i]) * f
        if on_dock(*xz[i]):
            ys[i] = 0.52
    ys = limit_grade(ys)
    ROAD[eid] = [(x, y, z) for (x, z), y in zip(xz, ys)]
KIND = {eid: kind for eid, _, _, kind, _, _ in EDGES}

# 找最近的路：把路上的點放進格子裡
CELL = 4.0
BUCKETS = {}
for eid, pts in ROAD.items():
    for x, y, z in pts:
        BUCKETS.setdefault((int(x // CELL), int(z // CELL)), []).append((x, y, z, ROAD_W[KIND[eid]] / 2))


def nearest_road(x, z, reach=1):
    """最近的路點：(距離扣掉半個路寬, 路面高度)；附近沒有路回傳 (inf, 0)"""
    best = (math.inf, 0.0)
    cx, cz = int(x // CELL), int(z // CELL)
    for i in range(cx - reach, cx + reach + 1):
        for j in range(cz - reach, cz + reach + 1):
            for px, py, pz, half in BUCKETS.get((i, j), ()):
                d = math.hypot(x - px, z - pz) - half
                if d < best[0]:
                    best = (d, py)
    return best


def height(x, z):
    """地面高度：路兩邊削平（填平）成路面高度，往外慢慢接回原本的地形"""
    h = natural(x, z)
    d, ry = nearest_road(x, z)
    if d < 6 and not on_dock(x, z) and coast_dist(x, z) > 0.5:  # 邊坡放寬一點，才不會削出一道硬邊
        h = h + (ry - 0.03 - h) * (1 - smoothstep((d - 0.2) / 5.5))
    return h


# ---------------------------------------------------------------- 地形

COL = {k: hex_rgba(v) for k, v in {
    "deep": "#C9B07C", "sand": "#EEDCAB", "sand2": "#E5CF98", "grass": "#8CC56F", "grass2": "#7BB862",
    "forest": "#5E9A5A", "forest2": "#4E8A55", "rock": "#8A7C98", "rock2": "#6F6388", "snow": "#F4F6FA",
    "snow2": "#DCE4F0", "shoulder": "#C9B48E", "lakebed": "#9FC6B4"}.items()}
SNOW_Y = 20.0


def terrain_color(x, z, y):
    n = noise.noise(Vector((x * 0.3, z * 0.3, 2.0)))
    if y < 0.05:
        return COL["deep"]
    if lake_e(x, z) < 1.0 and y < LAKE_Y:
        return COL["lakebed"]
    if y < LEVEL_GRASS - 0.25:
        return mix(COL["sand"], COL["sand2"], 0.5 + 0.5 * n)
    green = mix(COL["grass"], COL["grass2"], 0.5 + 0.5 * n)
    d, _ = nearest_road(x, z)
    if d < 0.6:  # 路肩
        green = mix(COL["shoulder"], green, smoothstep((d + 0.1) / 0.7))
    if y < 5:
        return green
    a = math.atan2(z - FUJI[1], x - FUJI[0])
    forest = mix(COL["forest"], COL["forest2"], 0.5 + 0.5 * n)
    rock = mix(COL["rock"], COL["rock2"], 0.5 + 0.5 * noise.noise(Vector((x * 0.6, z * 0.6, 5.0))))
    c = mix(green, forest, smoothstep((y - 5) / 3))
    c = mix(c, rock, smoothstep((y - 9.5) / 3))
    # 積雪：邊緣鋸齒狀，順著山溝往下流成一條條
    gully = max(0.0, math.sin(a * 13 + 0.5 * math.sin(a * 5))) ** 6
    line = SNOW_Y + 1.2 * math.sin(a * 7) + 0.8 * noise.noise(Vector((x * 0.4, z * 0.4, 9.0))) - 4.5 * gully
    snow = mix(COL["snow"], COL["snow2"], 0.5 + 0.5 * n)
    return mix(c, snow, smoothstep((y - line + 0.6) / 1.4))  # 格子 0.6 寬：交界放寬才不會一階一階


def build_terrain():
    step, hx, hz = 0.6, 58.8, 54.0
    nx, nz = int(2 * hx / step) + 1, int(2 * hz / step) + 1
    xs = [-hx + c * step for c in range(nx)]
    zs = [-hz + r * step for r in range(nz)]
    hs = [[height(x, z) for x in xs] for z in zs]
    mesh = bpy.data.meshes.new("terrain")
    bm = bmesh.new()
    grid = [[bm.verts.new(B(xs[c], zs[r], hs[r][c])) for c in range(nx)] for r in range(nz)]
    for r in range(nz - 1):
        for c in range(nx - 1):
            quad = (grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c])
            if max(v.co.z for v in quad) >= -2.5:
                bm.faces.new(quad)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
        f.smooth = True
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    attr = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for v in mesh.vertices:
        attr.data[v.index].color = terrain_color(v.co.x, -v.co.y, v.co.z)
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


def ribbon(pts, half, y_off, material, name=None):
    """沿著路點鋪一條帶子（路面、標線）"""
    verts, faces = [], []
    n = len(pts)
    for i, (x, y, z) in enumerate(pts):
        ax, _, az = pts[max(i - 1, 0)]
        bx, _, bz = pts[min(i + 1, n - 1)]
        tx, tz = bx - ax, bz - az
        L = math.hypot(tx, tz) or 1
        nx, nz = -tz / L * half, tx / L * half
        verts += [(x - nx, z - nz, y + y_off), (x + nx, z + nz, y + y_off)]
    for i in range(n - 1):
        faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    o = mesh_obj(verts, faces, material, angle=60)
    o.data.update()
    if o.data.polygons and o.data.polygons[0].normal.z < 0:  # 正面朝上
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode="OBJECT")
    if name:
        o.name = name
    return o


def near_junction(x, z, r=4.2):
    """路口（不含碼頭）附近：路面交疊的地方不畫標線"""
    return any(math.hypot(x - nx, z - nz) < r for nid, (nx, nz) in NODES.items() if nid != "dock")


def build_roads():
    """路面：公路是柏油加白色標線，五合目的山路是碎石。每條路高度錯開一點點，路口交疊才不會閃"""
    asphalt, gravel = mat("#5E6270", rough=0.9), mat("#B9A27E", rough=1.0)
    paint = mat("#F7F4EE", rough=0.7)
    p = []
    for k, (eid, _, _, kind, _, _) in enumerate(EDGES):
        pts = [pt for pt in ROAD[eid] if not on_dock(pt[0], pt[2])]
        if len(pts) < 2:
            continue
        y0 = 0.06 + 0.012 * k
        half = ROAD_W[kind] / 2
        if kind == "trail":
            p.append(ribbon(pts, half, y0, gravel))
            continue
        p.append(ribbon(pts, half, y0, asphalt))
        for s in (-1, 1):  # 路邊白線：往內縮一點；路口附近斷開，才不會畫過別條路
            run = []
            n = len(pts)
            for i, (x, y, z) in enumerate(pts):
                ax, _, az = pts[max(i - 1, 0)]
                bx, _, bz = pts[min(i + 1, n - 1)]
                L = math.hypot(bx - ax, bz - az) or 1
                if near_junction(x, z):
                    if len(run) > 1:
                        p.append(ribbon(run, 0.05, y0 + 0.006, paint))
                    run = []
                    continue
                run.append((x - s * (bz - az) / L * (half - 0.2), y, z + s * (bx - ax) / L * (half - 0.2)))
            if len(run) > 1:
                p.append(ribbon(run, 0.05, y0 + 0.006, paint))
        for i in range(4, len(pts) - 4, 6):  # 中線：虛線
            if not near_junction(pts[i][0], pts[i][2]):
                p.append(ribbon(pts[i:i + 3], 0.06, y0 + 0.006, paint))
    return join(p, "roads")


def build_lake():
    """湖面：平平的一片，網站另外讓它反光"""
    cx, cz, rx, rz = LAKE
    ring = [(cx + rx * 1.12 * math.cos(a), cz + rz * 1.12 * math.sin(a), LAKE_Y)
            for a in (2 * math.pi * k / 48 for k in range(48))]
    o = mesh_obj(ring, [tuple(range(48))], mat("#5CC0D8", "lake", rough=0.15), angle=80)
    o.data.update()
    if o.data.polygons[0].normal.z < 0:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode="OBJECT")
    o.name = "lake"
    return o


# ---------------------------------------------------------------- 地標

def build_torii(x, z, span=4.6, h=4.6):
    """紅色鳥居：兩根柱子、上面微微翹起的笠木、底下的貫"""
    y = height(x, z)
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


def house(x, z, w, d, h, rot, wall, roof):
    """小房子：白牆、深色的人字屋頂、亮燈的窗"""
    y = height(x, z)
    c, s = math.cos(rot), math.sin(rot)

    def at(dx, dz):
        return x + dx * c + dz * s, z - dx * s + dz * c

    p = [box(x, z, y - 0.1, w, d, h + 0.1, mat(wall), rot=rot, bevel=0.04)]
    # 屋頂：沿著 w 方向的三角柱，兩邊多伸出去一點
    ov, rh = 0.25, 0.75 * min(w, d)
    v = []
    for dx in (-w / 2 - ov, w / 2 + ov):
        for dz, dy in ((-d / 2 - ov, -0.15), (0, rh), (d / 2 + ov, -0.15)):
            px, pz = at(dx, dz)
            v.append((px, pz, y + h + dy))
    roof_o = mesh_obj(v, [(0, 1, 4, 3), (1, 2, 5, 4), (0, 2, 1), (3, 4, 5)], mat(roof), solidify=0.1,
                      angle=30)
    p.append(roof_o)
    for k in (-1, 1):  # 前面兩扇窗
        px, pz = at(k * w * 0.25, d / 2 + 0.03)
        p.append(box(px, pz, y + h * 0.4, 0.45, 0.06, 0.45, mat("#BFE3F2", "window", rough=0.2), rot=rot, bevel=0.02))
    return p


def build_pagoda(x, z):
    """五重塔：朱紅色的塔身一層層縮小，深色的寬屋簷，頂上金色的相輪"""
    y = height(x, z)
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


def build_hut(x, z):
    """五合目的小屋：木頭小屋、紅色屋頂，門口一張長椅"""
    y = height(x, z)
    p = [box(x, z, y - 0.6, 3.0, 2.2, 0.7, mat("#8A6A4F"), bevel=0.04)]
    p += house(x, z, 2.6, 1.8, 1.6, 0.0, "#B98E5E", "#C0473A")
    p.append(box(x, z + 1.5, y + 0.35, 1.4, 0.4, 0.08, mat("#A0703F"), bevel=0.02))
    for s in (-0.55, 0.55):
        p.append(box(x + s, z + 1.5, y, 0.08, 0.35, 0.36, mat("#5E4A3A"), bevel=0.01))
    return join(p, "hut")


# ---------------------------------------------------------------- 組裝

terrain = build_terrain()
build_roads()
build_lake()
_, dock_lamp = build_dock(DOCK_X, DOCK_FROM, DOCK_TO)
BOAT = (DOCK_X + 2.3, DOCK_TO - 1.6)
build_boat(*BOAT)
build_torii(DOCK_X - 0.3, 35.0)
PAGODA = ring_pt(D(30), 37.5)
build_pagoda(*PAGODA)
HUT = ring_pt(D(96), 16.4)
build_hut(*HUT)

# 南邊的小村子：碼頭那條路兩旁
village = []
VILLAGE = [(-5.0, 30.5, 2.4, 2.0, 1.6, 0.1, "#F2EBDD"), (-8.6, 33.2, 2.8, 2.2, 1.8, -0.2, "#EFE3CF"),
           (-6.2, 37.0, 2.2, 1.9, 1.5, 0.3, "#F7F4EE"), (5.4, 31.0, 2.6, 2.0, 1.7, -0.15, "#F7F4EE"),
           (8.8, 34.6, 2.4, 2.2, 1.6, 0.25, "#F2EBDD"), (4.8, 37.4, 2.0, 1.8, 1.4, 0.05, "#EFE3CF")]
for hx, hz, w, d, h, rot, wall in VILLAGE:
    village += house(hx, hz, w, d, h, rot, wall, random.choice(["#4A5366", "#5B4A44", "#3F4D5C"]))
join(village, "village")

blocked = [(hx, hz, math.hypot(w, d) / 2 + 0.8) for hx, hz, w, d, *_ in VILLAGE]
blocked += [(*PAGODA, 3.2), (*HUT, 2.4), (DOCK_X, 35.0, 3.4), (*BOAT, 2.0)]


def free(x, z, r):
    if coast_dist(x, z) < 3.0 or lake_e(x, z) < 1.3:
        return False
    if nearest_road(x, z, 2)[0] < 1.3 + r:
        return False
    return all(math.hypot(x - bx, z - bz) > br + r for bx, bz, br in blocked)


trees, spots = [], []
BLOSSOM = ["#F4B6C8", "#F7C9D6", "#EFA3BA"]
LEAF = ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]
# 櫻花：五重塔和湖邊
for cx, cz, n, rr in ((*PAGODA, 9, 5.5), (LAKE[0] + 4, LAKE[1] - 2, 8, 9.0), (-4.0, 26.0, 3, 3.5)):
    for _ in range(n * 8):
        if sum(1 for s in spots if math.hypot(s[0] - cx, s[1] - cz) < rr + 1) >= n:
            break
        a, d = random.uniform(0, 2 * math.pi), random.uniform(2.5, rr)
        x, z = cx + d * math.cos(a), cz + d * math.sin(a)
        if free(x, z, 1.0) and all(math.hypot(x - a2, z - b2) > 2.0 for a2, b2 in spots):
            spots.append((x, z))
            trees += round_tree(x, z, height(x, z), random.uniform(1.0, 1.3), BLOSSOM)
# 山腳的松樹林（樹海），和平地上零星的圓樹
tries = 0
while len(spots) < 230 and tries < 9000:
    tries += 1
    x, z = random.uniform(-50, 50), random.uniform(-46, 44)
    y = height(x, z)
    if y > 9.5 or not free(x, z, 0.9) or any(math.hypot(x - a, z - b) < 2.0 for a, b in spots):
        continue
    r = math.hypot(x - FUJI[0], z - FUJI[1])
    if r < 30 and random.random() < 0.85 or random.random() < 0.35:
        spots.append((x, z))
        trees += pine_tree(x, z, y, random.uniform(0.9, 1.4))
    elif random.random() < 0.5:
        spots.append((x, z))
        trees += round_tree(x, z, y, random.uniform(0.85, 1.2), LEAF)
join(trees, "trees")

props = []
for _ in range(36):  # 沙灘上的石頭
    a = random.uniform(0, 2 * math.pi)
    r = coast_r(a) + random.uniform(-2.0, 0.6)
    x, z = r * math.cos(a), r * math.sin(a)
    if abs(x - DOCK_X) < 3 and z > 30:
        continue
    props.append(blob(x, z, height(x, z) + 0.08, random.uniform(0.3, 0.75), mat(random.choice(["#B9B4AA", "#A39E95"])),
                      bump=0.25, scale=(1.2, 1, 0.65)))
for _ in range(220):  # 花
    x, z = random.uniform(-48, 48), random.uniform(-44, 42)
    y = height(x, z)
    if y < 5 and free(x, z, 0.05):
        props.append(cyl(x, z, y - 0.05, 0.02, 0.33, mat("#5E9E55"), verts=6))
        props.append(sphere(x, z, y + 0.3, 0.08, mat(random.choice(["#F7A1B5", "#FFE27A", "#FFFFFF", "#C9A8FF"])),
                            scale=(1, 1, 0.7), seg=10))
join(props, "props")

export("fuji")

r2 = lambda v: round(v, 2)
data = {
    "outline": [[r2(x), r2(z)] for x, z in OUTLINE],
    "nodes": {nid: [r2(x), r2(NODE_Y[nid]), r2(z)] for nid, (x, z) in NODES.items()},
    "edges": [{"id": eid, "a": a, "b": b, "kind": kind, "name": name, "pts": [[r2(x), r2(y), r2(z)] for x, y, z in ROAD[eid]]}
              for eid, a, b, kind, name, _ in EDGES],
    "boat": [r2(BOAT[0]), r2(BOAT[1])],
    "lamps": [[r2(v) for v in dock_lamp]],
    "fuji": [FUJI[0], r2(fuji_h(*FUJI) + CRATER), FUJI[1]],
}
(OUT_DIR / "fuji.json").write_text(json.dumps(data, ensure_ascii=False))
print("RIDE BUILT", {e["id"]: len(e["pts"]) for e in data["edges"]})
