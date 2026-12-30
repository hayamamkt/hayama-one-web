"""摳摳背心背後的刺繡：圓圈裡一個「金」字，畫成 assets/koko_badge.png（build_koko.py 貼上去）。

    python tools/blender/koko_badge.py    （要 numpy、pillow）

一筆一筆照筆畫繡：線跟筆畫垂直，中間鼓、兩邊收，光影直接畫進顏色裡，網站不用多算凹凸。
金線外面有一圈深咖啡色的線，不管背心是什麼顏色都看得清楚。
"""
import pathlib

import numpy as np
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parent / "assets" / "koko_badge.png"
SIZE, FINE = 256, 4  # 先畫大四倍再縮小，邊才平順
SPAN = 1.52  # 圖的邊到中心是字的幾倍（字大約在 -1～1）
STITCH, EDGE = 0.052, 0.06  # 一針多寬、深色邊多寬
DARK, SHADE, GOLD, SHINE = (np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], float) for c in ("4A2110", "B8700F", "FFBE1F", "FFF0A0"))

STROKES = [  # （點, 半寬）
    ([(-0.42, -0.32), (-0.27, -0.58)], 0.085), ([(0.42, -0.32), (0.27, -0.58)], 0.085),
    ([(0, 0.2), (0, -0.78)], 0.095),
    ([(-0.4, 0.2), (0.4, 0.2)], 0.085), ([(-0.6, -0.16), (0.6, -0.16)], 0.085), ([(-0.8, -0.78), (0.8, -0.78)], 0.095),
    ([(0.03, 0.88), (0.3, 0.56), (0.62, 0.32), (0.92, 0.18)], 0.1), ([(0.03, 0.88), (-0.25, 0.56), (-0.6, 0.3), (-0.92, 0.14)], 0.1),
]
RING = [(1.36 * np.sin(a), 1.36 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 97)]


def along(points, x, y):
    """每個像素到這一筆的：沿線走了多遠、離線多遠（左正右負）、線的方向"""
    best, s, side, tx, ty = np.full_like(x, 9.0), *(np.zeros_like(x) for _ in range(4))
    walked = 0.0
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        long = np.hypot(bx - ax, by - ay)
        dx, dy = (bx - ax) / long, (by - ay) / long
        t = np.clip((x - ax) * dx + (y - ay) * dy, 0, long)
        d = np.hypot(x - ax - t * dx, y - ay - t * dy)
        near = d < best
        best = np.where(near, d, best)
        s, tx, ty = np.where(near, walked + t, s), np.where(near, dx, tx), np.where(near, dy, ty)
        side = np.where(near, np.sign((x - ax) * -dy + (y - ay) * dx), side)
        walked += long
    return s, best * side, tx, ty


def draw():
    n = SIZE * FINE
    line = (np.arange(n) + 0.5) / n * 2 - 1
    x, y = np.meshgrid(line * SPAN, -line * SPAN)
    color, alpha = np.broadcast_to(DARK, (n, n, 3)).copy(), np.zeros((n, n))
    wobble = np.random.default_rng(7).uniform(-1, 1, 512)
    for points, half in [(RING, 0.095), *STROKES]:
        s, d, tx, ty = along(points, x, y)
        stitch = (s + 0.35 * d) / STITCH  # 針腳微微斜
        k = np.floor(stitch).astype(int) % 512
        w = half * (1 + 0.07 * wobble[k])  # 每針長短不一
        rim = np.abs(d) < w + EDGE
        color[rim], alpha[rim] = DARK, 1
        inside = np.abs(d) < w
        across = np.clip(d / w, -1, 1)
        thread = np.sin(np.pi * (stitch % 1))  # 一條線的中間亮、縫裡暗
        slope = across * (-ty * -0.45 + tx * 0.9)  # 光從左上來，鼓起來的那一側亮
        light = 0.48 + 0.42 * slope + 0.4 * (thread - 0.6) - 0.22 * across ** 4 + 0.07 * wobble[(k * 7) % 512]
        light = np.clip(light, 0, 1)[..., None]
        gold = np.where(light < 0.5, SHADE + (GOLD - SHADE) * light * 2, GOLD + (SHINE - GOLD) * (light * 2 - 1))
        color[inside] = gold[inside]
    small = lambda a: a.reshape(SIZE, FINE, SIZE, FINE, -1).mean((1, 3))  # noqa: E731
    weight = np.maximum(small(alpha), 1e-6)
    rgb = np.where(small(alpha) > 0, small(color * alpha[..., None]) / weight, DARK)
    return np.concatenate([rgb, small(alpha) * 255], -1).round().astype(np.uint8)


Image.fromarray(draw(), "RGBA").quantize(128, method=Image.Quantize.FASTOCTREE).save(OUT, optimize=True)
print("BADGE", OUT.stat().st_size, "bytes")
