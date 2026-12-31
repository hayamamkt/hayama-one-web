"""新髮型。每個函式捏一頂，回傳 [Shape…]；名稱就是模型裡的 Hair_<名稱>。"""

import numpy as np

from shapes import CENTER, Shape, ball, bow, braid, cap, curve, even, gradient, grid, lock, ring, step


def trail(points):
    """垂到肩膀以下的頭髮：上面跟著頭，越往下越跟著胸口（才不會一轉頭就穿過背）"""
    k = 0.85 * step(0.02, -0.22, points[:, 1])
    return {"Head": 1 - k, "Chest": k}


def hanging(points, top=0.03):
    """垂在身體前面的辮子：接到原本雙馬尾的三節骨頭（左邊）"""
    y = points[:, 1]
    first = step(top + 0.03, top - 0.03, y)
    second = step(-0.03, -0.09, y)
    third = step(-0.12, -0.19, y)
    return {"Head": 1 - first, "Braid1.L": first - first * second, "Braid2.L": first * second * (1 - third),
            "Braid3.L": first * second * third}


def back(tip, notch, count=7, vary=0.012, start=100, seed=3):
    """後腦勺：從左耳後面繞到右耳後面"""
    return even(start, 360 - start, count, tip, notch, vary, seed)


def swept():
    """旁分：分線在左邊，瀏海一路梳到右邊"""
    shell = cap(
        [(30, 0.27, 0.30, 0.8), (62, 0.20, 0.22, 0.5), (84, 0.10, 0.17, 0.3), (100, 0.13, 0.16)]
        + back(0.035, 0.075, 7)
        + [(278, 0.12, 0.16), (296, 0.07, 0.15, -0.3), (318, 0.125, 0.2, 0.2), (340, 0.165, 0.215, 0.4), (360, 0.205, 0.25, 0.6)],
        part=32, relief=0.014,
    )
    sweep = lock([(0.115, 0.375, 0.09), (0.05, 0.365, 0.185), (-0.075, 0.285, 0.225), (-0.185, 0.155, 0.165)],
                 [0.004, 0.05, 0.06, 0.004], [0.004, 0.02, 0.02, 0.003], (0, 0.3, 1), 16)
    return [shell, sweep]


def curtain():
    """中分：兩片瀏海從中間往兩邊彎，長度到下巴"""
    shell = cap(
        [(22, 0.29, 0.335, 0.9), (48, 0.20, 0.27, 0.8), (72, 0.045, 0.19, 0.4), (100, 0.0, 0.06)]
        + back(-0.015, 0.03, 7)
        + [(288, 0.0, 0.03), (312, 0.045, 0.06, -0.4), (338, 0.20, 0.19, -0.8), (360, 0.29, 0.27, -0.9)],
        part=0, relief=0.015, flare=0.04,
    )
    left = lock([(0.012, 0.405, 0.12), (0.065, 0.375, 0.205), (0.15, 0.25, 0.205), (0.20, 0.10, 0.135), (0.175, 0.03, 0.12)],
                [0.015, 0.045, 0.05, 0.04, 0.004], [0.01, 0.018, 0.02, 0.018, 0.003], (0.4, 0.2, 1), 16)
    return [shell, left, left.mirrored()]


def wolf():
    """狼尾：上面短、有層次，後頸留一截往外翹"""
    shell = cap(
        even(0, 60, 3, 0.18, 0.235, 0.02, 5) + [(78, 0.07, 0.16, 0.3), (98, 0.125, 0.16)] + back(0.045, 0.09, 6, 0.01, 98)
        + [(282, 0.125, 0.15), (300, 0.07, 0.16, -0.3)] + even(300, 360, 3, 0.18, 0.235, 0.02, 8), relief=0.016,
    )
    tails = []
    for deg, end, wide in ((180, -0.15, 0.05), (152, -0.12, 0.045), (208, -0.13, 0.045), (128, -0.055, 0.036), (232, -0.06, 0.036)):
        a = np.radians(deg)
        out = np.array([np.sin(a), 0, np.cos(a)])
        side = np.array([np.sin(a) * 0.55, 0, 0])
        tails.append(lock([out * 0.20 + [0, 0.16, 0], out * 0.185 + [0, 0.05, 0], out * 0.15 + side * 0.05 + [0, end * 0.4, 0], out * 0.21 + side * 0.12 + [0, end, 0]],
                          [wide * 0.8, wide * 1.25, wide, 0.003], [0.02, 0.03, 0.02, 0.003], out, 12, 8, weights=trail))
    return [shell, *tails]


def mushroom():
    """香菇頭：一刀剪齊，前面高、後面低，下緣往內收"""
    def edge(a):
        return 0.158 - 0.05 * step(48, 85, a) - 0.05 * step(85, 170, a)

    ends = np.linspace(-180, 180, 37)[1:]
    locks = [(e, edge(abs(e - 5)) - 0.003, edge(abs(e - 10))) for e in ends]
    return [cap(locks, radius=0.24, height=0.236, relief=0.004, line=0.06, thick=0.05, per=4,
                shape=lambda a, y: 1 + 0.02 * step(0.25, 0.18, y) - 0.10 * step(0.06, 0, y - edge(np.abs(a)))),]


def hime():
    """公主切：齊瀏海、臉頰兩片齊的側髮、後面又長又直"""
    shell = cap(
        even(0, 50, 5, 0.195, 0.205, 0) + even(50, 88, 4, 0.0, 0.008, 0) + even(88, 272, 14, -0.33, -0.318, 0.004)
        + even(272, 310, 4, 0.0, 0.008, 0) + even(310, 360, 5, 0.195, 0.205, 0),
        relief=0.007, rows=26, per=3, line=0.08,
        shape=lambda a, y: 1 - 0.10 * step(0.05, -0.12, y) * step(80, 110, np.abs((a + 180) % 360 - 180)),
    )
    shell.weights = trail(shell.points)
    return [shell]


def wavy():
    """大波浪：一層一層往外翻的長髮"""
    def wave(a, y):
        rear = step(70, 100, np.abs((a + 180) % 360 - 180))
        low = step(0.16, 0.02, y)
        return 1 + low * (0.065 * np.sin((0.2 - y) * 34 + np.radians(a) * 2) + 0.05 - 0.13 * step(0, -0.2, y) * rear)

    shell = cap(
        [(26, 0.25, 0.30, 0.8), (54, 0.17, 0.225, 0.6), (82, -0.13, 0.1, 0.2)] + back(-0.29, -0.2, 7, 0.02, 82)
        + [(306, -0.13, -0.16, -0.2), (334, 0.17, 0.1, -0.6), (360, 0.25, 0.225, -0.8)],
        relief=0.02, rows=34, per=7, part=0, shape=wave, thick=0.03, line=0.16,
    )
    shell.weights = trail(shell.points)
    return [shell]


def hairline(tip=0.30, side=0.11, count=8):
    """額頭的髮際線（從正前方到左邊鬢角）：中間高、兩側彎下來。回傳到 84 度為止的幾束"""
    ends = np.linspace(0, 84, count + 1)[1:]
    high = [tip - (tip - side) * step(12, 92, e) for e in np.linspace(0, 84, count + 1)]
    return [(e, (a + b) / 2 - 0.005, a) for e, a, b in zip(ends, high, high[1:])]


def framed(rest, tip=0.30, side=0.11):
    """髮際線左右對稱，中間（84～276 度）接 rest"""
    left = hairline(tip, side)
    right = [(360 - (left[i - 1][0] if i else 0), left[i][1], left[i + 1][2] if i + 1 < len(left) else side) for i in reversed(range(len(left)))]
    return left + rest + right


def neat(hem=0.075, line=0.30, relief=0.006):
    """全部往後梳攏的底：露出額頭和耳朵，給包頭、辮子當底"""
    return cap(framed([(94, 0.13, 0.12)] + back(hem, hem + 0.012, 9, 0, 94) + [(276, 0.13, 0.13)], line), radius=0.207, height=0.228, relief=relief)


def wisps():
    """鬢角兩撮細細的"""
    one = lock([(0.165, 0.27, 0.10), (0.193, 0.18, 0.105), (0.178, 0.07, 0.11)], [0.018, 0.017, 0.002], [0.009, 0.01, 0.002], (1, 0, 0.6), 9, 6)
    return [one, one.mirrored()]


def swirl(at, size, squash=0.8, tilt=(0, 1, 0)):
    """包頭：一顆有螺旋紋的球"""
    axis = np.asarray(tilt, float) / np.linalg.norm(tilt)
    side = np.cross([0, 0, 1], axis)
    side /= np.linalg.norm(side)
    spin = np.stack([side, axis, np.cross(side, axis)], 1)

    def groove(d):
        return 1 + 0.07 * np.abs(np.sin(np.arctan2(d[:, 0], d[:, 2]) * 2 + d[:, 1] * 3.2))

    b = ball(at, (size, size * squash, size), 14, 28, bumps=groove, spin=spin)
    d = (b.points - at) @ spin / size
    b.shade = (0.78 + 0.22 * step(-0.8, 0.6, d[:, 1])) * (0.86 + 0.14 * np.abs(np.sin(np.arctan2(d[:, 0], d[:, 2]) * 2 + d[:, 1] / squash * 3.2)))
    return b


def topknot():
    """丸子頭：頭頂一大顆"""
    return [neat(), *wisps(), swirl((0, 0.485, -0.035), 0.092, 0.82, (0, 1, -0.2)), ring((0, 0.425, -0.025), (0, 1, -0.2), 0.062, 0.013)]


def chignon():
    """低髮髻：後頸一顆，打個蝴蝶結"""
    side = lock([(0.05, 0.375, 0.10), (-0.045, 0.355, 0.185), (-0.15, 0.265, 0.165), (-0.205, 0.15, 0.05)],
                [0.004, 0.05, 0.045, 0.004], [0.004, 0.02, 0.018, 0.003], (0, 0.3, 1), 15)
    return [neat(0.08, 0.285), side, *wisps(), swirl((0, 0.095, -0.24), 0.082, 0.75, (0, -0.35, -1)),
            *bow((0, 0.175, -0.25), 0.075, facing=(0, 0.35, -1))]


def highTails():
    """高雙馬尾：綁在頭頂兩側，髮尾翹起來"""
    shell = cap(
        [(20, 0.185, 0.24, 0.4), (42, 0.17, 0.225, 0.2), (60, 0.19, 0.225), (76, 0.05, 0.17, 0.2), (92, 0.15, 0.17)]
        + back(0.07, 0.085, 7, 0, 92) + [(284, 0.15, 0.16), (300, 0.05, 0.17, -0.2), (318, 0.19, 0.17), (340, 0.17, 0.225, -0.2), (360, 0.185, 0.225, -0.4)],
        relief=0.012, part=180,
    )
    tail = lock([(0.165, 0.35, -0.06), (0.255, 0.375, -0.08), (0.325, 0.24, -0.09), (0.315, 0.07, -0.085), (0.36, -0.045, -0.07)],
                [0.03, 0.062, 0.078, 0.058, 0.003], [0.03, 0.055, 0.062, 0.045, 0.003], (0, 0, 1), 18, 10)
    side = lock([(0.18, 0.35, -0.03), (0.27, 0.34, -0.03), (0.29, 0.2, -0.02), (0.265, 0.10, -0.01)],
                [0.02, 0.035, 0.04, 0.003], None, (0, 0, 1), 12, 7)
    tie = ring((0.182, 0.362, -0.064), (1, 0.45, -0.1), 0.032, 0.014)
    half = [tail, side, tie]
    for s in half:
        s.tuck = (0.02, -0.17, 0)  # 戴帽子時綁低一點
    return [shell, *half, *(s.mirrored() for s in half)]


def sidePony():
    """側馬尾：一大把從左肩垂到胸前"""
    shell = cap(
        [(24, 0.215, 0.26, -0.6), (46, 0.18, 0.24, -0.4), (70, 0.13, 0.2, -0.2), (92, 0.1, 0.13)] + back(0.055, 0.07, 7, 0, 92)
        + [(284, 0.13, 0.16), (302, 0.04, 0.16, -0.2), (324, 0.135, 0.2, -0.2), (344, 0.17, 0.215, -0.5), (360, 0.215, 0.25, -0.8)],
        relief=0.013, part=330,
    )
    tail = lock([(0.15, 0.10, -0.12), (0.215, 0.055, -0.06), (0.225, -0.06, 0.05), (0.185, -0.19, 0.145), (0.165, -0.30, 0.175)],
                [0.035, 0.06, 0.072, 0.052, 0.003], [0.03, 0.048, 0.05, 0.036, 0.003], (0.5, 0, 1), 20, 10, weights=hanging)
    over = lock([(0.17, 0.09, -0.09), (0.245, 0.02, -0.01), (0.225, -0.1, 0.10), (0.20, -0.21, 0.16)], [0.02, 0.04, 0.038, 0.003], None, (0.5, 0, 1), 14, 7, weights=hanging)
    return [shell, tail, over, ring((0.175, 0.085, -0.095), (1, -0.6, 0.6), 0.04, 0.014)]


def sideBraid():
    """單邊麻花辮：斜瀏海，一條粗辮子垂在左胸前"""
    knots = braid([(0.15, 0.075, -0.07), (0.19, 0.0, 0.0), (0.185, -0.10, 0.10), (0.165, -0.215, 0.165)], 0.062, 8, (0.5, 0, 1), hanging)
    end = lock([(0.166, -0.205, 0.163), (0.163, -0.255, 0.175), (0.17, -0.315, 0.18)], [0.02, 0.036, 0.003], None, (0.5, 0, 1), 8, 8, weights=hanging)
    shell = cap(
        [(26, 0.20, 0.25, -0.7), (50, 0.165, 0.23, -0.5), (74, 0.085, 0.18, -0.2), (94, 0.08, 0.10)] + back(0.045, 0.06, 7, 0, 94)
        + [(284, 0.12, 0.15), (302, 0.05, 0.16, -0.2), (322, 0.15, 0.2, -0.3), (342, 0.19, 0.225, -0.6), (360, 0.23, 0.26, -0.8)],
        relief=0.014, part=318,
    )
    return [shell, *knots, ring((0.166, -0.205, 0.163), (0, -1, 0.2), 0.022, 0.011, weights=hanging), end]


def braids():
    """雙麻花辮"""
    knots = braid([(0.15, 0.06, -0.05), (0.19, 0.0, 0.01), (0.185, -0.09, 0.09), (0.165, -0.19, 0.155)], 0.05, 8, (0.5, 0, 1), hanging)
    end = lock([(0.166, -0.18, 0.15), (0.165, -0.225, 0.165), (0.175, -0.275, 0.17)], [0.016, 0.03, 0.003], None, (0.5, 0, 1), 8, 8, weights=hanging)
    half = [*knots, ring((0.166, -0.185, 0.152), (0, -1, 0.2), 0.018, 0.01, weights=hanging), end]
    shell = cap(
        even(0, 54, 4, 0.185, 0.215, 0.006, 2) + [(74, 0.13, 0.19), (94, 0.06, 0.09)] + back(0.045, 0.06, 7, 0, 94)
        + [(286, 0.06, 0.06), (306, 0.13, 0.09)] + even(306, 360, 4, 0.185, 0.215, 0.006, 4), relief=0.011, part=180,
    )
    return [shell, *half, *(s.mirrored() for s in half)]


def drills():
    """螺旋捲：兩邊各一條電鑽"""
    def drill(at, long, size):
        path = np.array([at, np.add(at, (0.022, -long * 0.5, 0.0)), np.add(at, (0.012, -long, 0.012))])
        rows, sides = 34, 14
        p = curve(path, rows)
        s = np.linspace(0, 1, rows)
        body = size * np.interp(s, [0, 0.12, 0.45, 0.8, 1], [0.6, 1, 0.92, 0.6, 0.06])
        a = np.linspace(0, 2 * np.pi, sides, endpoint=False)[None]
        ridge = np.sin(a + s[:, None] * 26)
        r = body[:, None] * (1 + 0.15 * ridge)
        q = p[:, None] + np.stack([np.cos(a) * r, np.zeros_like(r), np.sin(a) * r], -1)
        q[..., 1] -= 0.012 * ridge
        return Shape(q.reshape(-1, 3), grid(rows, sides, True), (gradient(q[..., 1], bottom=-0.3) * (0.88 + 0.12 * ridge)).ravel(), weights=None)

    big, small = drill((0.212, 0.17, -0.035), 0.36, 0.062), drill((0.185, 0.13, -0.125), 0.27, 0.05)
    shell = cap(
        [(18, 0.18, 0.225), (38, 0.185, 0.23), (58, 0.17, 0.225), (78, 0.09, 0.18), (96, 0.13, 0.15)] + back(0.03, 0.07, 7, 0, 96)
        + [(282, 0.13, 0.15), (302, 0.09, 0.15), (322, 0.17, 0.18), (342, 0.185, 0.225), (360, 0.18, 0.23)], relief=0.013,
    )
    ties = bow((0.215, 0.215, -0.02), 0.06, facing=(1, 0.2, 0.5))
    half = [big, small, *ties]
    return [shell, *half, *(s.mirrored() for s in half)]


def halfUp():
    """公主頭：上半綁起來打蝴蝶結，下半放下來"""
    shell = cap(
        [(24, 0.195, 0.25, 0.5), (48, 0.175, 0.225, 0.4), (70, 0.03, 0.15, 0.3), (94, -0.04, 0.06)] + back(-0.21, -0.16, 7, 0.012, 94)
        + [(290, -0.04, -0.03, -0.1), (312, 0.03, 0.06, -0.3), (336, 0.175, 0.15, -0.4), (360, 0.195, 0.225, -0.5)],
        relief=0.013, rows=26, flare=0.02,
        shape=lambda a, y: 1 - 0.12 * step(0.02, -0.14, y) * step(80, 110, np.abs((a + 180) % 360 - 180)),
    )
    shell.weights = trail(shell.points)
    tail = lock([(0, 0.335, -0.215), (0, 0.30, -0.285), (0, 0.18, -0.285), (0, 0.04, -0.262)], [0.03, 0.055, 0.06, 0.003], [0.02, 0.032, 0.03, 0.003], (0, 0, -1), 14, 8)
    side = lock([(0.10, 0.34, 0.15), (0.193, 0.325, 0.06), (0.165, 0.325, -0.125), (0.02, 0.325, -0.218)], [0.004, 0.024, 0.03, 0.02], [0.004, 0.014, 0.016, 0.014], (1, 0.4, 0), 16, 7)
    return [shell, side, side.mirrored(), tail, *bow((0, 0.34, -0.245), 0.085, facing=(0, 0.25, -1))]


def slick():
    """油頭：前面澎起來往後梳，兩側服貼"""
    combed = []
    for i, x in enumerate(np.linspace(-0.145, 0.145, 9)):
        e = np.sqrt(1 - (x / 0.185) ** 2)
        combed.append(lock([(x * 0.85, 0.26 + 0.035 * e, 0.11 + 0.05 * e), (x * 0.96, 0.29 + 0.085 * e, 0.13 + 0.085 * e), (x, 0.265 + 0.20 * e, 0.06 + 0.075 * e), (x, 0.255 + 0.195 * e, -0.05), (x * 0.95, 0.25 + 0.10 * e, -0.15), (x * 0.8, 0.2, -0.195)],
                           [0.006, 0.03, 0.036, 0.036, 0.034, 0.004], [0.006, 0.028, 0.036, 0.032, 0.026, 0.004], (0, 1, 0.15), 22, 8))
        combed[-1].shade *= 0.92 + 0.08 * (i % 2)
    return [shaved(1.0), *combed]


def shaved(tone=0.82):
    """貼著頭皮的短髮（兩側推高的底）"""
    s = cap(framed([(94, 0.14, 0.13)] + back(0.075, 0.08, 9, 0, 94) + [(276, 0.14, 0.14)]), radius=0.192, height=0.215, relief=0.0)
    s.shade = s.shade * tone
    return s


def undercut():
    """兩側推高：旁邊貼著頭皮，上面一叢往右邊倒"""
    rng = np.random.default_rng(4)
    tuft = []
    for i, z in enumerate(np.linspace(0.175, -0.165, 9)):
        k = np.sqrt(1 - (z / 0.225) ** 2)
        j = rng.uniform(-0.01, 0.01)
        tuft.append(lock([(0.13 * k, 0.225 + 0.11 * k, z), (0.115 * k, 0.24 + 0.17 * k, z + 0.004), (0.01, 0.255 + 0.20 * k + j, z + 0.01), (-0.12 * k, 0.235 + 0.165 * k, z + 0.012), (-0.205 * k, 0.215 + 0.06 * k + j, z + 0.018)],
                         [0.004, 0.036, 0.042, 0.038, 0.003], [0.004, 0.03, 0.034, 0.028, 0.003], (0, 1, 0), 18, 8))
        tuft[-1].shade *= 0.9 + 0.1 * (i % 2)
    front = lock([(0.105, 0.33, 0.13), (0.04, 0.385, 0.20), (-0.075, 0.33, 0.235), (-0.16, 0.225, 0.195)], [0.004, 0.045, 0.045, 0.003], [0.004, 0.028, 0.026, 0.003], (0, 0.5, 1), 16, 8)
    return [shaved(), *tuft, front]


def mohawk():
    """龐克頭：中間一排尖刺"""
    sides = shaved()
    spikes = []
    for i, deg in enumerate(np.linspace(38, -112, 9)):
        a = np.radians(deg)
        out = np.array([0, np.cos(a), np.sin(a)])
        high = 0.115 + 0.075 * np.cos(np.radians((deg + 10) * 0.8))
        base = CENTER + out * 0.18
        lean = np.array([0, 0, -0.035])
        spikes.append(lock([base, base + out * high * 0.45, base + out * high * 0.8 + lean * 0.5, base + out * high + lean],
                           [0.052, 0.05, 0.026, 0.002], [0.03, 0.03, 0.018, 0.002], (1, 0, 0), 9, 8))
        spikes[-1].shade = 0.74 + 0.26 * step(0.0, high, (spikes[-1].points - base) @ out)
    return [sides, *spikes]


def afro():
    """爆炸頭：一大球，邊緣一坨一坨的"""
    rng = np.random.default_rng(11)
    n = 130
    k = np.arange(n) + 0.5
    v = np.arccos(1 - 2 * k / n)
    u = np.pi * (1 + 5**0.5) * k
    dirs = np.stack([np.sin(v) * np.cos(u), np.cos(v), np.sin(v) * np.sin(u)], 1)
    middle = CENTER + [0, 0.045, -0.015]
    puffs = [cap(framed([(94, 0.12, 0.12)] + back(0.02, 0.03, 9, 0, 94) + [(276, 0.12, 0.12)]), radius=0.225, height=0.232, relief=0)]
    for d in dirs:
        d = d + rng.normal(0, 0.05, 3)
        d /= np.linalg.norm(d)
        deg = abs(np.degrees(np.arctan2(d[0], d[2])))
        if (deg < 90 and d[1] < 0.42 - 0.75 * step(15, 90, deg)) or d[1] < -0.62:
            continue  # 臉和脖子的地方空出來
        size = rng.uniform(0.062, 0.082)
        b = ball(middle + d * 0.255 * rng.uniform(0.95, 1.05), (size,) * 3, 7, 9)
        far = np.linalg.norm(b.points - middle, axis=1)
        b.shade = gradient(b.points[:, 1], 0.5, -0.05, 0.62) * (0.72 + 0.28 * step(0.26, 0.335, far))
        puffs.append(b)
    return puffs


def cornrows():
    """玉米辮：一條一條往後梳，後面甩一束"""
    base = shaved(0.74)
    rows = []
    for x in np.linspace(-0.155, 0.155, 7):
        e = np.sqrt(1 - (x / 0.2) ** 2)
        path = [(x * 0.9, 0.225 + 0.10 * e, 0.19 * e), (x, 0.23 + 0.185 * e, 0.09 * e), (x * 1.02, 0.225 + 0.185 * e, -0.08 * e), (x * 0.9, 0.2 + 0.04 * e, -0.2 * e), (x * 0.45, 0.165, -0.222)]
        rows += braid(path, 0.031, 13, (0, 1, 0))
    rng = np.random.default_rng(7)
    for i, x in enumerate(np.linspace(-0.075, 0.075, 6)):
        z = -0.23 - 0.02 * (i % 2)
        rows.append(lock([(x * 0.6, 0.17, -0.21), (x, 0.11, z - 0.02), (x * 1.3, -0.02, z), (x * 1.2, rng.uniform(-0.19, -0.13), z + 0.012)],
                         [0.016, 0.02, 0.019, 0.012], [0.016, 0.02, 0.019, 0.012], (0, 0, 1), 14, 7, weights=trail))
        s = rows[-1]
        s.shade = s.shade * (0.86 + 0.14 * np.sin(s.points[:, 1] * 260))
    return [base, *rows, ring((0, 0.16, -0.225), (0, -0.7, -0.5), 0.05, 0.014)]


def manBun():
    """武士頭：上半束一個小髻，下半剪短"""
    shell = cap(framed([(98, 0.05, 0.10)] + back(0.0, 0.045, 8, 0.01, 98) + [(276, 0.05, 0.05)]), radius=0.212, height=0.226, relief=0.01)
    return [shell, swirl((0, 0.415, -0.185), 0.056, 0.85, (0, 1, -0.9)), ring((0, 0.385, -0.16), (0, 1, -0.9), 0.034, 0.012)]


HAIR = {
    "Hair_Swept": swept,
    "Hair_Curtain": curtain,
    "Hair_Wolf": wolf,
    "Hair_Mushroom": mushroom,
    "Hair_Hime": hime,
    "Hair_Wavy": wavy,
    "Hair_HalfUp": halfUp,
    "Hair_HighTails": highTails,
    "Hair_SidePony": sidePony,
    "Hair_SideBraid": sideBraid,
    "Hair_Braids": braids,
    "Hair_Drills": drills,
    "Hair_Topknot": topknot,
    "Hair_Chignon": chignon,
    "Hair_ManBun": manBun,
    "Hair_Slick": slick,
    "Hair_Undercut": undercut,
    "Hair_Mohawk": mohawk,
    "Hair_Afro": afro,
    "Hair_Cornrows": cornrows,
}


def under_hat(shape):
    """戴帽子時：帽簷以上的頭髮收進帽子裡（原本那幾頂頭髮的大小，帽子就是照它做的）"""
    fit = np.array([0.219, 0.222, 0.222])
    p = shape.points
    if shape.tuck is not None:
        return np.broadcast_to(shape.tuck, p.shape)
    d = p - CENTER
    far = np.linalg.norm(d / fit, axis=1)
    into = CENTER + d / np.maximum(far, 1)[:, None]
    return (into - p) * step(0.17, 0.25, p[:, 1])[:, None]
