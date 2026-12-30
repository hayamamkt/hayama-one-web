"""碼頭的吊飾小舖：木頭小攤子，條紋遮陽棚，老闆摳摳（build_koko.py）站在櫃檯後面。

    blender -b --factory-startup --python tools/blender/build_koko_shop.py

輸出 public/models/koko_shop.glb。原點在地面正中央、正面朝 +z，寬約 2.6、高約 3。
網站用得到的空節點：
- KokoSpot：摳摳站的位置和大小
- Hook0～Hook5：櫃檯上方的掛鉤，給六種吊飾的樣品
- LampSpot：燈籠，晚上的光從這裡來（燈罩是 lamp_glow 材質）
"""
import math
import pathlib
import random
import sys

import bpy

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from kit import box, cyl, empty, join, mat, mesh_obj, pot, leafy, sphere, text, tube  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parents[2] / "public" / "models" / "koko_shop.glb"

WOOD, WOOD_DARK, WOOD_LIGHT = "#B5804F", "#8A5A3B", "#D9B07A"
WALL, TOP, STRIPE, CREAM = "#6FB9AE", "#E3BE86", "#F0A93B", "#FFF6E4"
GOLD, GOLD_DARK, INK, ROPE, ARROW = "#F2B632", "#B97A1C", "#3A2A22", "#D8C49A", "#E8705F"

W, FRONT, BACK = 2.5, 0.62, -0.78  # 寬、櫃檯正面、後牆的 z
COUNTER = 0.68                     # 櫃檯高
RIDGE, EAVE = 2.42, 2.02           # 屋脊、前簷的高度


def floor_and_walls():
    p = [box(-W / 2 + 0.125 + k * 0.25, -0.05, 0.0, 0.235, 1.62, 0.1, mat((WOOD, WOOD_LIGHT, "#C4915E")[k % 3]), bevel=0.015) for k in range(10)]
    for k in range(10):  # 後牆：一片片直的木板
        p.append(box(-W / 2 + 0.17 + k * 0.24, BACK, 0.1, 0.24, 0.05, 2.0, mat(WALL if k % 2 else "#7CC4B8"), bevel=0.012))
    for s in (-1, 1):
        p += [cyl(s * (W / 2 - 0.04), z, 0.0, 0.055, h, mat(WOOD_DARK), verts=14, bevel=0.012) for z, h in ((FRONT - 0.03, 2.05), (BACK, 2.05))]
        for k in range(5):  # 兩側的矮牆
            p.append(box(s * (W / 2 - 0.04), BACK + 0.16 + k * 0.25, 0.1, 0.05, 0.24, COUNTER - 0.16, mat(WALL if k % 2 else "#7CC4B8"), bevel=0.012))
        p.append(tube([(s * (W / 2 - 0.04), BACK, RIDGE - 0.44, 0.03), (s * (W / 2 - 0.04), -0.1, RIDGE - 0.13, 0.03), (s * (W / 2 - 0.04), FRONT, EAVE - 0.03, 0.03)], mat(WOOD_DARK)))
    return p


def counter():
    p = []
    for k in range(9):
        p.append(box(-W / 2 + 0.2 + k * 0.2625, FRONT - 0.06, 0.08, 0.255, 0.05, COUNTER - 0.1, mat(WOOD if k % 2 else "#C4915E"), bevel=0.014))
    p.append(box(0, FRONT - 0.1, COUNTER - 0.03, W + 0.14, 0.42, 0.075, mat(TOP), bevel=0.028))
    p.append(box(0, FRONT - 0.02, 0.06, W, 0.06, 0.09, mat(WOOD_DARK), bevel=0.015))
    return p


def _circle(n):
    return [2 * math.pi * k / n for k in range(n)]


def roof():
    p, n = [], 10
    x0, z_front, z_back = -W / 2 - 0.12, FRONT + 0.42, BACK - 0.14
    w = -2 * x0 / n
    for k in range(n):
        a, b = x0 + k * w, x0 + (k + 1) * w
        m = mat(STRIPE if k % 2 else CREAM)
        p.append(mesh_obj([(a, z_front, EAVE - 0.08), (b, z_front, EAVE - 0.08), (b, -0.1, RIDGE), (a, -0.1, RIDGE)], [(0, 1, 2, 3)], m, solidify=0.035))
        p.append(mesh_obj([(a, -0.1, RIDGE), (b, -0.1, RIDGE), (b, z_back, RIDGE - 0.36), (a, z_back, RIDGE - 0.36)], [(0, 1, 2, 3)], m, solidify=0.035))
        c, r = (a + b) / 2, w / 2  # 前面垂下來的半圓花邊
        rim = [(c + r * math.cos(q), z_front + 0.005, EAVE - 0.17 - r * 0.8 * math.sin(q)) for q in (math.pi * i / 10 for i in range(11))]
        p.append(mesh_obj([(a, z_front, EAVE - 0.07), (b, z_front, EAVE - 0.07), *rim], [tuple(range(13))[::-1]], m, solidify=0.03))
    p.append(tube([(x0, -0.1, RIDGE + 0.02, 0.035), (0, -0.1, RIDGE + 0.02, 0.035), (-x0, -0.1, RIDGE + 0.02, 0.035)], mat(WOOD_DARK)))
    return p


def sign():
    """屋頂上的招牌：不寫字，用圖案說這攤在做什麼——一張怪物的照片，換一個同一隻怪物的吊飾"""
    z, y = 0.42, RIDGE + 0.07
    mid, front = y + 0.36, z + 0.07
    p = [box(0, z, y, 1.9, 0.09, 0.72, mat(WOOD_DARK), bevel=0.05), box(0, z + 0.035, y + 0.05, 1.78, 0.06, 0.62, mat(CREAM), bevel=0.04)]
    p += [tube([(s * 0.65, z - 0.01, y + 0.1, 0.03), (s * 0.65, z - 0.02, y - 0.28, 0.03)], mat(WOOD_DARK)) for s in (-1, 1)]
    # 照片：拍立得的白框，底邊比較寬
    p += [box(-0.55, front, mid - 0.25, 0.46, 0.03, 0.5, mat("#FFFFFF"), bevel=0.012), box(-0.55, front + 0.012, mid - 0.13, 0.38, 0.02, 0.34, mat("#F6C667"), bevel=0.004)]
    p += slime(-0.55, front + 0.024, mid - 0.09, 0.14)
    # 箭頭
    p += [box(-0.08, front, mid - 0.035, 0.2, 0.035, 0.07, mat(ARROW), bevel=0.01),
          mesh_obj([(0.0, front, mid + 0.11), (0.0, front, mid - 0.11), (0.15, front, mid)], [(0, 1, 2)], mat(ARROW), solidify=0.035)]
    # 吊飾：同一隻怪物，頭上多了圓環
    p += slime(0.54, front, mid - 0.24, 0.19)
    p += [tube([(0.54 + 0.058 * math.cos(a), front + 0.005, mid + 0.17 + 0.058 * math.sin(a), 0.014) for a in _circle(16)], mat(GOLD_DARK), res=4, closed=True),
          box(0.54, front + 0.005, mid + 0.04, 0.07, 0.04, 0.07, mat(GOLD_DARK), bevel=0.012)]
    return p


def slime(x, z, y, r):
    """圖案用的小史萊姆：半圓的身體、兩顆眼睛、一個微笑；y 是底邊"""
    rim = [(x + r * math.cos(a), z, y + r * 0.28 + r * 1.2 * math.sin(a)) for a in (math.pi * k / 16 for k in range(17))]
    rim += [(x - r * 0.8, z, y), (x + r * 0.8, z, y)]
    p = [mesh_obj(rim, [tuple(range(len(rim)))], mat("#58B4D9"), solidify=0.03)]
    p += [sphere(x + s * r * 0.36, z + 0.018, y + r * 0.68, r * 0.105, mat(INK), scale=(1, 0.5, 1.15), seg=12) for s in (-1, 1)]
    p.append(tube([(x - r * 0.17, z + 0.018, y + r * 0.48, r * 0.035), (x, z + 0.018, y + r * 0.39, r * 0.035), (x + r * 0.17, z + 0.018, y + r * 0.48, r * 0.035)], mat(INK)))
    return p


def goods():
    """後牆的層架、櫃檯上的小東西"""
    p = [box(0, BACK + 0.14, 1.5, 2.1, 0.24, 0.05, mat(TOP), bevel=0.015)]
    # 層架：紙箱、玻璃罐裡的圓環、相框
    p += [box(-0.78, BACK + 0.14, 1.55, 0.34, 0.2, 0.22, mat("#CFA676"), bevel=0.015), box(-0.78, BACK + 0.245, 1.6, 0.08, 0.006, 0.12, mat(CREAM)),
          box(-0.72, BACK + 0.14, 1.77, 0.22, 0.17, 0.13, mat("#B98E5E"), rot=0.2, bevel=0.012)]
    for x, c in ((0.62, "#F2857B"), (0.84, "#8A5BE0")):
        p += [cyl(x, BACK + 0.14, 1.55, 0.085, 0.2, mat(c), verts=18, bevel=0.02), cyl(x, BACK + 0.14, 1.75, 0.07, 0.04, mat(WOOD_DARK), verts=18, bevel=0.01)]
    p += [box(-0.36, BACK + 0.09, 1.56, 0.24, 0.03, 0.2, mat(WOOD_DARK), rot=0.06, bevel=0.01), box(-0.36, BACK + 0.108, 1.585, 0.185, 0.006, 0.145, mat("#D9C79A"), rot=0.06)]
    # 小費箱：上面有投幣孔，從來沒開張
    p += [box(0.9, FRONT - 0.12, COUNTER + 0.045, 0.24, 0.18, 0.17, mat("#E8705F"), bevel=0.02),
          box(0.9, FRONT - 0.12, COUNTER + 0.213, 0.11, 0.022, 0.006, mat(INK)),
          text("TIPS", 0.9, FRONT - 0.028, COUNTER + 0.13, 0.085, mat(CREAM), depth=0.004)]
    # 櫃檯鈴
    p += [cyl(-0.85, FRONT - 0.08, COUNTER + 0.045, 0.075, 0.02, mat(WOOD_DARK), verts=20, bevel=0.006), sphere(-0.85, FRONT - 0.08, COUNTER + 0.065, 0.062, mat("#C3CAD6"), scale=(1, 1, 0.8)),
          sphere(-0.85, FRONT - 0.08, COUNTER + 0.125, 0.014, mat(GOLD), seg=10)]
    # 摳摳墊腳的木箱、門口的盆栽
    p += [box(0, -0.12, 0.1, 0.62, 0.5, 0.52, mat(WOOD_LIGHT), bevel=0.02)]
    p += pot(1.5, 0.45, 0.0, 0.17, 0.26) + leafy(1.5, 0.45, 0.26, 0.42)
    return p


def hooks():
    """櫃檯上方的一條繩子，掛六種吊飾的樣品"""
    z, y = FRONT - 0.02, EAVE - 0.18
    pts = [(-W / 2 + 0.05 + k * (W - 0.1) / 6, z, y - 0.1 * (1 - ((k - 3) / 3) ** 2), 0.011) for k in range(7)]
    p = [tube(pts, mat(ROPE))]
    for k, x in enumerate((-1.0, -0.72, -0.44, 0.44, 0.72, 1.0)):  # 正中間空出來，才不會擋到老闆的臉
        hy = y - 0.1 * (1 - (x / 1.2) ** 2)
        p.append(tube([(x + 0.022 * math.cos(a), z, hy - 0.028 + 0.022 * math.sin(a), 0.006) for a in _circle(10)], mat(GOLD), res=3, closed=True))
        empty(f"Hook{k}", x, z, hy - 0.05)
    return p


def lantern():
    x, z, y = 1.12, FRONT + 0.28, EAVE - 0.5
    empty("LampSpot", 0.55, FRONT + 0.35, 1.7)  # 光往中間挪一點，才照得到老闆的臉
    return [tube([(x, z, y + 0.14, 0.008), (x, z, EAVE - 0.02, 0.008)], mat(INK)), sphere(x, z, y, 0.13, mat("#FFE9A8", "lamp_glow", rough=0.3), scale=(1, 1, 1.1), seg=18),
            cyl(x, z, y + 0.12, 0.08, 0.035, mat(WOOD_DARK), verts=16, bevel=0.008), cyl(x, z, y - 0.155, 0.07, 0.03, mat(WOOD_DARK), verts=16, bevel=0.008)]


def main():
    random.seed(7)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    join(floor_and_walls() + counter() + roof() + sign() + goods() + hooks() + lantern(), "bld_koko_shop")
    spot = empty("KokoSpot", 0, -0.08, 0.62)
    spot.scale = (1.15,) * 3  # 摳摳在店裡的大小
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_extras=False, export_texcoords=False, export_animations=False)
    print("SHOP BUILT", sum(len(p.vertices) - 2 for p in bpy.data.objects["bld_koko_shop"].data.polygons), "三角形", OUT.stat().st_size, "bytes")


main()
