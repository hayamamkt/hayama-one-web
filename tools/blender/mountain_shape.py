"""高山的形狀：純數學（不靠 Blender），build_island.py 用它算山的高度。

做法：幾座「尖錐」（高度隨距離線性往下，不是圓頂）用 p 次方和合併，峰與峰之間自然有鞍部和山稜；
再疊上「脊狀噪聲」（1 - |噪聲|）把山坡刻出一道道陡峭的山稜和溝，山越高刻得越深；
最後在山腳用橢圓範圍收回地面。
"""
import math

# 每座峰是 (中心 x, 中心 z, 半寬 x, 半寬 z, 高度)
PEAKS = [
    (5.0, -58.0, 18.0, 14.0, 38.0),    # 主峰
    (-12.0, -55.0, 13.0, 10.0, 28.0),  # 西側的副峰
    (21.0, -54.0, 12.0, 9.0, 25.0),    # 東側的副峰
    (-4.0, -65.0, 11.0, 7.0, 31.0),    # 主峰後面的第二道山稜
    (14.0, -66.0, 10.0, 7.0, 27.0),
]
# 山加厚：南北方向的厚度變成 1.4 倍，南邊（登山面）的山腳位置不動，多出來的往北長（山背面）
THICK = 1.4
PEAKS = [(cx, (cz + rz) - rz * THICK, rx, rz * THICK, ph) for cx, cz, rx, rz, ph in PEAKS]
# 山背面的山體：把一座山做完整、做厚。每一座是 (中心 x, 中心 z, 半寬 x, 半寬 z, 高度, 坡形 p)；
# p 越大山腳越平緩往外攤開（凹形的坡），不會像直線的錐在山腳突然截斷。
# 往北長出幾道山稜（山脊）和中間的溝，山腳慢慢接回平地；最北緣不超過 z = -86（山後的路在 z = -88 以北）
BACK = [
    (2.0, -70.0, 26.0, 15.0, 34.0, 1.5),    # 背面的主山稜：接在主峰後面，整座山的脊梁
    (-17.0, -73.0, 17.0, 12.0, 18.0, 1.4),  # 西北的支稜
    (22.0, -72.0, 17.0, 13.0, 17.0, 1.4),   # 東北的支稜
    (1.0, -78.0, 14.0, 8.0, 14.0, 1.4),    # 背面中央的山鼻子
    (-24.0, -56.0, 17.0, 15.0, 16.0, 1.3),  # 西邊山肩：把西邊的小山丘併進主山（寬、不高、坡緩，不是尖角）
    (30.0, -56.0, 16.0, 15.0, 15.0, 1.3),   # 東邊山肩
]
FOOT_C, FOOT_R = (0.0, -55.0), (80.0, 88.0)  # 整座島的範圍（橢圓）：海岸一帶是 0，往島中心、往北一路升高
PEAK_C, PEAK_R = (0.0, -42.0 - 16.0 * 1.4), (40.0, 16.0 * 1.4)  # 尖峰的範圍：只佔山的中間一小塊
PLATEAU = 10.5  # 高原的高度：緩坡、丘陵、高原都在這個高度以下，尖峰從高原上長出來


def _hash(ix, iz, seed):
    n = (ix * 374761393 + iz * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 32767.5 - 1.0  # -1..1


def noise(x, z, seed=0):
    """平滑的值噪聲，範圍 -1..1"""
    ix, iz = math.floor(x), math.floor(z)
    fx, fz = x - ix, z - iz
    ux, uz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    a, b = _hash(ix, iz, seed), _hash(ix + 1, iz, seed)
    c, d = _hash(ix, iz + 1, seed), _hash(ix + 1, iz + 1, seed)
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uz


def ridged(x, z, seed=0):
    """脊狀噪聲 0..1：值高的地方是一道山稜"""
    total, amp, f, norm = 0.0, 1.0, 1.0, 0.0
    for o in range(3):
        r = 1.0 - abs(noise(x * f, z * f, seed + o))
        total += amp * r * r
        norm += amp
        amp *= 0.5
        f *= 2.1
    return total / norm


def _sstep(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def _warp(x, z):
    # 稍微扭一下座標，外圈和山稜才不會太對稱（像櫻島不規則的外圈）
    return (x + 4.0 * noise(x * 0.05, z * 0.05, 1) + 1.2 * noise(x * 0.16, z * 0.16, 7),
            z + 4.0 * noise(x * 0.05, z * 0.05, 2) + 1.2 * noise(x * 0.16, z * 0.16, 8))


def base(x, z):
    """山腳到高原的連續高度：海邊 → 平地 → 緩坡 → 丘陵 → 高原。沒有分界線，越往山裡越高"""
    wx, wz = _warp(x, z)
    e = math.hypot((wx - FOOT_C[0]) / FOOT_R[0], (wz - FOOT_C[1]) / FOOT_R[1])
    if e >= 1.0:
        return 0.0
    s = _sstep((1.0 - e) / 0.85)
    h = 19.0 * s ** 2.0                       # 平地→緩坡→丘陵：先平緩、越裡面越陡
    h = PLATEAU * math.tanh(h / PLATEAU)      # 高原：爬到頂就慢慢放平
    hills = _sstep((1.0 - e) / 0.3) * (1.0 - _sstep((1.0 - e - 0.65) / 0.3))  # 丘陵帶才有起伏
    h += 1.6 * hills * (noise(x * 0.07, z * 0.07, 11) + 0.4 * noise(x * 0.19, z * 0.19, 12))
    # 高原上的台階：一階一階的平台
    h += 0.7 * s * math.sin(h * 0.9 + 3 * noise(x * 0.1, z * 0.1, 13))
    return max(h, 0.0) * _sstep((1.0 - e) / 0.12)


def alpine(x, z):
    """高原之上的尖峰有多高（岩石、雪線、樹線都看這個）"""
    e = math.hypot((x - PEAK_C[0]) / PEAK_R[0], (z - PEAK_C[1]) / PEAK_R[1])
    if e >= 1.0:
        return 0.0
    wx, wz = _warp(x, z)
    s = 0.0
    for cx, cz, rx, rz, ph in PEAKS:
        d = math.hypot((wx - cx) / rx, (wz - cz) / rz)
        if d < 1.0:
            s += (ph * (1.0 - d) ** 1.05) ** 3
    for cx, cz, rx, rz, ph, p in BACK:
        d = math.hypot((wx - cx) / rx, (wz - cz) / rz)
        if d < 1.0:
            s += (ph * (1.0 - d) ** p) ** 3
    if s <= 0:
        return 0.0
    h = s ** (1.0 / 3.0)
    k = _sstep(h / 12.0)
    r = ridged(wx * 0.10, wz * 0.10, 5)
    h *= 1.0 + k * (0.42 * (r - 0.55)) + 0.05 * noise(x * 0.35, z * 0.35, 9) * k
    h += 0.45 * k * (math.sin(h * 1.7 + 6 * noise(x * 0.12, z * 0.12, 3)) * 0.5)
    return max(h, 0.0) * _sstep((1.0 - e) / 0.35)


def mountain(x, z):
    """整座山的高度（草地之上多高）：山腳到高原的連續升高，加上高原上的尖峰；沒有靠近就是 0"""
    return base(x, z) + alpine(x, z)
