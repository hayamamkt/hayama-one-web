"""摳摳：碼頭吊飾小舖的老闆，一隻很愛錢的小猴子。造型和動畫都在這裡用程式捏，直接輸出網站用的模型。

    blender -b --factory-startup --python tools/blender/build_koko.py

輸出 public/models/mobs/koko.glb，約定跟其他島民一樣（見 build_mobs.py）：
- 原點在腳底、臉朝 +Z，身高約 1；名字以 Line 結尾的是描邊外殼
- 眼睛 FaceNormal（平常）、FaceHappy（笑瞇）和嘴巴 MouthHalf、MouthOpen 由動畫自己切換
- 動畫：idle、talk（講話，可以重複播）、entrance（從櫃檯底下跳出來）、give（從斜背的錢袋掏出吊飾）、
  tidy（側身整理架子，背後的「金」會露出來，5 秒）
- 空節點 Charm 在右手上：give 播到 GIVE_SHOW 秒以後，網站把吊飾掛在這裡；Bell 是鈴鐺

座標用 (x, y, z)：y 向上、z 向前，跟網站一樣。每個零件都以自己的關節為原點來捏。
"""
import math
import pathlib
import sys

import bpy
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from common import hex_rgba  # noqa: E402

BADGE = pathlib.Path(__file__).resolve().parent / "assets" / "koko_badge.png"  # koko_badge.py 畫的
OUT = pathlib.Path(__file__).resolve().parents[2] / "public" / "models" / "mobs" / "koko.glb"

FUR, FUR_DARK, SKIN, SKIN_DARK = "#B8703F", "#7A4326", "#FFD8AE", "#EDB085"
VEST, TRIM, STRAP, POUCH, POUCH_DARK = "#F5123F", "#FFF1D6", "#8C5630", "#EFDDB2", "#C9AC78"
CORD = "#D8322E"
NAMED = {VEST: "Outfit", TRIM: "OutfitTrim"}  # 網站照星期幾換顏色的材質（koko-outfits.ts），預設是星期一
BRASS, BRASS_WORN, RUST = "#AD8538", "#8A5F30", "#6E4530"  # 做舊的黃銅、磨損、鏽色
INK, MOUTH, TONGUE, WHITE = "#1D1512", "#5A1F22", "#F0787A", "#FFFFFF"
LINE = "#1D1512"
LINE_WIDTH = 0.007


# ---------------------------------------------------------------- 捏形狀：每個函式回傳（頂點, 面）

def smooth_path(points, n):
    """一串控制點（可以帶半徑）連成平滑曲線（Catmull-Rom），取 n + 1 個點"""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for s in np.linspace(0, len(p) - 3, n + 1):
        i = min(int(s), len(p) - 4)
        t = s - i
        a, b, c, d = p[i : i + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return np.array(out)


def skin_rings(rings, start=None, end=None):
    """一圈一圈的點接成表面；start、end 是兩端收尾的頂點"""
    k = len(rings[0])
    verts = [v for r in rings for v in r]
    faces = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j)
             for i in range(len(rings) - 1) for j in range(k)]
    if start is not None:
        verts.append(start)
        faces += [((j + 1) % k, j, len(verts) - 1) for j in range(k)]
    if end is not None:
        verts.append(end)
        b = (len(rings) - 1) * k
        faces += [(b + j, b + (j + 1) % k, len(verts) - 1) for j in range(k)]
    return np.array(verts), faces


def tube(points, sides=10, n=None, caps=True):
    """沿著 [(x, y, z, 半徑)] 的圓管，兩端是圓頭"""
    p = smooth_path(points, n or 4 * (len(points) - 1))
    c, r = p[:, :3], np.maximum(p[:, 3], 1e-4)
    tan = np.gradient(c, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    u = np.cross(tan[0], (0, 0, 1) if abs(tan[0][2]) < 0.9 else (1, 0, 0))
    rings, frames = [], []
    for t in tan:  # 沿路帶著同一個方向走，管子才不會扭
        u = u - t * np.dot(u, t)
        u /= np.linalg.norm(u)
        frames.append((u, np.cross(t, u)))
    ang = np.linspace(0, 2 * math.pi, sides, endpoint=False)

    def ring(i, radius, shift=0.0):
        a, b = frames[i]
        return [c[i] + tan[i] * shift + radius * (math.cos(q) * a + math.sin(q) * b) for q in ang]

    dome = [math.radians(d) for d in (65, 35)]
    if caps:
        rings += [ring(0, r[0] * math.cos(d), -r[0] * math.sin(d)) for d in dome]
    rings += [ring(i, r[i]) for i in range(len(c))]
    if caps:
        rings += [ring(-1, r[-1] * math.cos(d), r[-1] * math.sin(d)) for d in reversed(dome)]
        return skin_rings(rings, c[0] - tan[0] * r[0], c[-1] + tan[-1] * r[-1])
    return skin_rings(rings)


def ring(center, radius, thick, sides=20, tilt=0.0, squash=1.0):
    """平放的圓環；tilt 是往前傾的角度"""
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    rings = []
    for q in a:
        hub = np.array((math.sin(q), 0, math.cos(q) * squash))
        rings.append([hub * radius + thick * (math.cos(w) * hub + math.sin(w) * np.array((0, 1, 0)))
                      for w in np.linspace(0, 2 * math.pi, 8, endpoint=False)])
    v, f = skin_rings(rings + [rings[0]])
    return turn(v, x=tilt) + center, f


def ball(center, size, seg=16, power=2.0, turned=None):
    """橢圓球；power 大於 2 會方一點、扁一點"""
    e = 2 / power

    def sp(v):
        return math.copysign(abs(v) ** e, v)

    rows = max(6, seg // 2)
    rings = [[(sp(math.sin(t)) * sp(math.cos(q)), sp(math.cos(t)), -sp(math.sin(t)) * sp(math.sin(q)))
              for q in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
             for t in np.linspace(math.pi, 0, rows + 1)[1:-1]]
    v, f = skin_rings(rings, (0, -1, 0), (0, 1, 0))
    v = v * size
    return (turn(v, **turned) if turned else v) + center, f


def lathe(profile, sides=20, depth=1.0):
    """轉出來的形狀：[(半徑, 高度)] 由下往上；depth 是前後壓扁的比例。半徑 0 的一端會封起來"""
    q = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    start = (0, profile[0][1], 0) if profile[0][0] == 0 else None
    end = (0, profile[-1][1], 0) if profile[-1][0] == 0 else None
    return skin_rings([[(r * math.cos(a), y, -r * depth * math.sin(a)) for a in q] for r, y in profile if r > 0], start, end)


def patch(center, reach, surface, lift, rings=8, sides=48):
    """貼在曲面上的一塊：reach(角度) 是外框多遠，surface(x, y) 是曲面的 z，lift 是浮起多高；最外圈直直插進曲面裡，邊緣才乾淨"""
    q = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    cx, cy = center

    def at(a, t):
        x, y = cx + t * reach(a) * math.cos(a), cy + t * reach(a) * math.sin(a)
        return x, y, surface(x, y) + (lift if t < 1 else -0.012)

    loops = [[at(a, t) for a in q] for t in (1, *(np.linspace(0.985, 0, rings + 1)[:-1] ** 0.8))]
    return skin_rings(loops, end=at(0, 0))


def turn(v, x=0.0, y=0.0, z=0.0):
    """依序繞 x、y、z 軸轉（弧度）"""
    for a, (i, j) in ((x, (1, 2)), (y, (2, 0)), (z, (0, 1))):
        if a:
            v = np.array(v, float)
            c, s = math.cos(a), math.sin(a)
            v[:, i], v[:, j] = c * v[:, i] - s * v[:, j], s * v[:, i] + c * v[:, j]
    return np.array(v, float)


def flip(shape):
    return shape[0], [tuple(reversed(f)) for f in shape[1]]


# ---------------------------------------------------------------- Blender 物件

_mats = {}


def material(color):
    if color not in _mats:
        m = bpy.data.materials.new(NAMED.get(color, "Koko" + color.lstrip("#")))
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = hex_rgba(color)
        bsdf.inputs["Roughness"].default_value = 0.8
        _mats[color] = m
    return _mats[color]


def link(name, data, parent, at=(0, 0, 0)):
    o = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    o.location = (at[0], -at[2], at[1])
    return o


def joint(name, parent, at=(0, 0, 0)):
    return link(name, None, parent, at)


def to_mesh(name, shapes, parent):
    """[(形狀, 顏色)] 併成一個網格，同色共用材質"""
    verts, faces, slots, colors = [], [], [], []
    for (v, f), color in shapes:
        if color not in colors:
            colors.append(color)
        base = len(verts)
        verts += [(p[0], -p[2], p[1]) for p in v]
        faces += [tuple(base + i for i in q) for q in f]
        slots += [colors.index(color)] * len(f)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for c in colors:
        me.materials.append(material(c))
    me.polygons.foreach_set("material_index", slots)
    me.polygons.foreach_set("use_smooth", [True] * len(faces))
    me.update()
    return link(name, me, parent)


def part(name, shapes, parent, outline=()):
    """一個零件；outline 是要描邊的形狀：往外撐一層、面朝內，網站只畫正面就成了輪廓線"""
    to_mesh(name, shapes, parent)
    hulls = []
    for v, f in outline:
        n = np.zeros_like(np.array(v, float))
        for q in f:
            face = np.cross(v[q[1]] - v[q[0]], v[q[2]] - v[q[0]])
            for i in q:
                n[i] += face
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
        hulls.append((flip((v + n * LINE_WIDTH, f)), LINE))
    if hulls:
        to_mesh(name + "Line", hulls, parent)


# ---------------------------------------------------------------- 身體

def body_r(y):
    """身體的半徑（以 Body 關節為原點，y 從胯下 -0.07 到脖子 0.31）"""
    ys = (-0.07, -0.03, 0.03, 0.10, 0.18, 0.25, 0.31)
    rs = (0.075, 0.135, 0.165, 0.166, 0.142, 0.115, 0.095)
    return float(np.interp(y, ys, rs))


DEPTH = 0.92


def wrap(y_top, y_bot, half, off, nu=40, nv=12, thick=0.01):
    """從背後包過來的布：half(v) 是每個高度往兩邊包幾度，off(v) 是離身體多遠；有厚度"""
    def sheet(extra):
        rows = []
        for v in np.linspace(0, 1, nv + 1):
            y = y_top + (y_bot - y_top) * v
            row = []
            for u in np.linspace(-1, 1, nu + 1):
                a = math.pi + math.radians(half(v)) * u
                r = body_r(y) + off(v) + extra
                row.append((r * math.sin(a), y, r * DEPTH * math.cos(a)))
            rows.append(row)
        return rows

    front, back = sheet(thick), sheet(0.0)
    # 正面、背面接成一圈一圈，上下封口
    loops = [f + b[::-1] for f, b in zip(front, back)]
    v, f = skin_rings(loops[::-1])
    k, m = len(loops[0]), nu + 1
    last = len(loops) - 1
    for row, up in ((0, False), (last, True)):
        base = row * k
        for i in range(nu):
            q = (base + i, base + i + 1, base + k - 2 - i, base + k - 1 - i)
            f.append(q if up else q[::-1])
    return v, f


def build_body(root):
    body = joint("Body", root, (0, 0.2, 0))
    ys = np.linspace(-0.07, 0.31, 14)
    torso = lathe([(0, -0.09)] + [(body_r(y), y) for y in ys] + [(0, 0.33)], 24, DEPTH)
    part("BodyMesh", [(torso, FUR)], body, [torso])

    # 短背心：前面敞開，領口和下襬往兩邊圓圓地收
    top, bottom = 0.285, 0.005

    def opening(v):  # 每個高度前面空出幾度
        return 17 + 24 * max(0, 1 - v / 0.4) ** 1.5 + 20 * max(0, (v - 0.72) / 0.28) ** 2

    def loose(v):
        return 0.009 + 0.012 * v

    cloth = wrap(top, bottom, lambda v: 180 - opening(v), loose)
    edge = [_on_body(opening(v), top + (bottom - top) * v, loose(v) + 0.007) for v in np.linspace(0, 1, 9)]
    hem = [_on_body(a, bottom, loose(1) + 0.007) for a in np.linspace(opening(1), 360 - opening(1), 17)[1:-1]]
    border = [(*q, 0.0065) for q in edge + hem + [(-x, y, z) for x, y, z in reversed(edge)]]
    buttons = [ball(_on_body(opening(v) + 9, top + (bottom - top) * v, loose(v) + 0.012), (0.011, 0.011, 0.008), 10) for v in (0.5, 0.72)]
    part("Vest", [(cloth, VEST), (tube(border, 8, 96), TRIM)] + [(b, TRIM) for b in buttons], body, [cloth])
    build_badge(body, lambda y: loose((top - y) / (top - bottom)))
    build_pouch(body)
    # 鈴鐺的繩子：前面低、後面高，鬆鬆地掛在背心外面
    cord = [_on_body(a, 0.268 - 0.034 * math.cos(math.radians(a)), 0.034 + 0.044 * max(0, math.cos(math.radians(a))) ** 2) + (0.013,) for a in range(0, 361, 30)]
    loop = tube(cord, 10, 36)
    part("Cord", [(loop, CORD)], body, [loop])  # 描邊把紅繩和週一的紅背心分開
    return body


def build_badge(body, off, middle=0.142, half=0.092, n=10):
    """背後的圓圈「金」：一小片貼著布的網格加一張小貼圖，看起來像刺繡（off(y) 是布離身體多遠）"""
    grid = np.linspace(-1, 1, n + 1)
    verts, uvs = [], []
    for v in grid:
        y = middle + half * v
        r = body_r(y) + off(y) + 0.0125
        for u in grid:
            a = math.pi + half * u / r
            verts.append((r * math.sin(a), y, r * DEPTH * math.cos(a)))
            uvs.append((u / 2 + 0.5, v / 2 + 0.5))
    k = n + 1
    faces = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n) for j in range(n)]
    o = to_mesh("Badge", [((verts, faces), "#FFFFFF")], body)
    layer = o.data.uv_layers.new(name="UVMap")
    for loop, at in zip(o.data.loops, layer.data):
        at.uv = uvs[loop.vertex_index]
    m = o.data.materials[0] = bpy.data.materials.new("Badge")
    m.use_nodes = True
    nodes, wires = m.node_tree.nodes, m.node_tree.links
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(BADGE))
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.8
    wires.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    wires.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])


def build_pouch(body):
    """斜背的小錢袋：背帶從左肩繞到右前腰，吊飾都從這裡掏出來。
    背後那段從兩邊袖口鑽進背心裡，才不會擋到「金」"""
    strap = [_on_body(a, y, off) + (0.0095,) for a, y, off in (
        (-42, 0.045, 0.04), (-15, 0.115, 0.024), (15, 0.185, 0.022), (45, 0.255, 0.024), (75, 0.275, 0.016), (100, 0.25, -0.006), (140, 0.2, -0.006),
        (180, 0.15, -0.006), (225, 0.095, -0.006), (260, 0.05, -0.004), (290, 0.04, 0.03), (318, 0.045, 0.04))]
    x, y, z = _on_body(-42, -0.012, 0.05)
    face = math.radians(-42)

    def place(shape):
        return turn(shape[0], y=face) + (x, y, z), shape[1]

    sack = lathe([(0, -0.056), (0.03, -0.054), (0.052, -0.036), (0.059, -0.01), (0.052, 0.016), (0.034, 0.034), (0.026, 0.042),
                  (0.034, 0.054), (0.04, 0.062), (0.032, 0.062), (0.02, 0.046), (0, 0.044)], 20, 0.82)
    knot = ring((0, 0.041, 0), 0.029, 0.006, 18, squash=0.85)
    part("Pouch", [(tube(strap, 8, 60), STRAP), (place(sack), POUCH), (place(knot), POUCH_DARK)],
         body, [place(sack)])


def _on_body(deg, y, off):
    """身體表面上的一點：deg 是從正前方往角色左手邊轉幾度"""
    a, r = math.radians(deg), body_r(y) + off
    return r * math.sin(a), y, r * DEPTH * math.cos(a)


def build_bell(body):
    """脖子上的大鈴鐺：做舊的黃銅圓鈴，中間一圈凸邊，上半有星形鏤空，下半有圓頭的開口"""
    bell = joint("Bell", body, (0, 0.221, 0.198))
    size, mid = 0.058, -0.083  # 圓鈴的半徑、中心高度
    ringlet = ring((0, 0, 0), 0.013, 0.0035, 16)
    ringlet = turn(ringlet[0], x=math.pi / 2) + (0, 0.002, 0), ringlet[1]
    neck = lathe([(0, -0.028), (0.016, -0.028), (0.013, -0.018), (0.009, -0.011), (0, -0.01)], 14)
    globe = ball((0, mid, 0), (size,) * 3, 24)
    rim = ring((0, mid, 0), size + 0.006, 0.006, 28)

    def surface(x, y):
        return math.sqrt(max(0.0, size**2 - x * x - (y - mid) ** 2))

    def star(a):  # 五角星的外框，尖角朝上
        k = (a - math.pi / 2) % (2 * math.pi / 5)
        k = min(k, 2 * math.pi / 5 - k)
        tip, dent = 0.0225, 0.0095
        return tip * dent * math.sin(math.pi / 5) / (tip * math.sin(k) + dent * math.sin(math.pi / 5 - k))

    def oval(w, h):
        return lambda a: 1 / math.hypot(math.cos(a) / w, math.sin(a) / h)

    shapes = [(ringlet, RUST), (neck, RUST), (globe, BRASS), (rim, RUST)]
    shapes += [(patch(at, oval(*wh), surface, 0.0008, 4, 20), BRASS_WORN)
               for at, wh in (((-0.027, mid + 0.017), (0.011, 0.007)), ((0.024, mid - 0.02), (0.013, 0.008)), ((-0.02, mid - 0.027), (0.009, 0.005)))]
    shapes.append((patch((0, mid + 0.0285), star, surface, 0.0015, 6, 60), INK))
    for k in range(4):  # 開口：上端圓圓的，一路裂到底
        for at, wh in (((0, mid - 0.021), (0.0076, 0.0076)), ((0, mid - 0.037), (0.0034, 0.0185))):
            v, f = patch(at, oval(*wh), surface, 0.0015, 4, 20)
            shapes.append(((turn(v, y=k * math.pi / 2), f), INK))
    part("BellMesh", shapes, bell, [globe, neck, rim])


# ---------------------------------------------------------------- 頭

FACES = ("FaceNormal", "FaceHappy")
MOUTHS = ("MouthHalf", "MouthOpen")  # 都不顯示就是閉著嘴笑
HEAD = (0.35, 0.245, 0.255)  # 又扁又寬
POWER = 2.35


def face_z(x, y):
    """臉的表面（頭的座標）：頭的曲面加上微微鼓起來的嘴巴"""
    k = 1 - abs(x / HEAD[0]) ** POWER - abs(y / HEAD[1]) ** POWER
    return HEAD[2] * max(k, 0.0) ** (1 / POWER) + 0.016 * math.exp(-((x / 0.14) ** 2) - ((y + 0.09) / 0.08) ** 2)


def on_face(pts, r, lift=0.0):
    return [(x, y, face_z(x, y) + lift, r) for x, y in pts]


def mask(a):
    """臉的外框：兩隻眼睛各一個圓、底下一個寬寬的腮幫子，平滑地融在一起"""
    def ray(cx, cy, rx, ry):
        dx, dy = math.cos(a) / rx, math.sin(a) / ry
        ox, oy = -cx / rx, -cy / ry
        A, H, C = dx * dx + dy * dy, dx * ox + dy * oy, ox * ox + oy * oy - 1
        return (-H + math.sqrt(max(0, H * H - A * C))) / A

    return sum(ray(*e) ** 9 for e in ((-0.118, 0.045, 0.136, 0.115), (0.118, 0.045, 0.136, 0.115), (0, -0.055, 0.252, 0.12))) ** (1 / 9)


def build_head(body):
    neck = joint("Head", body, (0, 0.27, 0.005))
    head = joint("HeadMid", neck, (0, 0.225, 0.015))
    skull = ball((0, 0, 0), HEAD, 40, POWER)
    # 頭頂一撮翹毛、臉頰兩邊的毛
    tuft = [tube([(0.0, 0.225, 0.02, 0.034), (x * 0.6, 0.285, 0.03 + z, 0.026), (x, 0.335 + h, 0.055 + z, 0.006)], 8)
            for x, z, h in ((-0.075, 0.0, -0.02), (0.0, -0.03, 0.02), (0.08, 0.015, -0.03))]
    cheeks = [tube([(s * 0.27, y, 0.03, 0.03), (s * (0.325 + dx), y - 0.03, 0.035, 0.02), (s * (0.365 + dx), y - 0.03 + up, 0.035, 0.004)], 8)
              for s in (-1, 1) for y, dx, up in ((-0.12, 0.0, 0.0), (-0.165, -0.035, -0.012))]
    face = patch((0, -0.03), mask, face_z, 0.006, 14, 72)
    part("HeadMesh", [(skull, FUR), (face, SKIN)] + [(t, FUR) for t in tuft + cheeks], head, [skull, *tuft, *cheeks])
    build_ears(head)
    build_faces(head)


def build_ears(head):
    """外面深、裡面淺的大耳朵，貼在頭的兩側"""
    for name, s in (("EarL", 1), ("EarR", -1)):
        ear = joint(name, head, (s * 0.325, -0.01, 0.0))
        cup = lathe([(0, -0.045), (0.05, -0.038), (0.088, -0.012), (0.1, 0.014), (0.093, 0.028), (0.078, 0.026), (0.066, 0.008), (0, -0.02)], 28)
        inner = lathe([(0.079, 0.026), (0.068, 0.0135), (0.04, 0.005), (0, 0.003)], 28)
        place = lambda sh: (turn(sh[0], x=math.pi / 2, y=s * 0.42) * (1, 1.06, 1) + (s * 0.07, 0, 0), sh[1])  # noqa: E731
        part(name + "Mesh", [(place(cup), FUR), (place(inner), SKIN_DARK)], ear, [place(cup)])


EYE = (0.146, 0.014)  # 眼睛離中線多遠、多高：分得很開，比嘴巴高一些
# 微笑的右半邊：從中間的尖角往下彎，嘴角再翹回跟尖角一樣高
SMILE = [(0, -0.046), (0.028, -0.076), (0.06, -0.092), (0.095, -0.08), (0.12, -0.046)]


def build_faces(head):
    """眼睛兩種（一次顯示一種）、嘴巴一道 ω 形的微笑；講話時下巴從中間往下開一個 U 形小嘴"""
    normal, happy, half, wide = (joint(n, head) for n in (*FACES, *MOUTHS))
    ex, ey = EYE
    # 左右分開畫，中間的尖角才不會被磨圓
    part("Smile", [(tube(on_face([(s * x, y) for x, y in SMILE], 0.0056, 0.002), 8, 24), INK) for s in (-1, 1)], head)
    part("Half", open_mouth(0.038, -0.117), half)
    part("Open", open_mouth(0.046, -0.15), wide)

    # 平常：小小的黑圓眼
    beads = []
    for s in (-1, 1):
        z = face_z(ex, ey)
        beads += [(ball((s * ex, ey, z), (0.023, 0.0235, 0.014), 18, turned={"y": s * 0.4}), INK),
                  (ball((s * ex - 0.006, ey + 0.008, z + 0.0125), (0.0054, 0.0054, 0.003), 10), WHITE)]
    part("Normal", beads, normal)

    # 開心：眼睛笑成兩道彎
    arc = ((-0.034, -0.014), (-0.02, 0.01), (0, 0.019), (0.02, 0.01), (0.034, -0.014))
    part("Happy", [(tube(on_face([(s * ex + dx, ey + dy) for dx, dy in arc], 0.0075, 0.003), 8, 20), INK) for s in (-1, 1)], happy)


def open_mouth(w, bottom):
    """張開的嘴：上緣就是微笑那條線，兩邊從 ±w 往下收成 U 形，底部在 bottom；裡面有舌頭"""
    line = smooth_path(SMILE, 40)

    def smile(x):
        return np.interp(abs(x), line[:, 0], line[:, 1])

    def jaw(x):
        return bottom + (smile(w) - bottom) * abs(x / w) ** 2.4

    def tongue(x):
        return bottom + 0.42 * (smile(w) - bottom) * (1 - 0.5 * (x / w) ** 2)

    def fill(top, half, lift):  # top 到下巴之間填滿
        xs, rows = np.linspace(-half, half, 25), 7
        verts = [(x, y, face_z(x, y) + lift) for x in xs for y in np.linspace(jaw(x), max(top(x), jaw(x)), rows)]
        faces = [(i * rows + k, (i + 1) * rows + k, (i + 1) * rows + k + 1, i * rows + k + 1) for i in range(24) for k in range(rows - 1)]
        return np.array(verts), faces

    lip = tube(on_face([(x, jaw(x)) for x in np.linspace(-w, w, 13)], 0.0052, 0.002), 8, 36)
    return [(fill(smile, w, 0.0085), MOUTH), (fill(tongue, w * 0.78, 0.0095), TONGUE), (lip, INK)]


# ---------------------------------------------------------------- 手、腳、尾巴

UPPER = 0.105


def build_limbs(root, body):
    """短短胖胖，沒有手指"""
    for side, s in (("L", 1), ("R", -1)):
        arm = joint("Arm" + side, body, (s * 0.105, 0.235, 0.0))
        fore = joint("Fore" + side, arm, (0, -UPPER, 0))
        upper = tube([(0, 0, 0, 0.041), (0, -UPPER, 0, 0.043)], 14, 3)
        low = tube([(0, 0, 0, 0.043), (0, -0.075, 0, 0.044)], 14, 3)
        hand = ball((0, -0.112, 0.003), (0.05, 0.05, 0.046), 16, 2.2)
        part(f"Arm{side}Mesh", [(upper, FUR)], arm, [tube([(0, 0, 0, 0.041), (0, -UPPER, 0, 0.043)], 14, 3, caps=False)])
        part(f"Fore{side}Mesh", [(low, FUR), (hand, SKIN)], fore, [low, hand])
        leg = joint("Leg" + side, root, (s * 0.085, 0.17, 0.0))
        thigh = tube([(0, 0.02, 0, 0.066), (s * 0.008, -0.1, 0.004, 0.056)], 14, 3)
        foot = ball((s * 0.012, -0.122, 0.036), (0.066, 0.048, 0.095), 18, 2.3)
        part(f"Leg{side}Mesh", [(thigh, FUR), (foot, SKIN)], leg, [thigh, foot])
    joint("Charm", bpy.data.objects["ForeR"], (0, -0.17, 0.02))


TAIL = [(0, 0, 0), (0.06, -0.05, -0.08), (0.17, -0.05, -0.14), (0.29, 0.02, -0.15), (0.37, 0.13, -0.13), (0.375, 0.26, -0.12),
        (0.31, 0.345, -0.12), (0.235, 0.325, -0.12), (0.225, 0.26, -0.12), (0.27, 0.235, -0.12)]
TAIL_PARTS = 7


def build_tail(body):
    """又細又長的尾巴，從背後繞到旁邊再捲起來；分成幾節，一節接一節地晃"""
    path = smooth_path(TAIL, TAIL_PARTS * 6)
    parent, origin = body, np.array((0.0, -0.02, -0.135))
    parent = joint("Tail0", body, origin)
    for k in range(TAIL_PARTS):
        seg = path[k * 6 : k * 6 + 7]
        if k:
            parent = joint(f"Tail{k}", parent, seg[0] - path[(k - 1) * 6])
        pts = [(*(p - seg[0]), 0.026 - 0.008 * (k * 6 + i) / len(path)) for i, p in enumerate(seg)]
        last = k == TAIL_PARTS - 1
        part(f"Tail{k}Mesh", [(tube(pts, 10, 6), FUR_DARK if last else FUR)], parent, [tube(pts, 10, 6, caps=last)])


# ---------------------------------------------------------------- 動畫

FPS = 30
STEP = 2  # 每幾格打一個影格
D = math.pi / 180
GIVE_SHOW = 1.5  # give 播到這裡，吊飾已經在手上；音效 pull 早 0.55 秒放，最亮的一下剛好對上


def ease(t, a, b):
    """t 從 a 到 b 時，0 平滑地變成 1"""
    k = min(1.0, max(0.0, (t - a) / (b - a)))
    return k * k * (3 - 2 * k)


def hold(t, a, b, c, d):
    """a→b 進場、b→c 停著、c→d 退場"""
    return ease(t, a, b) * (1 - ease(t, c, d))


def mix(a, b, k):
    return tuple(p + (q - p) * k for p, q in zip(a, b))


# 每個動作回傳（姿勢, 眼睛, 嘴巴張多開 0～1），姿勢是 {關節: {"r": (前後, 左右, 扭) 度數, "p": 位移, "s": 縮放}}；
# r 的前後：正的往前抬；左右：正的往角色左手邊（+x）；扭：正的轉向角色左手邊
def rest(t):
    """站著呼吸、搖尾巴"""
    w = 2 * math.pi * t / 4
    b = math.sin(w * 2)
    pose = {
        "Body": {"s": (1 + 0.008 * b, 1 + 0.014 * b, 1 + 0.008 * b)},
        "Head": {"r": (1.5 * math.sin(w * 2 - 0.6), 3 * math.sin(w), 0)},
        "ArmL": {"r": (6, 38 + 3 * b, 0)}, "ForeL": {"r": (18, -8, 0)},
        "ArmR": {"r": (6, -38 - 3 * b, 0)}, "ForeR": {"r": (18, 8, 0)},
        "Bell": {"r": (0, 4 * math.sin(w - 0.5), 0)},
        "EarL": {"r": (0, 0, 0)}, "EarR": {"r": (0, 0, 0)},
        "All": {}, "LegL": {}, "LegR": {},
    }
    for k in range(TAIL_PARTS):
        pose[f"Tail{k}"] = {"r": (0, 4.5 * math.sin(w - k * 0.55), 3 * math.sin(w - k * 0.55))}
    return pose


def blend(pose, joint_name, k, r=None, p=None, s=None):
    j = pose[joint_name]
    for key, val, base in (("r", r, (0, 0, 0)), ("p", p, (0, 0, 0)), ("s", s, (1, 1, 1))):
        if val is not None:
            j[key] = mix(j.get(key, base), val, k)


def idle(t):
    pose = rest(t)
    flick = math.sin(math.pi * min(1, max(0, (t - 2.6) / 0.3)))  # 耳朵抖一下
    blend(pose, "EarL", flick, r=(0, 14, 0))
    return pose, "FaceNormal", 0


def talk(t):
    """講話：嘴巴一開一合，邊講邊比手畫腳；頭尾都閉嘴，重複播也接得起來"""
    pose = rest(t)
    on = hold(t, 0.05, 0.3, 3.6, 3.95)
    beat = math.sin(2 * math.pi * 1.5 * t)
    blend(pose, "Head", on, r=(4 + 2.5 * beat, 5 * math.sin(math.pi * t), 6 * math.sin(math.pi * t / 2)))
    blend(pose, "ArmR", on, r=(42 + 9 * beat, -34, 0))
    blend(pose, "ForeR", on, r=(48 + 12 * beat, -6, 0))
    blend(pose, "Bell", on, r=(5 * math.sin(2 * math.pi * 1.5 * t - 0.8), 0, 0))
    # 快慢兩個節奏疊起來，嘴巴才不會像節拍器
    chatter = 0.55 + 0.45 * math.sin(2 * math.pi * 3.5 * t) + 0.25 * math.sin(2 * math.pi * 1.25 * t)
    return pose, "FaceNormal", on * chatter


def entrance(t):
    """隆重登場：先冒出一撮毛偷看，再跳起來轉一圈，張開雙手"""
    pose = rest(t)
    up = 0.55 * ease(t, 0.15, 0.55) + 0.45 * ease(t, 1.15, 1.45)
    air = max(0.0, 1 - ((t - 1.6) / 0.42) ** 2) if abs(t - 1.6) < 0.42 else 0.0
    land = math.exp(-7 * (t - 2.02)) * math.cos(16 * (t - 2.02)) if t >= 2.02 else 0.0
    dip = hold(t, 0.95, 1.12, 1.15, 1.3)
    pose["All"] = {"p": (0, -1.02 * (1 - up) - 0.05 * dip + 0.34 * air, 0), "r": (0, 0, 360 * ease(t, 1.25, 1.98)),
                   "s": (1 + 0.14 * land, 1 - 0.2 * land, 1 + 0.14 * land)}
    peek = hold(t, 0.5, 0.65, 0.95, 1.1)
    blend(pose, "Head", 1, r=(pose["Head"]["r"][0], pose["Head"]["r"][1], 22 * math.sin((t - 0.5) * 9) * peek))
    wide = hold(t, 1.3, 1.6, 3.1, 3.6)
    wave = 7 * math.sin(2 * math.pi * 2.5 * t) * hold(t, 2.1, 2.3, 2.9, 3.1)
    for side, s in (("L", 1), ("R", -1)):
        blend(pose, "Arm" + side, wide, r=(24, s * (98 + wave), 0))
        blend(pose, "Fore" + side, wide, r=(0, s * 14, 0))
        blend(pose, "Leg" + side, air, r=(-16, s * 16, 0))
    ring_out = math.exp(-2.2 * (t - 2.0)) if t >= 2.0 else 0.0
    blend(pose, "Bell", 1, r=(20 * air + 26 * ring_out * math.sin(13 * (t - 2.0)), 22 * ring_out * math.sin(10 * (t - 2.0)), 0))
    blend(pose, "Head", wide, r=(10, 5 * math.sin(2 * math.pi * 1.25 * t), 0))
    return pose, "FaceHappy" if 1.25 < t < 3.35 else "FaceNormal", hold(t, 1.25, 1.45, 3.1, 3.4)


def give(t):
    """從錢袋掏吊飾：低頭掏半天，拿出來舉高"""
    pose = rest(t)
    dig = hold(t, 0.1, 0.45, 1.2, 1.5)
    show = hold(t, 1.25, 1.6, 3.2, 3.7)
    rummage = math.sin(2 * math.pi * 3 * t) * hold(t, 0.45, 0.6, 1.1, 1.25)
    blend(pose, "ArmR", dig, r=(36 + 4 * rummage, -9, 0), s=(1, 1.08, 1))
    blend(pose, "ForeR", dig, r=(8, 4 + 8 * rummage, 0))
    blend(pose, "Head", dig, r=(-15, 5 * rummage, -16))
    blend(pose, "Body", dig, r=(-3, 2.5 * rummage, 0))
    blend(pose, "ArmR", show, r=(62, -98, 0), s=(1, 1.35, 1))
    blend(pose, "ForeR", show, r=(10, -12, 0))
    blend(pose, "ArmL", show, r=(12, 62, 0))
    blend(pose, "Head", show, r=(5, -7, -8))
    blend(pose, "Bell", max(dig, show), r=(8 * rummage, 10 * rummage, 0))
    return pose, "FaceHappy" if 1.4 < t < 3.45 else "FaceNormal", hold(t, 1.4, 1.6, 3.2, 3.5)


def tidy(t):
    """側過身整理架上的東西，歪頭看一看再轉回來；背後的「金」剛好露出來，牠自己沒發現"""
    pose = rest(t * 0.8)
    away = hold(t, 0.3, 1.0, 3.7, 4.5)
    reach = hold(t, 0.9, 1.3, 3.1, 3.6)
    pat = math.sin(2 * math.pi * 2 * t) * hold(t, 1.3, 1.5, 2.3, 2.5)
    pose["All"] = {"r": (0, 0, 146 * away), "p": (0, 0.012 * abs(math.sin(4 * math.pi * t)) * hold(t, 0.3, 0.5, 0.8, 1.0), 0)}
    for side, s in (("L", 1), ("R", -1)):  # 兩隻手輪流撥，伸得夠開才不會全被大頭和身體擋住
        blend(pose, "Arm" + side, reach, r=(26, s * 88 + 13 * pat, 0), s=(1, 1.3, 1))
        blend(pose, "Fore" + side, reach, r=(24 + 14 * s * pat, s * 10, 0))
    blend(pose, "Head", away, r=(3, 3 * pat, 10))
    blend(pose, "Head", hold(t, 2.4, 2.7, 3.0, 3.4), r=(4, -11, 8))
    return pose, "FaceNormal", 0


CLIPS = {"idle": (idle, 4.0), "talk": (talk, 4.0), "entrance": (entrance, 4.0), "give": (give, 4.0), "tidy": (tidy, 5.0)}


def animate():
    """每個關節一段動作，用同名的 NLA 軌道兜成一個動畫"""
    home = {}
    for clip, (fn, seconds) in CLIPS.items():
        names = [*rest(0), *FACES, *MOUTHS]
        for n in names:
            o = bpy.data.objects[n]
            o.rotation_mode = "XYZ"
            home.setdefault(n, o.location.copy())
            ad = o.animation_data or o.animation_data_create()
            ad.action = bpy.data.actions.new(f"{clip}_{n}")
        for f in range(0, round(seconds * FPS) + 1, STEP):
            pose, face, gape = fn(f / FPS)
            shown = (face, "MouthOpen" if gape > 0.7 else "MouthHalf" if gape > 0.3 else None)
            for n in names:
                o = bpy.data.objects[n]
                if n in FACES or n in MOUTHS:
                    o.scale = (1, 1, 1) if n in shown else (0.0001,) * 3
                else:
                    j = pose[n]
                    fwd, side, twist = j.get("r", (0, 0, 0))
                    # 往前抬：手往前是繞 x 軸的負向；頭、身體往前傾也用同一個方向
                    o.rotation_euler = (-fwd * D, -side * D, twist * D)
                    x, y, z = j.get("p", (0, 0, 0))
                    o.location = home[n] + type(home[n])((x, -z, y))
                    sx, sy, sz = j.get("s", (1, 1, 1))
                    o.scale = (sx, sz, sy)
                    o.keyframe_insert("rotation_euler", frame=f)
                    if n in ("All", "Body", "LegL"):
                        o.keyframe_insert("location", frame=f)
                o.keyframe_insert("scale", frame=f)
        for n in names:
            ad = bpy.data.objects[n].animation_data
            track = ad.nla_tracks.new()
            track.name = clip
            track.strips.new(clip, 0, ad.action)
            ad.action = None


# ---------------------------------------------------------------- 組起來

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    koko = joint("Koko", None)
    root = joint("All", koko, (0, LINE_WIDTH, 0))  # 墊高一層描邊的厚度，腳底的線才不會陷進地裡
    body = build_body(root)
    build_bell(body)
    build_head(body)
    build_limbs(root, body)
    build_tail(body)
    animate()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_extras=False, export_texcoords=True,
                              export_animation_mode="NLA_TRACKS", export_frame_step=STEP, export_optimize_animation_size=True)
    tris = sum(len(p.vertices) - 2 for m in bpy.data.meshes for p in m.polygons)
    print("KOKO BUILT", tris, "三角形", OUT.stat().st_size, "bytes")


if __name__ == "__main__":  # build_goblin.py 借用上面捏形狀的工具
    main()
