"""Quaternius 的 Ultimate Stylized Nature（CC0）：把包裡的樹、灌木、草、花讀進來當種植物的樣板。

素材太大不進 git，放在 tools/blender/assets/usn/（Blends/、Textures/ 兩個資料夾，下載方式見 README）。
包裡的材質是 Blender 渲染器專用的節點（折射、混色），glTF 讀不懂，所以讀進來之後重建一份簡單的：
- 顏色只取顏色貼圖（法線貼圖丟掉，網站的畫風用不到，檔案也會大很多）
- 有透明的貼圖（葉子、花）接到 Alpha，中間夾一個 Round，匯出成 glTF 的「透明裁切」（alphaMode MASK）
- 貼圖縮小（SIZE，遠遠看的島用不到 1024），存一份到 assets/usn/.small/，匯出時包進 .plants.glb
- 包裡的顏色跟島不搭的，縮小時順便乘上 TINT（白樺黃葉、松針偏黃 → 綠；草太暗 → 跟地面一樣亮），
  或用 RECOLOR 重新上色（石頭的灰綠 → 土色）
"""
import pathlib

import bpy
from PIL import Image, ImageEnhance, ImageOps

from kit import join, mat, set_origin

USN = pathlib.Path(__file__).resolve().parent / "assets" / "usn"
SMALL = USN / ".small"
# 貼圖縮成多大（沒列的用 DEFAULT_SIZE）：樹葉近看最明顯，留大一點；草是一條漸層，很小就夠
SIZE = {"Grass": 64, "Flowers": 256, "Bush_Leaves": 256, "PalmTree_Trunk": 128, "Rocks": 512}  # 石頭近看，太小就糊成一片
DEFAULT_SIZE = {"leaves": 384, "bark": 128}
# 貼圖染色（RGB 各乘多少）
TINT = {
    "BirchTree_Leaves": (0.55, 0.9, 1.0),  # 黃葉 → 嫩綠
    "PineTree_Leaves": (0.5, 0.8, 0.7),    # 橄欖黃 → 深綠
    "Grass": (1.4, 1.65, 2.6),             # 暗橄欖 → 比地面（#8CC56F）深一點點，草葉才看得出來
}


def _flowers(im):
    """花的拼圖（上面四朵花、下面兩片葉子）：花瓣提亮、更鮮豔；藍綠那朵（右上）換成白花，
    湊成跟原本程式花一樣的粉紅、白、紫、黃"""
    w, h = im.size
    top = (0, 0, w, int(h * 0.75))
    petals = im.crop(top)
    alpha = petals.getchannel("A")
    petals = ImageEnhance.Brightness(ImageEnhance.Color(petals.convert("RGB")).enhance(1.35)).enhance(1.2)
    teal = (int(w * 0.41), 0, w, int(h * 0.38))  # 藍綠那朵比中線偏左一點
    white = ImageOps.colorize(ImageOps.grayscale(petals.crop(teal)).point(lambda v: min(255, v * 2)),
                              black="#B8AFA0", white="#FFFDF6")
    petals.paste(white, teal[:2])
    petals.putalpha(alpha)
    im.paste(petals, top[:2])
    return im


def _earth(im):
    """石頭：原本深灰帶苔綠，換成跟崖壁岩層一樣的土色（只留明暗，深淺拉開再上色）"""
    shade = ImageOps.autocontrast(ImageOps.grayscale(im), cutoff=1)
    return ImageOps.colorize(shade, black="#6B4128", mid="#B5733F", white="#E0A877")


# 縮小之後再加工的貼圖（TINT 不夠用的）
RECOLOR = {"Flowers": _flowers, "Rocks": _earth}
# 樹皮、樹幹做得很細，但大多藏在樹葉裡：減面到這個比例（葉子是一片片的卡片，減了會破，不動）
BARK_RATIO = 0.25
_materials = {}


def available():
    return (USN / "Blends").is_dir()


def _small(path):
    """縮小過的貼圖（第一次用到才做）；有透明的存 PNG，沒有的存 JPG"""
    src = pathlib.Path(path)
    im = Image.open(src)
    alpha = im.mode == "RGBA" and im.getchannel("A").getextrema()[0] < 250
    tint = TINT.get(src.stem)
    size = SIZE.get(src.stem, DEFAULT_SIZE["leaves" if alpha else "bark"])
    tag = f"_{size}" + ("_tint" + "-".join(f"{t:g}" for t in tint) if tint else "") \
        + ("_recolor" if src.stem in RECOLOR else "")
    out = SMALL / (src.stem + tag + (".png" if alpha else ".jpg"))
    if not out.exists():
        SMALL.mkdir(parents=True, exist_ok=True)
        im = im.convert("RGBA" if alpha else "RGB").resize((size, size), Image.LANCZOS)
        if tint:
            bands = im.split()
            im = Image.merge(im.mode, [b.point(lambda v, t=t: min(255, round(v * t))) for b, t in zip(bands, tint)]
                             + list(bands[3:]))
        if src.stem in RECOLOR:
            im = RECOLOR[src.stem](im)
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


def _slim_bark(o):
    """照材質拆開，樹皮、樹幹那塊減面；回傳拆開後的幾塊"""
    if not any(m and _is_bark(m) for m in o.data.materials) or len(o.data.materials) < 2:
        return [o]
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.mesh.separate(type="MATERIAL")
    pieces = list(bpy.context.selected_objects)
    for p in pieces:
        if p.data.materials and _is_bark(p.data.materials[0]):
            mod = p.modifiers.new("slim", "DECIMATE")
            mod.ratio = BARK_RATIO
            bpy.context.view_layer.objects.active = p
            bpy.ops.object.modifier_apply(modifier=mod.name)
    return pieces


def _is_bark(m):
    return m.name.endswith(("_Bark", "_Trunk"))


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
        parts += _slim_bark(o)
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


def _seamless(im):
    """把不能重複貼的圖變成能無縫重複：跟錯開半格的自己混合，中間用原圖、越靠邊越用錯開的那張
    （錯開的那張四邊是原圖的中間，本來就接得起來）"""
    import numpy as np
    from PIL import ImageChops
    w, h = im.size
    shifted = ImageChops.offset(im, w // 2, h // 2)
    x = np.minimum(np.arange(w), w - 1 - np.arange(w)) / (w / 2)
    y = np.minimum(np.arange(h), h - 1 - np.arange(h)) / (h / 2)
    edge = np.clip(np.minimum.outer(y, x) / 0.35, 0, 1)  # 0 在邊上、離邊 35% 以上是 1
    mask = Image.fromarray(np.round(255 * edge * edge * (3 - 2 * edge)).astype("uint8"))
    return Image.composite(im, shifted, mask)


def rock_detail(name="rock_detail"):
    """岩壁用的材質：素材包石頭貼圖的明暗（淺灰，0.6～1），乘上網格自己的頂點色（崖壁的岩層色、洞裡的暗土色）。
    貼圖只負責一塊塊岩面的細節，顏色交給頂點色，崖壁才不會是一整片糊糊的色塊。網格要有 UV 和頂點色"""
    if name in _materials:
        return _materials[name]
    out = SMALL / "Rocks_detail_seamless_512.jpg"
    if not out.exists():
        SMALL.mkdir(parents=True, exist_ok=True)
        im = Image.open(USN / "Textures" / "Rocks.png").convert("RGB").resize((512, 512), Image.LANCZOS)
        shade = _seamless(ImageOps.autocontrast(ImageOps.grayscale(im), cutoff=1))
        shade.point(lambda v: round(165 + v * 90 / 255)).convert("RGB").save(out, quality=85, optimize=True)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.95
    img = nodes.new("ShaderNodeTexImage")
    img.image = bpy.data.images.load(str(out), check_existing=True)
    col = nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Col"
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    links.new(img.outputs["Color"], mix.inputs["A"])
    links.new(col.outputs["Color"], mix.inputs["B"])
    links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    _materials[name] = m
    return m


def leaves(name, size):
    """只取素材包某棵樹的樹冠（葉子那幾片卡片，樹皮丟掉）：原點在樹冠中心，最長的那一邊縮放到 size。
    拿來給程式蓋的樹（例如部屋後面的大樹）換上同一種有貼圖的葉子"""
    o = template(name, 1.0)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.mesh.separate(type="MATERIAL")
    pieces = list(bpy.context.selected_objects)
    keep = [p for p in pieces if p.data.materials and not _is_bark(p.data.materials[0])]
    for p in pieces:
        if p not in keep:
            bpy.data.objects.remove(p)
    o = join(keep, "leaves")
    vs = [v.co for v in o.data.vertices]
    lo = [min(c[k] for c in vs) for k in range(3)]
    hi = [max(c[k] for c in vs) for k in range(3)]
    k = size / max(h - l for h, l in zip(hi, lo))
    for v in o.data.vertices:
        v.co = [(v.co[i] - (lo[i] + hi[i]) / 2) * k for i in range(3)]
    o.data.update()
    o.location = (0, 0, 0)
    return o


def solid(name, height):
    """跟 template 一樣，但貼圖換成貼圖平均色的純色材質：要放進島本體（island.glb，不帶 UV）的東西用，
    例如要當拍照主角、得有自己名字的枯木。整棵都是樹皮（枯木），跟樹皮一樣減面"""
    o = template(name, height)
    mod = o.modifiers.new("slim", "DECIMATE")
    mod.ratio = BARK_RATIO
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for slot in o.material_slots:
        m = slot.material
        img = next((n.image for n in m.node_tree.nodes if n.type == "TEX_IMAGE"), None) if m and m.use_nodes else None
        if img is None:
            continue
        r, g, b = Image.open(bpy.path.abspath(img.filepath)).convert("RGB").resize((1, 1), Image.BOX).getpixel((0, 0))
        slot.material = mat(f"#{r:02X}{g:02X}{b:02X}", rough=0.9)
    return o

