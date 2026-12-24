"""作品陳列館：讀進 assets/museum.glb，擺到島上。模型已經是島上的大小，不用再放大 K 倍"""
import math, pathlib, re
import bpy
from common import B
from kit import mat

GLB = pathlib.Path(__file__).parent / "assets" / "museum.glb"
GLOW = {"window": "#BFE3F2", "window_warm": "#F1E4C4", "lamp_glow": "#FFE9A8"}


def place_museum(x, z, y):
    """回傳 (陳列館, 標籤位置)"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(GLB))
    new = {re.sub(r"\.\d+$", "", o.name): o for o in bpy.data.objects if o not in before}
    building, anchor = new["bld_works"], new["anchor_works"]
    building.name = "bld_works"
    building.location = B(x, z, y)
    # 島上已經有 window 時，讀進來的會變成 window.001，網站就認不得、晚上不亮，所以換回島上那一個
    for slot in building.material_slots:
        name = re.sub(r"\.\d+$", "", slot.material.name)
        if name in GLOW:
            slot.material = mat(GLOW[name], name)
    ax, az, ay = anchor.location.x, -anchor.location.y, anchor.location.z
    bpy.data.objects.remove(anchor)  # build_island 最後會自己建 anchor_works
    return building, (x + ax, z + az, y + ay)


# 圍著陳列館的樹：(離館多遠 x, z, 種類, 大小, 轉角)。z 往前是正，正門在 z = 6.7。
# 前面是矮的：步道兩邊各一棵開花的，再往外各幾棵，中間留給大門；左右各一排；後面兩排，高的松樹在最後面當背景
TREES = [
    (-4.1, 10.6, "blossom", 1.05, 0.8), (4.1, 10.6, "blossom", 1.05, 2.4),
    (-7.6, 9.4, "leafy", 1.2, 0.4), (7.4, 9.4, "leafy", 1.2, 3.3), (-9.0, 6.4, "leafy", 1.25, 2.1),
    (9.9, 10.4, "leafy", 1.25, 5.0), (10.4, 7.0, "blossom", 1.3, 4.1), (12.9, 8.6, "leafy", 1.45, 1.2),
    (-11.2, 2.4, "leafy", 1.6, 0.9), (-11.4, -1.2, "pines", 1.75, 0.0), (-11.0, -4.8, "leafy", 1.9, 4.0),
    (12.3, 3.6, "leafy", 1.6, 2.6), (12.6, 0.0, "pines", 1.75, 1.0), (12.0, -3.8, "leafy", 1.9, 5.5),
    (-8.4, -8.0, "leafy", 2.1, 1.7), (-5.0, -8.3, "leafy", 2.0, 3.8), (-1.7, -8.6, "blossom", 1.9, 0.2),
    (1.7, -8.6, "leafy", 2.0, 2.9), (5.0, -8.3, "leafy", 2.1, 5.2), (8.4, -8.0, "leafy", 2.0, 0.6),
    (-10.4, -11.2, "pines", 2.5, 0.5), (-6.8, -11.6, "pines", 2.7, 1.5), (3.4, -12.0, "pines", 2.6, 2.5),
    (6.8, -11.6, "pines", 2.7, 3.5), (10.4, -11.0, "pines", 2.5, 4.5),
]


def surround(at, plants, trees, templates, height, ok):
    """陳列館周圍補一圈樹。別的植物都種完才補、不抽亂數，所以其他樹都留在原地。
    plants、trees 是 build_nature 的 plants 和 SCENERY["trees"]；ok(樣板, x, z, 大小, 轉角) 說這裡能不能種"""
    n = 0
    every = {t for group in templates.values() for t in group}
    for k, (dx, dz, kind, sc, yaw) in enumerate(TREES):
        x, z = at[0] + dx, at[1] + dz
        tpl = templates[kind][k % len(templates[kind])]
        if any(p[0] in every and math.hypot(x - p[1], z - p[2]) < 2.2 for p in plants) or not ok(tpl, x, z, sc, yaw):
            print("MUSEUM 這棵不種", (dx, dz))
            continue
        y = height(x, z)
        plants.append((tpl, x, z, y, sc, yaw))
        trees.append([x, y + 1.6 * sc, z, 0.95 * sc])
        n += 1
    print("MUSEUM trees", n, "/", len(TREES))
