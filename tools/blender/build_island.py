"""葉山的遊戲島：用 Blender 程式化建模，匯出成網站用的 glTF。首頁的島，也是騎腳踏車逛的「本島」。

    blender -b --factory-startup --python tools/blender/build_island.py      （或 npm run island）
    python3 tools/blender/build_island.py --plan plan.png                      （只畫配置的俯視圖，不建模）

產出：
- public/models/island.glb         整座島（地形、路、建築、小物件），gltfpack 壓縮過
- public/models/island.plants.glb  樹、花、灌木、石頭（GPU instancing）
- public/models/island.json        首頁要用的資料（海岸線、小路、建築與路燈位置、史萊姆的路線…）
- public/models/ride/home.json     騎腳踏車逛本島要用的路網和打卡點（格式同出海的島，見 ride_kit.py）

尺寸：島原本只有 33 × 30，騎腳踏車十幾秒就繞完。現在地面的配置放大 S 倍（騎一圈一分多鐘），
建築、樹這些東西放大 K 倍（從腳踏車上看才有氣勢）；碼頭、小帆船、門口的腳踏車維持真實大小，
跟出海騎車的島一樣（腳踏車要騎上碼頭、小帆船要載腳踏車）。
建築的函式照原本的尺寸在定位點蓋好，再用 grow_since 以定位點為中心整棟放大 K 倍。

座標：Blender 的 X 向右、-Y 向「後方」、Z 向上；匯出 glTF 後在 Three.js 變成 X 向右、Z 向前、Y 向上。
本檔內的 2D 位置一律寫成 (x, z)，z 向前（鏡頭那一側、碼頭那一側），建立物件時再換成 Blender 的 (x, -z, y)。
建模工具在 kit.py，葉山的部屋在 room.py，Breakout Fever Forever 電玩館和機器人在 arcade.py，路網在 ride_kit.py。

物件命名規則（Three.js 端靠名字辨識）：
- bld_<id>       可以點的建築（id 與網站的 BuildingId 相同）；bld_bike 是門口那台葉山的腳踏車（點它算點到部屋）；
                 小舖和出租腳踏車不在模型裡，由網站擺（src/app/pages/ride/three/pier-decor.ts）
- bld_<id>_*     同一棟建築的其他部分（例如會轉的骰子）
- anchor_<id>    標籤要掛的位置（空物件）
- bld_boat       碼頭邊的小帆船：可以點（出海），也會上下晃
- mob_*          會動的小東西（史萊姆等島民另外放在 public/models/mobs/，見 build_mobs.py）
- sunflower_<n>  向日葵（花盤是子物件）、bigtree 大樹：網站讓它們跟著風擺
- terrain        地形（不投影）；roads 是路面
- thing_<名字>   拍照時能當主角的東西（同一種好幾個加 _<編號>）；沒有專屬評語就用通用的。見 README 的模型命名規則
- 材質 window / window_warm / lamp_glow 夜晚會發光；neon_<色碼> 是霓虹，白天不亮、晚上點亮並閃爍
"""
import json, math, random, pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
PLAN = "--plan" in sys.argv  # 只畫配置圖

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from common import B, hex_rgba  # noqa: E402
from kit import (blob, box, bush, cyl, empty, finish, join, leaf, mat, mesh_obj, pine_tree, round_tree, set_origin,  # noqa: E402
                 sphere, text, tube)
from harbor import build_boat, build_dock  # noqa: E402
from ride_kit import (ROAD_LIFT, ROAD_W, ribbon, Island, Spacing, catmull, clear_scene, export, face_up, flower_templates, mix,  # noqa: E402
                      rock_templates, scatter, smooth_heights, smoothstep, template, tree_templates)
import arcade  # noqa: E402
import room  # noqa: E402
import usn  # noqa: E402
import museum  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "public" / "models"
random.seed(20261209)

S = 4.0   # 地面的配置放大幾倍
K = 2.0   # 建築、樹、路燈放大幾倍


def P(x, z):
    """原本（33 × 30 的小島）的座標 → 放大後的座標"""
    return (x * S, z * S)


# ---------------------------------------------------------------- 島的形狀與高度

def outline_radius(a):
    return 1 + 0.07 * math.sin(3 * a + 0.4) + 0.05 * math.sin(5 * a + 1.3) + 0.03 * math.sin(9 * a + 2.0)


ISLAND_RX, ISLAND_RZ, ISLAND_CZ = 17.6 * S + 7.0, 16.2 * S, -2.0 * S  # 東西各外擴 7 公尺
ISLAND_NORTH = 38.0   # 北半邊再多 38 公尺（山背面要有一塊夠寬的平地）：山的背面有一片能走、能騎車的平地


def _rz(sin_a):
    """北邊（z 比中心小）的半徑多 ISLAND_NORTH，南邊照舊；在東西兩端（sin=0）接起來"""
    return ISLAND_RZ + (ISLAND_NORTH if sin_a < 0 else 0.0)


def outline_point(a):
    r = outline_radius(a)
    return ISLAND_RX * r * math.cos(a), ISLAND_CZ + _rz(math.sin(a)) * r * math.sin(a)


OUTLINE = [outline_point(2 * math.pi * k / 144) for k in range(144)]

LEVEL_BEACH = 0.35
LEVEL_GRASS = 1.1
OLD_TERRACE = 3.0      # 建築的函式（廣場階梯等）照這個高度蓋；高山島已經沒有高台，建築都放在地面
GRASS_FROM = 2.2 * K   # 離海岸線多遠開始是草地
# 葉山的部屋旁邊的小海灣：碼頭西邊、環路外面那塊草地挖成一片沙灘，擺躺椅和陽傘
COVE = (-52.0, 37.0)
COVE_R, COVE_FADE, COVE_EXTRA = 4.5, 3.0, 6.0  # 中間多寬都是沙、往外多遠收回草地、沙灘最多加寬多少


def grass_from(x, z):
    """離海岸線多遠開始是草地：平常 GRASS_FROM，小海灣那裡比較寬"""
    d = math.hypot(x - COVE[0], z - COVE[1])
    return GRASS_FROM + COVE_EXTRA * (1 - smoothstep((d - COVE_R) / COVE_FADE))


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


def coast_dist(x, z):
    """離海岸多遠（島內為正）。海岸線是繞著 (0, ISLAND_CZ) 的極座標曲線：
    先用角度找到海岸上那一點，再只跟附近幾段比，比整圈一段段算快很多"""
    rz = ISLAND_RZ + (ISLAND_NORTH if z < ISLAND_CZ else 0.0)
    a = math.atan2((z - ISLAND_CZ) / rz, x / ISLAND_RX)
    n = len(OUTLINE)
    k = round(a / (2 * math.pi) * n)
    near = [OUTLINE[(k + j) % n] for j in range(-6, 7)]
    d = min(seg_dist((x, z), p, q) for p, q in zip(near, near[1:]))
    r = math.hypot(x / ISLAND_RX, (z - ISLAND_CZ) / rz)
    return d if r < outline_radius(a) else -d


# ---------------------------------------------------------------- 高山、河

# 高山在北邊中央：幾座尖峰疊成山稜（形狀在 mountain_shape.py，純數學，可以不開 Blender 先畫出來看）
from mountain_shape import PEAKS, PEAK_C as MTN_C, PEAK_R as MTN_R, mountain as _mountain, alpine  # noqa: E402


PAD_DISCS = []
PAD_BOXES = None  # 建築、廣場的地基（footprint_boxes 定義後才會填）：整座島是斜的，地基墊成一塊平台
PAD_MARGIN, PAD_BLEND = 1.5, 7.0


# ---- 山洞：從高山的山腳「挖」進去。洞口在山背面的一面陡岩壁上，洞殼是洞裡面的一圈岩石網格（build_cave），
# 山的地形網格在洞口那一圈被挖掉，洞殼從洞口一直往山裡面伸 12 公尺。洞口座標系：原點 CAVE_E 在洞口正中央的地面，
# f 往洞口外面（CAVE_FACING）為正、往山裡面為負，s 是左右
CAVE_E = (18.0, -80.0)            # 洞口位置：掃過山背面挑的（山夠厚、離背後的路約 10 公尺、洞口朝向背後的路）
CAVE_FACING = (0.3420, -0.9397)   # 洞口朝向（世界 xz 單位向量）：朝北偏東（290 度）
CAVE_Y = 8.4                      # 洞底和洞口前平地的高度
CAVE_HW, CAVE_WALL, CAVE_ARCH = 3.6, 2.6, 3.0   # 洞口半寬、直牆高、拱高（洞頂 = 5.6）
CAVE_DEPTH = 12.0                 # 往山裡面深
CAVE_PAD = (6.0, 0.3, 7.0)       # 洞口前平地：左右半寬、後緣 f、前緣 f
CAVE_ROOF = 8.5                   # 洞口岩壁至少多高（比洞頂 5.6 高約 3 公尺的岩石）


def cave_world(s, f):
    fx, fz = CAVE_FACING
    return CAVE_E[0] + fx * f - fz * s, CAVE_E[1] + fz * f + fx * s


def cave_local(x, z):
    fx, fz = CAVE_FACING
    dx, dz = x - CAVE_E[0], z - CAVE_E[1]
    return fx * dz - fz * dx, fx * dx + fz * dz   # (s, f)


CAVE_F_E = 4.6                    # 設計師的洞模型裡洞口平面的位置（模型座標 f_m）；模型洞口面對齊洞口座標的 f=0，所以 f_m = f + CAVE_F_E
MIMIC_CAVE = pathlib.Path(__file__).resolve().parent / "assets" / "mimic_cave.glb"
CAVE_SPOT = (0.0, 0.13, 1.5)      # mimic_cave_spot 在模型裡的位置（x, y, z）；寶箱怪的位置
CAVE_MODEL_W, CAVE_MODEL_H, CAVE_MODEL_D = 11.4, 5.8, 10.7   # 模型的洞口寬、洞口高、洞深（量出來的）
# 洞模型的頂面高度表（assets/mimic_cave_height.json：模型座標 (s, f_m) 每 0.3 公尺一格，由洞模型直接量出來）
_HT = json.loads((pathlib.Path(__file__).resolve().parent / "assets" / "mimic_cave_height.json").read_text())


def _ht_raw(s_, f):
    u, v = (s_ - _HT["s0"]) / _HT["step"], (f - _HT["f0"]) / _HT["step"]
    i, j = int(math.floor(u)), int(math.floor(v))
    if i < 0 or j < 0 or i >= _HT["ns"] - 1 or j >= _HT["nf"] - 1:
        return 0.0
    a, b = u - i, v - j
    h = _HT["h"]
    return (h[j][i] * (1 - a) + h[j][i + 1] * a) * (1 - b) + (h[j + 1][i] * (1 - a) + h[j + 1][i + 1] * a) * b


def _ht_grid(r_dilate, r_blur):
    ns, nf, h = _HT["ns"], _HT["nf"], _HT["h"]
    dil = [[max(h[jj][ii] for jj in range(max(0, j - r_dilate), min(nf, j + r_dilate + 1))
                for ii in range(max(0, i - r_dilate), min(ns, i + r_dilate + 1))) for i in range(ns)] for j in range(nf)]
    return [[sum(dil[jj][ii] for jj in range(max(0, j - r_blur), min(nf, j + r_blur + 1))
                 for ii in range(max(0, i - r_blur), min(ns, i + r_blur + 1))) /
             ((min(nf, j + r_blur + 1) - max(0, j - r_blur)) * (min(ns, i + r_blur + 1) - max(0, i - r_blur))) for i in range(ns)] for j in range(nf)]


def _ht_open(r_):
    """高度表的「開運算」：先往下削（取鄰格最小）再往上長回來（取鄰格最大），殼上面細細的尖刺會被削掉，殼的主體留著"""
    ns, nf, h = _HT["ns"], _HT["nf"], _HT["h"]
    ero = [[min(h[jj][ii] for jj in range(max(0, j - r_), min(nf, j + r_ + 1)) for ii in range(max(0, i - r_), min(ns, i + r_ + 1)))
            for i in range(ns)] for j in range(nf)]
    return [[max(ero[jj][ii] for jj in range(max(0, j - r_), min(nf, j + r_ + 1)) for ii in range(max(0, i - r_), min(ns, i + r_ + 1)))
             for i in range(ns)] for j in range(nf)]


_HT_OPEN = dict(_HT, h=_ht_open(2))


def _ht_solid(s_, f):
    saved = _HT["h"]
    try:
        _HT["h"] = _HT_OPEN["h"]
        return _ht_raw(s_, f)
    finally:
        _HT["h"] = saved


_HT_COVER = dict(_HT, h=_ht_grid(8, 3))   # 往外膨脹 1.5 公尺再模糊：蓋在洞殼外面的地形，形狀比洞殼圓順、一定比洞殼高


def _ht_cover(s_, f):
    saved = _HT["h"]
    try:
        _HT["h"] = _HT_COVER["h"]
        return _ht_raw(s_, f)
    finally:
        _HT["h"] = saved


def _cave_pad_d(x, z):
    s_, f = cave_local(x, z)
    return math.hypot(max(abs(s_) - CAVE_PAD[0], 0.0), max(CAVE_PAD[1] - f, f - CAVE_PAD[2], 0.0))


def _cave_ground(x, z, h):
    """洞口前的平地（外圍 4 公尺接回坡面），和洞口那一面陡岩壁（比洞頂高、角度約 77 度，兩側接回山坡）"""
    s_, f = cave_local(x, z)
    w = 1.0 - smoothstep(_cave_pad_d(x, z) / 4.0)
    if w > 0:
        h = h + (CAVE_Y - h) * w
    if f < 0.3:  # 洞殼外面蓋地形：比洞殼高 0.4 公尺，洞殼從後面、側面、上面都被山蓋住，只露洞口那圈石環
        c0 = _ht_cover(s_, f + CAVE_F_E)
        if c0 > 0.3:  # 洞殼的範圍外不蓋
            h = max(h, CAVE_Y + c0 + 0.5) if f < (0.45 if abs(s_) > 4.4 else -0.25) else h  # 洞口那圈石環後面馬上蓋地形，沒有縫
    if f < CAVE_PAD[1] and f > -CAVE_DEPTH - 2.0:
        lat = 1.0 - smoothstep((abs(s_) - 16.0) / 8.0)  # 洞口兩側的山壁也要夠高，從島上往洞口斜看時不會越過矮的山肩看到後面的天空
        d_ = CAVE_PAD[1] - f
        ramp = CAVE_Y + min(4.5 * d_, CAVE_ROOF + 1.7 * max(d_ - CAVE_ROOF / 4.5, 0.0)) * lat  # 先很陡地升到洞頂上面，再用接近山坡的坡度繼續往上（不留一階平台）
        # 這條橫跨全島的 8.4 公尺平台和海邊的落差是葉山喜歡的樣子（12/29 看過預覽說比較喜歡原本的），照舊；
        # 落差的牆面改成岩石色（terrain_color 的 cliff_rock）、不長草（grass_amount），底下放岩石
        h = max(h, ramp)
    return h


def cave_cliff(x, z):
    """洞口一帶岩壁的範圍（0～1）：岩石色、不長草、不種東西"""
    s_, f = cave_local(x, z)
    u = 1.0 - smoothstep((abs(s_) - 11.0) / 3.5)
    v = smoothstep((f + CAVE_DEPTH + 3.0) / 3.0) * (1.0 - smoothstep((f - 2.0) / 1.5))
    return u * v


def cave_cut(quad):
    """洞殼裡面的地形格子不要。洞口正前方（|s| 小）：四個角有一個在殼裡面就挖掉（不然洞口會被拉出尖尖的碎片）；
    洞口兩側和殼頂：四個角都在殼裡面才挖，一半在殼外的格子要留著，不然山壁上會被挖出一個個縫，從斜上方會看穿到後面的天空"""
    ins, n, mid = 0, 0, 0.0
    for qx, qz, qy in quad:
        s_, f = cave_local(qx, qz)
        mid += abs(s_) / 4.0
        n += 1
        if f > 0.4:
            continue
        h = _ht_solid(s_, f + CAVE_F_E)   # 只看殼實心的部分（削掉細尖刺後的高度）
        if h > 2.5 and qy - CAVE_Y < h - 0.05:
            ins += 1
    return ins >= 1 and mid < 3.6  # 洞口兩側的石環腿裡面不挖（被石頭蓋住看不到），挖了反而會穿出縫


def pad_dist(x, z):
    """離最近的平台（建築、廣場、田）邊緣多遠（在平台上是 0）：平台上的地面不加起伏，東西才不會浮在地上或被地面蓋住"""
    best = _cave_pad_d(x, z)
    for bx, bz, w, dd, _t in (PAD_BOXES or []):
        best = min(best, math.hypot(max(abs(x - bx) - w / 2, 0.0), max(abs(z - bz) - dd / 2, 0.0)))
    for cx, cz, r, _t, _m, _b in PAD_DISCS:
        best = min(best, max(math.hypot(x - cx, z - cz) - r, 0.0))
    return best


def mountain(x, z):
    """山的高度。整座島從海岸往中心升高，所以建築、廣場的腳下墊成平台：
    地基範圍內是地基中心的高度，往外 PAD_MARGIN 之後用 PAD_BLEND 的寬度慢慢接回坡面（像房子在坡上整出一塊地）"""
    h = _mountain(x, z)
    if not PAD_BOXES:
        return h
    best = None
    for bx, bz, w, dd, target in PAD_BOXES:
        d = math.hypot(max(abs(x - bx) - w / 2, 0.0), max(abs(z - bz) - dd / 2, 0.0))
        if best is None or d < best[0]:
            best = (d, target, PAD_MARGIN, PAD_BLEND)
    for cx, cz, r, target, margin, blend in PAD_DISCS:
        d = max(math.hypot(x - cx, z - cz) - r, 0.0)
        if best is None or d < best[0]:
            best = (d, target, margin, blend)
    d, target, margin, blend = best
    return target + (h - target) * smoothstep((d - margin) / blend)


SNOW_FROM = 11.0       # 高原之上超過這個高度是雪頂（看尖峰的高度 alpine，不是海拔）
ROCK_FROM = 6.0        # 高原之上超過這個高度是岩石
SHELF = (-19.0, -63.0, 13.3)  # 龍的窩：山背面（北面）的岩台，腳踏車騎不上去，只能從背後的路用望遠鏡看（中心 x、z，高度）；岩台半徑 SHELF_R，往外 SHELF_FADE 收回山坡
SHELF_R, SHELF_FADE = 6.5, 5.0
MTN_STEP = 0.02


def mountain_dist(x, z):
    """離山腳多遠（山裡是正的）：小地圖的山形和種樹避開都用它"""
    return 1.0 - math.hypot((x - MTN_C[0]) / MTN_R[0], (z - MTN_C[1]) / MTN_R[1])


def mountain_slope(x, z):
    """山坡有多陡（高度差 / 水平距離）"""
    e = 0.6
    gx = mountain(x + e, z) - mountain(x - e, z)
    gz = mountain(x, z + e) - mountain(x, z - e)
    return math.hypot(gx, gz) / (2 * e)


def terrace_dist(x, z):
    """高山島沒有高台了（舊程式很多地方還在問，一律回答『離高台很遠』）"""
    return -8.0


RAMPS = []   # 沒有上高台的坡道了
RAMP_HW, RAMP_FADE = 4.0, 5.0


def ramp_height(x, z):
    return (0.0, 0.0)


def near_ramp(x, z, pad):
    return False


# 河：從山腰的瀑布流下來，經過島中間，在南邊流進海裡。控制點平滑連起來；每 RIVER_STEP 公尺取一個點
# 廣場附近（z -30～14）往西移 9～10 公尺，廣場四周到河岸留 8 公尺以上的空地；南北兩端平順接回原本的路徑
RIVER_CTRL = [(-2.5, -54.0), (-3.0, -49.0), (-3.5, -45.5), (-9.5, -36.0), (-17.0, -28.0), (-23.0, -20.0), (-24.0, -8.0),
              (-24.0, 2.0), (-21.0, 12.0), (-16.5, 22.0), (-12.5, 34.0), (-11.5, 44.0), (-9.0, 60.0), (-8.0, 74.0)]
RIVER_STEP = 1.0
RIVER_BANK = 1.8        # 水道兩邊的岸坡多寬
RIVER_DEPTH = 1.05      # 河床比兩岸的草地低多少
WATER_DEPTH = 0.5       # 水比河床高多少
RIVER_PTS = catmull(RIVER_CTRL, RIVER_STEP)
_RIVER_COAST = [coast_dist(_x, _z) for _x, _z in RIVER_PTS]  # 每個河點離海岸多遠（負的是已經在海裡）


def river_half(i):
    """第 i 個點水道的半寬：源頭窄、往下游慢慢變寬"""
    s = i * RIVER_STEP
    cs = _RIVER_COAST[min(i, len(_RIVER_COAST) - 1)]
    mouth = 2.2 * smoothstep((9.0 - cs) / 14.0)  # 河口：快到海邊時水道慢慢變寬，像一個小三角洲
    return 1.3 + 2.3 * smoothstep(s / 40.0) + 0.7 * smoothstep((s - 60.0) / 70.0) + mouth


_river_cells = {}
for _i, (_x, _z) in enumerate(RIVER_PTS):
    _river_cells.setdefault((int(_x // 6), int(_z // 6)), []).append(_i)


def river_near(x, z):
    """離河中線最近的點 (距離, 第幾個點)；離得很遠回傳 (inf, -1)"""
    best = (math.inf, -1)
    cx, cz = int(x // 6), int(z // 6)
    for i in range(cx - 1, cx + 2):
        for j in range(cz - 1, cz + 2):
            for k in _river_cells.get((i, j), ()):
                px, pz = RIVER_PTS[k]
                d = math.hypot(x - px, z - pz)
                if d < best[0]:
                    best = (d, k)
    return best


def river_channel(x, z):
    """(離河中線多遠, 水道半寬, 河床高度, 水面高度)；不在河邊 d 是 inf"""
    d, k = river_near(x, z)
    if k < 0:
        return math.inf, 0.0, 0.0, 0.0
    return d, river_half(k), RIVER_BED[k], RIVER_WATER[k]


def height0(x, z, bumps=False):
    """地面高度（還沒挖河、還沒鋪路）。bumps：草地上加一點平緩的起伏（只給地形網格用，建築放在不含起伏的 ground 上）"""
    s = coast_dist(x, z)
    if s < 0:  # 海底；離岸 9～12 公尺（海完全不透明的地方）再沉到海底色板（y=-3）下面，海淡出之後才不會露出一大片沙
        return max(-2.4, LEVEL_BEACH + 0.55 * s) - 1.8 * smoothstep((-s - 9) / 3)
    gf = grass_from(x, z)
    beach = LEVEL_BEACH + 0.12 * min(s, GRASS_FROM)  # 小海灣加寬的那一段是平的，不會一路高上去
    if s < gf:
        return beach
    h = beach + (LEVEL_GRASS - beach) * smoothstep((s - gf) / 0.7)  # 沙灘到草地的小土坡
    if bumps:
        h += 0.12 * noise.noise(Vector((x * 0.09, z * 0.09, 0.5))) * smoothstep((s - gf) / 1.6) * smoothstep(pad_dist(x, z) / 3.0)
    m = mountain(x, z) * smoothstep((s - gf) / 16.0)  # 山從海邊慢慢升起，不是貼著沙灘就立起來
    if m > 0:
        h += m
        sx, sz, sy = SHELF
        w = 1 - smoothstep((math.hypot(x - sx, z - sz) - SHELF_R) / SHELF_FADE)
        if w > 0:  # 龍窩的岩台：削平成一塊平地
            h += (sy - h) * w
    if z < -72.0:  # 山背面：緩緩起伏的草原小丘（±1.5 公尺），靠海岸和靠山腳都慢慢收掉
        hw = smoothstep((-72.0 - z) / 10.0) * smoothstep((s - gf) / 10.0)
        h += hw * (1.8 * noise.noise(Vector((x * 0.04, z * 0.04, 51.0))) + 0.5 * noise.noise(Vector((x * 0.09, z * 0.09, 53.0))))
    return _cave_ground(x, z, h)


CORRIDOR = None  # 廣場通到路上的小徑走廊：(起點, 終點, 起點高度, 終點高度, 平的半寬, 往外接回坡面的寬度)，建好路之後才設


def _corridor(x, z, h):
    """小徑沿線整平：中心線高度從廣場平台平順接到路面；半寬內完全等於中心線高度，往外慢慢接回坡面"""
    a, b, ya, yb, flat, blend = CORRIDOR
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
    d = math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
    w = 1.0 - smoothstep((d - flat) / blend)
    if w <= 0.0:
        return h
    return h + (ya + (yb - ya) * smoothstep(t) - h) * w


def height(x, z, bumps=False):
    """地面高度（還沒鋪路）：height0 再挖出河道。河床平平的，兩邊岸坡慢慢接回地面；
    比河床還低的地方（海底）不動"""
    h = height0(x, z, bumps)
    if CORRIDOR:
        h = _corridor(x, z, h)
    d, k = river_near(x, z)
    if k < 0:
        return h
    hw = river_half(k)
    reach = hw + RIVER_BANK
    if d >= reach:
        return h
    bed = RIVER_BED[k]
    if h <= bed:
        return h
    t = smoothstep((d - 0.55 * hw) / (reach - 0.55 * hw))
    return min(h, bed + (h - bed) * t)


def river_fill(x, z):
    """路邊削平的力道：水道裡是 0（不要把河填平），岸邊慢慢變回 1"""
    d, k = river_near(x, z)
    if k < 0:
        return 1.0
    hw = river_half(k)
    return smoothstep((d - hw) / RIVER_BANK)


def river_core_fill(x, z):
    """路面兩側整平的力道：只有真正的水道裡是 0，岸邊馬上就是 1（路從岸邊接上橋，橋頭的地面要貼著路面，不能留著低低的河岸讓路浮在上面）"""
    d, k = river_near(x, z)
    if k < 0:
        return 1.0
    return smoothstep((d - river_half(k)) / 0.5)


def _make_riverbed():
    """河床和水面沿著河一路往下：河床是兩岸地面減掉 RIVER_DEPTH，只降不升；水面比河床高 WATER_DEPTH，
    進海的地方不低於海面（y=0）一點點，才接得上海"""
    base = [height0(x, z) for x, z in RIVER_PTS]
    bed, low = [], math.inf
    for i, b in enumerate(base):
        low = min(low, b - RIVER_DEPTH - (0.5 if mountain(*RIVER_PTS[i]) > 1.0 else 0.0))
        cs = _RIVER_COAST[i]
        if cs < 6.0:  # 河口：河床在沙灘上慢慢往下切，到海岸線已經在海面以下，水才接得進海
            low = min(low, -0.14 * (6.0 - max(cs, -6.0)))
        bed.append(low)
    for _ in range(3):  # 模糊幾次：河床的起伏順一點，再用 min 保證只降不升
        sm = [sum(bed[max(0, i - 4):i + 5]) / len(bed[max(0, i - 4):i + 5]) for i in range(len(bed))]
        bed = [min(a, b) for a, b in zip(bed, sm)]
    run, lo = [], math.inf
    for b in bed:
        lo = min(lo, b)
        run.append(lo)
    # 河口：水面高度在從離海岸 4 公尺起慢慢降到海面以下 0.05，不會變成浮在海上的一片水
    # 瀑布段（河床陡降）：地形網格一格 0.6 公尺，會把陡降的台階抹平、蓋住水面，水面中間斷一截。
    # 水面高度取「這一點和上游那一點的河床平均」，陡降處水面斜著貼過去，至少比河床高 WATER_DEPTH
    water = [max(b + WATER_DEPTH, 0.1) for b in run]
    water = [max(w, 0.5 * (run[max(i - 1, 0)] + run[i]) + WATER_DEPTH) for i, w in enumerate(water)]
    water = [w + (-0.05 - 0.35 * smoothstep((0.0 - cs) / 4.0) - w) * smoothstep((4.0 - cs) / 4.0) for w, cs in zip(water, _RIVER_COAST)]
    wl = math.inf
    for i, w in enumerate(water):
        wl = min(wl, w)
        water[i] = wl
    return run, water


RIVER_BED, RIVER_WATER = _make_riverbed()


def ground(x, z):
    """建築、樹要放的地面高度（不含起伏）"""
    return height(x, z)


def natural(x, z):
    return height(x, z, bumps=True)


# ---------------------------------------------------------------- 建築的位置

# 高山島：建築都在地面上。北邊是高山，山腳下一排是電玩館、作品陳列館、希戟羅之塔，前面是環山的山腳路；
# 河從山腰流到南邊的海，把島分成西邊（葉山的部屋、樹林、稻草人田、電玩館）和東邊（廣場、塔、機庫、向日葵田）
SPOTS = {
    "breakout": (-30.0, -34.0),
    "sigiroll": (22.0, -34.0),
    "lot": (33.6, -5.6),
    "blog": (-37.6, 16.8),
    "ninmei": (29.6, 15.2),
    "news": (-30.5, 28.0),  # 公告欄：往西挪 4.5 公尺，原本的位置讓給稻草人小路拉直通過
    "works": (8.0, -32.0),  # 作品陳列館：山腳下，電玩館和希戟羅之塔中間
}
FIELD = (-41.0, -5.0)  # 稻草人的田：河西移之後跟著往西挪，在稻草人小路的北邊

# 每棟建築佔的地（寬, 深），加上旁邊的附屬物（x 偏移, z 偏移, 寬, 深）。原本的尺寸，用的時候乘上 K
FOOTPRINTS = {
    "breakout": [(0, 0, 3.6, 3.2), (-2.25, 0.6, 0.6, 0.6), (2.55, 0.4, 1.2, 1.6)],  # 樓、瓦斯桶、以前充電機器人站的地方（留著，改了花草會重新洗牌）
    "sigiroll": [(0, 0, 3.5, 3.5)],
    "lot": [(0, 0, 4.2, 3.6)],
    "blog": [(0, 0, 4.6, 2.8), (0, 1.75, 4.8, 0.8), (2.75, 0.9, 0.4, 0.5)],  # 房子含招牌、門口、信箱
    "ninmei": [(0, 0, 4.6, 4.6), (3.4, -1.6, 2.2, 2.2), (2.8, 1.1, 1.6, 1.3)],
    "news": [(0, 0, 2.3, 0.6)],
    "works": [(0.25, 0.25, 9.1, 6.3)],
}
ON_TERRACE = set()  # 高山島沒有高台


def footprint_boxes():
    """放大後每塊地 (id, 中心 x, 中心 z, 寬, 深)"""
    return [(bid, SPOTS[bid][0] + ox * K, SPOTS[bid][1] + oz * K, w * K, d * K)
            for bid, parts in FOOTPRINTS.items() for ox, oz, w, d in parts]


PAD_BOXES = [(bx, bz, w, dd, _mountain(bx, bz)) for _, bx, bz, w, dd in footprint_boxes()]


# 門口那台腳踏車：停在葉山的部屋左邊（真實大小）
# 腳踏車停在向日葵圍籬外面（貼著牆會被花擋住），跟房子一起放大
BIKE = (SPOTS["blog"][0] - 4.4 * K, SPOTS["blog"][1] + room.BIKE_AT[1] * K)

# 廣場：原本的小島尺寸放大 K 倍。高山島沒有高台，廣場就在島中間偏北，北邊是山腳路
OLD_PLAZA, OLD_PLAZA_R = (0.0, 2.0), 4.8  # 半徑 4.8 × K = 9.6：跟 dice-fountain.ts 的 PLAZA_RADIUS 一樣大
PLAZA = (0.0, -5.0)
PLAZA_R = OLD_PLAZA_R * K
# 廣場是圓的平台（圓形地基，往外 PLAZA_MARGIN 之後用 PLAZA_BLEND 慢慢接回坡面，邊緣才不會歪）
PAD_DISCS = [(PLAZA[0], PLAZA[1], PLAZA_R + 0.4, _mountain(PLAZA[0], PLAZA[1]), 2.5, 9.0)]
# 稻草人的田（連稻草人腳下）和向日葵田也墊平，不然田是一塊平板放在斜坡上，一邊懸空一邊埋土
PAD_BOXES.append((FIELD[0], FIELD[1], 3.4 * K + 1.5, 2.4 * K + 1.5, _mountain(*FIELD)))
PAD_BOXES.append((FIELD[0] + 0.2 * K, FIELD[1] - 1.6 * K, 1.8 * K + 1.5, 0.8 * K + 1.5, _mountain(*FIELD)))
PAD_BOXES.append((20.0, -12.0, 16.0 + 1.5, 9.0 + 1.5, _mountain(20.0, -12.0)))
# 街機小螃蟹自己的空地：電玩館左邊（西邊），離河和路都遠，墊成一塊平台。繞圈的圓心 (x, z)、半徑
CRAB_YARD = (-40.0, -30.8, 3.0)
PAD_BOXES.append((CRAB_YARD[0], CRAB_YARD[1], 2 * CRAB_YARD[2] + 5.0, 2 * CRAB_YARD[2] + 5.0, _mountain(CRAB_YARD[0], CRAB_YARD[1])))


def from_plaza(x, z):
    """原本廣場附近的座標 → 放大後"""
    return PLAZA[0] + (x - OLD_PLAZA[0]) * K, PLAZA[1] + (z - OLD_PLAZA[1]) * K


# 史萊姆散步的路線：繞著廣場外圍一大圈（原本的控制點，以廣場為中心放大），沿途不種樹、不放路燈
SLIME_LOOP = [from_plaza(x, z) for x, z in
              [(-3.6, -1.6), (-3.0, -2.9), (-1.7, -1.9), (1.7, -1.9), (3.2, -2.9), (4.9, -1.6), (4.1, 1.2), (3.8, 4.4),
               (3.2, 7.6), (1.2, 9.6), (-0.8, 9.6), (-1.4, 7.6), (-1.4, 5.2), (-3.4, 4.4), (-3.7, 1.4)]]
SLIME_ROOM = 0.8 * K  # 史萊姆有一個身體寬：路線兩邊要留這麼多空間

BIG_TREE_SCALE = 1.45 * K  # 大樹整棵放大的倍數
_bt = (SPOTS["blog"][0] + (-11.2 + 9.4) * K, SPOTS["blog"][1] + (1.5 - 4.2) * K)
BIG_TREE = (_bt[0], _bt[1], 3.4 * BIG_TREE_SCALE)  # 葉山的部屋後面的大樹：x, z, 樹冠半徑（樹冠底下不種別的樹）



# ---------------------------------------------------------------- 碼頭和路網

def coast_z(x, south=True):
    """沿著這條 x 往南（或往北）走到海岸的 z"""
    lo, hi = (ISLAND_CZ, 200.0) if south else (-200.0, ISLAND_CZ)
    for _ in range(60):
        mid = (lo + hi) / 2
        inside = coast_dist(x, mid) > 0
        if south:
            lo, hi = (mid, hi) if inside else (lo, mid)
        else:
            lo, hi = (lo, mid) if inside else (mid, hi)
    return (lo + hi) / 2


_cz = coast_z(SPOTS["blog"][0])
DOCK = (SPOTS["blog"][0], round(_cz - 2.1, 1), round(_cz + 4.9, 1))  # 葉山的部屋門口直直往前就是碼頭
DOCK_END = (DOCK[0], DOCK[2] - 1.0)
BOAT = (DOCK[0] + 2.3, DOCK[2] - 1.6)


NODES = {
    "gate": (DOCK[0], 31.0),     # 葉山的部屋門口：碼頭、海邊、樹下小路在這裡交會
    "bank": (-20.0, 33.0),       # 河西邊：稻草人小路接進海邊路
    "beach": (-2.0, 34.0),       # 海邊往北岔進廣場
    "east": (52.0, 4.0),         # 東邊：山腳路、廣場路
    "west": (-52.0, 0.0),        # 西邊：山腳路、稻草人小路、樹下小路
    "cave": (12.0, -88.0),       # 山背面的路口（座標沿用；往西走 back、往東走 back_e，繞山一圈）
}
# 全島只有兩座橋：海邊路過河一座（在 seaside_w 上），山腳路在電玩館旁邊過河一座（在 terrace 上）；其他路都不跨河
EDGES = [
    ("pier", "dock", "gate", "trail", "harbor",
     [DOCK_END, (DOCK[0], DOCK[1] - 0.5), (DOCK[0], DOCK[1] - 6.0), NODES["gate"]]),
    ("seaside_g", "gate", "bank", "trail", "seaside",
     [NODES["gate"], (-31.0, 33.5), NODES["bank"]]),
    ("seaside_w", "bank", "beach", "trail", "seaside",
     [NODES["bank"], (-13.0, 34.0), (-10.0, 34.5), NODES["beach"]]),
    ("seaside_e", "beach", "east", "trail", "seaside",
     [NODES["beach"], (10.0, 35.0), (24.0, 31.0), (38.0, 28.0), (48.0, 20.0), (52.0, 12.0), NODES["east"]]),
    ("plaza", "beach", "east", "trail", "plaza",
     [NODES["beach"], (2.0, 24.0), (10.0, 14.0), (16.0, 5.0), (26.0, 2.5), (36.0, 3.5), (45.0, 4.5), NODES["east"]]),
    # 山腳路：從東邊繞到山腳前面，在電玩館旁邊過河，再到西邊
    ("terrace", "east", "west", "trail", "terrace",
     [NODES["east"], (50.0, -8.0), (46.0, -18.0), (32.0, -24.0), (16.0, -23.0), (0.0, -22.5), (-10.5, -23.0),
      (-31.0, -23.5), (-38.0, -24.0), (-46.0, -18.0), NODES["west"]]),
    ("grove", "west", "gate", "trail", "grove",
     [NODES["west"], (-55.0, 10.0), (-52.0, 20.0), (-46.0, 27.5), NODES["gate"]]),
    # 山背後的路：從西邊沿著山的西側往北，繞到山背面的空地，走到山洞前面
    ("back", "west", "cave", "trail", "back",
     [NODES["west"], (-54.0, -16.0), (-53.0, -32.0), (-49.0, -46.0), (-46.0, -60.0), (-42.0, -72.0), (-33.0, -83.0),
      (-20.0, -90.0), (-6.0, -91.0), NODES["cave"]]),
    # 山背面的路的另一半：從山洞前面往東，沿著山的東側往南，接回東邊（跟 back 合起來繞山一圈）
    ("back_e", "cave", "east", "trail", "back",
     [NODES["cave"], (22.0, -89.0), (30.0, -85.0), (35.0, -77.0), (37.0, -67.0), (38.0, -57.0), (41.0, -46.0), (47.0, -36.0),
      (53.0, -27.0), (56.0, -17.0), (55.0, -8.0), (53.0, -1.0), NODES["east"]]),
    # 稻草人小路：從西邊走河的西岸到海邊路，經過稻草人的田（田在路的北邊，稻草人站在田後面）
    ("scarecrow", "west", "bank", "trail", "scarecrow",
     [NODES["west"], (-44.0, 1.0), (-38.0, 3.5), (-33.0, 7.0), (-29.5, 12.0), (-29.0, 18.5), (-27.0, 24.5), (-24.5, 29.0), (-22.0, 31.5), NODES["bank"]]),
]

# 山背面的兩條路沿著山坡，側坡陡：中心線兩側 2.6 公尺整平，往外 3.5 公尺接回坡面（路邊不會懸空、也不會被土牆擠著）
isl = Island(natural, coast_dist, DOCK, NODES, EDGES, road_base=height0, fill_weight=river_fill, road_fill=river_core_fill,
             wide={"back": (2.6, 3.5), "back_e": (2.6, 3.5)})


# ---------------------------------------------------------------- 配置圖（--plan）

def draw_plan(path):
    """俯視圖：海岸、高台、坡道、路、建築佔的地、打卡點（調配置的時候看）"""
    from PIL import Image, ImageDraw
    px = 6
    W, H = int(160 * px), int(150 * px)

    def at(x, z):
        return ((x + 80) * px, (z + 75) * px)

    im = Image.new("RGB", (W, H), "#4FA9C9")
    d = ImageDraw.Draw(im)
    d.polygon([at(*p) for p in OUTLINE], fill="#EEDCAB")
    inner = [(x, z) for x, z in OUTLINE]
    d.polygon([at(x * 0.93, ISLAND_CZ + (z - ISLAND_CZ) * 0.93) for x, z in inner], fill="#8CC56F")
    for cx, cz, rx, rz, _ in PEAKS:
        d.ellipse([at(cx - rx, cz - rz), at(cx + rx, cz + rz)], fill="#9AA58F", outline="#6D7A82")
    d.ellipse([at(SHELF[0] - SHELF_R, SHELF[1] - SHELF_R), at(SHELF[0] + SHELF_R, SHELF[1] + SHELF_R)], fill="#B07448")
    d.line([at(x, z) for x, z in RIVER_PTS], fill="#4FA9E0", width=int(2 * px * 3))
    for gid, (gx, gz, gw, gd) in GARDENS.items():
        d.rectangle([at(gx - gw / 2, gz - gd / 2), at(gx + gw / 2, gz + gd / 2)], outline="#C8A200", width=2)
    d.rectangle([at(SUN_FIELD[0], SUN_FIELD[1]), at(SUN_FIELD[2], SUN_FIELD[3])], outline="#FFB800", width=3)
    fx, fz, frx, frz = FOREST
    d.ellipse([at(fx - frx, fz - frz), at(fx + frx, fz + frz)], outline="#1F6B2A", width=2)
    for pts in isl.road.values():
        d.line([at(x, z) for x, _, z in pts], fill="#5E6270", width=int(2 * px))
    for nid, (x, z) in isl.nodes.items():
        d.ellipse([at(x - 1.5, z - 1.5), at(x + 1.5, z + 1.5)], fill="#FFFFFF")
        d.text(at(x + 2, z), nid, fill="#000")
    for bid, cx, cz, w, dd in footprint_boxes():
        d.rectangle([at(cx - w / 2, cz - dd / 2), at(cx + w / 2, cz + dd / 2)], outline="#7B4DFF", width=2)
    for bid, (x, z) in SPOTS.items():
        d.text(at(x, z), bid, fill="#000")
    d.ellipse([at(PLAZA[0] - PLAZA_R, PLAZA[1] - PLAZA_R), at(PLAZA[0] + PLAZA_R, PLAZA[1] + PLAZA_R)], outline="#D9A074", width=3)
    bx, bz, br = BIG_TREE
    d.ellipse([at(bx - br, bz - br), at(bx + br, bz + br)], outline="#2F6A4C", width=2)
    d.line([at(x, z) for x, z in SLIME_LOOP + SLIME_LOOP[:1]], fill="#FF5FA2", width=2)
    d.rectangle([at(DOCK[0] - 1, DOCK[1]), at(DOCK[0] + 1, DOCK[2])], fill="#B98E5E")
    d.ellipse([at(BIKE[0] - 0.6, BIKE[1] - 0.6), at(BIKE[0] + 0.6, BIKE[1] + 0.6)], fill="#7B4DFF")
    for sp in isl.spots:
        x, _, z = sp["at"]
        cx, _, cz = sp["cam"]
        d.line([at(cx, cz), at(x, z)], fill="#FF0000", width=2)
        d.text(at(cx, cz), sp["id"], fill="#F00")
    im.save(path)
    lengths = {eid: round(sum(math.hypot(b[0] - a[0], b[2] - a[2]) for a, b in zip(pts, pts[1:])), 1)
               for eid, pts in isl.road.items()}
    print("PLAN", path, lengths, "一圈", round(sum(lengths[e] for e in ("pier", "seaside_g", "seaside_w", "seaside_e",
                                                                        "terrace", "grove")) + lengths["pier"], 1))


# ---------------------------------------------------------------- 打卡點、步道

def road_point(x, z):
    """路上離 (x, z) 最近的那一點 (x, z)"""
    return min(((px, pz) for pts in isl.road.values() for px, _, pz in pts),
               key=lambda q: math.hypot(q[0] - x, q[1] - z))


def door(bid, dz):
    """建築正面往前 dz（原本的尺寸）那一點"""
    return SPOTS[bid][0], SPOTS[bid][1] + dz * K


# 步道：建築門口接到路上（只是地上畫一條沙色的路，不能騎）
FOOT = [[door("blog", 2.2), (DOCK[0], NODES["gate"][1] - 2.0)],
        [door("news", 0.4), road_point(*door("news", 0.4))],
        [door("breakout", 1.7), road_point(*door("breakout", 1.7))],
        [door("sigiroll", 1.9), road_point(*door("sigiroll", 1.9))],
        [door("works", 3.4), road_point(*door("works", 3.4))],
        [(PLAZA[0] + PLAZA_R * 0.7, PLAZA[1] + PLAZA_R * 0.7), road_point(PLAZA[0] + PLAZA_R, PLAZA[1] + PLAZA_R)]]
FOOT_W = 0.55 * K
# 山洞口到背後的路以前有一條土路，葉山 12/29 要拿掉（故意讓人騎過頭）：只留下地面的高低，不畫路、草照長
CAVE_TRACK = (cave_world(0.0, 5.5), road_point(*cave_world(0.0, 7.0)))


def road_point3(x, z):
    """路上離 (x, z) 最近的那一點 (x, y, z)"""
    return min((q for pts in isl.road.values() for q in pts), key=lambda q: math.hypot(q[0] - x, q[2] - z))


CORRIDOR = (*CAVE_TRACK, height(*PLAZA), road_point3(*CAVE_TRACK[1])[1], FOOT_W + 0.6, 2.5)


def foot_dist(x, z):
    return min(seg_dist((x, z), a, b) for a, b in FOOT)


def sand_dist(x, z):
    """離畫在地上的沙色小徑多遠。廣場那條（最後一條）改鋪石板（build_plaza_walk），不畫沙色；
    種樹還是照 foot_dist 避開它，亂數順序才不會變、全島的樹才不會搬家"""
    return min(seg_dist((x, z), a, b) for a, b in FOOT[:-1])


# ---- 逛陳列館的步道（葉山 12/29）：從大門階梯過馬路、斜斜走下岩石坡到骰子廣場；另外繞陳列館一圈。
# 下車以後真的可以走（plaza-walk.ts 讀 home.json 的 trails）。(控制點, 半寬)
# 最後一條是廣場的石板走道：從路邊停車的地方（離廣場最近的那一點，ride-scene.ts 也這樣選）直直走進廣場
_wx, _wz = SPOTS["works"]
MUSEUM_DOOR = (_wx, _wz + 6.6)
PLAZA_STOP = min(((x, z) for x, _, z in isl.road["plaza"]), key=lambda q: math.hypot(q[0] - PLAZA[0], q[1] - PLAZA[1]))
_ux, _uz = [(a - b) / math.hypot(PLAZA_STOP[0] - PLAZA[0], PLAZA_STOP[1] - PLAZA[1]) for a, b in zip(PLAZA_STOP, PLAZA)]
# 石板走道的半寬（跟 dice-fountain.ts 的 PATH_HALF 一樣）、石板比中心線高多少、底下的土比中心線低多少
PLAZA_WALK_HW, PLAZA_WALK_LIFT, PLAZA_WALK_BED = 1.5, 0.07, 0.05
TRAIL_CTRL = [
    ([MUSEUM_DOOR, (8.0, -22.7), (7.3, -20.9), (4.6, -19.5), (1.2, -18.8), (-2.0, -18.0), (-3.2, -16.7), (-2.2, -15.2),
      (-0.9, -13.9)], 0.95),
    ([(8.0, -24.65), (13.5, -24.75), (17.2, -25.2), (18.4, -26.6), (18.4, -30.0), (18.4, -34.0), (18.3, -37.4), (17.0, -38.9),
      (13.0, -39.1), (8.0, -39.1), (3.0, -39.1), (-0.3, -38.8), (-1.6, -37.4), (-1.7, -32.0), (-1.7, -26.2), (-0.6, -24.75),
      (3.5, -24.6), (8.0, -24.65)], 0.65),
    ([PLAZA_STOP] + [(PLAZA[0] + _ux * d, PLAZA[1] + _uz * d) for d in (15.5, 12.5, PLAZA_R - 0.6)], PLAZA_WALK_HW),
]
TRAIL_FLAT, TRAIL_BLEND = 0.45, 2.2   # 步道兩側多平整 0.45 公尺，再用 2.2 公尺接回坡面


def _trail_line(ctrl, reach=0.9, sink=0.06):
    """步道的中心線 [(x, y, z)]：在路上貼著路面，到廣場那段用一樣的坡度接過去（離廣場邊 reach 公尺就到齊），其他地方照地面磨平"""
    xz = catmull(ctrl)
    ys = [isl.height(x, z) for x, z in xz]
    if math.hypot(xz[-1][0] - PLAZA[0], xz[-1][1] - PLAZA[1]) < PLAZA_R:
        i0 = max(i for i, (x, z) in enumerate(xz) if isl.nearest_road(x, z, 2)[0] < 0.4)
        i1 = next(i for i, (x, z) in enumerate(xz) if math.hypot(x - PLAZA[0], z - PLAZA[1]) < PLAZA_R + reach)
        low = height(*PLAZA) - sink  # 比廣場的鋪面低一點，土才不會蓋到鋪面上
        for i in range(i0, len(ys)):
            ys[i] = ys[i0] + (low - ys[i0]) * min((i - i0) / (i1 - i0), 1.0)
    ys = smooth_heights(ys, 3)
    return [(x, y, z) for (x, z), y in zip(xz, ys)]


TRAILS = [(_trail_line(ctrl), half) for ctrl, half in TRAIL_CTRL[:-1]]
TRAILS.append((_trail_line(TRAIL_CTRL[-1][0], reach=0.5, sink=-0.03), PLAZA_WALK_HW))  # 石板鋪上去剛好跟廣場鋪面（高 0.12）差不多齊
_trail_cells = {}
for _line, _half in TRAILS:
    for _x, _y, _z in _line:
        _trail_cells.setdefault((int(_x // 4), int(_z // 4)), []).append((_x, _y, _z, _half))


def trail_near(x, z):
    """離步道邊緣多遠（在步道上是負的）、那裡步道多高；附近沒有就是 (inf, 0)"""
    cx, cz = int(x // 4), int(z // 4)
    return min(((math.hypot(x - px, z - pz) - half, py) for i in (cx - 1, cx, cx + 1) for j in (cz - 1, cz, cz + 1)
                for px, py, pz, half in _trail_cells.get((i, j), ())), default=(math.inf, 0.0))


def trail_level(x, z, h):
    """把地面整到步道的高度，往外慢慢接回坡面；馬路上不動"""
    d, y = trail_near(x, z)
    w = (1.0 - smoothstep((d - TRAIL_FLAT) / TRAIL_BLEND)) if d < TRAIL_FLAT + TRAIL_BLEND else 0.0
    if w <= 0:
        return h
    road = isl.nearest_road(x, z, 2)[0]
    if math.hypot(x - PLAZA_STOP[0], z - PLAZA_STOP[1]) < 8.5 and seg_dist((x, z), PLAZA_STOP, PLAZA) < 4.5:
        # 廣場的石板走道：從路邊就開始爬坡，路的另一側不動；土比石板低一點，格子的三角形才不會從石板冒出來
        along = (PLAZA_STOP[0] - x) * _ux + (PLAZA_STOP[1] - z) * _uz
        return h + (y - PLAZA_WALK_BED - h) * w * smoothstep((along - 1.0) / 0.5) * smoothstep(road / 0.4)
    return h + (y - h) * w * smoothstep((road - 0.4) / 1.2)


_road_height = isl.height
isl.height = lambda x, z: trail_level(x, z, _road_height(x, z))


# ---------------------------------------------------------------- 地形

TERRAIN_COLORS = {k: hex_rgba(v) for k, v in {
    "deep": "#C9B07C", "sand": "#EEDCAB", "sand2": "#E5CF98", "cliff": "#C98652", "cliff2": "#A96A3A",
    "grass": "#8CC56F", "grass2": "#7BB862", "terrace": "#86BF6B", "terrace2": "#74AE5C",
    "path": "#E8CD98", "plaza": "#D9A074", "plaza2": "#CC9068"}.items()}


def is_sand(x, z, y):
    """沙灘（含小海灣、海底）：地形頂點的顏色和遮罩圖的 B（網站畫沙草交界）都照這個"""
    if y < 0.05:
        return True
    s, gf = coast_dist(x, z), grass_from(x, z)
    return (y < LEVEL_GRASS - 0.3 and s < gf + 2) or (gf > GRASS_FROM + 0.01 and s < gf - 0.6)


MOUNTAIN_COLORS = {k: hex_rgba(v) for k, v in {
    "moss": "#6FA85A", "moss2": "#5E9A52", "pine": "#3F7D45", "rock": "#8F8D8A", "rock2": "#767471",
    "crag": "#5D5A58", "snow": "#FFFFFF", "snow2": "#E4EEF6", "shelf": "#B3A28C", "gravel": "#D2C49C",
    "gravel2": "#BFAF86", "wetsoil": "#A39274"}.items()}


ARCADE_STEP = (-39.0, -41.5, -30.5, -25.5)  # 電玩館西南邊的台階（x 從、z 從、x 到、z 到）：只有 2 公尺高、長不了草，葉山要貼岩石（12/29）


def cliff_rock(x, z):
    """這裡是不是一面高低落差的牆（0～1）：周圍 1.2 公尺內高度差超過 2.4 公尺（坡度約 1）開始變岩石，超過 4 全是
    （看高度差而不是坡度：牆窄到只有一格頂點時，坡度量不到）。
    高山一律是 0：山有自己的岩石和雪，葉山說不用改（12/29）"""
    off_mountain = smoothstep(-mountain_dist(x, z) / 0.08) * smoothstep((trail_near(x, z)[0] - 0.2) / 0.6)
    if off_mountain <= 0 or alpine(x, z) > 0.01:
        return 0.0
    ys = [height0(x + dx * 1.2, z + dz * 1.2) for dx in (-1, 0, 1) for dz in (-1, 0, 1)]
    x0, z0, x1, z1 = ARCADE_STEP
    if x0 < x < x1 and z0 < z < z1:
        return smoothstep((max(ys) - min(ys) - 1.0) / 0.7) * off_mountain * smoothstep((foot_dist(x, z) - FOOT_W - 0.3) / 0.6)
    return smoothstep((max(ys) - min(ys) - 2.4) / 1.6) * off_mountain


def river_bank(x, z):
    """河岸的沙石帶（0～1）：頂點色自己畫好了，網站的沙草交界（Breeze.ground）別把它蓋成草色"""
    d, hw, _, _ = river_channel(x, z)
    return 1.0 - smoothstep((d - hw - 1.2) / 1.0)


def terrain_marks(x, z):
    """地形網格的 UV 拿來帶兩個記號給網站的地形著色器：u 是岩壁（貼 Rocks.png）、v 是河岸"""
    return cliff_rock(x, z), river_bank(x, z)


CAVE_FACE = mix(MOUNTAIN_COLORS["rock2"], MOUNTAIN_COLORS["crag"], 0.9)


def cave_face(x, z, y, color):
    """山洞上面那整面山壁一個顏色（葉山 12/29）：洞口的泥土色尖角、壁上的雪斑都蓋掉；山稜的雪、兩側的青苔不動。回傳要蓋多少（0～1）"""
    s_, f = cave_local(x, z)
    if not (-20.0 < s_ < 18.0 and -13.0 < f < 1.3):
        return 0.0
    foot = 1.0 - smoothstep((f - (0.9 if abs(s_) < 7.5 else 0.0)) / 0.4)
    ridge = smoothstep((f + 12.6) / 1.2)
    face = (1.0 - smoothstep((abs(s_) - 12.0) / 1.5)) * foot * ridge
    lum = 0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2]
    patch = smoothstep((lum - 0.13) / 0.08) * (1.0 - smoothstep((y - 29.0) / 1.5)) if abs(s_) > 11.0 and f < -5.0 and color[1] <= max(color[0], color[2]) + 0.03 else 0.0
    return max(face, patch)


def terrain_color(x, z, y):
    """每個頂點的顏色；相鄰頂點的顏色在面上漸變，所以交界都是柔的"""
    c = TERRAIN_COLORS
    mc = MOUNTAIN_COLORS
    n = noise.noise(Vector((x * 0.11, z * 0.11, 2.0)))
    if y < 0.05:
        return c["deep"]
    if is_sand(x, z, y):
        green = mix(c["sand"], c["sand2"], 0.5 + 0.5 * n)
    else:
        green = mix(c["grass"], c["grass2"], 0.5 + 0.5 * n)
    # 高山：山腳的草慢慢變成深一點的苔草和松林，再變岩石，最上面是雪
    m = mountain(x, z)
    if m > 0.3 and not is_sand(x, z, y):  # 沙灘不染青苔色（山腳靠海的地方，沙灘上會多出一塊沒長草的綠色）
        slope = mountain_slope(x, z)
        k = noise.noise(Vector((x * 0.16, z * 0.16, 7.0)))
        moss = mix(mc["moss"], mc["moss2"], 0.5 + 0.5 * n)
        low = mix(green, moss, smoothstep((m - 0.4) / 2.0))
        low = mix(low, mc["pine"], smoothstep((m - 2.6) / 3.0) * (0.5 + 0.5 * k))
        rock = mix(mc["rock"], mc["rock2"], 0.5 + 0.5 * k)
        rock = mix(rock, mc["crag"], smoothstep((slope - 0.95) / 0.7))
        a = alpine(x, z)
        col = mix(low, rock, min(1.0, smoothstep((a - (ROCK_FROM - 1.0) - 2.0 * k) / 2.2) + 0.6 * smoothstep((slope - 1.0) / 0.5) * smoothstep((m - 3.0) / 2.0)))
        snow = smoothstep((a - (SNOW_FROM + 1.8 * k)) / 1.3) * (1 - 0.5 * smoothstep((slope - 1.6) / 0.7))
        col = mix(col, mix(mc["snow"], mc["snow2"], 0.5 - 0.5 * n), min(snow, 1.0))
        green = tuple(min(max(v, 0.0), 1.0) if i < 3 else 1.0 for i, v in enumerate(col))
    cw = cave_cliff(x, z)
    if cw > 0 and not is_sand(x, z, y):  # 洞口那一面岩壁：岩石色（和山的岩石同一套算法），陡的地方和比洞前平地高的地方都是岩石
        rk = noise.noise(Vector((x * 0.16, z * 0.16, 7.0)))
        k2 = 0.5 * noise.noise(Vector((x * 0.3, z * 0.3, 11.0))) + 0.5 * math.sin(y * 2.4 + 3.0 * noise.noise(Vector((x * 0.15, z * 0.15, y * 0.2))))
        sl = math.hypot(height0(x + 0.4, z) - height0(x - 0.4, z), height0(x, z + 0.4) - height0(x, z - 0.4)) / 0.8
        rock = mix(mc["rock"], mc["rock2"], 0.5 + 0.5 * (0.6 * rk + 0.4 * k2))
        rock = mix(rock, mc["crag"], smoothstep((sl - 0.95) / 0.7) * 0.8)
        green = mix(green, rock, cw * max(smoothstep((sl - 0.5) / 0.5), smoothstep((y - CAVE_Y - 0.4) / 0.8)))
    ds_, df_ = cave_local(x, z)
    dn = noise.noise(Vector((x * 0.35, z * 0.35, 3.0)))
    dd = math.hypot(max(abs(ds_) - 4.2, 0.0), max(1.0 - df_, df_ - 1.0, 0.0)) + 0.4 * dn  # 洞口門檻邊一點泥地，馬上接到草地（不畫成一條路）
    flat = 1.0 - smoothstep((y - CAVE_Y - 0.2) / 0.6)
    if not is_sand(x, z, y):
        green = mix(mix(c["path"], mc["wetsoil"], 0.8 + 0.2 * dn), green, 1.0 - 0.8 * (1.0 - smoothstep((dd - 0.2) / 0.7)) * flat)
    green = mix(green, CAVE_FACE, cave_face(x, z, y, green))
    if not is_sand(x, z, y) or y > 0.3:  # 高低落差的牆（海邊平台的邊、地基接坡的陡處）：岩石色，不是一整片拉長的綠色
        cl = cliff_rock(x, z)
        if cl > 0:
            rk = noise.noise(Vector((x * 0.16, z * 0.16, 7.0)))
            ky = 0.5 * noise.noise(Vector((x * 0.3, z * 0.3, 11.0))) + 0.5 * math.sin(y * 2.4 + 3.0 * noise.noise(Vector((x * 0.15, z * 0.15, y * 0.2))))
            rock = mix(mc["rock"], mc["rock2"], 0.5 + 0.5 * (0.6 * rk + 0.4 * ky))
            green = mix(green, rock, cl)
    sx, sz, sy = SHELF
    sd = math.hypot(x - sx, z - sz)
    if sd < SHELF_R + 2.5:  # 龍窩的岩台
        green = mix(mc["shelf"], green, smoothstep((sd - SHELF_R + 1.0) / 3.0))
    pd = math.hypot(x - PLAZA[0], z - PLAZA[1])
    if pd < PLAZA_R + 0.3:  # 廣場的同心圓是獨立的貼地網格（build_plaza），地形只鋪一個底色
        green = mix(c["plaza2"], green, smoothstep((pd - PLAZA_R + 0.1) / 0.25))
    green = mix(c["path"], green, smoothstep((sand_dist(x, z) - FOOT_W) / 0.7))
    green = mix(c["path"], green, smoothstep(trail_near(x, z)[0] / 0.6))
    d, hw, bed, water = river_channel(x, z)
    wet = 1.1 + 0.9 * noise.noise(Vector((x * 0.23, z * 0.23, 9.0)))  # 岸帶寬度用雜訊變化：窄、邊緣不整齊
    if d < hw + 2.2:  # 河床和岸邊的濕泥、細沙
        gravel = mix(mc["gravel"], mc["gravel2"], 0.5 + 0.5 * n)
        gravel = mix(gravel, mix(c["sand2"], mc["wetsoil"], 0.5), 0.55)
        green = mix(gravel, green, smoothstep((d - hw * 0.9) / max(wet, 0.5)))
    if d < hw + 0.9:  # 水邊一圈很窄的濕沙色
        green = mix(mix(c["sand2"], mc["wetsoil"], 0.7), green, smoothstep((d - hw) / 0.9))
    return isl.shoulder(x, z, green, c["path"])


# ---------------------------------------------------------------- 放大

def names():
    return {o.name for o in bpy.context.scene.objects}


def grow_since(before, pivot, to=None, k=K):
    """before 之後才建的物件，以 pivot (x, z, y) 為中心放大 k 倍；有 to 的話順便搬過去（pivot 對到 to）"""
    a, b = Vector(B(*pivot)), Vector(B(*(to or pivot)))
    for o in bpy.context.scene.objects:
        if o.name in before or o.parent is not None:
            continue
        o.location = b + (o.location - a) * k
        o.scale = o.scale * k


def grown(pt, pivot, to=None, k=K):
    """一個點（跟 pivot 同樣的座標順序）放大、搬過去之後在哪"""
    return tuple(t + (v - p) * k for v, p, t in zip(pt, pivot, to or pivot))


def build_grown(fn, x, z, *args):
    """在 (x, z) 照原本的尺寸蓋，再整棟放大 K 倍。回傳 fn 的結果"""
    before = names()
    out = fn(x, z, *args)
    grow_since(before, (x, z, ground(x, z)))
    return out


# ---------------------------------------------------------------- 建築

def build_tower(x, z):
    """希戟羅之塔：圓石塔、紫色拱形符號窗，塔頂漂浮一顆 D20（另外一個物件，網站會讓它轉）。
    網站載入後會換成有龍的新塔（shared/three/sigiroll-tower.ts），這座是新塔載不到時的備用"""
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


# 起飛跑道：機庫門口往前一小段滑行道，接到一條東西向的跑道（在機庫和南邊的路中間）
RUNWAY_Z = 23.4           # 跑道中線
RUNWAY_X = (12.5, 39.0)   # 跑道兩端
RUNWAY_W = 3.4            # 跑道寬
TAXI_W = 3.0              # 滑行道寬


def frange(a, b, step):
    """a 到 b（含）每 step 一個"""
    n = max(1, int(round((b - a) / step)))
    return [a + (b - a) * k / n for k in range(n + 1)]


def drape(x0, x1, z0, z1, material, lift=0.06, step=1.0):
    """貼著地面鋪的一片長方形（x0～x1、z0～z1）：每 step 一格，跟著地形起伏"""
    nx = max(1, int(math.ceil((x1 - x0) / step)))
    nz = max(1, int(math.ceil((z1 - z0) / step)))
    verts = [(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz,
              ground(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz) + lift)
             for j in range(nz + 1) for i in range(nx + 1)]
    faces = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i)
             for j in range(nz) for i in range(nx)]
    return face_up(mesh_obj(verts, faces, material, angle=80))


def build_runway():
    """機庫前的起飛跑道：柏油、白色中線和兩端的斑馬線、兩邊的跑道燈（晚上會亮）、尾端的風向袋"""
    asphalt, white = mat("#4E545E", rough=0.95), mat("#F4F1EA", rough=0.8)
    hx, hz = SPOTS["ninmei"]
    front = hz + 2.3 * K  # 機庫正面
    x0, x1 = RUNWAY_X
    z0, z1 = RUNWAY_Z - RUNWAY_W / 2, RUNWAY_Z + RUNWAY_W / 2
    p = [drape(x0, x1, z0, z1, asphalt),
         drape(hx - TAXI_W / 2, hx + TAXI_W / 2, front - 0.2, z0 + 0.1, asphalt, lift=0.055)]
    # 中線：一段一段的虛線
    x = x0 + 4.0
    while x + 1.4 < x1 - 4.0:
        p.append(drape(x, x + 1.4, RUNWAY_Z - 0.09, RUNWAY_Z + 0.09, white, lift=0.075, step=1.4))
        x += 2.8
    # 兩端的斑馬線（起飛的地方）
    for xs in (x0 + 0.6, x1 - 2.4):
        for k in range(5):
            zc = z0 + 0.45 + k * (RUNWAY_W - 0.9) / 4
            p.append(drape(xs, xs + 1.8, zc - 0.12, zc + 0.12, white, lift=0.075, step=1.8))
    # 跑道燈：兩邊每 3.2 一盞，白天是小小的黃燈罩，晚上發光
    glow = mat("#FFD27A", "lamp_glow", rough=0.3, emission=0.2)
    base = mat("#3A3F4A", rough=0.5)
    x = x0 + 0.8
    while x < x1:
        for zc in (z0 - 0.25, z1 + 0.25):
            y = ground(x, zc)
            p += [cyl(x, zc, y, 0.07, 0.22, base, verts=10), sphere(x, zc, y + 0.27, 0.1, glow, seg=10)]
        x += 3.2
    # 風向袋：跑道東端外面
    wx, wz = x1 + 1.4, z0 - 1.2
    wy = ground(wx, wz)
    orange = mat("#FF8A3D", rough=0.6)
    p += [cyl(wx, wz, wy, 0.06, 3.2, mat("#D9DDE2", rough=0.5), verts=10),
          cyl(wx - 0.55, wz, wy + 2.55, 0.28, 1.1, orange, r2=0.14, verts=16, rot=(0, math.pi / 2, 0))]
    return join(p, "runway")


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


def build_beach(x, z):
    """小海灣的躺椅和陽傘：面向海（照真實大小蓋，之後整組放大 K 倍）。
    分開兩個物件，拍照時各自當主角（thing_deckchair、thing_parasol）"""
    y = ground(x, z)
    # 面向海的方向：往海岸線最近的那一邊（coast_dist 變小的方向）
    e = 0.5
    gx = coast_dist(x + e, z) - coast_dist(x - e, z)
    gz = coast_dist(x, z + e) - coast_dist(x, z - e)
    L = math.hypot(gx, gz) or 1
    sx, sz = -gx / L, -gz / L
    yaw = math.atan2(sx, sz)  # 繞垂直軸轉多少，物件的 +z（前）才會朝海

    def at(lx, lz):
        """躺椅自己的座標（+z 朝海）→ 島上的座標"""
        return x + lx * math.cos(yaw) + lz * math.sin(yaw), z - lx * math.sin(yaw) + lz * math.cos(yaw)

    frame, cloth, stripe = mat("#F7F4EE", rough=0.6), mat("#4FA9C9", rough=0.9), mat("#F7F4EE", rough=0.9)
    rot = yaw
    chair = []
    for lx in (-0.3, 0.3):  # 四隻腳
        for lz in (-0.3, 0.65):
            cx, cz = at(lx, lz)
            chair.append(box(cx, cz, y - 0.05, 0.05, 0.05, 0.3, frame, bevel=0.01, rot=rot))
    cx, cz = at(0, 0.2)  # 躺的那一段：平的，從 lz -0.35 到 0.75
    chair.append(box(cx, cz, y + 0.24, 0.62, 1.1, 0.05, cloth, bevel=0.02, rot=rot))
    # 靠背：從躺的那一段的後端往後上方斜起來（頭靠在這裡，臉朝海）。直接給四個角，不靠轉角度
    back = [(*at(lx, lz), y + h) for lx, lz, h in
            ((-0.31, -0.35, 0.29), (0.31, -0.35, 0.29), (0.31, -0.8, 0.9), (-0.31, -0.8, 0.9))]
    chair.append(mesh_obj(back, [(0, 1, 2, 3)], cloth, solidify=0.05))
    for lx in (-0.3, 0.3):  # 撐住靠背的兩根斜桿
        ax, az = at(lx, -0.8)
        bx, bz = at(lx, -0.45)
        chair.append(tube([(ax, az, y + 0.88, 0.02), (bx, bz, y + 0.0, 0.02)], frame))
    tx, tz = at(0, 0.45)  # 毛巾：鋪在躺的那一段上
    chair.append(box(tx, tz, y + 0.29, 0.5, 0.45, 0.02, stripe, bevel=0.0, rot=rot))
    join(chair, "thing_deckchair")

    px, pz = at(1.05, -0.3)  # 陽傘插在躺椅頭那一邊的旁邊，往躺椅歪一點（從首頁往下看，傘不要整個蓋住躺椅）
    lean = 0.12
    top = (px - lean * math.cos(yaw), pz + lean * math.sin(yaw))
    pole_h = 2.1
    parasol = [tube([(px, pz, y - 0.2, 0.035), (top[0], top[1], y + pole_h, 0.03)], frame)]
    red, white = mat("#E8584F", rough=0.85), mat("#F7F4EE", rough=0.85)
    n = 8
    for k in range(n):  # 傘面：紅白相間的八片三角
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        rim = 1.1
        verts = [(top[0], top[1], y + pole_h + 0.15),
                 (top[0] + rim * math.cos(a0), top[1] + rim * math.sin(a0), y + pole_h - 0.35),
                 (top[0] + rim * math.cos(a1), top[1] + rim * math.sin(a1), y + pole_h - 0.35)]
        parasol.append(mesh_obj(verts, [(0, 2, 1)], red if k % 2 else white, solidify=0.03))
    parasol.append(sphere(top[0], top[1], y + pole_h + 0.17, 0.06, frame, seg=8))
    join(parasol, "thing_parasol")


def build_plaza():
    """廣場的長椅（中央的噴水骰塔由網站生）。照原本的尺寸、原本的位置蓋（之後整組放大，搬到廣場的位置）"""
    y = LEVEL_GRASS
    px0, pz0 = OLD_PLAZA
    # 中央的骰塔（噴水池、洞、D20）不在這裡蓋：網站載入時用程式生出來（src/app/shared/three/dice-fountain.ts）
    p = []
    for a in (0.3, 2.4, 4.4):
        bx, bz = px0 + 2.7 * math.cos(a), pz0 + 2.7 * math.sin(a)
        rot = -a + math.pi / 2
        p.append(box(bx, bz, y + 0.32, 1.3, 0.42, 0.1, mat("#A0703F"), rot=rot, bevel=0.03))
        for s in (-0.5, 0.5):
            p.append(box(bx + s * math.cos(rot), bz - s * math.sin(rot), y - 0.05, 0.1, 0.36, 0.38, mat("#5E4A3A"),
                         rot=rot, bevel=0.02))
    # 地上的同心圓：獨立的貼地網格（圓環），不靠地形的頂點色，邊緣才乾淨、左右對稱
    ring_w, segs, lift = OLD_PLAZA_R / 6, 96, 0.025
    for i in range(6):
        r0, r1 = i * ring_w, (i + 1) * ring_w
        col = mat("#D9A074" if i % 2 == 0 else "#CC9068", rough=0.95)
        verts, faces = [], []
        for k in range(segs):
            t = 2 * math.pi * k / segs
            verts.append((px0 + r1 * math.cos(t), pz0 + r1 * math.sin(t), y + lift))
            if r0 > 0:
                verts.append((px0 + r0 * math.cos(t), pz0 + r0 * math.sin(t), y + lift))
        if r0 > 0:
            faces = [(2 * k, 2 * k + 1, 2 * ((k + 1) % segs) + 1, 2 * ((k + 1) % segs)) for k in range(segs)]
        else:
            faces = [tuple(range(segs))]
        p.append(face_up(mesh_obj(verts, faces, col, angle=80)))
    o = join(p, "plaza")
    return set_origin(o, px0, pz0, y)  # 原點放在廣場中心：網站的噴水池擺在這個物件的位置


def mesh_height(x, z):
    """地形網格在這裡實際多高（一格 0.6 公尺，格子裡是平的三角形；兩種對角線取高的）：
    步道旁的陡坡照 isl.height 插草，草會被三角形蓋住，禿一塊深綠色"""
    u, v = (x + TERRAIN_HALF[0]) / TERRAIN_STEP, (z - TERRAIN_CZ + TERRAIN_HALF[1]) / TERRAIN_STEP
    i, j = math.floor(u), math.floor(v)
    a, b = u - i, v - j
    h00, h10, h01, h11 = (isl.height((i + di) * TERRAIN_STEP - TERRAIN_HALF[0], (j + dj) * TERRAIN_STEP + TERRAIN_CZ - TERRAIN_HALF[1])
                          for di, dj in ((0, 0), (1, 0), (0, 1), (1, 1)))
    one = h00 + a * (h10 - h00) + b * (h11 - h10) if a > b else h00 + b * (h01 - h00) + a * (h11 - h01)
    two = h00 + a * (h10 - h00) + b * (h01 - h00) if a + b < 1 else h11 + (1 - a) * (h01 - h11) + (1 - b) * (h10 - h11)
    return max(one, two)


def _walk_curb(side):
    """石板走道一邊的鑲邊（俯視的折線）：從廣場直直過來，快到路口時往外彎，接上馬路的白線，中間才不會露出一塊土"""
    at = lambda along, off: (PLAZA[0] + _ux * along - _uz * off, PLAZA[1] + _uz * along + _ux * off)
    out = lambda along, off: isl.nearest_road(*at(along, off), 2)[0]
    off = side * (PLAZA_WALK_HW - 0.1)
    far = PLAZA_R - 0.5
    while out(far, off) > -0.18:  # 直直走會在哪裡碰到白線
        far += 0.02
    turn = next(a for a in (far - 0.02 * k for k in range(400)) if out(a, off) > 0.75)
    gx, gz, gr = isl.line_gaps[0]
    line = [(x, z) for x, z in _white_line(side) if math.hypot(x - gx, z - gz) >= gr]
    end = min(line, key=lambda q: math.hypot(q[0] - gx, q[1] - gz))  # 白線斷開的地方
    p0, p1 = at(turn, off), at(far, off)
    straight = [at(PLAZA_R - 0.5 + (turn - PLAZA_R + 0.5) * k / 40, off) for k in range(40)]
    bend = [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for a, b, c in zip(p0, p1, end)) for t in (k / 16 for k in range(17))]
    return straight + bend


def _white_line(side):
    """廣場那條馬路靠走道這邊的白線（俯視的點），只要走道 side 那一側的"""
    pts = isl.road["plaza"]
    out = []
    for (ax, _, az), (x, _, z), (bx, _, bz) in zip(pts, pts[1:], pts[2:]):
        L = math.hypot(bx - ax, bz - az) or 1.0
        nx, nz = -(bz - az) / L, (bx - ax) / L
        if nx * _ux + nz * _uz > 0:  # 朝廣場那一側
            nx, nz = -nx, -nz
        q = (x + nx * (ROAD_W["trail"] / 2 - 0.18), z + nz * (ROAD_W["trail"] / 2 - 0.18))
        if side * (-(q[0] - PLAZA[0]) * _uz + (q[1] - PLAZA[1]) * _ux) > 0:
            out.append(q)
    return out


def build_plaza_walk():
    """廣場的石板走道：從路邊貼著地面一路鋪到廣場的鋪面底下，兩邊鑲一條跟廣場一樣的陶土色邊。
    石板貼圖由網站鋪（island-skin.ts 的 paveRoads），跟騎車的路同一種"""
    line = TRAILS[-1][0]
    along = lambda x, z: (x - PLAZA[0]) * _ux + (z - PLAZA[1]) * _uz
    across = lambda x, z: -(x - PLAZA[0]) * _uz + (z - PLAZA[1]) * _ux

    def centre_y(a):
        """走道中心線在離廣場中心 a 公尺的地方多高"""
        pts = sorted((along(x, z), y) for x, y, z in line)
        for (a0, y0), (a1, y1) in zip(pts, pts[1:]):
            if a <= a1:
                return y0 + (y1 - y0) * max(0.0, (a - a0) / ((a1 - a0) or 1.0))
        return pts[-1][1]

    def paving(x, z):
        """石板的高度：路口照路面（路自己有坡，走道的兩個角高度不一樣），離開路邊 1 公尺就完全照走道的坡"""
        near = 1.0 - smoothstep(isl.nearest_road(x, z, 2)[0] / 1.0)
        return (centre_y(along(x, z)) + PLAZA_WALK_LIFT) * (1.0 - near) + (isl.height(x, z) + ROAD_LIFT) * near

    curbs = [_walk_curb(side) for side in (-1, 1)]

    def reach(curb, a):
        """鑲邊在離廣場中心 a 公尺的地方往旁邊偏多少；過了鑲邊的盡頭（在馬路上）就照走道的寬"""
        pts = [(along(x, z), across(x, z)) for x, z in curb]
        for (a0, o0), (a1, o1) in zip(pts, pts[1:]):
            if a0 <= a <= a1:
                return o0 + (o1 - o0) * (a - a0) / ((a1 - a0) or 1.0)
        return math.copysign(PLAZA_WALK_HW - 0.1, pts[0][1])

    # 從路的正中央鋪起，跟路的貼圖一樣，看不出接縫；切得夠細，才貼得住路口的坡
    n, far = 6, along(PLAZA_STOP[0], PLAZA_STOP[1])
    start = PLAZA_R - 0.5  # 剛好塞進廣場的邊
    rows = []
    steps = round((far - start) / 0.1)
    for i in range(steps + 1):
        a = start + (far - start) * i / steps
        left, right = (reach(c, a) for c in curbs)
        offs = [left + (right - left) * k / n for k in range(n + 1)]
        rows.append([(PLAZA[0] + _ux * a - _uz * o, PLAZA[1] + _uz * a + _ux * o) for o in offs])
    # 高的那一邊到路口會突然往下折：沿著走道來回磨平，但不能低於底下的土
    ys = [[paving(x, z) for x, z in row] for row in rows]
    bed = [[mesh_height(x, z) + 0.03 if isl.nearest_road(x, z, 2)[0] > 0.0 else -math.inf for x, z in row] for row in rows]
    for _ in range(60):
        for k in range(n + 1):
            col = [y[k] for y in ys]
            for i in range(1, steps):
                if isl.nearest_road(*rows[i][k], 2)[0] > -0.1:
                    ys[i][k] = max((col[i - 1] + col[i] * 2 + col[i + 1]) / 4, bed[i][k])
    verts = [(x, z, y) for row, high in zip(rows, ys) for (x, z), y in zip(row, high)]
    faces = [(i * (n + 1) + k, i * (n + 1) + k + 1, (i + 1) * (n + 1) + k + 1, (i + 1) * (n + 1) + k)
             for i in range(len(rows) - 1) for k in range(n)]
    p = [face_up(mesh_obj(verts, faces, mat("#C28E68", rough=1.0), angle=60))]
    for curb, k in zip(curbs, (0, n)):  # 鑲邊壓在石板的兩側，最後一小段貼著馬路接上白線
        end = along(*curb[-1])
        edge = [(row[k][0], high[k], row[k][1]) for row, high in zip(rows, ys) if along(*row[k]) < end]
        edge.append((curb[-1][0], isl.height(*curb[-1]) + ROAD_LIFT, curb[-1][1]))
        p.append(ribbon(edge, 0.13, 0.015, mat("#CC9068", rough=0.9)))
    return join(p, "plaza_walk")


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


# 向日葵用自己的亂數：調整它們時，島上其他東西（樹、灌木…）的隨機結果不會跟著洗牌
sun_rng = random.Random(20261210)


def build_sunflower(i, x, z, h, field=False):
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
    nm = f"sunflower_f{i}" if field else f"sunflower_{i}"  # 田裡的叫 sunflower_f<n>，拍照評分跟葉山的部屋旁的分開
    stem = set_origin(join(stem, nm), x, z, y0)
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
    head = join([disc] + petals, f"{nm}_head")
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


BIG_TREE_LEAVES = "NormalTree_5"  # 大樹的葉子用素材包哪一棵樹的樹冠


def build_big_tree():
    """部屋後面的大樹：樹冠換成素材包的葉子（跟島上其他樹一樣的貼圖）。
    葉子材質另外複製一份叫 bigtree_leaves：網站的 Breeze 會讓 usn_ 開頭的樹葉自己擺，大樹已經整棵跟著風晃（wind.ts），
    不要再擺一次（葉子會跟樹枝分家）"""
    if not usn.available():
        return room.build_big_tree(BIG_TREE[0], BIG_TREE[1], ground(*BIG_TREE[:2]), BIG_TREE_SCALE)
    proto = usn.leaves(BIG_TREE_LEAVES, 1.0)
    own = proto.data.materials[0].copy()
    own.name = "bigtree_leaves"
    proto.data.materials[0] = own

    def clump(size):
        o = proto.copy()
        o.data = proto.data.copy()
        o.scale = (size, size, size)
        bpy.context.scene.collection.objects.link(o)
        return o

    tree = room.build_big_tree(BIG_TREE[0], BIG_TREE[1], ground(*BIG_TREE[:2]), BIG_TREE_SCALE, leaves=clump)
    bpy.data.objects.remove(proto)
    return tree


def build_lamps(blocked):
    """沿著路每隔一段放路燈（左右輪流，擋到東西就換邊或跳過）。回傳位置給網站夜晚點燈用"""
    lamps, positions = [], []
    pole, glow = mat("#3A3F4A", rough=0.45), mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2)

    def ok(x, z):
        return all(math.hypot(x - px, z - pz) > 8 for px, pz in positions) and \
            all(math.hypot(x - bx, z - bz) > br for bx, bz, br in blocked) and \
            math.hypot(x - PLAZA[0], z - PLAZA[1]) > PLAZA_R and coast_dist(x, z) > grass_from(x, z) and \
            mountain(x, z) < 0.5 and river_channel(x, z)[0] > river_channel(x, z)[1] + RIVER_BANK + 0.8 and \
            isl.nearest_road(x, z)[0] > 0.6

    side = 1
    for eid, pts in isl.road.items():
        for i in range(10, len(pts) - 10, 34):  # 大約 17 公尺一盞
            x, _, z = pts[i]
            ax, _, az = pts[i - 1]
            bx, _, bz = pts[i + 1]
            L = math.hypot(bx - ax, bz - az) or 1
            nx, nz = -(bz - az) / L, (bx - ax) / L
            off = ROAD_W["trail"] / 2 + 0.9
            side = -side
            spot = next(((x + nx * s * off, z + nz * s * off) for s in (side, -side)
                         if ok(x + nx * s * off, z + nz * s * off)), None)
            if not spot:
                continue
            lx, lz = spot
            y = ground(lx, lz)
            lamps += [cyl(lx, lz, y - 0.05, 0.12 * K, 0.2 * K, pole, r2=0.08 * K, verts=16),
                      cyl(lx, lz, y, 0.05 * K, 1.85 * K, pole, verts=12),
                      sphere(lx, lz, y + 2.0 * K, 0.17 * K, glow, seg=16),
                      cyl(lx, lz, y + 2.13 * K, 0.2 * K, 0.1 * K, pole, r2=0.05 * K, verts=16)]
            positions.append((lx, lz))
    return join(lamps, "lamps"), [(round(x, 2), round(ground(x, z) + 2.0 * K, 2), round(z, 2)) for x, z in positions]


# ---------------------------------------------------------------- 向日葵

# 向日葵圍住葉山的部屋：沿著房子外圍一圈（相對房子的 x0, z0, x1, z1，原本的尺寸），門口的步道自動空出來
SUNFLOWER_RING = (-3.5, -2.2, 3.6, 3.1)
SUNFLOWER_GAP = (0.5 * K, 1.1 * K)  # 相鄰兩株的間距範圍：忽疏忽密，像自己長出來的
SUNFLOWER_MIN = 0.5 * K             # 任兩株至少隔這麼遠，花盤才不會撞在一起
SUNFLOWER_JITTER = 0.25 * K         # 偏離圍籬線多遠


def sunflower_spots():
    """沿著圍籬一圈、間距隨機地取點，偶爾旁邊多長一株湊成一小叢；
    碰到步道、路、大樹樹幹、太靠沙灘或離別株太近就跳過。回傳 [(x, z, 高度（原本的尺寸）)]"""
    rx, rz = SPOTS["blog"]
    x0, z0, x1, z1 = (rx + SUNFLOWER_RING[0] * K, rz + SUNFLOWER_RING[1] * K,
                      rx + SUNFLOWER_RING[2] * K, rz + SUNFLOWER_RING[3] * K)
    corners = [(x0, z1), (x0, z0), (x1, z0), (x1, z1)]  # 從左前角繞到右前角，前面那一邊最後補
    corners.append(corners[0])
    spots = []

    def plant(x, z):
        if foot_dist(x, z) < 0.9 * K or isl.nearest_road(x, z)[0] < 1.0 \
                or math.hypot(x - BIG_TREE[0], z - BIG_TREE[1]) < 0.8 * BIG_TREE_SCALE \
                or math.hypot(x - BIKE[0], z - BIKE[1]) < 1.2 * K or coast_dist(x, z) - GRASS_FROM < 0.7 * K:
            return
        if any(math.hypot(x - sx, z - sz) < SUNFLOWER_MIN for sx, sz, _ in spots):
            return
        front = z > z1 - 0.5 * K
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
                plant(x + 0.55 * K * math.cos(a), z + 0.55 * K * math.sin(a))
            t += sun_rng.uniform(*SUNFLOWER_GAP)
    return spots


# ---------------------------------------------------------------- 檢查

# 不是建築、但也要好好坐在草地上的東西：(x, z, 寬, 深)
GARDENS = {
    "field": (*FIELD, 3.4 * K, 2.4 * K),
    "scarecrow": (FIELD[0] + 0.2 * K, FIELD[1] - 1.6 * K, 1.8 * K, 0.8 * K),
}
EDGE_MARGIN = 1.2 * K  # 離崖邊、沙灘至少這麼遠
FOREST = (-36.0, 14.0, 30.0, 28.0)       # 葉山的部屋上面那一大片樹林：中心 x、z，半徑 x、z（河、田、路會自己讓開）
SUN_FIELD = (12.0, -19.5, 38.0, -10.5)   # 向日葵田（廣場東邊的草地）：x 從、z 從、x 到、z 到（原本 16 × 9，現在 26 × 9：往東延到施工中那塊地的北邊）
SUN_FIELD_WAS = (12.0, -16.5, 28.0, -7.5)  # 原本的範圍：撒植物時照它判斷，亂數才不會整串錯開（全島的樹跟著搬家），撒完再清掉新田裡的
SUN_ROW, SUN_COL = 1.7 * K, 1.4 * K       # 田裡每排隔多遠、同一排每株隔多遠


def check_footprints(sunflowers):
    """建築要完整坐在同一層地上、離邊緣有餘裕、不壓到路，看起來才不會像要掉下去；向日葵、史萊姆的路也一併檢查"""
    problems = []
    items = footprint_boxes() + [(gid, gx, gz, w, d) for gid, (gx, gz, w, d) in GARDENS.items()]
    for bid, bx, bz, w, d in items:
        for sx in (-0.5, 0, 0.5):
            for sz in (-0.5, 0, 0.5):
                c = (bx + sx * w, bz + sz * d)
                t = terrace_dist(*c)
                coast = coast_dist(*c) - GRASS_FROM
                road = isl.nearest_road(*c, 2)[0]
                if bid in ON_TERRACE:
                    ok = t >= EDGE_MARGIN
                else:
                    ok = t <= -EDGE_MARGIN and coast >= EDGE_MARGIN and not near_ramp(*c, 2.0)
                if river_channel(*c)[0] < river_channel(*c)[1] + RIVER_BANK + 1.0:
                    ok = False  # 壓到河
                if alpine(*c) > 0.5:
                    ok = False  # 建在尖峰上（建築地基有墊平台，坡度不用再查）
                if not ok or road < 0.8:
                    problems.append(f"{bid} 角落 {tuple(round(v, 1) for v in c)}：離高台 {t:.1f}、離沙灘 {coast:.1f}、離路 {road:.1f}")
    for i, (x, z, _) in enumerate(sunflowers):
        if coast_dist(x, z) - GRASS_FROM < 0.6 * K or terrace_dist(x, z) > -1.0 * K:
            problems.append(f"向日葵 {i} ({x:.1f}, {z:.1f}) 太靠邊")
    boxes = items
    for x, z in SLIME_PATH:
        if coast_dist(x, z) - GRASS_FROM < 0.5 * K or terrace_dist(x, z) > -0.9 * K:
            problems.append(f"史萊姆的路 ({x:.1f}, {z:.1f}) 太靠邊")
        for what, bx, bz, w, d in boxes:
            if abs(x - bx) < w / 2 + SLIME_ROOM and abs(z - bz) < d / 2 + SLIME_ROOM:
                problems.append(f"史萊姆的路 ({x:.1f}, {z:.1f}) 撞到 {what}")
    if problems:
        raise SystemExit("擺放有問題：\n" + "\n".join(problems))


def slime_walk(step=0.4 * K):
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


def field_sunflowers():
    """向日葵田：一排排種，每株朝南。回傳 [(x, z, 高度（原本的尺寸）)]；碰到路、河、廣場就跳過"""
    x0, z0, x1, z1 = SUN_FIELD
    spots = []
    r = random.Random(20261226)
    row = 0
    z = z0 + 0.6
    while z < z1:
        x = x0 + (0.5 if row % 2 else 0.0) * SUN_COL + 0.6
        while x < x1:
            px, pz = x + r.uniform(-0.25, 0.25), z + r.uniform(-0.25, 0.25)
            d, hw, _, _ = river_channel(px, pz)
            if isl.nearest_road(px, pz)[0] > 1.0 and d > hw + RIVER_BANK + 1.0 \
                    and math.hypot(px - PLAZA[0], pz - PLAZA[1]) > PLAZA_R + 1.8 and r.random() < 0.96:
                spots.append((px, pz, r.uniform(1.0, 1.55) * r.choice((1.0, 1.0, 1.0, 0.8, 1.12))))
            x += SUN_COL
        z += SUN_ROW
        row += 1
    return spots


def in_sun_field(x, z, pad=0.0, field=None):
    x0, z0, x1, z1 = field or SUN_FIELD
    return x0 - pad < x < x1 + pad and z0 - pad < z < z1 + pad


def river_water():
    """河的水面：沿著河中線一條帶子，水面高度照 RIVER_WATER。顏色放在頂點上（中間深、邊上淺，陡的地方是白色浪花），
    材質是 river_water：網站載入時換成半透明、會流動的水（shared/three/look.ts）。快到海岸時慢慢變透明，
    換海水接手（river_mouth）"""
    m = bpy.data.materials.new("river_water")
    m.use_nodes = True
    nodes = m.node_tree.nodes
    vc = nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    m.node_tree.links.new(vc.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    m.node_tree.links.new(vc.outputs["Alpha"], nodes["Principled BSDF"].inputs["Alpha"])  # 頂點色的 alpha 要接到材質，匯出才會留下（河口漸漸透明）
    m.surface_render_method = "BLENDED"
    nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.2
    last = max(i for i, cs in enumerate(_RIVER_COAST) if cs > -6.0)
    left, right, verts, cols = [], [], [], []
    deep, shallow, foam = hex_rgba("#2F9DC4"), hex_rgba("#8ADBD8"), hex_rgba("#FFFFFF")
    for i in range(last + 1):
        x, z = RIVER_PTS[i]
        ax, az = RIVER_PTS[max(i - 1, 0)]
        bx, bz = RIVER_PTS[min(i + 1, len(RIVER_PTS) - 1)]
        L = math.hypot(bx - ax, bz - az) or 1.0
        nx, nz = -(bz - az) / L, (bx - ax) / L
        cs = _RIVER_COAST[i]
        mouth = smoothstep((8.0 - cs) / 12.0)
        hw = river_half(i) + 0.3
        hw += 1.6 * smoothstep((6.0 - cs) / 5.0)  # 河口的水面伸進兩岸的沙底下，水邊才會貼著沙灘，不會自己收成一個尖
        y = RIVER_WATER[i]
        alpha = min(max((cs + 5.0) / 9.0, 0.0), 1.0) if i < last else 0.0  # 離海岸 4 公尺起慢慢透明
        drop = (RIVER_WATER[max(i - 1, 0)] - RIVER_WATER[min(i + 1, len(RIVER_WATER) - 1)]) / (2 * RIVER_STEP)
        fall = smoothstep((drop - 0.35) / 0.3)  # 水面掉得很陡的地方（山腰的瀑布）才泛白；全島都是斜的，緩坡不泛白
        for side in (-1, 1):
            wob = 1.0 + 0.3 * mouth * noise.noise(Vector((i * 0.31, side * 3.7, 1.3)))  # 河口的邊緣不整齊
            verts.append((x + nx * hw * wob * side, z + nz * hw * wob * side, y))
            c = mix(shallow, foam, fall * 0.8)
            c = mix(c, hex_rgba("#7FD3D6"), 0.75 * mouth)  # 河口的水往海的淺青色靠
            cols.append((c[0], c[1], c[2], alpha ** 1.6))
        verts.append((x, z, y))
        c = mix(deep, foam, fall)
        c = mix(c, hex_rgba("#5CC3D0"), 0.7 * mouth)
        cols.append((c[0], c[1], c[2], alpha))
    n = 3
    faces = []
    for i in range(last):
        a, b = i * n, (i + 1) * n
        faces += [(a, b, b + 2, a + 2), (a + 2, b + 2, b + 1, a + 1)]
    o = mesh_obj(verts, faces, m, angle=80)
    attr = o.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for k, c in enumerate(cols):
        attr.data[k].color = c
    face_up(o)
    # UV：u 橫跨河面（0 左岸、1 右岸），v 沿著河往下游每 6 公尺加 1；網站的水面靠它讓水紋往下游流
    uv = o.data.uv_layers.new(name="UVMap")
    for loop in o.data.loops:
        k = loop.vertex_index
        uv.data[loop.index].uv = ((0.0, 1.0, 0.5)[k % 3], (k // 3) * RIVER_STEP / 6.0)
    o.name = o.data.name = "thing_river"
    return o


MOUTH_STEP, MOUTH_DEEP = 0.8, 2.2


def river_mouth():
    """河口的水邊（寫進 island.json、home.json 的 mouth）：海岸線直直橫過河口，海面和浪花卻要順著凹進去的沙灘走。
    河口那一塊每 MOUTH_STEP 公尺量一次地面，換算成「離水邊多遠」（公分；水裡是正的，跟海邊的沙灘同一種坡），
    最深算到 MOUTH_DEEP 公尺，河道才不會變成一條深色的溝。網站的 sea.ts 拿它取代海岸線的距離"""
    i = min(range(len(RIVER_PTS)), key=lambda k: abs(_RIVER_COAST[k]))
    cx, cz = RIVER_PTS[i]
    x0, z0, cols, rows = round(cx - 16.0, 1), round(cz - 10.0, 1), 41, 26
    out = []
    for r in range(rows):
        for c in range(cols):
            x, z = x0 + c * MOUTH_STEP, z0 + r * MOUTH_STEP
            sea = -coast_dist(x, z)
            d = (LEVEL_BEACH - isl.height(x, z)) / 0.55
            out.append(round(100 * max(sea, min(d, MOUTH_DEEP) if d > 0 else 4.5 * d)))
    return {"x0": x0, "z0": z0, "step": MOUTH_STEP, "cols": cols, "rows": rows, "d": out}


def fish_path():
    """魚游得到的河段（寫進 island.json、home.json 的 fish）：每個點 [x, 水面高度, z, 水道半寬]，每 2 公尺一點。
    山腰的瀑布（最上游那一段）和河口（離海岸 5 公尺內，水變淺變窄）不給魚游"""
    pts = []
    for i in range(0, len(RIVER_PTS), 2):
        x, z = RIVER_PTS[i]
        cs = _RIVER_COAST[i]
        a, b = max(i - 2, 0), min(i + 2, len(RIVER_PTS) - 1)
        drop = (RIVER_WATER[a] - RIVER_WATER[b]) / ((b - a) * RIVER_STEP or 1)
        if i < 10 or cs < 5.0 or drop > 0.45 or river_half(i) < 1.6:
            if pts:
                break   # 只取從上游數過來第一整段平緩的河
            continue
        pts.append([round(x, 2), round(RIVER_WATER[i], 2), round(z, 2), round(river_half(i), 2)])
    return pts


def bridge_sites():
    """路跟河交叉的地方：回傳 [(路的編號, 起點 index, 終點 index)]（只看路在水道裡的那一段，前後再各加幾點）"""
    sites = []
    for eid, pts in isl.road.items():
        inside = [i for i, (x, _, z) in enumerate(pts)
                  if (lambda d, hw: d < hw + 0.6)(*river_channel(x, z)[:2])]
        if inside:
            sites.append((eid, max(inside[0] - 6, 0), min(inside[-1] + 6, len(pts) - 1)))
    return sites


def build_bridge(n, eid, i0, i1):
    """木橋：厚木板的橋面（比路面高一點，蓋住路的碎石）、兩側的欄杆和柱子、水裡的橋墩。一座一個物件 thing_bridge_<n>"""
    pts = isl.road[eid][i0:i1 + 1]
    wood, dark, rail = mat("#B98E5E", rough=0.9), mat("#7F5530", rough=0.9), mat("#A47A4A", rough=0.9)
    p = []
    top = [y + 0.12 for _, y, _ in pts]  # 橋面的高度（路面再高一點）
    half = 1.45
    for k in range(len(pts) - 1):
        (x0, y0, z0), (x1, y1, z1) = pts[k], pts[k + 1]
        L = math.hypot(x1 - x0, z1 - z0)
        if L < 0.05:
            continue
        rot = math.atan2(-(z1 - z0), x1 - x0)
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        cy = (top[k] + top[k + 1]) / 2
        p.append(box(cx, cz, cy - 0.22, L + 0.06, half * 2, 0.22, wood, rot=rot, bevel=0.015))
    ends = (0, len(pts) - 1)
    # 欄杆：兩側每隔 1.5 公尺一根柱子，上面兩道橫木
    for side in (-1, 1):
        run = []
        for k in range(len(pts)):
            x, y, z = pts[k]
            ax, _, az = pts[max(k - 1, 0)]
            bx, _, bz = pts[min(k + 1, len(pts) - 1)]
            L = math.hypot(bx - ax, bz - az) or 1.0
            nx, nz = -(bz - az) / L, (bx - ax) / L
            run.append((x + nx * (half - 0.08) * side, z + nz * (half - 0.08) * side, top[k]))
        for k in range(0, len(run), 3):
            p.append(box(run[k][0], run[k][1], run[k][2] - 0.1, 0.14, 0.14, 1.0, dark, bevel=0.02))
        for h, w in ((0.92, 0.1), (0.5, 0.07)):
            p.append(tube([(x, z, y + h, w / 2) for x, z, y in run], rail, res=4))
    # 橋墩：橋中間幾組木樁，一直插到河床
    for k in range(4, len(pts) - 3, 6):
        x, y, z = pts[k]
        d, hw, bed, water = river_channel(x, z)
        if d > hw + 0.2:
            continue
        ax, _, az = pts[k - 1]
        bx, _, bz = pts[k + 1]
        L = math.hypot(bx - ax, bz - az) or 1.0
        nx, nz = -(bz - az) / L, (bx - ax) / L
        for side in (-1, 1):
            p.append(cyl(x + nx * 1.2 * side, z + nz * 1.2 * side, bed - 0.1, 0.16, top[k] - bed - 0.1, dark, verts=8))
    return join(p, f"thing_bridge_{n}")


SLIME_PATH = slime_walk()

if PLAN:
    draw_plan(sys.argv[sys.argv.index("--plan") + 1])
    isl.check()
    check_footprints(sunflower_spots())
    print("BRIDGES", bridge_sites())
    raise SystemExit(0)


# ---------------------------------------------------------------- 組裝

clear_scene()
isl.check()
RING_SUNFLOWERS = sunflower_spots()
FIELD_SUNFLOWERS = field_sunflowers()
SUNFLOWERS = RING_SUNFLOWERS + FIELD_SUNFLOWERS
check_footprints(RING_SUNFLOWERS)

TERRAIN_HALF, TERRAIN_STEP, TERRAIN_CZ = (94.0, 106.0), 0.6, -24.0
# 海底色板在 y=-3（網站的 sea.ts），比它再深一點的格子才刪，刪出來的階梯邊才會藏在色板底下
isl.build_terrain(terrain_color, *TERRAIN_HALF, step=TERRAIN_STEP, keep=-3.3, cz=TERRAIN_CZ, cut=cave_cut, marks=terrain_marks)
# 能騎的路是紅土色、兩邊有奶油色邊線，像自行車道；走路的步道（FOOT）是畫在地上的淺沙色，沒有線
# 廣場走道接上來的那一側，邊線留一個開口
isl.line_gaps = [(PLAZA_STOP[0] - _ux * 0.8, PLAZA_STOP[1] - _uz * 0.8, PLAZA_WALK_HW)]
isl.build_roads(trail="#C28E68", trail_lines="#FFF6E0")


def build_back_cave():
    """匯入設計師的山洞（原點在地面正中央、洞口朝 +Z）：洞口平面對齊挖好的洞口（f=0），放在 CAVE_Y 的地面上，烤進島的模型。
    洞口一帶（石環、牙齒、洞口往裡 4 公尺的地面和牆、石階）和洞口前的泥地把頂點色壓暗，從洞口外正面看進去是黑色的洞"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(MIMIC_CAVE))
    new = [o for o in bpy.data.objects if o not in before]
    parts = [o for o in new if o.type == "MESH"]
    for o in new:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    for o in parts:
        o.parent = None
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
    bpy.ops.object.join() if len(parts) > 1 else None
    cave = bpy.context.view_layer.objects.active
    me = cave.data
    ca = me.color_attributes.get("Color") or me.color_attributes[0]
    for i, lp in enumerate(me.loops):
        co = me.vertices[lp.vertex_index].co
        fm, up = -co.y, co.z                          # 匯入後模型的洞口方向（+Z）在 Blender 的 -Y
        k = 1.0
        if fm > 0.6:                                   # 洞口平面往裡 4 公尺到洞口外面：全部壓暗（岩石、牙齒、石階、石環）
            k = 0.45
        elif fm > -1.0:
            k = 0.45 + 0.55 * (0.6 - fm) / 1.6        # 往深處慢慢回到設計師原本畫的顏色（本來就越深越暗）
        if fm > CAVE_F_E + 0.6 and up < 0.5:           # 洞口前的泥土地：不要比周圍亮
            k *= 0.8
        c = ca.data[i].color
        if co.z > 3.0 and fm < CAVE_F_E + 0.5 and c[1] > c[0] * 1.15 and c[1] > c[2] * 1.05:  # 殼頂上設計師畫的綠色苔蘚：會從山壁外露，改成山的岩色
            rr = 0.27 + 0.03 * (co.z - 5.0)
            ca.data[i].color = (rr, rr * 1.03, rr * 1.1, c[3])
            continue
        lum = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
        if lum > 0.55 and c[2] < c[0] + 0.1 and fm > -2.0:   # 牙齒、骨頭那種近白的顏色：改成灰褐色，不要亮白
            k *= 0.55
            c = (c[0] * 1.0, c[1] * 0.9, c[2] * 0.75, c[3])
        ca.data[i].color = (c[0] * k, c[1] * k, c[2] * k, c[3])
    o = cave
    fx, fz = CAVE_FACING
    o0 = cave_world(0.0, -CAVE_F_E)
    cave.matrix_world = Matrix.Translation(B(o0[0], o0[1], CAVE_Y)) @ Matrix.Rotation(math.atan2(fx, fz), 4, "Z")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    cave.name = cave.data.name = "thing_mimic_cave"
    return cave




def build_cave_lid():
    """蓋殼地形的前緣（石環後面那一圈牆）有縫的話，斜看會穿過去看到天空／海：用很薄的岩壁沿著前緣整圈堵住，
    再在洞口門檻補一塊地板（殼的地板和挖洞的地形之間有一條縫，從上面看會看到下面的海）"""
    S = [-12.0 + 0.5 * i for i in range(49)]
    verts, faces = [], []
    n = len(S)
    layers = (0.0, -0.3)
    for dl in layers:
        for s_ in S:
            f = (0.4 if abs(s_) > 4.4 else -0.2) + dl
            x, z = cave_world(s_, f)
            c0 = _ht_cover(s_, f + CAVE_F_E)
            lo = max(_ht_solid(s_, f + CAVE_F_E) - 0.3, 0.0) if c0 > 0.3 else 0.0
            hi = (c0 + 0.85) if c0 > 0.3 else 0.0
            verts.append((x, z, CAVE_Y + lo))
            verts.append((x, z, CAVE_Y + max(hi, lo + 0.02)))
    for k in range(len(layers)):
        for i in range(n - 1):
            a_ = (k * n + i) * 2
            faces.append((a_, a_ + 2, a_ + 3, a_ + 1))
    for i in range(n - 1):  # 兩面牆之間的頂和底
        a_, b_ = i * 2, (n + i) * 2
        faces.append((a_ + 1, a_ + 3, b_ + 3, b_ + 1))
        faces.append((a_, b_, b_ + 2, a_ + 2))
    o = mesh_obj(verts, faces, mat("#67605E", rough=1.0), solidify=0.15, angle=60)  # 跟山壁同色
    o.data.materials.append(mat("#595350", rough=1.0))
    for poly in o.data.polygons:  # 朝天的頂邊比較亮，用深一點的顏色壓下來，才不會多一條棕色的邊
        if poly.normal.z > 0.5:
            poly.material_index = 1
    o.name = "rock_cave_lid"
    # 岩板後面到山壁之間：地形挖洞是一整格（0.6 公尺）一整格挖的，邊緣是鋸齒，從斜上方看得到後面的海和天空。
    # 照原本的山坡再鋪一片，貼在地形底下一點點，鋸齒的缺口就補滿了
    rows, cols = [-0.3 - 0.2 * j for j in range(12)], [-8.0 + 0.25 * i for i in range(65)]
    back = []
    for f in rows:
        for s_ in cols:
            x, z = cave_world(s_, f)
            back.append((x, z, isl.height(x, z) - 0.04))
    w = len(cols)
    patch = face_up(mesh_obj(back, [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i)
                                    for j in range(len(rows) - 1) for i in range(w - 1)], mat("#605D5B", rough=1.0), angle=60))
    patch.name = "rock_cave_patch"
    # 門檻地板：|s|≤6.5、f 從洞裡 -1.5 到洞外 1.2，貼著洞底高度
    fv = [pt for s_ in (-6.5, 6.5) for pt in [(*cave_world(s_, -1.5), CAVE_Y + 0.02), (*cave_world(s_, 1.2), CAVE_Y + 0.02)]]
    sill = mesh_obj([fv[0], fv[1], fv[3], fv[2]], [(0, 1, 2, 3)], mat("#4A4840", rough=1.0), solidify=0.3, angle=60)
    sill.name = "rock_cave_sill"
    return o


build_back_cave()
build_cave_lid()

anchors = {}
RING = {"boat": 2.0, "breakout": 3.2 * K, "sigiroll": 2.3 * K, "lot": 3.0 * K, "blog": 3.0 * K,
        "ninmei": 3.0 * K, "news": 1.6 * K, "works": 5.0 * K}  # 選取圈半徑
bx, bz = SPOTS["breakout"]
by = ground(bx, bz)
_, a, neon = build_grown(arcade.build_arcade, bx, bz, by)
anchors["breakout"] = grown(a, (bx, bz, by))
neon_light = grown(neon, (bx, by, bz))
for bid, fn in (("sigiroll", build_tower), ("lot", build_lot), ("ninmei", build_hangar), ("news", build_board)):
    x, z = SPOTS[bid]
    _, a = build_grown(fn, x, z)
    anchors[bid] = grown(a, (x, z, ground(x, z)))
x, z = SPOTS["blog"]
_, a = build_grown(room.build_room, x, z, ground(x, z))
anchors["blog"] = grown(a, (x, z, ground(x, z)))
x, z = SPOTS["works"]
_, anchors["works"] = museum.place_museum(x, z, ground(x, z))
build_big_tree()
build_runway()
bike, _ = room.build_bike(*BIKE, ground(*BIKE))
bike.scale = bike.scale * K
bike.rotation_euler.z = math.radians(70)  # 斜斜停著，從首頁的鏡頭看得到側面
fx, fz = FIELD
_, scarecrow_old = build_grown(build_field, fx, fz)
scarecrow_at = grown(scarecrow_old, (fx, fz, ground(fx, fz)))
before = names()
build_plaza()
grow_since(before, (OLD_PLAZA[0], OLD_PLAZA[1], LEVEL_GRASS), (PLAZA[0], PLAZA[1], ground(*PLAZA)))  # 廣場在斜坡上：墊的平台有多高，椅子和噴水骰塔就搬到多高
build_plaza_walk()
_, dock_lamp = build_dock(*DOCK)
build_boat(*BOAT, name="bld_boat")
anchors["boat"] = (BOAT[0], BOAT[1], 3.7)  # 桅杆頂再高一點
for i, (x, z, h) in enumerate(SUNFLOWERS):
    before = names()
    build_sunflower(i, x, z, h, field=i >= len(RING_SUNFLOWERS))
    grow_since(before, (x, z, ground(x, z)))
river_water()
# 橋：南邊的海邊路上一座是 1 號，山腳路（電玩館旁邊）一座是 2 號
BRIDGES = sorted(bridge_sites(), key=lambda b: -isl.road[b[0]][b[1]][2])
assert len(BRIDGES) == 2, f"全島應該只有兩座橋，找到 {len(BRIDGES)}：{BRIDGES}"
for n, (eid, i0, i1) in enumerate(BRIDGES, 1):
    build_bridge(n, eid, i0, i1)
build_gull()
before = names()
build_beach(*COVE)
grow_since(before, (COVE[0], COVE[1], ground(*COVE)))

# 打卡點（明信片）：從碼頭一上岸就看到葉山的部屋（鏡頭別再往左，左前方那棵樹會擋到）；骰子廣場和後面的階梯、高台；機庫和火箭（鏡頭放正後方，往左會被大樹擋住機庫）；
# 高台上的電玩館、希戟羅之塔；最後是崖下小路上的寶箱（隱藏景點，練習用）
# best 是每個景點的最佳拍照點（不告訴玩家，停在那附近拍會多加分）：在網站上把路上每一點、每種拉近、
# 橫的直的都試拍，用評分程式打分數，同分挑最近的（主角最大）。條件是整棟拍得進來（全貌）：
# 葉山的部屋連後面的大樹一起，從碼頭的棧道看過去；機庫隔著跑道從南邊的海邊路看；骰子廣場從上層高台往下俯瞰；
# 電玩館從高台西邊；希戟羅之塔從高台東邊斜斜看正面。parts 是景點的物件（網站照真正的形狀量），
# width 是景點的半寬：最佳點往景點左右兩邊的視線上也不種樹
rx, rz = SPOTS["blog"]
isl.spot("room", (rx, ground(rx, rz) + 2.6 * K, rz + 1.3 * K), (DOCK[0], NODES["gate"][1] + 6.0), back=6.0, side=1.5,
         up=2.2, aim=0.6, best=(-37.6, 34.6),
         parts=["bld_blog", "bigtree"], width=6.0)
isl.spot("plaza", (PLAZA[0], ground(*PLAZA) + 1.6 * K, PLAZA[1]), (11.0, 13.0), back=6.0, side=-2.0, up=2.6, aim=0.65,
         best=(2.0, -22.6), parts=["plaza"], width=4.0)
hx, hz = SPOTS["ninmei"]
isl.spot("hangar", (hx + 1.2 * K, ground(hx, hz) + 1.6 * K, hz), (hx + 2.0, 32.0), back=6.0, side=0.0, up=2.4, aim=0.6,
         best=(31.2, 29.8), parts=["bld_ninmei"], width=5.0)
isl.spot("arcade", (bx, by + 2.6 * K, bz), (bx + 2.0, -23.0), back=6.0, side=2.0, up=2.4, aim=0.6, fov=50,
         best=(-37.0, -22.6), parts=["bld_breakout"], width=4.0)
tx, tz = SPOTS["sigiroll"]
isl.spot("tower", (tx, ground(tx, tz) + 4.2 * K, tz), (tx - 2.0, -23.0), back=8.0, side=-2.0, up=2.2, aim=0.6, fov=56,
         best=(36.0, -23.6), parts=["bld_sigiroll", "bld_sigiroll_dice"], width=3.0)
lx, lz = SPOTS["lot"]
isl.spot("lot", (lx, ground(lx, lz) + 1.4 * K, lz), (lx, lz + 8.0), back=6.0, side=1.5, up=2.2, aim=0.6,
         parts=["bld_lot"], width=3.0, best=(31.2, -23.9))
nx, nz = SPOTS["news"]
isl.spot("board", (nx, ground(nx, nz) + 1.0 * K, nz), (nx, nz + 8.0), back=5.0, side=1.5, up=2.0, aim=0.6,
         parts=["bld_news"], width=2.0, best=(-30.5, 33.3))
scx, scz, scy = scarecrow_at
isl.spot("scarecrow", (scx, scy + 1.2 * K, scz), (scx, scz + 8.0), back=6.0, side=1.5, up=2.0, aim=0.6,
         parts=["field", "scarecrow"], width=4.0, best=(-28.1, 1.9))
# 作品陳列館：最佳拍照點在正門口的路上（試拍 95 分）
wx_, wz_ = SPOTS["works"]
isl.spot("works", (wx_, ground(wx_, wz_) + 2.4 * K, wz_), (wx_, -22.5), back=5.0, side=1.5, up=2.4, aim=0.7,
         parts=["bld_works"], width=4.0, best=(wx_, -22.7))
# 山背面的山洞（寶箱怪）：鏡頭在洞口前約 7.5 公尺、離地 1.4，看進洞裡
_ch = cave_world(0.0, CAVE_SPOT[2] - CAVE_F_E)
isl.spot("chest", (_ch[0], CAVE_Y + 1.0, _ch[1]), cave_world(0.0, 10.0), cam=cave_world(0.0, 7.5), up=1.4, aim=0.9,
         best=cave_world(0.0, 8.0), parts=["thing_mimic_cave"], width=3.0)
# 龍的窩在山背面的岩台上：不是打卡景點，從路上用望遠鏡頭拍就會被認成 thing_sigiroll_nest（網站載入龍窩時放的）

# 真的有東西佔著地的地方（不種樹、不放路燈，也不長草）：每棟建築佔的地（外接圓再加一點）、稻草人的田、
# 向日葵、階梯、大樹、寶箱、腳踏車、小海灣，還有跑道和滑行道（跑道燈另外有）
OCCUPIED = [(x, z, math.hypot(w, d) / 2 + 0.6 * K) for _, x, z, w, d in footprint_boxes()] + [
    (gx, gz, math.hypot(w, d) / 2 + 0.4 * K) for gx, gz, w, d in GARDENS.values()] + [
    (x, z, 0.5 * K) for x, z, _ in RING_SUNFLOWERS] + [BIG_TREE, (*BIKE, 1.5 * K),
                                                  (*COVE, COVE_R + COVE_FADE + 1.0)]
OCCUPIED += [(x, z, RUNWAY_W / 2 + 1.2) for x in frange(RUNWAY_X[0] - 1.0, RUNWAY_X[1] + 2.5, 1.5)
             for z in (RUNWAY_Z,)] + [(SPOTS["ninmei"][0], z, TAXI_W / 2 + 0.8) for z in frange(18.0, RUNWAY_Z, 1.5)]
# isl.blocked 另外還有拍照景點的視線（isl.spot 加的，樹不要擋住鏡頭），那些地方草照長
isl.blocked += OCCUPIED
# 這三棟腳下要有草皮（葉山 12/27）：長草時不看外接圓，只避開建築正下方；其他建築照舊
TURF_FEET = ("breakout", "works", "sigiroll")
_FEET = [b[0] in TURF_FEET for b in footprint_boxes()]
_FOOT_BOXES = [b for b, on in zip(footprint_boxes(), _FEET) if on]
_BARE_DISCS = [c for i, c in enumerate(OCCUPIED) if i >= len(_FEET) or not _FEET[i]]
print("RUNWAY 離路最近", round(min(isl.nearest_road(x, z, 2)[0] for x in frange(*RUNWAY_X, 1.0)
                                 for z in (RUNWAY_Z - RUNWAY_W / 2, RUNWAY_Z + RUNWAY_W / 2)), 2))
_, lamp_positions = build_lamps(isl.blocked + [(x, z, SLIME_ROOM) for x, z in SLIME_PATH])
lamp_positions.append(tuple(round(v, 2) for v in dock_lamp))


LEAF = ["#7CC07A", "#6DB46E", "#8CCB7F", "#5FA866"]
BLOSSOM = ["#E9B7C8", "#D9A6E6", "#F2C9B8"]  # 粉色、淡紫：呼應希戟羅紫


# 拍照時網站要知道畫面裡有幾棵樹、幾朵花：樹記樹冠的位置和大小，花太多了，每一格記一個數量
SCENERY = {"trees": [], "flowers": []}
FLOWER_CELL = 3.0


FLOWERS_PER_CLUMP = 4  # 素材包的花一叢大約幾朵（拍照評分算「拍到幾朵花」用）
PALMS = 26             # 沿著沙灘種幾棵棕櫚樹
DEBUG_FOREST, REJECT = False, {}
FOREST_TREES = 420     # 樹林種幾棵（最多；沒地方就少一點）
GRASS_TUFTS = 9000     # 草叢撒幾次（只有雜訊高的地方會長）


# 樹冠不能伸到路面上方：騎士和跟在後面的鏡頭大約在離地 0.8～4.5 公尺，枝葉在這個高度就會撞進畫面
CANOPY_LOW, CANOPY_HIGH = 0.8, 4.5
CANOPY_ROAD_GAP = 0.3  # 路邊再往外這麼多也算
_canopy_cache = {}


def over_road(tpl, x, z, y, sc, yaw):
    """這棵樹（樣板、位置、縮放、轉角）的枝葉有沒有伸到路面上方騎士的高度。
    只看樹幹的位置不夠：棕櫚樹的樹幹是斜的，大棵的樹枝葉也伸得很開"""
    pts = _canopy_cache.get(tpl.name)
    if pts is None:
        vs = tpl.data.vertices
        step = max(1, len(vs) // 400)  # 抽樣就好
        pts = _canopy_cache[tpl.name] = [tuple(vs[i].co) for i in range(0, len(vs), step)]
    c, s_ = math.cos(yaw), math.sin(yaw)
    hits = 0
    for bx, by, bz in pts:
        # 樣板座標（Blender）→ 縮放、繞 Z 轉 → 網站座標（Blender 的 y 是網站的 -z）
        wx = x + sc * (bx * c - by * s_)
        wz = z - sc * (bx * s_ + by * c)
        d, road_y = isl.nearest_road(wx, wz, 2)
        if d < CANOPY_ROAD_GAP and CANOPY_LOW < y + sc * bz - road_y < CANOPY_HIGH:
            hits += 1
            if hits >= 3:
                return True
    return False


def build_palms(plants):
    """沙灘上的棕櫚樹：沿著海岸線繞一圈，種在沙灘中間，避開碼頭、帆船、小海灣的躺椅"""
    palms = usn.templates(["PalmTree_1", "PalmTree_2", "PalmTree_3", "PalmTree_4", "PalmTree_5"], 3.4)
    room_, planted = Spacing(), 0
    for _ in range(PALMS * 20):
        if planted >= PALMS:
            break
        a = random.uniform(0, 2 * math.pi)
        x, z = outline_point(a)
        ox, oz = x, z - ISLAND_CZ
        L = math.hypot(ox, oz)
        inward = random.uniform(0.45, 0.75) * grass_from(x, z)  # 沙灘的中間偏內
        x, z = x - ox / L * inward, z - oz / L * inward
        if abs(x - DOCK[0]) < 6 and z > 0 or math.hypot(x - BOAT[0], z - BOAT[1]) < 6:
            continue
        if math.hypot(x - COVE[0], z - COVE[1]) < COVE_R + 2 or isl.nearest_road(x, z, 2)[0] < 2.5:
            continue
        rd, rhw, _, _ = river_channel(x, z)
        if rd < rhw + RIVER_BANK + 5.0:  # 河口和河道兩邊空出來，棕櫚不能站在水裡
            continue
        if not room_.ok(x, z, 7.0):
            continue
        room_.add(x, z, 7.0)
        planted += 1
        sc = random.uniform(0.85, 1.15) * K
        tpl, yaw = random.choice(palms), random.uniform(0, 6.3)
        # 樹冠歪到路上的不種。位置照樣佔掉、照樣算一棵，亂數的順序才不會變（其他植物都留在原地）
        if over_road(tpl, x, z, ground(x, z), sc, yaw):
            continue
        plants.append((tpl, x, z, isl.height(x, z), sc, yaw))
        SCENERY["trees"].append([x, isl.height(x, z) + 2.6 * sc, z, 0.9 * sc])


def build_grass(plants, free):
    """一叢叢的草：跟樹林一樣看雜訊，一片一片長，不要平均撒滿"""
    tufts = usn.templates(["Grass_Small", "Grass_Small", "Grass_Large"], 0.32)
    for _ in range(GRASS_TUFTS):
        x, z = random.uniform(-72, 72), random.uniform(-78, 56)
        patch = 0.5 + 0.5 * noise.noise(Vector((x * 0.08, z * 0.08, 9.0)))
        if random.random() > patch or not free(x, z, 0.05):
            continue
        plants.append((random.choice(tufts), x, z, isl.height(x, z), random.uniform(0.6, 1.0) * K, random.uniform(0, 6.3)))
    return tufts


# 電玩館旁邊要空出來的地方：街機小螃蟹（網站的 walker.ts）在這裡繞圈，從前面拍也不會被樹擋住
WALKER_HOME = (CRAB_YARD[0] - 2.0, CRAB_YARD[1] - 5.0)   # 充電座在空地南邊的反方向（北邊），繞圈的圓心在 home + (2, 5)
WALKER_LOOP = ((WALKER_HOME[0] + 0.6, WALKER_HOME[1] + 4.2), 4.6)   # 清空的範圍（圓心、半徑）
WALKER_VIEW = (-3.5, 4.5, 1.0, 11.0)  # 從前面拍它的視線：相對 home 的 x 從、到，z 從、到
# 繞圈的圓心、半徑：小螃蟹半寬 1.4 公尺，這樣不會碰到電玩館門口的鐵籠、右邊的樹和前面的路
WALKER_PATH = CRAB_YARD
WALKER_PARK = (WALKER_HOME[0] + 0.7, WALKER_HOME[1] - 0.3)   # 晚上停下來充電的位置（車頭朝 +z）
WALKER_POST = (WALKER_HOME[0] - 1.1, WALKER_HOME[1])   # 充電座


def in_walker_area(x, z, r=0.0):
    (cx, cz), cr = WALKER_LOOP
    if math.hypot(x - cx, z - cz) < cr + r:
        return True
    x0, x1, z0, z1 = WALKER_VIEW
    hx, hz = WALKER_HOME
    return hx + x0 - r < x < hx + x1 + r and hz + z0 - r < z < hz + z1 + r


def clear_walker_loop(plants, tree_tpls, shrub_tpls):
    """機器人前面的空地和視線讓出來：樹往旁邊搬到最近的空地，灌木拿掉（花、草留著）。
    都是種完才搬，不重新抽亂數，其他植物照舊"""
    trees = [k for k, sp in enumerate(plants) if sp[0] in tree_tpls]
    gone, moved = [], 0
    for k in trees:
        tpl, x, z, y, sc, yaw = plants[k]
        if not in_walker_area(x, z, 0.4 * sc):
            continue
        best = None
        for step in range(1, 40):  # 從原地往外一圈圈找，找到第一個空的地方
            for i in range(16):
                a = 2 * math.pi * i / 16
                nx, nz = x + 0.8 * step * math.cos(a), z + 0.8 * step * math.sin(a)
                if in_walker_area(nx, nz, 0.4 * sc) or not isl.free(nx, nz, 1.4):
                    continue
                if any(math.hypot(nx - plants[j][1], nz - plants[j][2]) < 1.1 * K for j in trees if j != k):
                    continue
                if over_road(tpl, nx, nz, isl.height(nx, nz), sc, yaw):
                    continue
                best = (nx, nz)
                break
            if best:
                break
        for t in SCENERY["trees"]:
            if (t[0], t[2]) == (x, z):
                if best:
                    t[0], t[1], t[2] = best[0], isl.height(*best) + 1.6 * sc, best[1]
                else:
                    SCENERY["trees"].remove(t)
                break
        if best:
            plants[k] = (tpl, best[0], best[1], isl.height(*best), sc, yaw)
            moved += 1
        else:
            gone.append(k)
    shrubs = set(shrub_tpls)
    gone += [k for k, sp in enumerate(plants) if sp[0] in shrubs and in_walker_area(sp[1], sp[2], 0.3)]
    for k in sorted(set(gone), reverse=True):
        plants.pop(k)
    print("WALKER moved trees", moved, "removed", len(gone))


def build_back_nature(plants, free, beds, leafy_, blossom, pines, shrubs, flowers, tufts, rocks):
    """山背面（島往北多出來的那一塊，z < -76）的草、花、灌木、樹。用自己的亂數：島上其他地方的植物位置不會跟著洗牌。
    樹一叢一叢的（雜訊決定哪裡是林子），平地邊緣和山腳是林子，山洞前面、路和龍窩的視線留空地；越靠近山壁越多松樹"""
    rng = random.Random(7721)
    room_ = Spacing()
    X0, X1, Z0, Z1 = -90.0, 90.0, -124.0, -74.0

    def inside(x, z):
        return coast_dist(x, z) > 0

    def grove(x, z):
        g = 0.5 + 0.5 * (0.8 * noise.noise(Vector((x * 0.045, z * 0.045, 21.0))) + 0.35 * noise.noise(Vector((x * 0.11, z * 0.11, 23.0))))
        return smoothstep((g - 0.42) / 0.25)

    trees = 0
    for _ in range(90000):
        if trees >= 420:
            break
        x, z = rng.uniform(X0, X1), rng.uniform(Z0, Z1)
        if not inside(x, z) or not free(x, z, 1.4):
            continue
        h = isl.height(x, z)
        wall = smoothstep((h - 4.0) / 6.0)               # 越靠山壁越高、越多松樹
        dens = max(grove(x, z), 0.5 * smoothstep((h - 2.8) / 3.0))
        if rng.random() > 0.05 + 0.95 * dens:
            continue
        r_item = K * (0.45 + 0.55 * (1.0 - dens))
        if not room_.ok(x, z, r_item):
            continue
        room_.add(x, z, r_item)
        trees += 1
        k = rng.random()
        if k < 0.1 + 0.85 * wall:
            tpl = pines[int(0.5 + 0.5 * noise.noise(Vector((x * 0.05, z * 0.05, 31.0))) * len(pines)) % len(pines)]
        elif k < 0.8 and 0.5 + 0.5 * noise.noise(Vector((x * 0.09, z * 0.09, 33.0))) > 0.62:
            tpl = rng.choice(blossom)
        else:
            tpl = leafy_[int((0.5 + 0.5 * noise.noise(Vector((x * 0.06, z * 0.06, 35.0)))) * len(leafy_)) % len(leafy_)]
        sc = rng.uniform(0.7, 1.4) * K
        yaw = rng.uniform(0, 6.3)
        if over_road(tpl, x, z, h, sc, yaw):
            continue
        plants.append((tpl, x, z, h, sc, yaw))
        SCENERY["trees"].append([x, h + 1.6 * sc, z, 0.95 * sc])
    for _ in range(220):  # 灌木
        x, z = rng.uniform(X0, X1), rng.uniform(Z0, Z1)
        if inside(x, z) and free(x, z, 0.6) and room_.ok(x, z, 0.8):
            room_.add(x, z, 0.8)
            plants.append((rng.choice(shrubs), x, z, isl.height(x, z), rng.uniform(0.8, 1.2) * K, rng.uniform(0, 6.3)))
    for _ in range(9000):  # 草叢：一片一片長
        x, z = rng.uniform(X0, X1), rng.uniform(Z0, Z1)
        patch = 0.5 + 0.5 * noise.noise(Vector((x * 0.08, z * 0.08, 9.0)))
        if rng.random() > 0.25 + 0.75 * patch or not inside(x, z) or not free(x, z, 0.05):
            continue
        plants.append((rng.choice(tufts), x, z, isl.height(x, z), rng.uniform(0.6, 1.0) * K, rng.uniform(0, 6.3)))
    for _ in range(2200):  # 花
        x, z = rng.uniform(X0, X1), rng.uniform(Z0, Z1)
        patch = 0.5 + 0.5 * noise.noise(Vector((x * 0.1, z * 0.1, 41.0)))
        if rng.random() > 0.2 + 0.8 * patch or not inside(x, z) or not free(x, z, 0.05):
            continue
        plants.append((rng.choice(flowers), x, z, isl.height(x, z), rng.uniform(0.9, 1.4), rng.uniform(0, 6.3)))
        cell = (round(x / FLOWER_CELL), round(z / FLOWER_CELL))
        beds[cell] = beds.get(cell, 0) + FLOWERS_PER_CLUMP
    for _ in range(300):  # 少量石頭，一顆一顆散在草原上
        x, z = rng.uniform(X0, X1), rng.uniform(Z0, Z1)
        if inside(x, z) and coast_dist(x, z) > 6 and free(x, z, 0.5) and room_.ok(x, z, 1.0) and rng.random() < 0.12:
            room_.add(x, z, 1.0)
            plants.append((rng.choice(rocks), x, z, isl.height(x, z), rng.uniform(0.25, 0.6) * K, rng.uniform(0, 6.3)))
    # ---- 山洞前的遮蔽：洞口兩旁灌木、蕨類（草叢）半遮住，洞口正前方 6 公尺的通道和視線不種；遠一點兩側種樹
    n_scr = 0
    for _ in range(600):
        s_, f = rng.uniform(-11.0, 11.0), rng.uniform(1.0, 15.0)
        x, z = cave_world(s_, f)
        if abs(s_) < 3.4 and f < 16.0:  # 洞口正前方的通道
            continue
        if not inside(x, z) or cave_cliff(x, z) > 0.1 or isl.height(x, z) > CAVE_Y + 1.0 or isl.nearest_road(x, z, 2)[0] < 1.8:
            continue
        if seg_dist((x, z), *CAVE_TRACK) < 1.2:  # 洞口正前方
            continue
        if n_scr < 16 and 3.6 < abs(s_) < 8.5 and f < 9.0:
            plants.append((rng.choice(shrubs), x, z, isl.height(x, z), rng.uniform(0.8, 1.3) * K, rng.uniform(0, 6.3)))
            n_scr += 1
        for _k in range(2):
            fx2, fz2 = x + rng.uniform(-0.8, 0.8), z + rng.uniform(-0.8, 0.8)
            plants.append((rng.choice(tufts), fx2, fz2, isl.height(fx2, fz2), rng.uniform(0.9, 1.4) * K, rng.uniform(0, 6.3)))
    for s_, f in ((-6.5, 12.0), (7.0, 11.0), (-9.5, 8.0), (9.5, 7.5), (-8.5, 15.0), (9.0, 15.0)):  # 洞口兩側遠一點的樹（正前方留空）
        x, z = cave_world(s_ + rng.uniform(-0.5, 0.5), f + rng.uniform(-0.5, 0.5))
        if isl.nearest_road(x, z, 2)[0] < 2.5 or not inside(x, z) or cave_cliff(x, z) > 0.1 or isl.height(x, z) > CAVE_Y + 1.5:
            continue
        tpl = rng.choice(leafy_ + pines)
        sc = rng.uniform(1.0, 1.4) * K
        plants.append((tpl, x, z, isl.height(x, z), sc, rng.uniform(0, 6.3)))
        SCENERY["trees"].append([x, isl.height(x, z) + 1.6 * sc, z, 0.95 * sc])
    print("BACK nature trees", trees)


def clear_plants(plants, beds, flowers, rocks):
    """撒完再清：變大的向日葵田裡的、步道上的，還有長在岩壁上的（樹長進牆壁裡）。放在最後做，其他植物的位置都不會動"""
    kept = []
    for sp in plants:
        tpl, x, z, _, sc, _ = sp
        on_trail = trail_near(x, z)[0] < (0.15 if tpl in flowers else 0.25 * sc)
        if on_trail or tpl not in rocks and (in_sun_field(x, z, 0.8) or cliff_rock(x, z) > 0.3):
            if tpl in flowers:
                cell = (round(x / FLOWER_CELL), round(z / FLOWER_CELL))
                beds[cell] = max(beds.get(cell, 0) - FLOWERS_PER_CLUMP, 0)
            SCENERY["trees"] = [t for t in SCENERY["trees"] if math.hypot(t[0] - x, t[2] - z) > 0.01]
        else:
            kept.append(sp)
    print("CLEARED plants", len(plants) - len(kept))
    plants[:] = kept


def build_nature():
    """樹、灌木、花、海邊的石頭：用樣板撒很多分身（GPU instancing），存在 island.plants.glb。
    高度用 isl.height（地形網格用的那個，路兩邊削平過），不用 ground：坡道旁的路比原本的坡低，地被削下去，用 ground 會浮在半空"""
    def free(x, z, r):
        if cave_cliff(x, z) > 0.1 or _cave_pad_d(x, z) < 1.0 + r:  # 洞口的岩壁和洞口前的平地
            return False
        if seg_dist((x, z), (-36.0, -76.0), (SHELF[0], SHELF[1])) < 4.5 + r:  # 從背後的路看龍窩的視線
            return False
        if not isl.free(x, z, r, shore_gap=GRASS_FROM + 1.0) or min(foot_dist(x, z), seg_dist((x, z), *CAVE_TRACK)) < FOOT_W + 0.4 + r:
            return False
        if math.hypot(x - PLAZA[0], z - PLAZA[1]) < PLAZA_R + 1.5:
            return False
        if alpine(x, z) > 2.2 or mountain_slope(x, z) > 1.1 or math.hypot(x - SHELF[0], z - SHELF[1]) < SHELF_R + 4.0:  # 山腰以上和龍窩的岩台不種
            return False
        d, hw, _, _ = river_channel(x, z)
        if d < hw + RIVER_BANK + 1.2 + r or in_sun_field(x, z, 1.0 + r, SUN_FIELD_WAS):  # 河邊、向日葵田裡不種
            return False
        return all(math.hypot(x - sx, z - sz) > SLIME_ROOM + 0.6 + r for sx, sz in SLIME_PATH[::3])

    room_ = Spacing()
    plants = []
    if usn.available():
        # Quaternius 的樹（有貼圖的葉子）：一般的樹是普通的樹和白樺，松樹三種，原本粉紅的那種換成楓樹（紅色點綴）
        leafy_ = usn.templates(["NormalTree_1", "NormalTree_3", "NormalTree_5", "NormalTree_5",
                                "BirchTree_4", "BirchTree_5"], 3.0)
        blossom = usn.templates(["MapleTree_1", "MapleTree_4"], 2.8)
        pines = usn.templates(["PineTree_1", "PineTree_3", "PineTree_5"], 3.2)
    else:
        print("⚠ 沒有 Quaternius 的素材（tools/blender/assets/usn/），先用程式捏的樹")
        leafy_ = tree_templates(5, lambda: round_tree(0, 0, 0, 1.0, LEAF))
        blossom = tree_templates(3, lambda: round_tree(0, 0, 0, 1.0, BLOSSOM))
        pines = tree_templates(3, lambda: pine_tree(0, 0, 0, 1.0))
    trees = 0
    # 葉山的部屋上面的大片樹林（在橢圓裡密密地種，河、田、路、房子會自己讓開）
    fx, fz, frx, frz = FOREST
    forest_trees = 0
    for _ in range(30000):
        if forest_trees >= FOREST_TREES:
            break
        a, rr = random.uniform(0, 2 * math.pi), math.sqrt(random.random())
        x, z = fx + frx * rr * math.cos(a), fz + frz * rr * math.sin(a)
        if not free(x, z, 1.0) or not room_.ok(x, z, 0.6 * K):
            if DEBUG_FOREST:
                why = ("shore/road/blocked" if not isl.free(x, z, 1.4, shore_gap=GRASS_FROM + 1.0) else "foot" if foot_dist(x, z) < FOOT_W + 1.8
                       else "free-other" if not free(x, z, 1.4) else "spacing")
                REJECT[why] = REJECT.get(why, 0) + 1
            continue
        roll = random.random()
        tpl = random.choice(pines if roll < 0.2 else blossom if roll < 0.28 else leafy_)
        room_.add(x, z, 0.6 * K)
        sc = random.uniform(0.95, 1.55) * K  # 部屋上面的林子最大片、樹也最大
        yaw = random.uniform(0, 6.3)
        forest_trees += 1
        if over_road(tpl, x, z, isl.height(x, z), sc, yaw):
            continue
        plants.append((tpl, x, z, isl.height(x, z), sc, yaw))
        SCENERY["trees"].append([x, isl.height(x, z) + 1.6 * sc, z, 0.95 * sc])
    print("FOREST trees", forest_trees, REJECT)
    # ---- 一叢叢的林子：低頻雜訊決定哪裡是樹林（密）、哪裡是開闊的草地，林子裡樹距有大有小、林緣慢慢變稀；
    # 依海拔分帶（海邊沒有一般的樹，平地是闊葉樹，丘陵以上漸漸變成松林，樹線以上沒有）；同種的樹成群
    def grove_density(x, z):
        g = 0.5 + 0.5 * (0.8 * noise.noise(Vector((x * 0.028, z * 0.028, 4.0))) + 0.35 * noise.noise(Vector((x * 0.07, z * 0.07, 6.0))))
        return smoothstep((g - 0.48) / 0.22)

    def cluster(x, z, seed, freq, n):
        """同一小區的樹挑同一種：雜訊分成 n 段，每段一種（偶爾混進別種）"""
        v = 0.5 + 0.5 * noise.noise(Vector((x * freq, z * freq, seed)))
        k = min(n - 1, int(v * n))
        return k if random.random() < 0.8 else random.randrange(n)

    boxes = footprint_boxes()
    grove_trees = 0
    for _ in range(90000):
        if grove_trees >= 520:
            break
        x, z = random.uniform(-75, 75), random.uniform(-80, 60)
        dens = grove_density(x, z)
        m = mountain(x, z)
        dens = max(dens, 0.75 * smoothstep((m - 3.0) / 4.0) * (1.0 - smoothstep((m - 12.0) / 3.0)))  # 丘陵到高原是一整條松林帶
        if random.random() > 0.04 + 0.96 * dens:
            continue
        if not free(x, z, 1.4):
            continue
        gf = grass_from(x, z)
        if coast_dist(x, z) - gf < 6.0:  # 海邊（沙灘和草地交界往內 6 公尺）只有棕櫚、灌木和石頭，沒有一般的樹
            continue
        if m > 15.0:  # 樹線
            continue
        # 河口兩側、橋頭、廣場和建築前面空出來
        rd, rhw, _, _ = river_channel(x, z)
        k = river_near(x, z)[1]
        if k >= 0 and _RIVER_COAST[k] < 18.0 and rd < rhw + 11.0:
            continue
        road_d = isl.nearest_road(x, z, 2)[0]
        if rd < rhw + RIVER_BANK + 6.0 and road_d < 7.0:
            continue
        if math.hypot(x - PLAZA[0], z - PLAZA[1]) < PLAZA_R + 6.0:
            continue
        if any(abs(x - bx) < w / 2 + 4.5 and abs(z - bz) < dd / 2 + 4.5 for _, bx, bz, w, dd in boxes):
            continue
        # 路邊、河邊 1.5～6 公尺內樹少一點（錯落，不排成一列）
        edge = min(road_d, rd - rhw - RIVER_BANK)
        if random.random() > 0.3 + 0.7 * smoothstep((edge - 1.5) / 4.5):
            continue
        r_item = K * (0.6 + 0.8 * (1.0 - dens))  # 林子裡密、林緣稀：樹與樹的最小距離有大有小
        if not room_.ok(x, z, r_item):
            continue
        high = smoothstep((m - 4.0) / 6.0)  # 越往山上越多松樹
        grove_trees += 1
        roll = random.random()
        if roll < 0.06 + 0.85 * high:
            tpl = pines[cluster(x, z, 11.0, 0.05, len(pines))]
        elif 0.5 + 0.5 * noise.noise(Vector((x * 0.09, z * 0.09, 12.0))) > 0.62 and roll < 0.8:
            tpl = blossom[cluster(x, z, 14.0, 0.07, len(blossom))]
        else:
            tpl = leafy_[cluster(x, z, 13.0, 0.06, len(leafy_))]
        room_.add(x, z, r_item)
        sc = random.uniform(0.7, 1.4) * K * (1.0 + 0.12 * dens)
        yaw = random.uniform(0, 6.3)
        # 枝葉伸到路上的不種（位置照樣佔掉）
        if over_road(tpl, x, z, isl.height(x, z), sc, yaw):
            continue
        plants.append((tpl, x, z, isl.height(x, z), sc, yaw))
        SCENERY["trees"].append([x, isl.height(x, z) + 1.6 * sc, z, 0.95 * sc])  # 樹冠中心、半徑
    print("GROVE trees", grove_trees)
    if usn.available():
        shrubs = usn.templates(["Bush", "Bush_Flowers", "Bush_Small", "Bush_Large",
                                "Bush_Small_Flowers", "Bush_Large_Flowers"], 0.6)
    else:
        shrubs = [template(bush(0, 0, 0.15, 0.5, n=3, colors=["#5FA866", "#6DB46E", "#7CC07A"])) for _ in range(3)]
    for _ in range(600):
        x, z = random.uniform(-72, 72), random.uniform(-78, 56)
        if free(x, z, 0.6) and room_.ok(x, z, 0.8):
            room_.add(x, z, 0.8)
            plants.append((random.choice(shrubs), x, z, isl.height(x, z), random.uniform(0.8, 1.2) * K, random.uniform(0, 6.3)))
    if usn.available():
        build_palms(plants)
        tufts = build_grass(plants, free)
    beds = {}  # 花：每 FLOWER_CELL 一格算有幾朵
    if usn.available():  # 一叢一叢的花，一叢算 FLOWERS_PER_CLUMP 朵
        # Flower_1_Clump 一叢 620 個三角形，是其他花的四倍多，不用
        flowers = usn.templates(["Flower_2_Clump", "Flower_3_Clump", "Flower_4_Clump", "Flower_5_Clump"], 0.65)
        tries, per, size = 4500, FLOWERS_PER_CLUMP, (0.9, 1.4)
    else:
        flowers = flower_templates(["#F7A1B5", "#FFE27A", "#FFFFFF", "#C9A8FF"])
        tries, per, size = 9000, 1, (1.2, 1.6)
    for _ in range(tries):
        x, z = random.uniform(-72, 72), random.uniform(-78, 56)
        if free(x, z, 0.05):
            plants.append((random.choice(flowers), x, z, isl.height(x, z), random.uniform(*size), random.uniform(0, 6.3)))
            cell = (round(x / FLOWER_CELL), round(z / FLOWER_CELL))
            beds[cell] = beds.get(cell, 0) + per
    clear_walker_loop(plants, set(leafy_ + blossom + pines), shrubs)

    def museum_ok(tpl, x, z, sc, yaw):
        """不在路上、步道上、崖邊、山洞上面、小螃蟹的空地，不碰到房子和路燈"""
        r = 0.4 * sc
        if isl.nearest_road(x, z, 2)[0] < 1.3 + r or foot_dist(x, z) < FOOT_W + r or mountain(x, z) > 1.5:
            return False
        if in_walker_area(x, z, r):
            return False
        if any(math.hypot(x - q[0], z - q[2]) < 1.2 for q in lamp_positions):
            return False
        if any(abs(x - bx) < w / 2 + r and abs(z - bz) < d / 2 + r for _, bx, bz, w, d in footprint_boxes()):
            return False
        return not over_road(tpl, x, z, isl.height(x, z), sc, yaw)

    museum.surround(SPOTS["works"], plants, SCENERY["trees"], {"leafy": leafy_, "blossom": blossom, "pines": pines},
                    isl.height, museum_ok)
    rocks = rock_templates(["#B9B4AA", "#A39E95"])
    for k in range(110):
        a = random.uniform(0, 2 * math.pi)
        x, z = outline_point(a)
        ox, oz = x, z - ISLAND_CZ  # 從島中心往外
        L = math.hypot(ox, oz)
        r = random.uniform(-3.2, 1.6)
        x, z = x + ox / L * r, z + oz / L * r
        if abs(x - DOCK[0]) < 5 and z > 0 or math.hypot(x - BOAT[0], z - BOAT[1]) < 4:
            continue
        rd, rhw, _, _ = river_channel(x, z)
        if rd < rhw + RIVER_BANK + 1.0:  # 河口的水裡不放石頭
            continue
        plants.append((random.choice(rocks), x, z, isl.height(x, z), random.uniform(0.25, 0.6) * K, random.uniform(0, 6.3)))
    # ---- 有段差的地方放岩石：河岸（水邊一圈）和島上比較陡的坡（建築地基接回坡面的地方、山腳的陡坡、海邊的小崖）。
    # 用自己的亂數（上面那些植物的位置不會跟著洗牌）；一顆顆岩石一半埋進土裡，彼此隔開，不擋路、不壓房子
    rr = random.Random(20261228)
    step_room = Spacing()
    step_rocks = 0
    for ix in range(int(-80 / 1.5), int(80 / 1.5) + 1):
        for iz in range(int(-128 / 1.5), int(68 / 1.5) + 1):
            x, z = ix * 1.5 + rr.uniform(-0.5, 0.5), iz * 1.5 + rr.uniform(-0.5, 0.5)
            cs = coast_dist(x, z)
            if cs < 3.0 or step_rocks >= 420:
                continue
            y = _road_height(x, z)  # 用還沒鋪步道的地面判斷，亂數才不會錯開；步道上的石頭最後由 clear_plants 清掉
            if y < 0.7:
                continue
            rd, rhw, _, _ = river_channel(x, z)
            bank = rhw + 0.2 < rd < rhw + 1.7 and cs > 10.0 and rr.random() < 0.3
            gx_ = _road_height(x + 0.75, z) - _road_height(x - 0.75, z)
            gz_ = _road_height(x, z + 0.75) - _road_height(x, z - 0.75)
            steep = math.hypot(gx_, gz_) / 1.5
            step = 0.6 < steep < 9.0 and mountain_dist(x, z) < -0.1 and cave_cliff(x, z) < 0.05 and rr.random() < (0.12 + 0.2 * min(steep - 0.6, 1.0) + (0.35 if steep > 1.5 else 0.0))
            if not (bank or step):
                continue
            sc = rr.uniform(0.3, 0.7) * K * (1.15 if steep > 1.0 else 1.0)
            if free(x, z, 0.4 * sc) and step_room.ok(x, z, 1.8) and not near_ramp(x, z, 0.0):
                step_room.add(x, z, 1.8)
                plants.append((rr.choice(rocks), x, z, isl.height(x, z) - 0.18 * sc, sc, rr.uniform(0, 6.3)))
                step_rocks += 1
    print("STEP ROCKS", step_rocks)
    if usn.available():
        build_back_nature(plants, free, beds, leafy_, blossom, pines, shrubs, flowers, tufts, rocks)
    clear_plants(plants, beds, set(flowers), set(rocks))
    SCENERY["flowers"] = [[cx * FLOWER_CELL, isl.height(cx * FLOWER_CELL, cz * FLOWER_CELL), cz * FLOWER_CELL, n]
                          for (cx, cz), n in beds.items()]
    scatter(plants, "plant")
    print("NATURE", {"trees": trees, "plants": len(plants)})


# ---------------------------------------------------------------- 草地遮罩

GRASS_MASK = {"x0": -96.0, "z0": -128.0, "size": 192.0, "hmax": 16.0}  # 蓋住整座島（含山背面）；高度 0～hmax 公尺（建築的地基墊到快 10 公尺，以前上限 8，超過的地方草都被插在地底下，只剩光禿禿的深綠色）
GRASS_MASK_PX = 640  # 一格約 0.3 公尺


def cave_yard(x, z):
    """山洞口的石階到背後的路之間：跟旁邊一樣是草地"""
    s_, f = cave_local(x, z)
    return abs(s_) < 9.0 and f > (2.7 if abs(s_) < 3.2 else 1.6)


def grass_amount(x, z):
    """這裡長多少草（0～1）：沙灘、岩壁、路、步道、廣場、建築底下不長，邊緣慢慢變少"""
    y = isl.height(x, z)
    if y < 0.05:
        return 0.0
    m = mountain(x, z)
    if alpine(x, z) > 4.5 or (mountain_slope(x, z) > 1.2 and trail_near(x, z)[0] > 3.5) or (cave_cliff(x, z) > 0.3 and not cave_yard(x, z)) or cliff_rock(x, z) > 0.3:
        return 0.0
    d, hw, _, _ = river_channel(x, z)
    if d < hw + 0.8:  # 水道裡不長草
        return 0.0
    s, gf = coast_dist(x, z), grass_from(x, z)
    if y < LEVEL_GRASS - 0.3 and s < gf + 2:
        return 0.0
    # 外接圓整圈不長草，TURF_FEET 那三棟腳下就是一塊光禿禿的深綠色。
    # 那三棟只避開建築正下方（地基長寬的 56%、外加 0.4 公尺；外圍是前庭、台階和空地，草照長），邊緣慢慢收
    if any(math.hypot(x - bx, z - bz) < br for bx, bz, br in _BARE_DISCS):
        return 0.0
    under = min(math.hypot(max(abs(x - bx) - (w * 0.28 + 0.2), 0.0), max(abs(z - bz) - (dd * 0.28 + 0.2), 0.0))
                for _, bx, bz, w, dd in _FOOT_BOXES)
    if under <= 0.0:
        return 0.0
    a = smoothstep((s - gf) / 1.5) * (1 - smoothstep((alpine(x, z) - 2.0) / 2.5)) * smoothstep((d - hw - 0.8) / 1.0)
    a *= smoothstep((math.hypot(x - PLAZA[0], z - PLAZA[1]) - PLAZA_R - 0.3) / 0.8)
    a *= smoothstep(under / 0.8)  # 建築正下方往外 0.8 公尺慢慢長回來，不留一圈硬邊
    a *= smoothstep((sand_dist(x, z) - FOOT_W - 0.1) / 0.6) * smoothstep((trail_near(x, z)[0] - 0.05) / 0.5)
    a *= smoothstep((isl.nearest_road(x, z, 2)[0] - 0.15) / 0.6)
    return a


def build_grass_mask():
    """網站種「整片會隨風擺的草」用的遮罩圖 island.grass.png（俯視，第一列是 z0、往下 z 變大）：
    R 是這裡長多少草，G 是地面高度（0～hmax 公尺，網站拿來把草插在地上），
    B 是沙灘：0.5 剛好在沙草交界、往沙灘那邊變大，交界兩邊各約 1.5 公尺慢慢變到 0、1。
    地形頂點 0.6 公尺一個，頂點色畫的交界會跟著三角形變成鋸齒；網站改照 B 在每個像素畫交界（Breeze.ground）。回傳範圍，寫進 json"""
    import numpy as np
    from PIL import Image
    n, m = GRASS_MASK_PX, GRASS_MASK
    cell = m["size"] / n
    rgb = np.zeros((n, n, 3), dtype=np.uint8)
    sand = np.ones((n, n))
    for j in range(n):
        z = m["z0"] + (j + 0.5) * cell
        for i in range(n):
            x = m["x0"] + (i + 0.5) * cell
            if coast_dist(x, z) < 0:
                continue
            y = isl.height(x, z)
            tall = max(y, mesh_height(x, z)) if trail_near(x, z)[0] < 3.0 else y
            top = 8.0 if mountain_dist(x, z) > 0 and not cave_yard(x, z) else m["hmax"]  # 高山維持原樣：山上超過 8 公尺的地方不露出草皮
            g = round(255 * min(max(tall, 0.0), top) / m["hmax"])
            rgb[j, i, :2] = (round(255 * grass_amount(x, z)), g)
            sand[j, i] = is_sand(x, z, y)
    # 交界上的格子（跟旁邊不一樣的）再細分 4×4 取樣，算出沙佔幾成：交界才是真的曲線，不是一格格的方塊
    pad = np.pad(sand, 1, mode="edge")
    edge = np.zeros((n, n), dtype=bool)
    for dj in (0, 1, 2):
        for di in (0, 1, 2):
            edge |= pad[dj:dj + n, di:di + n] != sand
    for j, i in zip(*np.nonzero(edge)):
        hits = 0
        for sj in range(4):
            for si in range(4):
                x = m["x0"] + (i + (si + 0.5) / 4) * cell
                z = m["z0"] + (j + (sj + 0.5) / 4) * cell
                hits += coast_dist(x, z) < 0 or is_sand(x, z, isl.height(x, z))
        sand[j, i] = hits / 16
    # 模糊成漸層（方框模糊做三次，接近高斯），0.5 那條線還在交界上；網站靠漸層知道「離沙灘多近」
    r = 3
    for _ in range(3):
        for axis in (0, 1):
            pad = np.pad(sand, [(r, r) if a == axis else (0, 0) for a in (0, 1)], mode="edge")
            acc = np.cumsum(np.insert(pad, 0, 0, axis=axis), axis=axis)
            hi = np.take(acc, range(2 * r + 1, 2 * r + 1 + n), axis=axis)
            lo = np.take(acc, range(0, n), axis=axis)
            sand = (hi - lo) / (2 * r + 1)
    rgb[:, :, 2] = np.round(255 * sand)
    Image.fromarray(rgb, "RGB").save(OUT_DIR / "island.grass.png", optimize=True)
    return m


build_nature()
for bid, (x, z, y) in anchors.items():
    empty(f"anchor_{bid}", x, z, y)

export("island", OUT_DIR)
grass_mask = build_grass_mask()
wx, wz, wr = WALKER_PATH
walker_path = {"at": [round(v, 2) for v in (wx, isl.height(wx, wz), wz)], "r": wr,
               "park": [round(v, 2) for v in WALKER_PARK], "post": [round(v, 2) for v in WALKER_POST]}


def trails_json():
    """下車以後走的步道：中心線（實際地面的高度，大約每公尺一點）和半寬"""
    def surface(line, x, y, z):  # 廣場走道踩在石板上，其他踩在地上
        return y + PLAZA_WALK_LIFT if line is TRAILS[-1][0] else isl.height(x, z)
    return [{"half": half, "pts": [[round(v, 2) for v in (x, surface(line, x, y, z), z)] for x, y, z in line[::2] + line[-1:]]}
            for line, half in TRAILS]


isl.write_json("home", OUTLINE, BOAT, lamp_positions, scale=K,
               scenery=SCENERY,
               scarecrow=(scarecrow_at[0], scarecrow_at[2], scarecrow_at[1]), grass=grass_mask,
               walker=walker_path, fish=fish_path(), mouth=river_mouth(), trails=trails_json(), mimic=(cave_world(0.0, CAVE_SPOT[2] - CAVE_F_E)[0], CAVE_Y + CAVE_SPOT[1], cave_world(0.0, CAVE_SPOT[2] - CAVE_F_E)[1], *CAVE_FACING),
               cave={"at": [round(CAVE_E[0], 2), CAVE_Y, round(CAVE_E[1], 2)], "facing": [round(CAVE_FACING[0], 3), round(CAVE_FACING[1], 3)],
                     "width": CAVE_MODEL_W, "height": CAVE_MODEL_H, "depth": CAVE_MODEL_D,
                     "inside": [round(v, 2) for v in (*cave_world(0.0, -6.0)[:1], CAVE_Y + 0.2, cave_world(0.0, -6.0)[1])]})

r2 = lambda v: round(v, 2)
SIMPLE = 6  # 小地圖畫的路：每 6 點取一點就夠了
data = {
    "outline": [[r2(x), r2(z)] for x, z in OUTLINE],
    "mountain": [[r2(MTN_C[0] + MTN_R[0] * math.cos(a)), r2(MTN_C[1] + MTN_R[1] * math.sin(a))]
                 for a in (2 * math.pi * k / 72 for k in range(72))],
    "river": [[r2(x), r2(z)] for x, z in RIVER_PTS[::2]],
    "paths": [[[r2(x), r2(z)] for x, _, z in pts[::SIMPLE] + pts[-1:]] for pts in isl.road.values()],
    "plaza": {"x": PLAZA[0], "z": r2(PLAZA[1]), "r": PLAZA_R},
    "buildings": {k: {"x": r2(x), "z": r2(z), "y": r2(ground(x, z)), "r": RING[k]} for k, (x, z) in SPOTS.items()}
    | {"boat": {"x": r2(BOAT[0]), "z": r2(BOAT[1]), "y": 0.3, "r": RING["boat"]}},  # 船浮在海上，圈圈畫在水面
    "anchors": {k: [r2(x), r2(y), r2(z)] for k, (x, z, y) in anchors.items()},
    "lamps": lamp_positions,
    "dock": [DOCK[0], DOCK[2]],
    "slimeWalk": [[r2(x), r2(z), r2(isl.height(x, z))] for x, z in SLIME_PATH],
    "scarecrow": [r2(scarecrow_at[0]), r2(scarecrow_at[2]), r2(scarecrow_at[1])],
    "neonLight": [r2(neon_light[0]), r2(neon_light[1]), r2(neon_light[2])],
    "scale": K,
    "grass": grass_mask,
    "walker": walker_path,
    "cave": {"at": [round(CAVE_E[0], 2), CAVE_Y, round(CAVE_E[1], 2)], "facing": [round(v, 3) for v in CAVE_FACING]},
    "fish": fish_path(),
    "mouth": river_mouth(),
}
(OUT_DIR / "island.json").write_text(json.dumps(data, ensure_ascii=False))
print("ISLAND BUILT")
