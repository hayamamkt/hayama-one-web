"""高山的形狀：純數學（不靠 Blender），build_island.py 用它算山的高度。

做法：幾座「尖錐」（高度隨距離線性往下，不是圓頂）用 p 次方和合併，峰與峰之間自然有鞍部和山稜；
再疊上「脊狀噪聲」（1 - |噪聲|）把山坡刻出一道道陡峭的山稜和溝，山越高刻得越深；
最後在山腳用橢圓範圍收回地面。
"""
import math

# 每座峰是 (中心 x, 中心 z, 半寬 x, 半寬 z, 高度)
PEAKS = [
    (5.0, -58.0, 18.0, 14.0, 44.0),    # 主峰
    (-12.0, -55.0, 13.0, 10.0, 28.0),  # 西側的副峰
    (21.0, -54.0, 12.0, 9.0, 25.0),    # 東側的副峰
    (-4.0, -65.0, 11.0, 7.0, 31.0),    # 主峰後面的第二道山稜
    (14.0, -66.0, 10.0, 7.0, 27.0),
    (-27.0, -49.0, 9.0, 7.0, 12.0),    # 兩側山腳的小山丘
    (30.0, -47.0, 9.0, 7.0, 11.0),
]
FOOT_C, FOOT_R = (0.0, -54.0), (38.0, 18.5)  # 山腳的範圍（橢圓）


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


def mountain(x, z):
    """高山的高度（草地之上多高）；沒有靠近就是 0"""
    e = math.hypot((x - FOOT_C[0]) / FOOT_R[0], (z - FOOT_C[1]) / FOOT_R[1])
    if e >= 1.0:
        return 0.0
    # 稍微扭一下座標，山稜才不會太對稱
    wx = x + 3.0 * noise(x * 0.06, z * 0.06, 1)
    wz = z + 3.0 * noise(x * 0.06, z * 0.06, 2)
    s = 0.0
    top = 0.0
    for cx, cz, rx, rz, ph in PEAKS:
        d = math.hypot((wx - cx) / rx, (wz - cz) / rz)
        if d < 1.0:
            f = ph * (1.0 - d) ** 1.05
            s += f ** 3
            top = max(top, ph)
    if s <= 0:
        return 0.0
    h = s ** (1.0 / 3.0)
    # 山稜和溝：山越高刻得越深；山腳幾乎不動
    k = _sstep(h / 12.0)
    r = ridged(wx * 0.10, wz * 0.10, 5)
    h *= 1.0 + k * (0.42 * (r - 0.55)) + 0.05 * noise(x * 0.35, z * 0.35, 9) * k
    # 岩層：山坡上一階一階的小崖（很淺）
    h += 0.45 * k * (math.sin(h * 1.7 + 6 * noise(x * 0.12, z * 0.12, 3)) * 0.5)
    h *= _sstep((1.0 - e) / 0.30)
    return max(h, 0.0)
