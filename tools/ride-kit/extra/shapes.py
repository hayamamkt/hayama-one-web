"""捏形狀的工具：帽殼（頭髮）、髮束、辮子、橢圓球。座標以「小孩的頭骨關節」為原點，公尺，y 朝上、臉朝 +z、+x 是左手邊。"""

import numpy as np

UP = np.array([0.0, 1.0, 0.0])


class Shape:
    """一塊網格：頂點、三角形、每個頂點的明暗（乘在材質顏色上）、骨頭權重（{骨頭: 權重陣列}，空的就整塊跟著頭）"""

    def __init__(self, points, faces, shade, zone="hair", weights=None):
        self.points = np.asarray(points, float)
        self.faces = np.asarray(faces, int).reshape(-1, 3)
        self.shade = np.broadcast_to(np.asarray(shade, float), len(self.points)).copy() if np.ndim(shade) < 2 else np.asarray(shade)
        self.zone = zone
        self.weights = {} if weights is None else weights
        self.tuck = None  # 戴帽子時整塊往哪裡移（沒寫就是壓進帽子裡）
        self.morphs = {}  # {變形名: 每個頂點往哪裡移}，同一件裡沒寫的那幾塊就不動

    @property
    def color(self):
        """每個頂點的顏色：明暗只有一個數字的就三色一樣"""
        return self.shade if self.shade.ndim == 2 else np.repeat(self.shade[:, None], 3, 1)

    def mirrored(self):
        """左右對調（骨頭也換邊）"""
        swap = {"L": "R", "R": "L"}
        weights = {
            (n[:-1] + swap[n[-1]] if n[-2:] in (".L", ".R") else n): w for n, w in self.weights.items()
        }
        other = Shape(self.points * [-1, 1, 1], self.faces[:, ::-1], self.shade, self.zone, weights)
        other.tuck = None if self.tuck is None else np.multiply(self.tuck, [-1, 1, 1])
        return other


def step(a, b, x):
    """平滑地從 0（x＝a）走到 1（x＝b）"""
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grid(rows, cols, loop):
    """rows × cols 的格子點連成三角形；loop：最後一欄接回第一欄"""
    r, c = np.meshgrid(np.arange(rows - 1), np.arange(cols if loop else cols - 1), indexing="ij")
    a, b = r * cols + c, r * cols + (c + 1) % cols
    d, e = a + cols, b + cols
    return np.stack([a, d, b, b, d, e], -1).reshape(-1, 3)


def gradient(y, top=0.40, bottom=0.0, low=0.66):
    """頭髮的明暗：上面亮、下面暗（跟原本那幾頂同一個調子）"""
    return low + (1 - low) * step(bottom, top, y)


# ── 帽殼 ─────────────────────────────────────────────
CENTER = np.array([0.0, 0.195, 0.004])


def cap(locks, radius=0.228, height=0.232, flare=0.0, relief=0.012, rows=18, per=6, thick=0.022,
        part=None, low=0.66, shape=None, line=0.12):
    """
    罩住頭的一整片頭髮。locks 照角度排成一圈（0＝正前方，＋＝左邊，單位度），每一束：
    (到哪個角度為止, 髮尾多高, 縫隙多高[, 髮尾偏左右 -1～1])，起點是上一束的終點。
    flare：耳朵以下往外張（負的是往內收）；relief：一束一束的起伏；part：分線的角度；
    shape(角度, 高度) 可以再把半徑乘上一個數字。
    """
    cols = []  # (角度, 髮尾高度, 離縫隙多遠 0～1)
    start = locks[-1][0] - 360
    for i, lock in enumerate(locks):
        end, tip, notch = lock[:3]
        lean = lock[3] if len(lock) > 3 else 0
        after = locks[(i + 1) % len(locks)][2]
        for k in range(per):
            u = k / per
            mid = 0.5 + lean * 0.4
            near = u / mid if u < mid else (1 - u) / (1 - mid)
            side = notch if u < mid else after
            cols.append((start + (end - start) * u, side + (tip - side) * near ** 0.75, near))
        start = end
    deg, hem, near = np.array(cols).T
    a = np.radians(deg)
    n = len(deg)
    s = np.linspace(0, 1, rows) ** 0.85
    cy = CENTER[1]
    arc = np.pi / 2 * height
    length = np.where(hem < cy, arc + cy - hem, np.arccos(np.clip((hem - cy) / height, -1, 1)) * height)
    along = s[:, None] * length[None]
    turn = np.minimum(along / height, np.pi / 2)
    y = np.where(along < arc, cy + height * np.cos(turn), cy - (along - arc))
    r = radius * np.sin(turn)
    hang = np.clip(cy - y, 0, None)
    r = r + flare * hang
    fade = step(0.15, 0.75, s)[:, None]
    r = r + relief * (np.sqrt(np.clip(near, 0, 1))[None] - 0.6) * fade
    if shape:
        r = r * shape(deg[None].repeat(rows, 0), y)
    # 髮尾收進去一點，不要像一片紙翹著
    r = r - 0.012 * step(0.82, 1, s)[:, None]
    x, z = r * np.sin(a), r * np.cos(a)
    outer = np.stack([x + CENTER[0], y, z + CENTER[2]], -1)
    shade = gradient(y, low=low) * (1 - line * (1 - near[None]) ** 2 * fade)
    if part is not None:
        off = np.abs((deg - part + 180) % 360 - 180)
        shade = shade * (1 - 0.22 * np.exp(-((off / 7) ** 2))[None] * (1 - step(0.5, 0.9, s))[:, None])
    # 裡面那一層：從髮尾往回折，看得到厚度
    back = max(4, rows // 3)
    inner = outer[::-1][1 : back + 1].copy()
    pull = thick * step(0, 0.6, np.linspace(0, 1, back))[:, None]
    flat = inner[..., [0, 2]] - CENTER[[0, 2]]
    d = np.linalg.norm(flat, axis=-1, keepdims=True) + 1e-9
    inner[..., [0, 2]] = CENTER[[0, 2]] + flat * (1 - pull[..., None] / d)
    inner_shade = shade[::-1][1 : back + 1] * 0.8
    pts = np.concatenate([outer, inner]).reshape(-1, 3)
    return Shape(pts, grid(rows + back, n, True), np.concatenate([shade, inner_shade]).ravel())


def even(start, stop, count, tip, notch, vary=0.0, seed=1):
    """一段角度平均分成幾束；vary：髮尾長短不齊多少（公尺）"""
    rng = np.random.default_rng(seed)
    ends = np.linspace(start, stop, count + 1)[1:]
    return [(e, tip + rng.uniform(-vary, vary), notch, rng.uniform(-0.6, 0.6)) for e in ends]


# ── 髮束 ─────────────────────────────────────────────
def curve(points, count):
    """通過這些點的平滑曲線（Catmull-Rom）"""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, len(p) - 3, count)
    i = np.minimum(t.astype(int), len(p) - 4)
    u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u**2 + (3 * b - a - 3 * c + d) * u**3)


def frames(path, facing):
    """每一點的切線、寬的方向、厚的方向（厚的方向盡量朝 facing）"""
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    f = np.broadcast_to(np.asarray(facing, float), path.shape)
    out = f - (f * t).sum(1, keepdims=True) * t
    out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-9
    return t, np.cross(t, out), out


def lock(points, width, thick=None, facing=(0, 0, 1), rows=12, sides=8, zone="hair", shade=None,
         weights=None, twist=0.0):
    """一束頭髮：沿著曲線的扁管子。width、thick 是沿途的半寬、半厚（會平滑內插）"""
    path = curve(points, rows)
    s = np.linspace(0, 1, rows)
    w = np.interp(s, np.linspace(0, 1, len(width)), width)
    h = np.interp(s, np.linspace(0, 1, len(thick)), thick) if thick is not None else w * 0.6
    _, across, out = frames(path, facing)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)[None] + (s * twist)[:, None]
    p = path[:, None] + across[:, None] * (np.cos(a) * w[:, None])[..., None] + out[:, None] * (np.sin(a) * h[:, None])[..., None]
    if shade is None:
        shade = gradient(p[..., 1], bottom=-0.3)
    shade = np.broadcast_to(np.asarray(shade, float), p.shape[:2]).copy()
    pts = np.concatenate([p.reshape(-1, 3), path[[0, -1]]])
    faces = [grid(rows, sides, True)]
    n = rows * sides
    k = np.arange(sides)
    faces.append(np.stack([np.full(sides, n), k, (k + 1) % sides], 1))
    last = (rows - 1) * sides
    faces.append(np.stack([np.full(sides, n + 1), last + (k + 1) % sides, last + k], 1))
    shades = np.concatenate([shade.ravel(), [shade[0].mean(), shade[-1].mean()]])
    return Shape(pts, np.concatenate(faces), shades, zone, weights(pts) if weights else None)


def ball(at, size, rows=8, cols=12, zone="hair", shade=None, bumps=None, spin=None):
    """橢圓球。size 是三個方向的半徑；bumps(單位方向) 回傳半徑乘多少；spin 是 3×3 旋轉"""
    v = np.linspace(0, np.pi, rows)[:, None]
    u = np.linspace(0, 2 * np.pi, cols, endpoint=False)[None]
    d = np.stack([np.sin(v) * np.sin(u), np.cos(v) * np.ones_like(u), np.sin(v) * np.cos(u)], -1).reshape(-1, 3)
    p = d * np.asarray(size, float)
    if bumps:
        p = p * bumps(d)[:, None]
    if spin is not None:
        p = p @ np.asarray(spin).T
    p = p + np.asarray(at, float)
    if shade is None:
        shade = gradient(p[:, 1], bottom=-0.3) * (0.86 + 0.14 * step(-0.9, 0.5, d[:, 1]))
    return Shape(p, grid(rows, cols, True), np.broadcast_to(shade, len(p)), zone)


def braid(points, size, knots, facing=(0, 0, 1), weights=None):
    """麻花辮：左右交錯的橢圓球，越往下越小；最後一撮用一束頭髮收尾。回傳 [Shape…]"""
    path = curve(points, knots)
    t, across, out = frames(path, facing)
    shapes = []
    for i in range(knots):
        side = 1 if i % 2 else -1
        w = size * (1 - 0.38 * i / knots)
        lean = 0.55 * side
        up = -t[i] * np.cos(lean) + across[i] * np.sin(lean)
        wide = np.cross(up, out[i])
        b = ball(path[i] + across[i] * side * w * 0.38, (w * 0.82, w * 1.15, w * 0.8), 7, 9,
                 spin=np.stack([wide, up, out[i]], 1))
        b.shade = b.shade * (0.93 + 0.07 * (i % 2))
        shapes.append(b)
    if weights:
        for b in shapes:
            b.weights = weights(b.points)
    return shapes


def ring(at, axis, radius, tube, zone="top", shade=1.0, weights=None, cols=12, sides=6):
    """髮圈"""
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    side = np.cross(axis, [0.3, 0.2, 0.93])
    side /= np.linalg.norm(side)
    other = np.cross(axis, side)
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    b = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    d = np.cos(a)[:, None] * side + np.sin(a)[:, None] * other
    p = np.asarray(at) + d[:, None] * (radius + tube * np.cos(b))[None, :, None] + axis * (tube * 1.6 * np.sin(b))[None, :, None]
    p = np.concatenate([p, p[:1]]).reshape(-1, 3)
    return Shape(p, grid(cols + 1, sides, True), np.full(len(p), shade), zone, weights(p) if weights else None)


def bow(at, size, zone="top", facing=(0, 0, 1), weights=None):
    """蝴蝶結：兩片水滴和中間的結"""
    at, f = np.asarray(at, float), np.asarray(facing, float) / np.linalg.norm(facing)
    side = np.cross(UP, f)
    side /= np.linalg.norm(side)
    up = np.cross(f, side)
    parts = []
    for s in (1, -1):
        parts.append(lock([at, at + side * s * size * 0.55 + up * size * 0.12, at + side * s * size + up * size * 0.16],
                          [size * 0.12, size * 0.36, size * 0.48], [size * 0.1, size * 0.17, size * 0.08], f, 6, 8, zone, 0.97, weights))
        parts.append(lock([at, at + side * s * size * 0.35 - up * size * 0.5, at + side * s * size * 0.5 - up * size * 0.95],
                          [size * 0.1, size * 0.14, size * 0.2], [size * 0.05] * 3, f, 5, 6, zone, 0.88, weights))
    knot = ball(at + f * size * 0.06, (size * 0.17, size * 0.19, size * 0.15), 6, 8, zone, 0.86)
    if weights:
        knot.weights = weights(knot.points)
    return [*parts, knot]
