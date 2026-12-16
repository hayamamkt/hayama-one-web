"""Quaternius 的 Ultimate Stylized Nature（CC0）：把包裡的樹、灌木讀進來當種樹的樣板。

素材太大不進 git，放在 tools/blender/assets/usn/（Blends/、Textures/ 兩個資料夾，下載方式見 README）。
包裡的材質是 Blender 渲染器專用的節點（折射、混色），glTF 讀不懂，所以讀進來之後重建一份簡單的：
- 顏色只取顏色貼圖（法線貼圖丟掉，網站的畫風用不到，檔案也會大很多）
- 有透明的貼圖（葉子、花）接到 Alpha，中間夾一個 Round，匯出成 glTF 的「透明裁切」（alphaMode MASK）
- 貼圖縮小（葉子 512、樹皮 256），存一份到 assets/usn/.small/，匯出時包進 .plants.glb
- 包裡的白樺是黃葉、松針偏橄欖黃，島上要的是夏天，縮小時順便乘上 TINT 調綠
"""
import pathlib

import bpy
from PIL import Image

from kit import join, set_origin

USN = pathlib.Path(__file__).resolve().parent / "assets" / "usn"
SMALL = USN / ".small"
LEAF_SIZE, BARK_SIZE = 512, 256
# 貼圖染色（RGB 各乘多少）：白樺黃葉 → 嫩綠、松針 → 深一點的綠
TINT = {
    "BirchTree_Leaves": (0.55, 0.9, 1.0),
    "PineTree_Leaves": (0.5, 0.8, 0.7),
}
_materials = {}


def available():
    return (USN / "Blends").is_dir()


def _small(path):
    """縮小過的貼圖（第一次用到才做）；有透明的存 PNG，沒有的存 JPG"""
    src = pathlib.Path(path)
    im = Image.open(src)
    alpha = im.mode == "RGBA" and im.getchannel("A").getextrema()[0] < 250
    tint = TINT.get(src.stem)
    tag = "_tint" + "".join(f"{t:g}" for t in tint) if tint else ""
    out = SMALL / (src.stem + tag + (".png" if alpha else ".jpg"))
    if not out.exists():
        SMALL.mkdir(parents=True, exist_ok=True)
        size = LEAF_SIZE if alpha else BARK_SIZE
        im = im.convert("RGBA" if alpha else "RGB").resize((size, size), Image.LANCZOS)
        if tint:
            bands = im.split()
            im = Image.merge(im.mode, [b.point(lambda v, t=t: round(v * t)) for b, t in zip(bands, tint)]
                             + list(bands[3:]))
        im.save(out, optimize=True) if alpha else im.save(out, quality=85, optimize=True)
    return out, alpha


def _material(old):
    """照包裡的材質重建一份 glTF 讀得懂的（同一個貼圖共用一份）"""
    # 顏色貼圖＝沒有接到 Normal Map 的那張（不能看檔名，NormalTree_Bark 也有 normal）
    tex = next((n.image for n in old.node_tree.nodes
                if n.type == "TEX_IMAGE" and n.image
                and not any(l.to_node.type == "NORMAL_MAP" for l in n.outputs["Color"].links)), None)
    if tex is None:
        return old
    path = pathlib.Path(bpy.path.abspath(tex.filepath, library=tex.library))
    if not path.exists():
        path = USN / "Textures" / path.name
    key = path.stem
    if key in _materials:
        return _materials[key]
    small, alpha = _small(path)
    m = bpy.data.materials.new(f"usn_{key}")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.9
    img = nodes.new("ShaderNodeTexImage")
    img.image = bpy.data.images.load(str(small), check_existing=True)
    links.new(img.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha:
        cut = nodes.new("ShaderNodeMath")
        cut.operation = "ROUND"
        links.new(img.outputs["Alpha"], cut.inputs[0])
        links.new(cut.outputs[0], bsdf.inputs["Alpha"])
    _materials[key] = m
    return m


def template(name, height):
    """包裡的一個模型當樣板：原點在樹根（地面），整棵縮放到 height 高"""
    blend = USN / "Blends" / f"{name}.blend"
    with bpy.data.libraries.load(str(blend), link=False) as (src, dst):
        dst.objects = src.objects
    parts = []
    for o in dst.objects:
        if o is None or o.type != "MESH":
            continue
        bpy.context.scene.collection.objects.link(o)
        for i, slot in enumerate(o.material_slots):
            if slot.material and slot.material.use_nodes:
                o.material_slots[i].material = _material(slot.material)
        parts.append(o)
    o = join(parts, "tpl")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    zs = [v.co.z for v in o.data.vertices]
    k = height / (max(zs) - min(zs))
    xs = [v.co.x for v in o.data.vertices]
    ys = [v.co.y for v in o.data.vertices]
    # 樹根：最低那一圈頂點的中間（樹冠可能歪一邊，不能用整棵的中心）
    low = [v.co for v in o.data.vertices if v.co.z < min(zs) + 0.05 * (max(zs) - min(zs))]
    cx = sum(c.x for c in low) / len(low) if low else (min(xs) + max(xs)) / 2
    cy = sum(c.y for c in low) / len(low) if low else (min(ys) + max(ys)) / 2
    for v in o.data.vertices:
        v.co.x = (v.co.x - cx) * k
        v.co.y = (v.co.y - cy) * k
        v.co.z = (v.co.z - min(zs)) * k
    o.data.update()
    return set_origin(o, 0, 0, 0)


def templates(names, height):
    return [template(n, height) for n in names]

