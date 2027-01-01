"""
新衣服、褲裙、帽子、身上的小東西。
衣服多半拿原本那幾件改：換料子、拼接、加貼布、把袖子或褲管放寬；帽子和小東西用 shapes.py 的工具捏。
座標以頭骨關節為原點（跟頭髮一樣），但衣服用的是這個人真正的尺寸，帽子用小孩的尺寸（寫檔時再縮放）。
"""

import numpy as np

from shapes import CENTER, Shape, ball, bow, cap, curve, even, grid, lock, ring, step


def rgb(hex_color):
    """網頁顏色 → 模型用的線性顏色"""
    c = np.array([int(hex_color[i : i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


CREAM, YELLOW = rgb("f4efe4"), rgb("f0c04a")
ARMS = ("UpperArm", "LowerArm", "Hand")


def dyed(shape, color, zone="fixed"):
    """固定顏色的東西：明暗留著，乘上顏色"""
    shape.shade = shape.color * np.asarray(color)
    shape.zone = zone
    return shape


class Body:
    """一個人的衣櫃：借原本的衣服來改"""

    def __init__(self, rider):
        self.rider = rider
        self.head = rider.at["Head"]
        self.bones = rider.bones
        self.neck, self.hips = (rider.at[n][1] - self.head[1] for n in ("Neck", "Hips"))
        self.center = rider.at["Chest"][2] - self.head[2] + 0.005  # 身體的中軸在 z 的哪裡

    def y(self, t):
        """軀幹的高度：0 是脖子、1 是髖部"""
        return self.neck + (self.hips - self.neck) * t

    def borrow(self, name, zone="top", keep=None, inside=None):
        """原本那件衣服的一個材質。keep(三角形中心, 骨頭權重) 挑要留的三角形；inside(每一塊的範圍 min, max) 挑要留的零件"""
        points, faces, bone, weight, color = self.rider.mesh(name)[zone]
        table = np.zeros((len(points), len(self.bones)))
        np.add.at(table, (np.arange(len(points))[:, None], bone), weight)
        points = points - self.head
        if inside:
            piece = islands(points, faces)
            good = [k for k in np.unique(piece) if inside(points[piece == k].min(0), points[piece == k].max(0))]
            faces = faces[np.isin(piece[faces[:, 0]], good)]
        if keep:
            faces = faces[keep(points[faces].mean(1), lambda *names: self.weight(table, *names)[faces].mean(1))]
        used, faces = np.unique(faces, return_inverse=True)
        return Shape(points[used], faces.reshape(-1, 3), color[used], "fixed" if zone == "fixed" else zone, table[used])

    def zones(self, name):
        """一件衣服的每一種材質"""
        return [self.borrow(name, zone) for zone in self.rider.mesh(name)]

    def weight(self, table, *names):
        """這幾根骨頭（名稱開頭）加起來多重"""
        return table[:, [i for i, b in enumerate(self.bones) if b.startswith(names)]].sum(1)

    def sleeves(self, shape, at=0.5):
        """剪成（袖子，身體）：沿著肩線剪，先把權重抹平，線才不會歪七扭八"""
        _, same = np.unique(shape.points.round(5), axis=0, return_inverse=True)
        same = same.ravel()
        f = same[shape.faces]
        w = np.zeros(same.max() + 1)
        w[same] = self.weight(shape.weights, *ARMS)
        for _ in range(5):
            total, count = w.copy(), np.ones(len(w))
            for i in range(3):
                for j in (1, 2):
                    np.add.at(total, f[:, i], w[f[:, (i + j) % 3]])
                    np.add.at(count, f[:, i], 1)
            w = total / count
        return split(shape, w[same] - at)

    def follow(self, points, on, near=4):
        """跟著衣服上最近的幾個點一起動"""
        p = np.concatenate([s.points for s in on])
        w = np.concatenate([s.weights for s in on])
        d = np.linalg.norm(points[:, None] - p[None], axis=2)
        k = np.argsort(d, 1)[:, :near]
        close = 1 / (np.take_along_axis(d, k, 1) + 1e-3)
        table = (w[k] * close[..., None]).sum(1)
        return table / table.sum(1, keepdims=True)

    def front(self, xy, on, lift, back=False):
        """把平面上的點貼到衣服正面（或背面）：回傳立體的點"""
        side = -1 if back else 1
        z = np.full(len(xy), -np.inf)
        for s in on:
            arms = self.weight(s.weights, *ARMS)
            f = s.faces[arms[s.faces].mean(1) < 0.5]
            a, b, c = (s.points[f[:, i]] for i in range(3))
            area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
            ok = np.abs(area) > 1e-10
            a, b, c, area = a[ok], b[ok], c[ok], area[ok]
            for i, (x, y) in enumerate(xy):
                v = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / area
                w = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / area
                hit = (v >= -1e-4) & (w >= -1e-4) & (v + w <= 1.0001)
                if hit.any():
                    z[i] = max(z[i], (side * (a[:, 2] + v * (b[:, 2] - a[:, 2]) + w * (c[:, 2] - a[:, 2])))[hit].max())
        lost = ~np.isfinite(z)
        if lost.any():
            z[lost] = np.interp(xy[lost, 1], *_sorted(xy[~lost, 1], z[~lost])) if (~lost).any() else 0
        return np.column_stack([xy, side * (z + lift)])

    def patch(self, outline, on, color, lift=0.004, back=False, rings=4):
        """一塊貼布：外框（平面上的點，繞中心一圈）往中心補滿，貼在衣服上"""
        outline = np.asarray(outline, float)
        middle = outline.mean(0)
        k = np.linspace(1, 0, rings)[:, None, None]
        xy = (middle + (outline[None] - middle) * k).reshape(-1, 2)
        p = self.front(xy, on, lift, back)
        return Shape(p, grid(rings, len(outline), True), np.broadcast_to(color, (len(p), 3)), "fixed", self.follow(p, on))

    def strip(self, line, width, on, color, zone="fixed", lift=0.005, rows=14):
        """一條貼在正面的布條"""
        path = curve([(*q, 0) for q in line], rows)[:, :2]
        t = np.gradient(path, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        side = np.column_stack([-t[:, 1], t[:, 0]]) * width / 2
        xy = np.stack([path - side, path, path + side], 1).reshape(-1, 2)
        p = self.front(xy, on, lift)
        # 平滑一下，不要跟著底下的皺褶抖
        z = p[:, 2].reshape(rows, 3)
        z = np.maximum(z, z.max(1, keepdims=True) - 0.004)
        p[:, 2] = z.ravel()
        return Shape(p, grid(rows, 3, False), np.broadcast_to(color, (len(p), 3)), zone, self.follow(p, on))

    def band(self, low, high, on, color, zone="fixed", lift=0.008, cols=36, rows=5):
        """繞身體一圈的帶子（腰帶）：高度 low～high"""
        rng = np.random.default_rng(1)
        cloud = []
        for s in on:  # 在每個三角形上撒點，只看頂點會漏掉中間鼓起來的地方
            f = s.faces[self.weight(s.weights, *ARMS)[s.faces].max(1) < 0.3]
            k = rng.dirichlet((1, 1, 1), (len(f), 24))
            cloud.append((k[..., None] * s.points[f][:, None]).sum(2).reshape(-1, 3))
        p = np.concatenate(cloud)
        a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
        angle = np.arctan2(p[:, 0], p[:, 2] - self.center)
        far = np.hypot(p[:, 0], p[:, 2] - self.center)
        out = []
        for y in np.linspace(low, high, rows):
            near = np.abs(p[:, 1] - y) < 0.02
            r = [far[near & (np.abs((angle - k + np.pi) % (2 * np.pi) - np.pi) < 0.12)].max(initial=0.1) for k in a]
            r = (np.roll(r, 1) + 2 * np.array(r) + np.roll(r, -1)) / 4
            out.append(r)
        r = np.max(out, 0) + lift
        ys = np.array([low, low + 0.004, (low + high) / 2, high - 0.004, high])
        rr = np.stack([r - 0.012, r, r + 0.002, r, r - 0.012])
        q = np.stack([rr * np.sin(a), np.broadcast_to(ys[:, None], rr.shape), rr * np.cos(a) + self.center], -1).reshape(-1, 3)
        return Shape(q, grid(5, cols, True)[:, ::-1], np.broadcast_to(color, (len(q), 3)), zone, self.follow(q, on, 6))


def split(shape, value):
    """照每個頂點的數字，沿著 0 那條線把網格剪成兩塊：（大於 0 的，小於 0 的），邊緣才會平順"""
    table = np.column_stack([shape.points, shape.color, shape.weights])
    halves = []
    for sign in (1, -1):
        v = value * sign
        rows, faces, cut = list(table), [], {}

        def cross(i, j):
            key = (min(i, j), max(i, j))
            if key not in cut:
                k = v[key[0]] / (v[key[0]] - v[key[1]])
                cut[key] = len(rows)
                rows.append(table[key[0]] * (1 - k) + table[key[1]] * k)
            return cut[key]

        for f in shape.faces:
            ring_ = []
            for i, j in zip(f, np.roll(f, -1)):
                if v[i] > 0:
                    ring_.append(i)
                if (v[i] > 0) != (v[j] > 0):
                    ring_.append(cross(i, j))
            faces += [(ring_[0], ring_[k], ring_[k + 1]) for k in range(1, len(ring_) - 1)]
        rows = np.array(rows)
        used, faces = np.unique(np.array(faces, int).reshape(-1, 3), return_inverse=True)
        t = rows[used]
        halves.append(Shape(t[:, :3], faces.reshape(-1, 3), t[:, 3:6], shape.zone, t[:, 6:]))
    return halves


def outermost(origin, ways, on):
    """從 origin 往每個方向看出去，最外面那層布有多遠（沒碰到就用最近的方向補）"""
    corners = np.concatenate([s.points[s.faces] for s in on]) - origin
    a, u, v = corners[:, 0], corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]
    out = np.zeros(len(ways))
    for i, d in enumerate(ways):
        h = np.cross(d, v)
        det = (u * h).sum(1)
        ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
        p = -(a * h).sum(1) * inv
        q = np.cross(-a, u)
        r = q @ d * inv
        hit = ok & (p >= 0) & (r >= 0) & (p + r <= 1)
        out[i] = np.where(hit, (v * q).sum(1) * inv, 0).max()
    seen = out > 0
    if not seen.all():
        out[~seen] = out[seen][np.argmax(ways[~seen] @ ways[seen].T, 1)]
    return out


def _sorted(x, y):
    k = np.argsort(x)
    return x[k], y[k]


def islands(points, faces):
    """每個頂點屬於哪一塊（連在一起的算一塊）"""
    _, same = np.unique(points.round(5), axis=0, return_inverse=True)
    label = np.arange(same.max() + 1)
    f = same.ravel()[faces]
    while True:
        low = label[f].min(1)
        new = label.copy()
        for i in range(3):
            np.minimum.at(new, f[:, i], low)
        if (new == label).all():
            return label[same.ravel()]
        label = new


def oval(at, size, count=20, flat=None):
    """橢圓的外框；flat：低於這個高度的切平"""
    a = np.linspace(0, 2 * np.pi, count, endpoint=False)
    p = np.column_stack([at[0] + size[0] * np.sin(a), at[1] + size[1] * np.cos(a)])
    if flat is not None:
        p[:, 1] = np.maximum(p[:, 1], flat)
    return p


def star(at, size, points=5):
    a = np.arange(points * 2) * np.pi / points
    r = np.where(np.arange(points * 2) % 2, 0.45, 1) * size
    return np.column_stack([at[0] + r * np.sin(a), at[1] + r * np.cos(a)])


# ── 上衣 ─────────────────────────────────────────────
def tee(b):
    """素面短袖：海軍條紋那件，拿掉條紋，留領口"""
    neck = b.y(0.12)
    return [b.borrow("Top_Summer"), b.borrow("Top_Summer", "fixed", inside=lambda lo, hi: lo[1] > neck)]


def puliuTee(b):
    """噗溜 T 恤：胸口一隻噗溜"""
    shirt = tee(b)
    on, y = shirt[:1], b.y(0.52)
    k = 0.92
    def patch(at, size, color, lift, flat=None, n=20):
        return b.patch(oval((at[0] * k, y + at[1] * k), (size[0] * k, size[1] * k), n, None if flat is None else y + flat * k), on, color, lift, rings=3 if size[0] < 0.02 else 5)
    ink = rgb("2b3a55")
    return [
        *shirt,
        patch((0, 0), (0.082, 0.082), rgb("5fa9c9"), 0.004, -0.046, 28),
        patch((0, 0.001), (0.075, 0.075), rgb("bfe6f0"), 0.0055, -0.040, 28),
        patch((0, -0.010), (0.056, 0.034), rgb("8ccbe2"), 0.007),
        *(patch((s * 0.022, 0.0), (0.0062, 0.0095), ink, 0.0085, None, 10) for s in (1, -1)),
        *(patch((s * 0.043, -0.014), (0.0095, 0.006), rgb("f2a3b3"), 0.0085, None, 10) for s in (1, -1)),
        *(patch((s * 0.0055, -0.014), (0.0062, 0.0034), ink, 0.0085, None, 10) for s in (1, -1)),
        patch((-0.034, 0.045), (0.009, 0.006), rgb("ffffff"), 0.0075, None, 10),
    ]


def varsity(b):
    """棒球外套：袖子是奶油色，胸口一顆星星"""
    sleeves, body = b.sleeves(b.borrow("Top_Jacket"))
    sleeves = dyed(sleeves, CREAM)
    shirt = b.borrow("Top_Jacket", "fixed", keep=lambda c, w: w(*ARMS) < 0.5)
    hem = b.band(b.y(0.87), b.y(0.965), [body], [0.62] * 3, "top", 0.004)
    lines = [b.band(b.y(t), b.y(t + 0.014), [body], CREAM, lift=0.008) for t in (0.895, 0.93)]
    badge = b.patch(star((0.072, b.y(0.34)), 0.027), [body], YELLOW, 0.005, rings=3)
    return [body, sleeves, shirt, hem, *lines, badge]


def knitVest(b):
    """針織背心：白襯衫外面套一件，V 領和下襬一圈白線"""
    shirt = dyed(b.borrow("Top_Shirt", inside=lambda lo, hi: hi[1] - lo[1] < 0.3 or max(hi[0], -lo[0]) > 0.17), CREAM)
    vest = b.sleeves(b.borrow("Top_Cardigan", inside=lambda lo, hi: hi[1] - lo[1] > 0.3), 0.42)[1]
    inner = b.borrow("Top_Cardigan", "fixed", inside=lambda lo, hi: hi[1] - lo[1] > 0.2)
    low = b.y(0.62)
    seam = b.strip([(0, low + 0.02), (0, b.y(0.8)), (0, b.y(0.95))], 0.035, [vest], [0.95] * 3, "top", 0.002)
    line = b.band(b.y(0.885), b.y(0.905), [vest], CREAM, lift=0.004)
    return [shirt, vest, inner, seam, line]


def raincoat(b):
    """雨衣：連帽上身接大衣的下襬，前面一排扣子"""
    waist = b.y(0.86)
    hood = b.borrow("Top_Hood", inside=lambda lo, hi: hi[1] - lo[1] > 0.12 or lo[2] < 0)
    skirt = b.borrow("Top_Coat", keep=lambda c, w: (c[:, 1] < waist) & (w(*ARMS) < 0.2))
    flap = b.strip([(0, b.y(0.2)), (0, b.y(0.5)), (0, b.y(0.96))], 0.05, [hood], [0.86] * 3, "top", 0.004)
    buttons = [b.patch(oval((0, b.y(t)), (0.009, 0.009), 10), [hood, flap], rgb("7a5a3a"), 0.004, rings=2) for t in (0.28, 0.46, 0.64, 0.82)]
    belt = b.band(b.y(0.79), b.y(0.90), [hood, skirt], [0.84] * 3, "top", 0.004)
    return [hood, skirt, flap, belt, *buttons]


def dino(b):
    """恐龍裝：奶油色肚皮、背上一排刺、一條尾巴"""
    suit = b.borrow("Top_Hood", inside=lambda lo, hi: hi[1] - lo[1] > 0.12)
    belly = b.patch(oval((0, b.y(0.57)), (0.082, abs(b.y(0.92) - b.y(0.57))), 26), [suit], CREAM, 0.005, rings=7)
    lines = [b.strip([(-w, b.y(t)), (0, b.y(t) - 0.006), (w, b.y(t))], 0.006, [suit], CREAM * 0.78, lift=0.0075, rows=8) for t, w in ((0.45, 0.066), (0.6, 0.078), (0.75, 0.072))]
    hips = lambda p: {"Hips": np.ones(len(p))}
    y = b.y(0.93)
    tail_path = [(0, y, -0.02), (0, y - 0.02, -0.14), (0, y - 0.015, -0.26), (0, y + 0.05, -0.37), (0, y + 0.13, -0.42)]
    tail = lock(tail_path, [0.10, 0.082, 0.056, 0.032, 0.006], [0.085, 0.075, 0.054, 0.032, 0.006], (0, 1, 0), 18, 12, "top", 0.92, hips)
    spikes = []
    def spike(at, out, size, weights):
        at, out = np.asarray(at, float), np.asarray(out, float) / np.linalg.norm(out)
        spikes.append(dyed(lock([at - out * 0.012, at + out * size * 0.5, at + out * size], [size * 0.55, size * 0.36, 0.002], [size * 0.26, size * 0.18, 0.002], (1, 0, 0), 5, 8, "fixed", 1.0), YELLOW))
        s = spikes[-1]
        s.weights = weights if weights is not None else hips(s.points)
    spot = b.front(np.array([(0, b.y(t)) for t in (0.3, 0.47, 0.64, 0.81)]), [suit], 0, back=True)
    for q in spot:
        w = b.follow(q[None], [suit])
        spike(q, (0, 0.25, -1), 0.052, None)
        spikes[-1].weights = np.repeat(w, len(spikes[-1].points), 0)
    path = curve(tail_path, 40)
    for i in (15, 21, 27, 33):
        r = np.interp(i / 39, [0, 0.25, 0.5, 0.75, 1], [0.085, 0.075, 0.054, 0.032, 0.006])
        spike(path[i] + [0, r * 0.75, -r * 0.45], (0, 1, -0.45), 0.044 - 0.0007 * i, None)
    for s in (tail, *spikes):
        s.morphs["under_cape"] = [0, b.y(0.8), b.center] - s.points  # 縮進身體裡
    return [suit, belly, *lines, tail, *spikes]


def skirt(b, name, narrow=1.0, zone="top"):
    """裙子的部分（腰以下），narrow：收窄幾成"""
    waist = b.y(0.84)
    s = b.borrow(name, zone, keep=lambda c, w: w(*ARMS) < 0.2, inside=lambda lo, hi: hi[1] - lo[1] > 0.1)
    s = split(s, waist - s.points[:, 1])[0]
    s.points = (s.points - [0, 0, b.center]) * [narrow, 1, narrow] + [0, 0, b.center]
    return s


def yukata(b):
    """浴衣：左襟在上，袖子放寬，腰帶在背後打結"""
    top = b.borrow("Top_Cardigan", inside=lambda lo, hi: hi[1] - lo[1] > 0.12)
    inner = dyed(b.borrow("Top_Cardigan", "fixed", inside=lambda lo, hi: hi[1] - lo[1] > 0.2), [0.8] * 3)
    # 袖子：手肘以下往外放寬
    for side in ("L", "R"):
        elbow, hand = (b.rider.at[f"{n}.{side}"] - b.head for n in ("LowerArm", "Hand"))
        upper = b.rider.at[f"UpperArm.{side}"] - b.head
        axis = (hand - upper) / np.linalg.norm(hand - upper)
        t = (top.points - upper) @ axis / np.linalg.norm(hand - upper)
        arm = b.weight(top.weights, *(f"{n}.{side}" for n in ARMS))
        on = upper + np.outer((top.points - upper) @ axis, axis)
        wide = 1 + 1.25 * step(0.3, 1.0, t) * arm
        top.points = on + (top.points - on) * wide[:, None]
    lower = skirt(b, "Top_Frock", 0.92)
    on = [top, inner]
    neck, belt = b.y(0.08), b.y(0.62)
    right = b.strip([(-0.040, neck), (-0.026, b.y(0.28)), (0.014, b.y(0.48))], 0.026, on, CREAM, lift=0.005)
    left = b.strip([(0.040, neck), (0.024, b.y(0.28)), (-0.046, belt)], 0.028, on, CREAM, lift=0.009)
    obi = b.band(b.y(0.62), b.y(0.86), [top], rgb("c9544a"), lift=0.008)
    cord = b.band(b.y(0.72), b.y(0.76), [top, obi], YELLOW, lift=0.004)
    back = b.front(np.array([(0.0, b.y(0.72))]), [top], 0.03, back=True)[0]
    w = b.follow(back[None], [top])
    knot = [dyed(s, rgb("c9544a")) for s in bow(back, 0.095, "fixed", (0, 0.1, -1))]
    for s in knot:
        s.weights = np.repeat(w, len(s.points), 0)
    edge = b.strip([(-0.045, b.y(0.88)), (-0.055, b.y(1.1)), (-0.06, lower.points[:, 1].min() + 0.012)], 0.008, [lower], [0.72] * 3, "top", 0.003)
    return [top, inner, lower, right, left, obi, cord, edge, *knot]


def petticoat(b, wide, hem, seam):
    """蓬裙：上半是布、seam 以下是白紗（同一片剪開，騎車時裡外才不會互相穿出來）。wide、hem：腰和下襬放寬幾倍"""
    s = skirt(b, "Bottom_Tier", 1.0, "bottom")
    low = s.points[:, 1].min()
    t = step(b.y(0.95), low, s.points[:, 1])
    s.points = s.points - np.outer(t, [0, 0.025, 0])
    a = np.arctan2(s.points[:, 0], s.points[:, 2] - b.center)
    r = wide + (hem - wide) * t + 0.03 * np.sin(a * 13) * t
    s.points[:, [0, 2]] = (s.points[:, [0, 2]] - [0, b.center]) * r[:, None] + [0, b.center]
    cloth, lace = split(s, s.points[:, 1] - seam)
    return cloth, dyed(lace, CREAM * 1.04)


def party(b):
    """蓬蓬裙洋裝：泡泡袖、三層裙，腰後面一個大蝴蝶結"""
    top = b.borrow("Top_Frock", keep=lambda c, w: c[:, 1] > b.y(0.8))
    collar = b.borrow("Top_Frock", "fixed", inside=lambda lo, hi: lo[1] > b.y(0.25) and hi[0] - lo[0] > 0.03)
    flat = top.points
    for side in ("L", "R"):
        a, e = (b.rider.at[f"{n}.{side}"] - b.head for n in ("UpperArm", "LowerArm"))
        axis = (e - a) / np.linalg.norm(e - a)
        t = (top.points - a) @ axis / np.linalg.norm(e - a)
        on = a + np.outer((top.points - a) @ axis, axis)
        k = 0.75 * np.sin(np.pi * np.clip((t + 0.1) / 0.75, 0, 1)) * b.weight(top.weights, f"UpperArm.{side}")
        top.points = on + (top.points - on) * (1 + k)[:, None]
    top.morphs["under_cape"] = flat - top.points
    layers, lace = petticoat(b, 1.12, 1.17, b.y(1.24))
    layers.zone = "top"
    sash = b.band(b.y(0.74), b.y(0.86), [top, layers], CREAM, lift=0.006)
    back = b.front(np.array([(0.0, b.y(0.78))]), [top], 0.03, back=True)[0]
    w = b.follow(back[None], [top])
    knot = [dyed(s, CREAM) for s in bow(back, 0.115, "fixed", (0, 0.1, -1))]
    for s in knot:
        s.weights = np.repeat(w, len(s.points), 0)
    return [top, collar, layers, lace, sash, *knot]


TOPS = {
    "Top_Puliu": puliuTee,
    "Top_Varsity": varsity,
    "Top_Vest": knitVest,
    "Top_Rain": raincoat,
    "Top_Dino": dino,
    "Top_Yukata": yukata,
    "Top_Party": party,
}


# ── 褲子、裙子 ───────────────────────────────────────
def widen(b, shape, amount):
    """褲管以腿為軸往外放寬：amount(從髖到腳踝 0～1) 回傳多加幾成"""
    for side in ("L", "R"):
        hip, foot = (b.rider.at[f"{n}.{side}"] - b.head for n in ("UpperLeg", "Foot"))
        axis = (foot - hip) / np.linalg.norm(foot - hip)
        t = (shape.points - hip) @ axis / np.linalg.norm(foot - hip)
        on = hip + np.outer((shape.points - hip) @ axis, axis)
        k = amount(t) * b.weight(shape.weights, f"UpperLeg.{side}", f"LowerLeg.{side}", f"Foot.{side}")
        shape.points = on + (shape.points - on) * (1 + k)[:, None]
    return shape


def flare(b):
    """喇叭褲：膝蓋以下張開"""
    return [widen(b, b.borrow("Bottom_Slacks", "bottom"), lambda t: 0.5 * step(0.5, 1.0, t))]


def balloon(b):
    """燈籠褲：中間鼓、褲腳束起來"""
    pants = widen(b, b.borrow("Bottom_Jogger", "bottom"), lambda t: 0.62 * np.sin(np.pi * np.clip((t - 0.08) / 0.84, 0, 1)) ** 0.8)
    return [pants]


def ripped(b):
    """破洞牛仔褲：膝蓋破兩個洞"""
    pants = b.borrow("Bottom_Jeans", "bottom")
    out = [pants]
    for side, tilt in (("L", 0.2), ("R", -0.15)):
        knee, hip = (b.rider.at[f"{n}.{side}"] - b.head for n in ("LowerLeg", "UpperLeg"))
        for (dx, dy, w, h) in ((0.004, 0.012, 0.036, 0.019), (-0.012, 0.075, 0.024, 0.010)):
            at = (knee[0] + dx, knee[1] + dy)
            hole = b.patch(oval(at, (w, h), 16), [pants], [0.97] * 3, 0.0045, rings=3)
            hole.zone = "skin"
            fray = b.patch(oval(at, (w + 0.006, h + 0.005), 16), [pants], rgb("dfe6ee"), 0.0025, rings=3)
            threads = [b.strip([(at[0] - w * 0.85, at[1] + o), (at[0], at[1] + o + 0.002), (at[0] + w * 0.85, at[1] + o)], 0.0035, [pants], rgb("eef2f6"), lift=0.006, rows=6) for o in (-h * 0.35, h * 0.3)]
            out += [fray, hole, *threads]
    return out


def tutu(b):
    """蓬蓬紗裙：腰上一截布，下面整圈白紗"""
    whole = b.borrow("Bottom_Tier", "bottom")
    waist = split(whole, whole.points[:, 1] - b.y(0.84))[0]
    return [waist, *petticoat(b, 1.12, 1.32, b.y(1.12))]


BOTTOMS = {"Bottom_Flare": flare, "Bottom_Balloon": balloon, "Bottom_Ripped": ripped, "Bottom_Tutu": tutu}


# ── 身上的小東西（顏色全部在頂點上，主色可以換） ─────────
FLY = 70  # 飄到最高時下襬往後揚幾度
RIPPLE = 0.045  # 波浪多高（公尺）


def cape(b):
    """
    披風：領口在胸前用扣子扣住，蓋過兩邊肩膀，從背後垂到大腿。
    肩膀那一截量過每一件上衣（泡泡袖、恐龍的刺和尾巴太突出，披上時先收起來：變形 under_cape），貼在最外面那件的外側，骨頭權重也跟著衣服走，手怎麼擺都蓋得住。
    背後那一片會飄（變形 fly 是飄到最高，wave_a、wave_b 輪流出力就是一道往下襬跑的波浪），怎麼飄在 three/flutter.ts。
    """
    tops = [part for name in b.rider.nodes if name and name.startswith("Top_") for part in b.zones(name)]
    tops += [s for make in TOPS.values() if make is not party for s in make(b) if isinstance(s.weights, np.ndarray)]
    main, trim = rgb("b8433a"), rgb("8d2f2b")
    heart = np.array([0, b.y(0.36), b.center])  # 從胸口往外看出去，量衣服有多遠

    # 肩膀：角度 0 是正後方，左右各繞到前面的扣子；越往前領口開得越低、布越窄
    rows, cols = 11, 57
    round_ = np.linspace(-1, 1, cols) * 177
    side = np.abs(round_)
    start = 30 + 34 * step(85, 177, side)
    end = 96 - 20 * step(100, 177, side)
    s = np.linspace(0, 1, rows)[:, None]
    tilt, turn = np.radians(start + (end - start) * s), np.radians(np.broadcast_to(round_, (rows, cols)))
    ways = np.stack([np.sin(tilt) * np.sin(turn), np.cos(tilt), -np.sin(tilt) * np.cos(turn)], -1)
    far = outermost(heart, ways.reshape(-1, 3), tops).reshape(rows, cols)
    for _ in range(4):  # 抹平，但不可以比衣服還裡面
        soft = np.pad(far, 1, mode="edge")
        soft = (soft[:-2, 1:-1] + soft[2:, 1:-1] + soft[1:-1, :-2] + soft[1:-1, 2:] + 2 * far) / 6
        far = np.maximum(far, soft)
    loose = 0.012 + 0.016 * step(30, 65, side) * step(165, 125, side)  # 肩頭留多一點，手往前伸時衣服會擠出皺褶
    loose = loose + s ** 2 * (0.014 + 0.022 * step(25, 50, side)) * step(100, 80, side)  # 腋下後面再鼓一點，手往後擺時袖子有地方去
    yoke = heart + ways * (far + loose)[..., None]
    yoke_weights = b.follow(yoke.reshape(-1, 3), tops, 24)

    def cloth(p, weights, folds, hem):
        """一片布：folds 是每一點的明暗，hem 是哪幾點滾深色邊"""
        color = main * folds.reshape(-1, 1)
        color[hem.ravel()] = trim
        return Shape(p.reshape(-1, 3), grid(*p.shape[:2], False), color, "fixed", weights)

    hem = np.zeros((rows, cols), bool)
    hem[-1, side > 88] = True
    parts = [cloth(yoke, yoke_weights, 0.93 + 0.07 * s * np.cos(np.radians(round_) * 9)[None], hem)]

    # 背後：接著肩膀的下緣往下垂，往背後收、往下放寬
    hung = np.flatnonzero(side <= 92)
    top, top_weights = yoke[-1, hung], yoke_weights.reshape(rows, cols, -1)[-1, hung]
    u = round_[hung] / side[hung].max()
    long = 20
    s = np.linspace(0, 1, long)[:, None]
    y = top[None, :, 1] + (b.y(1.2) - top[None, :, 1]) * s
    back = -b.front(np.array([(0.0, k) for k in np.linspace(b.y(0.36), b.y(0.95), 8)]), tops, 0.032, back=True)[:, 2]
    deep = back.max() + b.center + 0.075 * s
    broad = np.abs(top[:, 0]).max() * (0.86 + 0.06 * s)
    fold = 1 + 0.05 * np.cos(u * 14) * step(0.2, 1, s)
    x = broad * np.sin(u * np.radians(80)) * fold
    z = b.center - deep * np.cos(u * np.radians(72)) * fold
    k = step(0, 0.42, s)
    p = np.stack([top[None, :, 0] * (1 - k) + x * k, y, top[None, :, 2] * (1 - k) + z * k], -1)
    p[..., 2] -= 0.03 * step(0.3, 0.6, np.abs(u)) * step(0, 0.15, s) * step(0.6, 0.3, s)  # 接著鼓下來
    t = np.clip((b.y(0.36) - y) / (b.y(0.36) - b.y(1.2)), 0, 1)
    spine = np.zeros((*t.shape, len(b.bones)))
    for bone, w in (("Chest", 1 - step(0.05, 0.5, t)), ("Spine", step(0.05, 0.5, t) * (1 - step(0.4, 0.85, t))), ("Hips", step(0.4, 0.85, t))):
        spine[..., b.bones.index(bone)] = w
    drag = 0.7 * step(0.35, 0.85, np.abs(u))[None]  # 兩側跟著手臂走，走路往後擺時是手把布推開，不是穿出來
    spine *= 1 - drag[..., None]
    for bone, half in (("UpperArm.L", u > 0), ("UpperArm.R", u < 0)):
        spine[..., b.bones.index(bone)] = drag * half
    k = step(0, 0.4, s)[..., None]
    weights = (top_weights[None] * (1 - k) + spine * k).reshape(-1, len(b.bones))
    hem = np.zeros(p.shape[:2], bool)
    hem[-1] = hem[:, 0] = hem[:, -1] = True
    hem[0, 1:-1] = False
    drape = cloth(p, weights, 0.93 + 0.07 * np.cos(np.radians(round_[hung]) * 9)[None] * np.ones_like(s), hem)
    drape.morphs = flying(p, u, s)
    parts.append(drape)

    clasp = (yoke[rows // 2, 0] + yoke[rows // 2, -1]) / 2 + [0, 0, 0.004]
    pin = dyed(ball(clasp, (0.021, 0.021, 0.010), 7, 12, "fixed", 1.0), YELLOW)
    pin.weights = np.repeat((yoke_weights[(rows // 2) * cols] + yoke_weights[(rows // 2 + 1) * cols - 1])[None] / 2, len(pin.points), 0)
    return [*parts, pin]


def flying(p, u, s):
    """披風背後那一片（rows × cols 點）怎麼飄：長度不變，越往下襬越往後揚；波浪垂直於布，越往下襬越大"""
    up = np.radians(FLY) * step(0, 0.6, s) * (1 - 0.12 * u ** 2)
    seg = np.diff(p, axis=0, prepend=p[:1])
    y, z = seg[..., 1], seg[..., 2]
    seg = np.stack([seg[..., 0], y * np.cos(up) - z * np.sin(up), z * np.cos(up) + y * np.sin(up)], -1)
    blown = p[:1] + np.cumsum(seg, 0)
    away = np.stack([np.zeros_like(up), np.sin(up), -np.cos(up)], -1)  # 布的外側
    phase = s * 2 * np.pi * 1.1 + u * 0.9
    size = RIPPLE * step(0.1, 1, s)
    moves = {"fly": blown - p, "wave_a": away * (size * np.cos(phase))[..., None], "wave_b": away * (size * np.sin(phase))[..., None]}
    return {name: d.reshape(-1, 3) for name, d in moves.items()}


def wings(b):
    """小翅膀：背上一對，三片羽毛"""
    chest = lambda q: {"Chest": np.ones(len(q))}
    root = b.front(np.array([(0.0, b.y(0.36))]), [b.borrow("Top_Puffer")], -0.004, back=True)[0]
    out = []
    main = rgb("f4f1ea")
    for side in (1, -1):
        for i, (reach, up, size) in enumerate(((0.31, 0.14, 0.06), (0.265, 0.03, 0.053), (0.195, -0.06, 0.044))):
            at = root + [side * 0.022, -0.018 * i, -0.006 * i]
            feather = lock([at, at + [side * reach * 0.45, up * 0.95, -0.05], at + [side * reach * 0.85, up * 0.75, -0.075], at + [side * reach, up * 0.2 - 0.045, -0.08]],
                           [0.012, size, size * 0.95, 0.004], [0.01, 0.014, 0.012, 0.003], (0, 0, -1), 12, 8, "fixed", 1 - 0.07 * i, chest)
            out.append(dyed(feather, main))
    return out


WEAR = {"Wear_Cape": cape, "Wear_Wings": wings}


# ── 帽子（小孩的尺寸，寫檔時照頭的大小縮放） ─────────────
def dome(color, hem=0.245, radius=0.25, height=0.235, seams=0, rim=None):
    """扣在頭上的半球"""
    s = cap(even(-180, 180, 24, hem, hem, 0), radius=radius, height=height, relief=0, rows=12, per=2, thick=0.014, line=0, low=0.8)
    s.shade = 0.84 + 0.16 * step(hem, 0.42, s.points[:, 1])
    return dyed(s, color)


def roomy(shapes, radius):
    """帽子的斜後方撐大一點：原本那幾頂頭髮戴帽子時，左右斜後方最鼓（照它們量的，角度從頭頂中心往外看）"""
    for s in shapes:
        d = s.points - CENTER
        far = np.linalg.norm(d, axis=1)
        turn = np.degrees(np.arctan2(np.abs(d[:, 0]), -d[:, 2]))  # 0 是正後方
        high = np.degrees(np.arcsin(d[:, 1] / np.maximum(far, 1e-9)))
        hair = np.interp(high, [12, 20, 30, 45, 60, 80], [0.290, 0.274, 0.265, 0.262, 0.256, 0.244])
        grow = np.maximum(hair - radius, 0) * np.exp(-(((turn - 38) / 30) ** 2))
        s.points = CENTER + d * (1 + grow / radius)[:, None]
    return shapes


def catEars():
    """貓耳髮箍"""
    a = np.linspace(-1.25, 1.25, 20)
    band = lock([(0.232 * np.sin(t), CENTER[1] + 0.236 * np.cos(t), 0.0) for t in a], [0.013, 0.013], [0.007, 0.007], (0, 0, 1), 28, 6, "fixed", 1.0)
    out = [dyed(band, rgb("3b3540"))]
    for side in (1, -1):
        base, tip = np.array([side * 0.115, 0.375, 0.0]), np.array([side * 0.165, 0.52, 0.0])
        out.append(dyed(lock([base, (base + tip) / 2 + [side * 0.008, 0.006, 0], tip], [0.062, 0.04, 0.003], [0.026, 0.018, 0.003], (0, 0, 1), 8, 10, "fixed", 1.0), rgb("3b3540")))
        out.append(dyed(lock([base + [side * 0.002, 0.022, 0.016], (base + tip) / 2 + [side * 0.006, 0.006, 0.012], tip - [side * 0.008, 0.028, -0.003]], [0.038, 0.024, 0.002], [0.014, 0.01, 0.002], (0, 0, 1), 7, 8, "fixed", 1.0), rgb("eaa3b0")))
    return out


def tilted(shape, about, x=0.0, z=0.0):
    """斜著戴：繞 about 前後（x）、左右（z）傾，弧度"""
    cx, sx, cz, sz = np.cos(x), np.sin(x), np.cos(z), np.sin(z)
    m = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    shape.points = (shape.points - about) @ m.T + about
    return shape


def flowers():
    """花圈：向日葵和小雛菊輪流排"""
    out = []
    y, rx = 0.318, 0.226
    vine = ring((0, y, 0.004), (0, 1, 0), rx - 0.006, 0.011, "fixed", 1.0, cols=36)
    out.append(dyed(vine, rgb("6b8f4e")))
    n = 14
    for i in range(n):
        a = 2 * np.pi * i / n
        d = np.array([np.sin(a), 0.35, np.cos(a)])
        d /= np.linalg.norm(d)
        at = np.array([rx * np.sin(a), y + 0.008, 0.004 + rx * np.cos(a)])
        side = np.array([np.cos(a), 0, -np.sin(a)])
        up = np.cross(d, side)
        kind = i % 3
        size, petals, color, heart = ((0.043, 10, "f0b93a", "6b4228"), (0.030, 7, "fbf6ec", "f0c04a"), (0.030, 6, "e98fa6", "fbe3a4"))[kind]
        for k in range(petals):
            t = 2 * np.pi * k / petals
            q = side * np.cos(t) + up * np.sin(t)
            out.append(dyed(lock([at + q * size * 0.2, at + q * size * 0.65 + d * 0.005, at + q * size], [size * 0.16, size * 0.27, size * 0.08], [0.003, 0.004, 0.002], d, 4, 5, "fixed", 0.94 + 0.06 * (k % 2)), rgb(color)))
        spin = np.stack([side, d, np.cross(side, d)], 1)
        out.append(dyed(ball(at + d * 0.005, (size * 0.36, 0.010, size * 0.36), 5, 8, "fixed", 1.0, spin=spin), rgb(heart)))
    return [tilted(s, CENTER, -0.10) for s in out]


def crown():
    """小皇冠：歪歪地戴"""
    n, cols = 6, 36
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    peak = np.abs(((a * n / (2 * np.pi)) % 1) - 0.5) * 2
    high = 0.045 + 0.06 * (1 - peak)
    base = np.array([0.0, 0.405, 0.0])
    rows = []
    for r0, r1, k in ((0.108, 0.124, 0), (0.108, 0.124, 1), (0.099, 0.115, 1), (0.099, 0.115, 0)):
        r = r0 + (r1 - r0) * k
        rows.append(np.stack([r * np.sin(a), high * k, r * np.cos(a)], -1) + base)
    p = np.stack(rows).reshape(-1, 3)
    gold = rgb("eebf45")
    out = [Shape(p, grid(4, cols, True)[:, ::-1], np.repeat((gold * np.repeat([0.86, 1, 0.8, 0.7], cols)[:, None]), 1, 0), "fixed")]
    out.append(dyed(ring(base + [0, 0.008, 0], (0, 1, 0), 0.109, 0.008, "fixed", 0.9, cols=30), gold))
    for i in range(n):
        t = 2 * np.pi * (i + 0.5) / n
        d = np.array([np.sin(t), 0, np.cos(t)])
        out.append(dyed(ball(base + d * 0.120 + [0, 0.108, 0], (0.012,) * 3, 6, 8, "fixed", 1.0), gold))
        out.append(dyed(ball(base + d * 0.112 + [0, 0.036, 0], (0.012,) * 3, 6, 8, "fixed", 1.0), rgb(("d2604e", "4f86c0", "5fa58c")[i % 3])))
    return [tilted(s, CENTER, 0.0, -0.16) for s in out]


def lathe(profile, cols=32, at=(0, 0, 0.004)):
    """旋轉體：profile 是 (半徑, 高度, 明暗)"""
    r, y, k = np.array(profile, float).T
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    p = np.stack([r[:, None] * np.sin(a), np.repeat(y[:, None], cols, 1), r[:, None] * np.cos(a)], -1) + np.asarray(at)
    return Shape(p.reshape(-1, 3), grid(len(r), cols, True)[:, ::-1], np.repeat(k, cols), "fixed")


def witch():
    """巫師帽：大帽簷、尖頂往後折"""
    main = rgb("5b4a86")
    brim = lathe([(0.225, 0.292, 0.7), (0.375, 0.262, 0.78), (0.380, 0.268, 0.95), (0.300, 0.300, 0.98), (0.236, 0.312, 0.92)], 36)
    path = [(0, 0.30, 0.004), (0, 0.42, -0.004), (0, 0.56, -0.03), (0.02, 0.665, -0.085), (0.05, 0.69, -0.175)]
    cone = lock(path, [0.238, 0.205, 0.115, 0.058, 0.008], [0.238, 0.205, 0.115, 0.058, 0.008], (0, 0, 1), 18, 20, "fixed", 1.0)
    cone.shade = 0.86 + 0.14 * step(0.3, 0.6, cone.points[:, 1])
    band = lathe([(0.234, 0.306, 0.9), (0.2395, 0.312, 1), (0.2325, 0.350, 1), (0.222, 0.354, 0.9)], 32)
    buckle = lock([(-0.028, 0.332, 0.243), (0.028, 0.332, 0.243)], [0.020, 0.020], [0.006, 0.006], (0, 0, 1), 3, 4, "fixed", 1.0)
    return [dyed(brim, main), dyed(cone, main), dyed(band, rgb("e2b65a")), dyed(buckle, rgb("8a5a2c"))]


def topHat():
    """紳士高帽"""
    main = rgb("34323c")
    hat = lathe([(0.225, 0.288, 0.8), (0.318, 0.292, 0.85), (0.322, 0.300, 1.15), (0.312, 0.305, 1.25), (0.240, 0.304, 1.1), (0.232, 0.315, 0.95), (0.222, 0.42, 1), (0.232, 0.545, 1.12), (0.236, 0.552, 1.25), (0.225, 0.557, 1.35), (0.0, 0.557, 1.3)], 36)
    band = lathe([(0.230, 0.306, 0.9), (0.2385, 0.310, 1), (0.2305, 0.362, 1), (0.222, 0.366, 0.9)], 32)
    return [dyed(hat, main), dyed(band, rgb("b8433a"))]


def dinoHat():
    """恐龍帽：兩顆眼睛、一排刺、帽簷一圈小牙齒"""
    green = rgb("7fae6e")
    out = [dome(green, 0.25, 0.254, 0.246)]
    for side in (1, -1):
        eye = np.array([side * 0.088, 0.405, 0.135])
        out.append(dyed(ball(eye, (0.046,) * 3, 9, 12, "fixed", 1.0), green))
        out.append(dyed(ball(eye + [side * 0.006, 0.010, 0.022], (0.034,) * 3, 8, 12, "fixed", 1.0), rgb("ffffff")))
        out.append(dyed(ball(eye + [side * 0.008, 0.012, 0.046], (0.0135, 0.017, 0.010), 6, 10, "fixed", 1.0), rgb("2f2d36")))
    for i, deg in enumerate((12, -18, -48, -78)):
        a = np.radians(deg)
        d = np.array([0, np.cos(a), np.sin(a)])
        at = CENTER + d * np.array([0, 0.228, 0.245])
        size = 0.070 - 0.006 * abs(i - 1)
        out.append(dyed(lock([at, at + d * size * 0.5, at + d * size], [0.045, 0.028, 0.002], [0.018, 0.013, 0.002], (1, 0, 0), 5, 8, "fixed", 1.0), YELLOW))
    for deg in range(-56, 57, 16):
        a = np.radians(deg)
        at = np.array([0.247 * np.sin(a), 0.258, 0.004 + 0.247 * np.cos(a)])
        out.append(dyed(lock([at, at - [0, 0.036, 0]], [0.015, 0.002], [0.008, 0.002], (np.sin(a), 0, np.cos(a)), 4, 6, "fixed", 1.0), rgb("fdf8ee")))
    return roomy(out, 0.250)


def puliuHat():
    """噗溜帽：一隻噗溜趴在頭頂"""
    skin, ink = rgb("a9dcea"), rgb("2b3a55")
    body = dome(skin, 0.262, 0.262, 0.262)
    y = body.points[:, 1]
    body.shade = np.outer(0.78 + 0.22 * step(0.26, 0.42, y), skin)
    out = [body, dyed(ring((0, 0.268, 0.004), (0, 1, 0), 0.254, 0.018, "fixed", 0.86, cols=36), skin)]

    def on(x, high, push=0.0):
        """帽子表面、正面方向的一點和朝外的方向"""
        d = np.array([x, high, np.sqrt(max(0.05, 1 - x * x - high * high))])
        return CENTER + d * (0.262 + push), d

    def dot(x, high, w, h, color, push=0.0):
        at, d = on(x, high, push)
        side = np.cross([0, 1, 0], d)
        side /= np.linalg.norm(side)
        out.append(dyed(ball(at, (w, h, 0.006), 6, 12, "fixed", 1.0, spin=np.stack([side, np.cross(d, side), d], 1)), rgb(color)))

    for side in (1, -1):
        dot(side * 0.20, 0.50, 0.015, 0.022, "2b3a55")
        dot(side * 0.185, 0.525, 0.005, 0.007, "ffffff", 0.004)
        dot(side * 0.39, 0.42, 0.024, 0.014, "f2a3b3")
        at, _ = on(side * 0.045, 0.40, 0.001)
        a = [on(side * k, h, 0.002)[0] for k, h in ((0.0, 0.425), (0.045, 0.395), (0.095, 0.425))]
        out.append(dyed(lock(a, [0.005, 0.005], [0.004, 0.004], (0, 0, 1), 8, 5, "fixed", 1.0), ink))
    dot(-0.42, 0.74, 0.030, 0.017, "ffffff", -0.001)
    dot(-0.27, 0.84, 0.012, 0.009, "ffffff", -0.001)
    return roomy(out, 0.262)


HATS = {
    "Hat_Cat": catEars,
    "Hat_Flower": flowers,
    "Hat_Crown": crown,
    "Hat_Witch": witch,
    "Hat_Top": topHat,
    "Hat_Dino": dinoHat,
    "Hat_Puliu": puliuHat,
}
