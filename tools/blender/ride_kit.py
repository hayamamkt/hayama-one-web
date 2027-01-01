"""出海騎車的島共用的工具：海岸線、路網、地面高度、地形網格、路面、湖、小房子、匯出。

每座島（ride_fuji.py、ride_cape.py、ride_sunflower.py）只要寫出自己的「長相」：
- 海岸線：polar_coast() 給半徑和起伏
- 原始地形：natural(x, z) → 高度（還沒鋪路）
- 路網：路口位置 nodes 和路段 edges（控制點）
- 地形顏色、地標、植物

Island 把路網算成沿路的點（含高度、坡度限制），再用路去削平、填平地形。
座標規則同 build_island.py：本檔的 2D 位置寫成 (x, z)，z 向前（南邊，碼頭那一側），高度 y。
碼頭一律在島的南邊、沿著 z 伸進海裡：網站的小帆船從南方的外海開進來。
"""
import bpy, bmesh, json, math, pathlib, random, subprocess
from common import B, hex_rgba
from kit import blob, box, cyl, forget_materials, join, mat, mesh_obj, set_origin, sphere

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "public" / "models" / "ride"

LEVEL_BEACH = 0.35   # 沙灘的高度
LEVEL_GRASS = 1.1    # 草地從這個高度開始
GRASS_FROM = 2.4     # 離海岸多遠開始長草
DOCK_Y = 0.52        # 碼頭木板的高度
ROAD_W = {"road": 2.6, "trail": 2.0}  # 公路（柏油）、小路（碎石、泥土）的寬度
# 路面浮在地面上多高；每條路再往上錯開一點（路口交疊才不會閃）。
# 網站的模型位置有量化（大島約 6 mm 一格）：標線原本只浮 6 mm，跟一格一樣，遠看會跟路面搶著畫、一閃一閃
ROAD_LIFT, ROAD_STEP, PAINT_LIFT = 0.04, 0.002, 0.02
TERRAIN_GAP = 0.02  # 路面比兩旁地形高多少：地形網格一格 0.6 公尺，貼太近三角形會戳穿路面；這個高度肉眼看不出縫
MAX_GRADE = 0.28     # 最陡的坡：每前進 1 最多爬升這麼多（網站的測試也看這個）

# 地形的頂點顏色（每座島可以再加自己的）
COLORS = {k: hex_rgba(v) for k, v in {
    "deep": "#C9B07C", "sand": "#EEDCAB", "sand2": "#E5CF98", "grass": "#8CC56F", "grass2": "#7BB862",
    "forest": "#5E9A5A", "forest2": "#4E8A55", "rock": "#8A7C98", "rock2": "#6F6388", "snow": "#F4F6FA",
    "snow2": "#DCE4F0", "shoulder": "#C9B48E", "lakebed": "#9FC6B4"}.items()}


def smoothstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(len(a)))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    forget_materials()


def _textured(m):
    return bool(m and m.use_nodes and any(n.type == "TEX_IMAGE" and n.image for n in m.node_tree.nodes))


def export(name, out_dir=OUT_DIR):
    """匯出目前場景成兩個檔（放在 out_dir），都帶法線、用 gltfpack 量化＋meshopt 壓縮（網站用 MeshoptDecoder 解開）：
    - <name>.glb：scatter 以外的東西。-kn 保留有名字的物件（網站要找 mob_boat、spin_* 等），-km 保留材質名稱，-kv 保留河水面的 UV（純色的材質 gltfpack 預設會把 UV 丟掉），-vtf 存浮點 UV（量化的 UV 靠貼圖變換還原，沒貼圖的水面會被壓成 0～1）
    - <name>.plants.glb：scatter 種的樹、花（inst_ 開頭）。-mi 存成 GPU instancing：一種樹只存一份網格加上每棵的位置。
      gltfpack 開了 -kn 就不做 instancing，所以分開存"""
    out_dir.mkdir(parents=True, exist_ok=True)
    objs = list(bpy.context.scene.objects)
    plants = [o for o in objs if o.name.startswith("inst_")]
    for out, group, flags in ((name, [o for o in objs if o not in plants], ["-kn", "-km", "-kv", "-vtf"]),
                              (f"{name}.plants", plants, ["-mi"])):
        if not group:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in group:
            o.select_set(True)
        raw = out_dir / f"{out}.raw.glb"
        # 有貼圖的東西（Quaternius 的樹、部屋後面大樹的葉子，見 usn.py）要帶 UV；其他都是純色，UV 拿掉省空間
        for o in group:
            if o.type == "MESH" and o.name != "thing_river" and "marks" not in o.data.uv_layers and not any(_textured(m) for m in o.data.materials):  # 河的水面要 UV（水紋靠它流動）
                while o.data.uv_layers:
                    o.data.uv_layers.remove(o.data.uv_layers[0])
        bpy.ops.export_scene.gltf(filepath=str(raw), export_format="GLB", export_normals=True,
                                  export_texcoords=True,
                                  export_apply=True, export_yup=True, export_extras=False, use_selection=True)
        # -vp 16：島很大，位置的量化多給幾位，小東西才不會歪掉
        subprocess.run(["npx", "--no-install", "gltfpack", "-i", str(raw), "-o", str(out_dir / f"{out}.glb"), "-cc",
                        "-vp", "16", *flags], cwd=ROOT, check=True)
        raw.unlink()
    counts = {}
    for o in objs:
        if o.type == "MESH":
            key = "inst_" + o.name.split("_")[1].split(".")[0] if o in plants else o.name
            counts[key] = counts.get(key, 0) + (1 if o in plants else len(o.data.polygons))
    print("BUILT", name, counts)


# ---------------------------------------------------------------- 種很多東西（樹、花、石頭）

def template(parts):
    """一個樣板（例如一棵樹）：在原點建好的零件合成一個物件，原點在地面"""
    return set_origin(join(parts, "tpl"), 0, 0, 0)


def scatter(spots, name):
    """把樣板放到很多地方：spots = [(樣板, x, z, y, 縮放, 轉角)]。
    每個都是共用網格的複本（不是真的複製一份），匯出到 <島>.plants.glb 變成 GPU instancing。用完樣板就收掉"""
    used = set()
    for tpl, x, z, y, s, yaw in spots:
        o = bpy.data.objects.new(f"inst_{name}", tpl.data)
        o.location = B(x, z, y)
        o.scale = (s, s, s)
        o.rotation_euler = (0, 0, yaw)
        bpy.context.scene.collection.objects.link(o)
        used.add(tpl)
    for tpl in used:
        bpy.data.objects.remove(tpl)


class Spacing:
    """種東西時保持距離：放進格子裡，查附近有沒有太近的（比一個個比快很多）"""

    def __init__(self, cell=4.0):
        self.cell, self.grid = cell, {}

    def ok(self, x, z, r):
        cx, cz = int(x // self.cell), int(z // self.cell)
        reach = int(r // self.cell) + 1
        for i in range(cx - reach, cx + reach + 1):
            for j in range(cz - reach, cz + reach + 1):
                for px, pz, pr in self.grid.get((i, j), ()):
                    if math.hypot(x - px, z - pz) < r + pr:
                        return False
        return True

    def add(self, x, z, r):
        self.grid.setdefault((int(x // self.cell), int(z // self.cell)), []).append((x, z, r))

    def count_near(self, x, z, d):
        return sum(1 for cell in self.grid.values() for px, pz, _ in cell if math.hypot(x - px, z - pz) < d)


# ---------------------------------------------------------------- 海岸與地面

def polar_coast(radii, waves):
    """海岸線：橢圓（radii 是 x、z 方向的半徑）乘上幾道起伏 waves = [(振幅, 頻率, 相位)]。
    回傳 (coast_r, coast_dist, outline)：coast_r(a) 是角度 a（atan2(z, x)）方向的海岸半徑，
    coast_dist(x, z) 是離海岸多遠（島內為正；近似值，島夠圓就夠準），outline 是 120 點的海岸線"""
    rx, rz = radii

    def coast_r(a):
        w = 1
        for amp, f, ph in waves:
            w += amp * math.sin(f * a + ph)
        c, s = math.cos(a), math.sin(a)
        return w / math.sqrt((c / rx) ** 2 + (s / rz) ** 2)

    def coast_dist(x, z):
        return coast_r(math.atan2(z, x)) - math.hypot(x, z)

    outline = [(coast_r(a) * math.cos(a), coast_r(a) * math.sin(a)) for a in (2 * math.pi * k / 120 for k in range(120))]
    return coast_r, coast_dist, outline


def shore(s):
    """海邊的地面：s 是離海岸多遠。海裡往下斜、一段沙灘、再往上接到草地的高度"""
    if s < 0:
        return max(-2.6, LEVEL_BEACH + 0.5 * s)
    beach = LEVEL_BEACH + 0.12 * min(s, GRASS_FROM)
    if s < GRASS_FROM:
        return beach
    return beach + (LEVEL_GRASS - beach) * smoothstep((s - GRASS_FROM) / 0.4)


def inland(s, width):
    """離開沙灘之後，往內陸 width 的距離內從 0 漸漸變成 1：山、丘陵從這裡長出來"""
    return smoothstep((s - GRASS_FROM) / width)


# ---------------------------------------------------------------- 曲線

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


def smooth_heights(ys, window):
    """沿路把高度做移動平均，騎起來才不會一顛一顛；兩端固定（路口要接得起來）"""
    n = len(ys)
    out = []
    for i in range(n):
        k = min(window, i, n - 1 - i)
        out.append(sum(ys[i - k:i + k + 1]) / (2 * k + 1))
    return out


def limit_grade(ys, xz):
    """坡度限制：從頭往後、再從尾往前各掃一遍，每一步的高低差壓在 MAX_GRADE × 這一步的長度以內
    （兩端的路口高度不動；最後一步常常比 0.5 短，所以照實際距離算）"""
    g = [MAX_GRADE * math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(xz, xz[1:])]  # g[i]：第 i 點到第 i+1 點
    out = list(ys)
    for i in range(1, len(out) - 1):
        out[i] = min(max(out[i], out[i - 1] - g[i - 1]), out[i - 1] + g[i - 1])
    for i in range(len(out) - 2, 0, -1):
        out[i] = min(max(out[i], out[i + 1] - g[i]), out[i + 1] + g[i])
    return out


def face_up(o):
    """平平的一片（路面、湖面）：法線朝上"""
    o.data.update()
    if o.data.polygons and o.data.polygons[0].normal.z < 0:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode="OBJECT")
    return o


def ribbon(pts, half, y_off, material, name=None, t0=None, t1=None):
    """沿著路點鋪一條帶子（路面、標線）。t0、t1：頭、尾的行進方向（兩段路在只有兩條路的路口接起來時，
    兩邊用同一個方向切，端面才會剛好對齊，不會缺一角或重疊成鋸齒）"""
    verts, faces = [], []
    n = len(pts)
    for i, (x, y, z) in enumerate(pts):
        ax, _, az = pts[max(i - 1, 0)]
        bx, _, bz = pts[min(i + 1, n - 1)]
        tx, tz = bx - ax, bz - az
        if i == 0 and t0:
            tx, tz = t0
        if i == n - 1 and t1:
            tx, tz = t1
        L = math.hypot(tx, tz) or 1
        nx, nz = -tz / L * half, tx / L * half
        verts += [(x - nx, z - nz, y + y_off), (x + nx, z + nz, y + y_off)]
    for i in range(n - 1):
        faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    o = face_up(mesh_obj(verts, faces, material, angle=60))
    if name:
        o.name = name
    return o


# ---------------------------------------------------------------- 一座島

class Island:
    """一座島的路網與地面。

    natural(x, z)     還沒鋪路的地面高度
    coast_dist(x, z)  離海岸多遠（島內為正）
    dock              碼頭 (x, 岸上那一端的 z, 海上那一端的 z)
    nodes             路口 {id: (x, z)}；dock 會自動加上（碼頭末端，騎車的起點和終點）
    edges             路段 [(id, 路口 a, 路口 b, 種類 road/trail, 名稱, 控制點)]，控制點的頭尾會換成路口的位置
    road_floor        路面最低多高（不要騎進湖裡、沙灘裡）
    """

    CELL = 4.0  # 找最近的路：路點放進這麼大的格子裡

    def __init__(self, natural, coast_dist, dock, nodes, edges, road_floor=LEVEL_GRASS - 0.2, road_base=None,
                 fill_weight=None, wide=None, road_fill=None):
        # road_base：算路面高度時用的地面（河床、挖掉的水道不算，路才會橫跨過去）；fill_weight：路邊削平的力道（水道裡是 0）
        self.natural, self.coast_dist = natural, coast_dist
        self.wide = wide or {}  # eid -> (中心線兩側完全整平的半寬, 往外接回坡面的寬度)：側坡很陡的路段用，路邊不會一邊懸空、一邊高牆
        self.fill_weight = fill_weight or (lambda x, z: 1.0)
        self.road_fill = road_fill or self.fill_weight  # 路面兩側整平的力道（只有水道裡不整平）
        base = road_base or natural
        self.dock_x, self.dock_from, self.dock_to = dock
        self.nodes = {"dock": (self.dock_x, self.dock_to - 1.0), **nodes}
        self.edges = edges
        self.kind = {eid: kind for eid, _, _, kind, _, _ in edges}
        self.node_y = {nid: (DOCK_Y if nid == "dock" else self._around(*p, base) + 0.1) for nid, p in self.nodes.items()}
        self.road = {}  # eid -> [(x, y, z)]
        self.deg = {nid: sum(1 for e in edges if nid in (e[1], e[2])) for nid in self.nodes}
        paths = {}
        for eid, a, b, kind, _, ctrl in edges:
            ctrl = list(ctrl)
            ctrl[0], ctrl[-1] = self.nodes[a], self.nodes[b]
            paths[eid] = catmull(ctrl)
        # 只有兩條路接起來的路口：兩段路在路口轉的角度（常常 20 度以上）會變成一個尖角。
        # 把路口前後各 8 公尺的中心線一起磨圓（路口位置最多挪 0.5 公尺）；碼頭不動
        for nid, (nx, nz) in self.nodes.items():
            ends = [(e[0], e[1] == nid) for e in edges if nid in (e[1], e[2])]
            if nid == "dock" or len(ends) != 2 or self.deg[nid] != 2:
                continue
            (ea, sa), (eb, sb) = ends
            A = paths[ea] if not sa else paths[ea][::-1]  # 朝路口走進去
            B = paths[eb] if sb else paths[eb][::-1]       # 從路口走出去
            seq = A[:-1] + B                                # A 的最後一點和 B 的第一點是同一個路口，只留一個
            ia = len(A) - 1
            W = 16
            for _ in range(40):
                new = list(seq)
                for i in range(max(1, ia - W), min(len(seq) - 1, ia + W + 1)):
                    if any(self.at_pier(*seq[j]) for j in (i - 1, i, i + 1)):
                        continue
                    w = 1 - abs(i - ia) / (W + 1)
                    new[i] = tuple(seq[i][k] + w * 0.5 * ((seq[i - 1][k] + seq[i + 1][k]) / 2 - seq[i][k]) for k in (0, 1))
                seq = new
            A2, B2 = seq[:ia] + [seq[ia]], seq[ia:]
            paths[ea] = A2 if not sa else A2[::-1]
            paths[eb] = B2 if sb else B2[::-1]
            self.nodes[nid] = (seq[ia][0], seq[ia][1])  # 路口位置跟著磨圓後的路端點，home.json 的節點座標才會跟路端點一致
        for eid, a, b, kind, _, ctrl in edges:
            xz = paths[eid]
            ys = [DOCK_Y if self.at_pier(x, z) else max(base(x, z), road_floor) for x, z in xz]
            ys = smooth_heights(ys, 10)
            n = len(ys)
            for i in range(n):  # 兩端漸漸接到路口的高度
                f = smoothstep(1 - min(i, n - 1 - i) / 12)
                end = self.node_y[a] if i < n / 2 else self.node_y[b]
                ys[i] = ys[i] + (end - ys[i]) * f
                if self.at_pier(*xz[i]):
                    ys[i] = DOCK_Y
            ys = limit_grade(ys, xz)
            # 路面高度的轉折（例如碼頭接上岸那一段從陡坡轉成平的）磨圓：三次 [1,2,1] 平均，碼頭上的點不動
            for _ in range(6):
                ys = [ys[i] if i in (0, n - 1) or any(self.at_pier(*xz[j]) for j in (i - 1, i, i + 1)) else
                      (ys[i - 1] + 2 * ys[i] + ys[i + 1]) / 4 for i in range(n)]
            self.road[eid] = [(x, y, z) for (x, z), y in zip(xz, ys)]
        self.buckets = {}
        for eid, pts in self.road.items():
            for x, y, z in pts:
                self.buckets.setdefault((int(x // self.CELL), int(z // self.CELL)), []).append(
                    (x, y, z, ROAD_W[self.kind[eid]] / 2))
        # 路兩側整平：每條路中心線兩側 (路半寬 + 0.4) 公尺內，地面 = 路面高度（含這條路自己的墊高）減 TERRAIN_GAP，
        # 往外 blend 公尺接回原本的地面（側坡再陡、河岸再低，路面都貼著地，不會像一塊板子浮著）；wide 可以指定更寬的路
        self.wbuckets = {}
        for k, (eid, _a, _b, kind, _n, _c) in enumerate(self.edges):
            _flat, _blend = self.wide.get(eid, (ROAD_W[kind] / 2 + 0.4, 4.5))
            lift = ROAD_LIFT + ROAD_STEP * k - TERRAIN_GAP
            pts = self.road[eid]
            for i, (x, y, z) in enumerate(pts):
                a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
                ds = math.hypot(b[0] - a[0], b[2] - a[2]) or 1.0
                # 順著路的方向和坡度：路邊的點離中心線最近的點不一定在正側面，用坡度往前後推，路面高度才準
                self.wbuckets.setdefault((int(x // self.CELL), int(z // self.CELL)), []).append(
                    (x, y + lift, z, _flat, _blend, (b[0] - a[0]) / ds, (b[2] - a[2]) / ds, (b[1] - a[1]) / ds))
        # 路口的圓形路面（junction_pads）也一樣：圓內地面貼著路面
        for nid, (nx, nz) in self.nodes.items():
            if nid == "dock":
                continue
            here = [k for k, (_, a, b, _kind, _, _) in enumerate(self.edges) if nid in (a, b)]
            if not here:
                continue
            road = any(self.edges[k][3] == "road" for k in here)
            lift = ROAD_LIFT + ROAD_STEP * max(here) + 0.01 - TERRAIN_GAP
            rmax = 3.0 if road else 2.2
            for rr in [0.0] + [1.0 * i for i in range(1, int(rmax) + 1)]:
                for a_ in ([0.0] if rr == 0 else [2 * math.pi * j / max(6, int(6 * rr)) for j in range(max(6, int(6 * rr)))]):
                    x, z = nx + rr * math.cos(a_), nz + rr * math.sin(a_)
                    self.wbuckets.setdefault((int(x // self.CELL), int(z // self.CELL)), []).append(
                        (x, self.nearest_road(x, z, 2)[1] + lift, z, 1.0, 4.5, 0.0, 0.0, 0.0))
        self.deg = {nid: sum(1 for e in self.edges if nid in (e[1], e[2])) for nid in self.nodes}
        self.blocked = []  # 種樹時要避開的圓 (x, z, 半徑)：房子、地標
        self.pads = []     # 整平的圓 (x, z, 半徑, 高度)：離島的分店（ride_green.py 的 shop_spot）
        self.spots = []    # 打卡點（明信片），見 spot()
        self.line_gaps = []  # 邊線留開口的地方 (x, z, 半徑)，見 edge_lines()

    def _around(self, x, z, base=None, r=5.0):
        """路口的高度：取附近一圈的平均，路口剛好落在小土丘上時才不會突然一個陡坡"""
        pts = [(x, z)] + [(x + r * math.cos(a), z + r * math.sin(a)) for a in (k * math.pi / 4 for k in range(8))]
        return sum((base or self.natural)(px, pz) for px, pz in pts) / len(pts)

    def on_dock(self, x, z):
        return abs(x - self.dock_x) < 1.0 and z > self.dock_from + 0.8

    def at_pier(self, x, z):
        """碼頭和它岸上那一小段：路面要跟碼頭木板一樣高，不然柏油會比木板高出一截、或是被沙埋掉"""
        return abs(x - self.dock_x) < 1.0 and z > self.dock_from - 1.0

    def nearest_road(self, x, z, reach=1):
        """最近的路點：(距離扣掉半個路寬, 路面高度)；附近沒有路回傳 (inf, 0)"""
        best = (math.inf, 0.0)
        cx, cz = int(x // self.CELL), int(z // self.CELL)
        for i in range(cx - reach, cx + reach + 1):
            for j in range(cz - reach, cz + reach + 1):
                for px, py, pz, half in self.buckets.get((i, j), ()):
                    d = math.hypot(x - px, z - pz) - half
                    if d < best[0]:
                        best = (d, py)
        return best

    def height(self, x, z):
        """地面高度：路兩邊削平（填平）成路面高度，往外慢慢接回原本的地形"""
        base = h = self.natural(x, z)
        d, ry = self.nearest_road(x, z)
        w_old = 0.0
        if d < 6 and not self.on_dock(x, z) and self.coast_dist(x, z) > 0.5:  # 邊坡放寬一點，才不會削出一道硬邊
            # 路邊 0.6 以內完全削平：地形網格一格比路點疏，削得太貼邊，三角形會從路邊拱上來戳穿路面
            w_old = (1 - smoothstep((d - 0.6) / 5.5)) * self.fill_weight(x, z)
            h = base + (ry + ROAD_LIFT - TERRAIN_GAP - base) * w_old
        if self.wbuckets and self.coast_dist(x, z) > 0.5:
            # 寬整平：離中心線 flat 公尺內地面 = 路面高度 - 0.07，往外 blend 公尺接回原本的地面（側坡再陡也一樣）
            best = None
            cx, cz = int(x // self.CELL), int(z // self.CELL)
            for i in range(cx - 2, cx + 3):
                for j in range(cz - 2, cz + 3):
                    for px, py, pz, flat, blend, tx, tz, gr in self.wbuckets.get((i, j), ()):
                        dc = math.hypot(x - px, z - pz)
                        if dc < flat + blend and (best is None or dc < best[2]):
                            best = (1.0 - smoothstep((dc - flat) / blend), py + gr * ((x - px) * tx + (z - pz) * tz), dc)
            if best and best[0] >= w_old:
                h = base + (best[1] - base) * best[0] * self.road_fill(x, z)
        for px, pz, r, py in self.pads:
            # 路面底下不動，不然整平的地會蓋到路上
            h += (py - h) * (1 - smoothstep((math.hypot(x - px, z - pz) - r) / 2.5)) * smoothstep((d - 1.7) / 0.9)
        if self.pads and d < 1.9 and not self.on_dock(x, z):  # 沙灘接草地的那個坡，別讓地拱到路面上
            h = min(h, ry + ROAD_LIFT - TERRAIN_GAP - 0.12)
        if self.on_dock(x, z):  # 碼頭底下的沙挖低一點，木板才不會被沙埋掉
            h = min(h, DOCK_Y - 0.2)
        return h

    def free(self, x, z, r, wet=lambda x, z: False, shore_gap=3.0):
        """這裡空著嗎（種樹、擺石頭）：不在海邊、水裡、路上，也不碰到房子"""
        if self.coast_dist(x, z) < shore_gap or wet(x, z):
            return False
        if self.nearest_road(x, z, 2)[0] < 1.3 + r:
            return False
        return all(math.hypot(x - bx, z - bz) > br + r for bx, bz, br in self.blocked)

    def shoulder(self, x, z, color, shoulder_color):
        """路肩：路邊一圈土色"""
        d, _ = self.nearest_road(x, z)
        if d < 0.6:
            return mix(shoulder_color, color, smoothstep((d + 0.1) / 0.7))
        return color

    def near_junction(self, x, z, r=4.2):
        """路口（不含碼頭）附近：路面交疊的地方不畫標線"""
        return any(math.hypot(x - nx, z - nz) < r for nid, (nx, nz) in self.nodes.items() if nid != "dock" and self.deg.get(nid, 3) > 2)

    # ------------------------------------------------------------ 建模

    def build_terrain(self, color, hx, hz, step=0.6, keep=-2.5, cut=None, cz=0.0, marks=None):
        """地形網格：x 在 ±hx、z 在 ±hz 之內，每 step 一格；color(x, z, y) 給頂點顏色。
        海底太深（四個角都低於 keep）的格子不要。刪掉的地方邊緣是一格格的階梯，
        keep 要比海底色板低，階梯才會藏在色板底下，不會隔著半透明的海水露出一排沙色鋸齒。
        cut(四個角的 (x, z, y)) 回傳 True 的格子也不要（挖洞用，洞自己要補地面）。
        marks(x, z) 回傳兩個 0～1 的記號，存在 UV（圖層叫 marks），給網站的地形著色器用"""
        nx, nz = int(2 * hx / step) + 1, int(2 * hz / step) + 1
        xs = [-hx + c * step for c in range(nx)]
        zs = [cz - hz + r * step for r in range(nz)]
        hs = [[self.height(x, z) for x in xs] for z in zs]
        self.terrain_heights = (hx, hz, step, hs)  # 草皮要貼著網格長（ride_green.py 的 grass_mask）
        mesh = bpy.data.meshes.new("terrain")
        bm = bmesh.new()
        grid = [[bm.verts.new(B(xs[c], zs[r], hs[r][c])) for c in range(nx)] for r in range(nz)]
        for r in range(nz - 1):
            for c in range(nx - 1):
                quad = (grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c])
                if max(v.co.z for v in quad) < keep:
                    continue
                if cut and cut([(v.co.x, -v.co.y, v.co.z) for v in quad]):
                    continue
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
            attr.data[v.index].color = color(v.co.x, -v.co.y, v.co.z)
        if marks:
            at = [marks(v.co.x, -v.co.y) for v in mesh.vertices]
            uv = mesh.uv_layers.new(name="marks")
            for loop in mesh.loops:
                u, v = at[loop.vertex_index]
                uv.data[loop.index].uv = (u, 1.0 - v)  # 匯出 glTF 時 v 會上下顛倒，先倒過來
        obj = bpy.data.objects.new("terrain", mesh)
        bpy.context.scene.collection.objects.link(obj)
        m = bpy.data.materials.new("terrain")
        m.use_nodes = True
        nodes = m.node_tree.nodes
        vc = nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        m.node_tree.links.new(vc.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
        nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
        obj.data.materials.append(m)
        return obj

    def build_roads(self, trail="#B9A27E", trail_lines=None):
        """路面：公路是柏油加白色標線，小路是一條碎石（trail 是它的顏色）。
        trail_lines 是小路兩邊的邊線顏色（沒給就不畫）：島上還有不能騎的步道時，靠邊線認出能騎的路。
        每條路高度錯開一點點，路口交疊才不會閃"""
        asphalt, gravel = mat("#5E6270", rough=0.9), mat(trail, rough=1.0)
        paint = mat("#F7F4EE", rough=0.7)
        p = []
        self.end_t = self._through_tangents()  # {(edge id, 0 或 -1): 方向}：只有兩條路的路口，兩邊用同一個方向切端面
        for k, (eid, _, _, kind, _, _) in enumerate(self.edges):
            # 路面鋪到碼頭木板上 1.2 公尺（原本在木板前面就斷掉，中間露出一條沙地的縫）
            pts = [pt for pt in self.road[eid] if not (abs(pt[0] - self.dock_x) < 1.0 and pt[2] > self.dock_from + 1.2)]
            if len(pts) < 2:
                continue
            y0 = ROAD_LIFT + ROAD_STEP * k
            half = ROAD_W[kind] / 2
            t0, t1 = self.end_t.get((eid, 0)), self.end_t.get((eid, -1))
            if kind == "trail":
                p.append(ribbon(pts, half, y0, gravel, t0=t0, t1=t1))
                if trail_lines:
                    p += self.edge_lines(pts, half - 0.18, y0, mat(trail_lines, rough=0.8), width=0.07, t0=t0, t1=t1)
                continue
            p.append(ribbon(pts, half, y0, asphalt, t0=t0, t1=t1))
            p += self.edge_lines(pts, half - 0.2, y0, paint, t0=t0, t1=t1)
            for i in range(4, len(pts) - 4, 6):  # 中線：虛線
                if not self.near_junction(pts[i][0], pts[i][2]):
                    p.append(ribbon(pts[i:i + 3], 0.06, y0 + PAINT_LIFT, paint))
        p += self.junction_pads(asphalt, gravel)
        return join(p, "roads")

    def _through_tangents(self):
        """只有兩條路接起來的路口（例如山洞前面）：算出穿過路口的方向，兩邊的端面用它切，路面接得平順"""
        out = {}
        for nid, (nx, nz) in self.nodes.items():
            ends = [(e[0], 0 if e[1] == nid else -1) for e in self.edges if nid in (e[1], e[2])]
            if nid == "dock" or len(ends) != 2:
                continue
            outd = []
            for eid, idx in ends:
                pts = self.road[eid]
                a, b = (pts[0], pts[min(4, len(pts) - 1)]) if idx == 0 else (pts[-1], pts[max(-5, -len(pts))])
                L = math.hypot(b[0] - a[0], b[2] - a[2]) or 1.0
                outd.append(((b[0] - a[0]) / L, (b[2] - a[2]) / L))  # 從路口往這條路裡面走的方向
            tx, tz = outd[1][0] - outd[0][0], outd[1][1] - outd[0][1]  # 從第一條路穿到第二條路
            L = math.hypot(tx, tz) or 1.0
            tx, tz = tx / L, tz / L
            for (eid, idx), sign in zip(ends, (1, -1)):
                # 路從這個路口出發（idx 0）：行進方向 = 從路口往路裡走；路在這裡結束（idx -1）：行進方向 = 走進路口
                out[(eid, idx)] = (-sign * tx, -sign * tz) if idx == 0 else (sign * tx, sign * tz)
        return out

    def edge_lines(self, pts, inset, y0, material, width=0.05, t0=None, t1=None):
        """路邊兩條線：從路中間往兩邊 inset；路口附近、line_gaps（(x, z, 半徑)，走道接上來的地方）斷開，才不會畫過別條路"""
        lines = []
        n = len(pts)
        for s in (-1, 1):
            run = []
            for i, (x, y, z) in enumerate(pts):
                ax, _, az = pts[max(i - 1, 0)]
                bx, _, bz = pts[min(i + 1, n - 1)]
                if i == 0 and t0:
                    ax, az, bx, bz = 0.0, 0.0, t0[0], t0[1]
                if i == n - 1 and t1:
                    ax, az, bx, bz = 0.0, 0.0, t1[0], t1[1]
                L = math.hypot(bx - ax, bz - az) or 1
                ex, ez = x - s * (bz - az) / L * inset, z + s * (bx - ax) / L * inset
                if self.near_junction(x, z) or any(math.hypot(ex - gx, ez - gz) < r for gx, gz, r in self.line_gaps):
                    if len(run) > 1:
                        lines.append(ribbon(run, width, y0 + PAINT_LIFT, material))
                    run = []
                    continue
                run.append((ex, y, ez))
            if len(run) > 1:
                lines.append(ribbon(run, width, y0 + PAINT_LIFT, material))
        return lines

    def junction_pads(self, asphalt, gravel, rings=3, seg=32):
        """路口鋪一塊圓形的路面，蓋在每條路的端點上：
        幾條路的帶子各自在路口切成方頭，轉彎外側會缺一角、小路的方頭疊在柏油上，鋪一塊圓的就接得乾乾淨淨。
        每個頂點貼著最近的路面高度，路口在坡上也不會浮起來或被路埋掉"""
        pads = []
        for nid, (nx, nz) in self.nodes.items():
            if nid == "dock" or self.deg.get(nid, 3) <= 2:  # 只有兩條路的路口用端面對齊，不鋪圓形路面（圓形會鼓出一圈）
                continue
            here = [(k, kind) for k, (_, a, b, kind, _, _) in enumerate(self.edges) if nid in (a, b)]
            road = any(kind == "road" for _, kind in here)
            lift = ROAD_LIFT + ROAD_STEP * max(k for k, _ in here) + 0.01  # 比交會在這裡最高的那條路再高一點
            r_max = 3.0 if road else 2.2
            at = lambda x, z: (x, z, self.nearest_road(x, z)[1] + lift)
            verts = [at(nx, nz)]
            for k in range(1, rings + 1):
                r = r_max * k / rings
                verts += [at(nx + r * math.cos(a), nz + r * math.sin(a)) for a in (2 * math.pi * j / seg for j in range(seg))]
            ring = lambda k, j: 1 + (k - 1) * seg + j % seg  # 第 k 圈（從 1 起算）的第 j 個頂點
            faces = [(0, ring(1, j), ring(1, j + 1)) for j in range(seg)]
            faces += [(ring(k, j), ring(k + 1, j), ring(k + 1, j + 1), ring(k, j + 1))
                      for k in range(1, rings) for j in range(seg)]
            pads.append(face_up(mesh_obj(verts, faces, asphalt if road else gravel, angle=60)))
        return pads

    def check(self):
        """建模前先檢查路網：路要在島上，不要太靠近海邊（碼頭那段除外）"""
        for eid, pts in self.road.items():
            worst = min(self.coast_dist(x, z) for x, _, z in pts if not self.on_dock(x, z) and z < self.dock_from - 6)
            if worst < 2.5:
                raise SystemExit(f"路 {eid} 太靠近海邊（離岸 {worst:.1f}）")

    def spot(self, sid, focus, at, cam=None, back=7.0, side=2.5, up=2.4, aim=0.6, clear=True, fov=None, best=None,
             parts=None, width=0.0):
        """打卡點：騎到路上離 at 最近的那一點，網站就從明信片鏡頭拍一張。
        focus 是地標要入鏡的那一點 (x, y, z)。鏡頭預設在打卡點離地標的另一邊：再往後 back、往旁邊 side；
        也可以直接給 cam (x, z)。鏡頭比路面（或底下的地面）高 up，看著地標和腳踏車之間（aim 越大越靠地標）。
        clear：鏡頭到腳踏車、腳踏車到地標的視線上不種樹（要在種樹之前呼叫）。
        fov：上下視角（度），遠遠拍的時候縮小，像用望遠鏡頭；沒給就用網站預設的。
        best：最佳拍照點 (x, z)，不告訴玩家。騎到路上離它最近那一點停下來拍這個景點，評分會多加分；
        那一點到地標的視線上也不種樹；width 是地標的半寬，視線往兩邊各多清一條，整棟拍得到。
        parts：地標是哪幾個物件（名字），網站照它們真正的形狀量照片裡拍到多少"""
        _, x, y, z = min((math.hypot(px - at[0], pz - at[1]), px, py, pz)
                         for pts in self.road.values() for px, py, pz in pts)
        if cam is None:
            d = math.hypot(x - focus[0], z - focus[2]) or 1.0
            ux, uz = (x - focus[0]) / d, (z - focus[2]) / d
            cam = (x + ux * back - uz * side, z + uz * back + ux * side)
        cy = max(y, self.height(*cam)) + up
        look = [f * aim + b * (1 - aim) for f, b in zip(focus, (x, y + 1.0, z))]
        spot = {"id": sid, "at": [x, y, z], "cam": [cam[0], cy, cam[1]], "look": look, **({"fov": fov} if fov else {})}
        lines = [((cam[0], cam[1]), (x, z), 1.0), ((x, z), (focus[0], focus[2]), 0.85)]
        if best:
            _, bx, by, bz = min((math.hypot(px - best[0], pz - best[1]), px, py, pz)
                                for pts in self.road.values() for px, py, pz in pts)
            spot["best"] = [bx, by, bz]
            d = math.hypot(focus[0] - bx, focus[2] - bz) or 1.0
            px, pz = -(focus[2] - bz) / d * width, (focus[0] - bx) / d * width  # 垂直視線的方向
            for k in ((0, 1, -1) if width else (0,)):
                lines.append(((bx, bz), (focus[0] + px * k, focus[2] + pz * k), 0.85))
        if parts:
            spot["parts"] = parts
        self.spots.append(spot)
        if clear:
            for (ax, az), (bx, bz), until in lines:
                n = max(1, int(math.hypot(bx - ax, bz - az) / 2.5))
                self.blocked += [(ax + (bx - ax) * k / n, az + (bz - az) * k / n, 2.5)
                                 for k in range(n + 1) if k / n <= until]

    def write_json(self, name, outline, boat, lamps, scale=1, mimic=None, cave=None, scenery=None, scarecrow=None, grass=None,
                   walker=None, fish=None, trails=None, shop=None, mouth=None):
        """網站要用的資料：海岸線（畫海）、路網（騎車）、船停的位置、會亮的燈、打卡點。
        scale 是路燈放大了幾倍（本島是 K）：網站照它算燈光照多遠，1 就不寫。
        mimic 是寶箱怪蹲的地方 (x, y, z, 朝向 x, 朝向 z)：島上不放寶箱模型，網站直接放寶箱怪。
        scenery 是拍照評語要用的風景：樹 [x, y, z, 樹冠半徑]、花 [x, y, z, 這一格幾朵]。
        scarecrow 是稻草人站的地方 (x, y, z)：網站放美術做的稻草人模型。
        grass 是草地遮罩圖（<島>.grass.png）蓋住的範圍和高度上限，見 build_island.py 的 build_grass_mask。
        fish 是河裡的魚游的河段 [[x, 水面高度, z, 水道半寬], ...]
        mouth 是河口的水邊，見 build_island.py 的 river_mouth
        trails 是下車以後可以走的步道 [{half: 半寬, pts: [[x, y, z], ...]}, ...]
        shop 是離島的吊飾分店 {at: [x, y, z], facing: 轉角}
        walker 是街機小螃蟹繞圈的地方 {at: 圓心 [x, y, z], r: 半徑, park: 晚上停的位置 [x, z], post: 充電座 [x, z]}"""
        r2 = lambda v: round(v, 2)
        data = {
            "outline": [[r2(x), r2(z)] for x, z in outline],
            "nodes": {nid: [r2(x), r2(self.node_y[nid]), r2(z)] for nid, (x, z) in self.nodes.items()},
            "edges": [{"id": eid, "a": a, "b": b, "kind": kind, "name": rname,
                       "pts": [[r2(x), r2(y), r2(z)] for x, y, z in self.road[eid]]}
                      for eid, a, b, kind, rname, _ in self.edges],
            "boat": [r2(boat[0]), r2(boat[1])],
            "lamps": [[r2(v) for v in lamp] for lamp in lamps],
            "spots": [{k: [r2(c) if isinstance(c, float) else c for c in v] if isinstance(v, list) else v
                       for k, v in sp.items()} for sp in self.spots],
        }
        if scale != 1:
            data["scale"] = scale
        if cave:
            data["cave"] = cave
        if mimic:
            data["mimic"] = {"at": [r2(v) for v in mimic[:3]], "facing": [r2(v) for v in mimic[3:]]}
        if scarecrow:
            data["scarecrow"] = [r2(v) for v in scarecrow]
        if grass:
            data["grass"] = grass
        if walker:
            data["walker"] = walker
        if fish:
            data["fish"] = fish
        if mouth:
            data["mouth"] = mouth
        if trails:
            data["trails"] = trails
        if shop:
            data["shop"] = shop
        if scenery:
            data["scenery"] = {k: [[r2(v) for v in row] for row in rows] for k, rows in scenery.items()}
        (OUT_DIR / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False))
        print("RIDE BUILT", name, {e["id"]: len(e["pts"]) for e in data["edges"]})


# ---------------------------------------------------------------- 共用的小東西

def flat_water(ring, y, name="lake"):
    """湖面、池塘：平平的一片，網站另外讓它反光（材質 lake）"""
    n = len(ring)
    o = face_up(mesh_obj([(x, z, y) for x, z in ring], [tuple(range(n))], mat("#5CC0D8", "lake", rough=0.15), angle=80))
    o.name = name
    return o


def ellipse(cx, cz, rx, rz, n=48):
    return [(cx + rx * math.cos(a), cz + rz * math.sin(a)) for a in (2 * math.pi * k / n for k in range(n))]


def house(x, z, y, w, d, h, rot, wall, roof):
    """小房子：牆、人字屋頂、亮燈的窗。y 是地面高度；回傳零件（給呼叫的人 join）"""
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
    p.append(mesh_obj(v, [(0, 1, 4, 3), (1, 2, 5, 4), (0, 2, 1), (3, 4, 5)], mat(roof), solidify=0.1, angle=30))
    for k in (-1, 1):  # 前面兩扇窗
        px, pz = at(k * w * 0.25, d / 2 + 0.03)
        p.append(box(px, pz, y + h * 0.4, 0.45, 0.06, 0.45, mat("#BFE3F2", "window", rough=0.2), rot=rot, bevel=0.02))
    return p


def grow(o, x, z, y, g):
    """以 (x, z, y) 為中心把物件放大 g 倍（地標照原本的比例做好，再整個放大）"""
    set_origin(o, x, z, y)
    o.scale = (g, g, g)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o


def dock_for(coast_r):
    """碼頭的位置 (x, 岸上那一端, 海上那一端)：在正南方，從海岸往內 2.1 開始，伸出海 4.9"""
    c = coast_r(math.pi / 2)
    return 0.0, round(c - 2.1, 1), round(c + 4.9, 1)


# ---------------------------------------------------------------- 樣板（配 scatter 用）

def tree_templates(n, make):
    """n 種長得不太一樣的樹：make() 在原點長出一棵樹的零件（kit 的 round_tree、pine_tree 每次都有點隨機）"""
    return [template(make()) for _ in range(n)]


def flower_templates(colors, height=0.33, r=0.08):
    """小花：一根莖頂著一朵花，每種顏色一個樣板"""
    return [template([cyl(0, 0, -0.05, 0.02, height, mat("#5E9E55"), verts=6),
                      sphere(0, 0, height - 0.03, r, mat(c), scale=(1, 1, 0.7), seg=10)]) for c in colors]


def rock_templates(colors, n=4):
    """扁扁的石頭（半徑約 1，scatter 時再縮放）"""
    return [template([blob(0, 0, 0.08, 1.0, mat(random.choice(colors)), bump=0.25, scale=(1.2, 1, 0.65))])
            for _ in range(n)]
