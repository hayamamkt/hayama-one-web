"""離島的草木和店面空地：跟本島同一套樹（usn_seeds.py）、同一種草皮（遮罩圖），三座島共用。

- Greenery      種樹、灌木、花、棕櫚；枝葉不伸到路上，離路遠的樹自動換省面版
- shop_spot     摳摳分店的位置：下碼頭的左手邊，跟本島的小舖同一個方向
- grass_mask    草皮的遮罩圖 <島>.grass.png（格式同 build_island.py 的 build_grass_mask）
"""
import math, random

import numpy as np

import usn_seeds
from ride_kit import GRASS_FROM, OUT_DIR, Spacing, scatter

FAR = 24.0          # 離路這麼遠以外的樹用省面版
HEAR = 14.0         # 離路這麼近的樹寫進 json（網站算樹葉聲用）
TREE_H = {"leafy": 3.4, "birch": 3.7, "blossom": 3.1, "pine": 4.1, "palm": 3.7}
SHRUB_H, FLOWER_H = 0.75, 0.5


class Greenery:
    """一座島的植物：先一棵棵種，最後 done() 一次匯出。sakura 是把紅葉換成櫻花"""

    def __init__(self, isl, wet=lambda x, z: False, sakura=False):
        self.isl, self.wet, self.room = isl, wet, Spacing()
        self.plants, self.trees = [], []
        seeds = usn_seeds.load()
        if sakura:
            usn_seeds.to_sakura(seeds["blossom"])
        self._seeds = [o for kind in seeds.values() for parts in kind for o in parts]
        light = sorted(seeds["leafy"], key=lambda parts: sum(len(p.data.polygons) for p in parts))
        seeds["leafy"] = light[:2]  # 最密的那種一棵五千個三角形，離島種得多，不用
        self.full = {k: usn_seeds.templates(seeds[k], h) for k, h in TREE_H.items()}
        self.lite = {k: usn_seeds.templates(seeds[k], h, lite=True) for k, h in TREE_H.items()}
        self.shrubs = usn_seeds.templates(seeds["shrub"], SHRUB_H)
        self.flowers = usn_seeds.templates(seeds["flower"], FLOWER_H)
        self.crown = {t: max(math.hypot(v.co.x, v.co.y) for v in t.data.vertices)
                      for ts in self.full.values() for t in ts}
        for o in self._seeds:
            o.hide_set(True)

    def tree(self, kind, x, z, s=1.0, gap=1.2, shore_gap=3.0, pick=None):
        """種一棵樹；太擠、在水裡、枝葉會伸到路上就不種。回傳種了沒"""
        isl = self.isl
        k = random.randrange(len(self.full[kind])) if pick is None else pick % len(self.full[kind])
        tpl = self.full[kind][k]
        if not isl.free(x, z, 0.9, self.wet, shore_gap) or not self.room.ok(x, z, gap):
            return False
        road = isl.nearest_road(x, z, 8)[0]
        if self.crown[tpl] * s > road + 0.3:
            return False
        y = isl.height(x, z)
        self.room.add(x, z, gap)
        self.plants.append((tpl if road < FAR else self.lite[kind][k], x, z, y, s, random.uniform(0, 2 * math.pi)))
        if road < HEAR:
            self.trees.append([x, y + 0.65 * TREE_H[kind] * s, z, self.crown[tpl] * s])
        return True

    def shrub(self, x, z, s=1.0):
        if self.isl.free(x, z, 0.9 * s, self.wet) and self.room.ok(x, z, 0.7):
            self.room.add(x, z, 0.7)
            self.put(random.choice(self.shrubs), x, z, s)

    def flower(self, x, z, s=1.0):
        if self.isl.free(x, z, 0.3, self.wet):
            self.put(random.choice(self.flowers), x, z, s)

    def put(self, tpl, x, z, s, yaw=None, sink=0.0):
        """別的東西（石頭、羊、向日葵）"""
        self.plants.append((tpl, x, z, self.isl.height(x, z) - sink, s, random.uniform(0, 6.3) if yaw is None else yaw))

    def meadow(self, shrubs, flowers, skip=lambda x, z: False):
        """路邊的灌木和花：只種在騎車看得到的地方，花一叢一叢地聚在一起"""
        spots = [(x, z) for pts in self.isl.road.values() for x, _, z in pts]
        for n, plant, reach in ((shrubs, self.shrub, 18.0), (flowers, None, 13.0)):
            done = 0
            while done < n:
                bx, bz = random.choice(spots)
                a, r = random.uniform(0, 6.3), random.uniform(1.5, reach)
                x, z = bx + r * math.cos(a), bz + r * math.sin(a)
                done += 1
                if skip(x, z):
                    continue
                if plant:
                    plant(x, z, random.uniform(0.8, 1.5))
                    continue
                for _ in range(random.randint(2, 5)):
                    fx, fz = x + random.gauss(0, 1.0), z + random.gauss(0, 1.0)
                    if not skip(fx, fz):
                        self.flower(fx, fz, random.uniform(0.8, 1.3))

    def palms(self, coast_r, dock, n, inside=lambda a: True):
        """沙灘邊的棕櫚：兩三棵一叢"""
        for _ in range(n):
            a = random.uniform(0, 2 * math.pi)
            if not inside(a):
                continue
            r = coast_r(a) - random.uniform(1.6, 4.0)
            for _ in range(random.randint(1, 3)):
                x, z = r * math.cos(a) + random.uniform(-2.5, 2.5), r * math.sin(a) + random.uniform(-1.5, 1.5)
                if abs(x - dock[0]) > 7 or z < 0:
                    self.tree("palm", x, z, random.uniform(0.85, 1.35), gap=0.9, shore_gap=1.3)

    def done(self):
        import bpy
        used = {p[0] for p in self.plants}
        spare = [t for group in (*self.full.values(), *self.lite.values(), self.shrubs, self.flowers) for t in group
                 if t not in used]
        scatter(self.plants, "plant")  # 用到的樣板它會收掉
        for o in spare + self._seeds:
            bpy.data.objects.remove(o)
        print("GREEN", len(self.plants), "trees near road", len(self.trees))


def shop_spot(isl):
    """分店的位置 {at: [x, y, z], facing}：碼頭末端往島上 11 公尺、路的左邊，跟本島一樣。
    附近不種樹、不蓋房子，地面整平（屋子四個角才不會一邊懸空）"""
    z = isl.dock_to - 1.0 - 11.1
    rx, ry = min((abs(pz - z), px, py) for px, py, pz in isl.road["pier"])[1:]
    x = rx - 3.6
    isl.pads.append((x, z, 2.6, ry - 0.06))
    isl.blocked += [(x, z, 3.2), (x + 0.8, z + 3.2, 2.2)]  # 店面和櫃檯前面（站在那裡看的鏡頭）
    return {"at": [round(x, 2), round(isl.height(x, z), 2), round(z, 2)], "facing": 0.5}


def grass_mask(isl, name, bare, wet=lambda x, z: False, sandy=lambda x, z: True, top=14.0, band=17.0, px=1024):
    """路兩邊 band 公尺內鋪草皮（整座島都鋪，手機跑不動；更遠的地面由網站換成草皮遠看的顏色）。
    R 長多少草、G 地面高度（0～hmax）、B 沙灘（0.5 是沙草交界）。
    高度照 build_terrain 的網格算，草才會貼著看得到的地面。bare 是不長草的圓 (x, z, 半徑)；
    top 以上的山坡不鋪。回傳寫進 json 的範圍"""
    from PIL import Image
    hx, hz, step, hs = isl.terrain_heights
    hs = np.array(hs)
    half = max(hx, hz)
    size, hmax = 2.0 * half, 16.0
    cell = size / px
    at = -half + (np.arange(px) + 0.5) * cell
    X, Z = np.meshgrid(at, at)
    # 地形網格的高度：格子裡是兩片三角形，取高的那種切法
    U, V = (X + hx) / step, (Z + hz) / step
    I, J = np.clip(np.floor(U).astype(int), 0, hs.shape[1] - 2), np.clip(np.floor(V).astype(int), 0, hs.shape[0] - 2)
    a, b = np.clip(U - I, 0, 1), np.clip(V - J, 0, 1)
    h00, h10, h01, h11 = hs[J, I], hs[J, I + 1], hs[J + 1, I], hs[J + 1, I + 1]
    one = np.where(a > b, h00 + a * (h10 - h00) + b * (h11 - h10), h00 + b * (h01 - h00) + a * (h11 - h01))
    two = np.where(a + b < 1, h00 + a * (h10 - h00) + b * (h01 - h00), h11 + (1 - a) * (h01 - h11) + (1 - b) * (h10 - h11))
    H = np.maximum(one, two)
    # 離路多遠（扣掉半個路寬）：每個路點只更新它附近那一塊
    D = np.full((px, px), 1e3)
    reach = int((band + 3) / cell) + 1
    for eid, pts in isl.road.items():
        w = 1.3 if isl.kind[eid] == "road" else 1.0
        for x, _, z in pts:
            i, j = int((x + half) / cell), int((z + half) / cell)
            s = np.s_[max(j - reach, 0):j + reach, max(i - reach, 0):i + reach]
            D[s] = np.minimum(D[s], np.hypot(X[s] - x, Z[s] - z) - w)
    soft = lambda v: (lambda c: c * c * (3 - 2 * c))(np.clip(v, 0, 1))
    S = np.array([[isl.coast_dist(x, z) for x in at] for z in at])
    beach = np.array([[1.0 if s < 12 and sandy(x, z) else 0.0 for x, s in zip(at, row)] for z, row in zip(at, S)])
    G = soft((D - 0.15) / 0.6) * soft((band - D) / 7.0)
    G *= soft((S - GRASS_FROM - 0.2) / 1.5) * soft((top - H) / 2.0) * (H > 0.6)
    # 斷崖、陡坡不長：草皮的網格約一公尺一格，會從崖邊垂下去
    gz, gx = np.gradient(H, cell)
    steep = np.hypot(gx, gz)
    for _ in range(5):
        steep = np.maximum.reduce([np.roll(steep, s, axis) for axis in (0, 1) for s in (-1, 0, 1)])
    G *= soft((1.3 - steep) / 0.5)
    for bx, bz, br in bare:
        G *= soft((np.hypot(X - bx, Z - bz) - br) / 0.8)
    for j, i in zip(*np.nonzero(G)):
        if wet(at[i], at[j]):
            G[j, i] = 0
    sand = np.clip(0.5 - (S - GRASS_FROM - 0.2) / 3.0, 0, 1) * beach
    rgb = np.stack([np.round(255 * G), np.round(255 * np.clip(H, 0, hmax) / hmax), np.round(255 * sand)], axis=-1)
    Image.fromarray(rgb.astype(np.uint8), "RGB").save(OUT_DIR / f"{name}.grass.png", optimize=True)
    return {"x0": round(-half, 2), "z0": round(-half, 2), "size": round(size, 2), "hmax": hmax, "tile": 60}
