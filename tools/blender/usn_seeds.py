"""離島的植物：從本島的 island.plants.glb 借 Quaternius 的樹、灌木、花、棕櫚當樣板。

素材包（assets/usn/，見 usn.py）太大不進 git，但本島的植物檔裡已經有整理好的一份（減過面、貼圖縮過、調過色），
離島直接拿來用：任何一台機器都建得出來，顏色也一定跟本島一樣。本島換了樹，離島重建就跟著換。

- load()      把植物檔讀進來，照材質名字分成幾種：leafy、birch、blossom、pine、palm、shrub、flower
- 樣板的原點在樹根、高度是給的 height（跟 usn.template 一樣），直接交給 ride_kit.scatter
- lite=True   遠處用的省面版：葉子卡片只留幾片、放大補滿，樹幹再減面。離路遠遠的林子用這個
"""
import pathlib, random, subprocess, tempfile

import bpy, bmesh
import numpy as np

from kit import join, set_origin

ROOT = pathlib.Path(__file__).resolve().parents[2]
PLANTS = ROOT / "public" / "models" / "island.plants.glb"
# 材質名字（樹葉、花瓣那一塊）→ 哪一種
KINDS = {"usn_NormalTree_Leaves": "leafy", "usn_BirchTree_Leaves": "birch", "usn_MapleTree_Leaves": "blossom",
         "usn_PineTree_Leaves": "pine", "usn_PalmTree_Leaves": "palm", "usn_Bush_Leaves": "shrub", "usn_Flowers": "flower"}
SAKURA = ((0.80, 0.42, 0.55), (1.0, 0.82, 0.88))  # 櫻花的暗處、亮處
# 遠處的樹：每隔幾片葉子留一片、留下的放大多少、樹幹減到幾成
LITE_KEEP, LITE_GROW, LITE_BARK = 4, 1.75, 0.18


def _material(o):
    return o.data.materials[0].name.split(".")[0]


def _species(name):
    return name.rsplit("_", 1)[0]


def load():
    """回傳 {種類: [[網格物件, ...], ...]}：每一項是一種植物的幾塊網格（葉子＋樹幹、莖葉＋花瓣）"""
    with tempfile.TemporaryDirectory() as tmp:
        raw = pathlib.Path(tmp) / "plants.glb"
        # Blender 讀不懂 meshopt 壓縮，先解開
        subprocess.run(["npx", "--no-install", "gltfpack", "-i", str(PLANTS), "-o", str(raw), "-noq", "-mi", "-km"],
                       cwd=ROOT, check=True, capture_output=True)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(raw))
    new = [o for o in bpy.data.objects if o not in before]
    # 檔案裡一塊網格一個群組（底下是種下去的每一棵），照順序排；葉子和它的樹幹排在一起、棵數一樣
    groups = sorted((o for o in new if o.type == "EMPTY" and o.children), key=lambda o: int(o.name.split("_")[-1].split(".")[0]))
    kinds, last = {}, None
    for g in groups:
        o, count = g.children[0], len(g.children)
        name = _material(o)
        if last and last["count"] == count and len(last["parts"]) == 1 and _mates(last["name"], name):
            last["parts"].append(_copy(o))
            continue
        last = {"count": count, "name": name, "parts": [_copy(o)]}
        if name in KINDS:
            kinds.setdefault(KINDS[name], []).append(last["parts"])
    used = {o for kind in kinds.values() for parts in kind for o in parts}
    for o in new + [o for o in bpy.data.objects if o.name.startswith("seed") and o not in used]:  # 石頭、向日葵用不到
        bpy.data.objects.remove(o)
    return kinds


def _mates(first, second):
    """第二塊是第一塊的另一半嗎：同一種樹的樹幹、灌木上的花"""
    return second.endswith(("_Bark", "_Trunk")) and _species(first) == _species(second) \
        or (first, second) == ("usn_Bush_Leaves", "usn_Flowers")


def _copy(o):
    """把一棵的網格拿出來，套上它的大小（植物都是直直種的，轉角不影響高度）"""
    mesh = o.data.copy()
    mesh.transform(o.matrix_world)
    c = bpy.data.objects.new("seed", mesh)
    bpy.context.scene.collection.objects.link(c)
    return c


def to_sakura(kind):
    """紅葉的葉子貼圖換成櫻花的粉紅：明暗照舊，顏色從深粉到淺粉"""
    leaves = next(p for parts in kind for p in parts if _material(p).endswith("_Leaves")).data.materials[0]
    image = next(n for n in leaves.node_tree.nodes if n.type == "TEX_IMAGE" and n.image).image
    px = np.array(image.pixels[:]).reshape(-1, 4)
    light = px[:, :3].max(axis=1)
    solid = px[:, 3] > 0.3
    lo, hi = np.percentile(light[solid], (2, 98))
    k = np.clip((light - lo) / max(hi - lo, 1e-4), 0, 1)[:, None]
    px[:, :3] = np.array(SAKURA[0]) * (1 - k) + np.array(SAKURA[1]) * k
    image.pixels = px.ravel().tolist()
    image.update()
    image.pack()


def template(parts, height, lite=False):
    """幾塊網格合成一個樣板：原點在根、整棵 height 高。parts 不會被用掉，可以再做別的大小"""
    copies = []
    for p in parts:
        c = bpy.data.objects.new("tpl_part", p.data.copy())
        bpy.context.scene.collection.objects.link(c)
        if lite:
            _thin(c)
        copies.append(c)
    # 根：樹幹最低那一圈的中間（樹冠可能歪一邊）
    zs = [v.co.z for c in copies for v in c.data.vertices]
    lo, tall = min(zs), max(v.co.z for p in parts for v in p.data.vertices) - min(zs)
    low = [v.co for c in copies for v in c.data.vertices if v.co.z < lo + 0.05 * tall]
    cx, cy, k = sum(v.x for v in low) / len(low), sum(v.y for v in low) / len(low), height / tall
    for c in copies:
        for v in c.data.vertices:
            v.co = ((v.co.x - cx) * k, (v.co.y - cy) * k, (v.co.z - lo) * k)
        c.data.update()
    return set_origin(join(copies, "tpl"), 0, 0, 0)


def templates(kind, height, lite=False):
    return [template(parts, height, lite) for parts in kind]


def _thin(o):
    """省面：葉子是一片片的卡片，留幾片、從自己的中心放大；樹幹用減面"""
    if _material(o).endswith(("_Bark", "_Trunk")):
        mod = o.modifiers.new("slim", "DECIMATE")
        mod.ratio = LITE_BARK
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
        return
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    left, cards = set(bm.verts), []
    while left:
        stack, card = [left.pop()], []
        while stack:
            v = stack.pop()
            card.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left:
                    left.remove(w)
                    stack.append(w)
        cards.append(card)
    cards.sort(key=lambda c: (round(c[0].co.z, 3), round(c[0].co.x, 3), round(c[0].co.y, 3)))
    drop = []
    for i, card in enumerate(cards):
        if len(cards) >= 12 and i % LITE_KEEP:
            drop += card
            continue
        if len(cards) < 12:
            continue
        mid = sum((v.co for v in card), card[0].co * 0) / len(card)
        for v in card:
            v.co = mid + (v.co - mid) * LITE_GROW
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    bm.to_mesh(o.data)
    bm.free()
