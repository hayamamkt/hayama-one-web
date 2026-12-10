"""海邊的東西：木棧碼頭、小帆船。葉山的島（build_island.py）和出海騎車的島（build_ride.py）共用。
海平面在高度 0；尺寸、座標規則同 kit.py"""
import math, random
from kit import box, cyl, join, mat, mesh_obj, set_origin, sphere, tube


def build_dock(x, z0, z1):
    """葉山的部屋前面的木棧碼頭：從沙灘筆直伸進海裡，末端加寬成平台，掛兩個救生圈、一盞燈。回傳末端位置"""
    planks = [mat(c) for c in ("#C49A6C", "#B98E5E", "#CFA676")]
    post = mat("#8A5A3B")
    p = []
    n = round((z1 - z0) / 0.34)
    for k in range(n + 1):
        cz = z0 + k * (z1 - z0) / n
        wide = cz > z1 - 1.4  # 末端的平台寬一點
        p.append(box(x + random.uniform(-0.03, 0.03), cz, 0.42, 2.6 if wide else 1.5, 0.3, 0.1, random.choice(planks),
                     rot=random.uniform(-0.02, 0.02), bevel=0.025))
    for s in (-1, 1):  # 兩側的梁
        p.append(box(x + s * 0.62, (z0 + z1) / 2, 0.3, 0.12, z1 - z0, 0.12, post, bevel=0.03))
    for cz in (z0 + 1.2, z0 + 2.8, z1 - 1.3, z1):  # 樁：頭露出板子一截
        half = 1.2 if cz > z1 - 1.4 else 0.7
        for s in (-1, 1):
            p.append(cyl(x + s * half, cz, -1.6, 0.11, 2.3, post, verts=14, bevel=0.03))
            p.append(cyl(x + s * half, cz, 0.68, 0.13, 0.05, mat("#6F4630"), verts=14, bevel=0.02))
    # 救生圈掛在末端兩根樁上
    for s in (-1, 1):
        ring = tube([(x + s * 1.31, z1 - 0.28 * math.cos(a), 0.26 + 0.28 * math.sin(a), 0.06)
                     for a in (2 * math.pi * k / 20 for k in range(21))], mat("#F25C4A" if s < 0 else "#F7F4EE"), res=8)
        p.append(ring)
    # 小燈柱
    pole = mat("#3A3F4A", rough=0.45)
    p += [cyl(x - 1.15, z1 - 1.3, 0.47, 0.04, 1.35, pole, verts=10),
          sphere(x - 1.15, z1 - 1.3, 1.92, 0.13, mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2), seg=14),
          cyl(x - 1.15, z1 - 1.3, 2.02, 0.16, 0.08, pole, r2=0.04, verts=14)]
    return join(p, "dock"), (x - 1.15, 1.92, z1 - 1.3)


def build_boat(x, z, name="mob_boat"):
    """碼頭邊的小帆船（暫定造型）：木頭船身、白色腰線、一根桅杆和三角帆，船頭朝 +z。
    原點在水線中央，網站讓它上下晃、左右搖。name 是物件名稱（葉山的島上可以點，叫 bld_boat）"""
    L, W, H = 3.0, 1.15, 0.62  # 長、寬、船舷高
    RISE = 0.15   # 整艘船往上浮的高度：船舷離水面夠高，海浪加上船身晃動才不會淹進船艙
    FLOOR = 0.12  # 船艙底板的高度（抬高前），把船艙裡穿進來的海面蓋掉
    secs, ring = 16, 12
    verts, faces = [], []
    for i in range(secs + 1):
        t = i / secs * 2 - 1                      # -1 船尾、+1 船頭（朝 +z）
        half = W / 2 * (1 - max(0.0, t) ** 2.2) ** 0.6 * (0.9 if t < -0.85 else 1)
        lift = 0.18 * max(0.0, t) ** 3            # 船頭翹起來
        for j in range(ring + 1):
            a = math.pi * j / ring                # 斷面：半圓從左舷繞過船底到右舷
            verts.append((x - math.cos(a) * max(half, 0.01), z + t * L / 2, 0.25 + lift - math.sin(a) * H * (0.4 + 0.6 * half / (W / 2))))
    for i in range(secs):
        for j in range(ring):
            a, b = i * (ring + 1) + j, (i + 1) * (ring + 1) + j
            faces.append((a, b, b + 1, a + 1))
    stern = [j for j in range(ring + 1)]          # 船尾封板
    faces.append(tuple(reversed(stern)))
    p = [mesh_obj(verts, faces, mat("#B5683F"), solidify=0.05, angle=60)]
    # 船艙底板：每個斷面找出船殼在 FLOOR 高度的左右兩點，連成一塊平的木板（往內縮一點，不要穿出船殼）
    fv = []
    for i in range(secs + 1):
        t = i / secs * 2 - 1
        half = W / 2 * (1 - max(0.0, t) ** 2.2) ** 0.6 * (0.9 if t < -0.85 else 1)
        depth = H * (0.4 + 0.6 * half / (W / 2))
        a = math.asin(min(1.0, (0.25 + 0.18 * max(0.0, t) ** 3 - FLOOR) / depth))
        w = max(0.0, math.cos(a) * half - 0.06)
        fv += [(x - w, z + t * L / 2, FLOOR), (x + w, z + t * L / 2, FLOOR)]
    p.append(mesh_obj(fv, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(secs)], mat("#C9A27A", rough=0.9),
                      solidify=0.03))
    p += [tube([(x - s * (W / 2 * (1 - max(0.0, t) ** 2.2) ** 0.6 * (0.9 if t < -0.85 else 1) + 0.01), z + t * L / 2,
                 0.2 + 0.18 * max(0.0, t) ** 3, 0.045) for t in (k / 10 * 2 - 1 for k in range(11))], mat("#F7F4EE"))
          for s in (-1, 1)]                       # 白色腰線
    p += [box(x, z - 0.4, 0.17, W * 0.85, 0.32, 0.06, mat("#D9B07A"), bevel=0.02),  # 座板
          box(x, z + 0.5, 0.17, W * 0.8, 0.3, 0.06, mat("#D9B07A"), bevel=0.02)]
    # 桅杆、帆桁、三角帆、旗：主帆往右後方張開（不要甩到碼頭上）（吃風的樣子），從鏡頭看得到整面帆
    mx, mz = x, z + 0.25
    wood = mat("#8A5A3B")
    swing = 0.75                                  # 帆桁往外甩的角度
    bx, bz = mx + 1.35 * math.sin(swing), mz - 1.35 * math.cos(swing)
    p += [cyl(mx, mz, -0.1, 0.045, 3.0, wood, verts=12),
          tube([(mx, mz, 0.8, 0.035), (bx, bz, 0.8, 0.03)], wood)]
    belly = (mx + bx) / 2 + 0.12, (mz + bz) / 2 + 0.1  # 帆中間鼓起來一點
    p.append(mesh_obj([(mx, mz, 2.8), (mx, mz, 0.86), (bx, bz, 0.84), (belly[0], belly[1], 1.5)],
                      [(0, 1, 3), (1, 2, 3)], mat("#FFF8EC", rough=0.7), solidify=0.03, angle=80))
    p.append(mesh_obj([(mx, mz + 0.06, 2.6), (mx, mz + 0.06, 0.95), (x - 0.4, z + 1.25, 0.62)],
                      [(0, 1, 2)], mat("#9FD3C7", rough=0.7), solidify=0.03))
    p.append(mesh_obj([(mx, mz, 3.0), (mx, mz, 2.74), (mx + 0.35, mz - 0.35, 2.87)], [(0, 1, 2)],
                      mat("#7B4DFF", rough=0.5), solidify=0.03))
    boat = join(p, name)
    boat.location.z += RISE                       # Blender 的上方是 z
    return set_origin(boat, x, z, 0.0)
