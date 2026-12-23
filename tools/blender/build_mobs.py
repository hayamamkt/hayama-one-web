"""島民：把美術做好的模型整理成網站用的版本。

    blender -b --factory-startup --python tools/blender/build_mobs.py

來源放在 tools/blender/assets/（原始檔，不上網站），產出到 public/models/mobs/。
整理的內容：拿掉島上用不到的部分（特效、地上的水窪），其他維持原樣。

網站端的約定（island-scene.ts）：
- 根節點的原點在腳底，臉朝 +Z（glTF 的前方）
- 名字是 Face<表情> 的節點是一組表情，同時只顯示一組；FaceNormal 是平常的臉，FaceHurt（有的話）是被戳的臉
- 名字以 Line 結尾的是描邊外殼、以 Back 結尾的是半透明外皮的內壁，兩者法線都朝內，
  網站只畫正面就會變成輪廓線／從外皮透出來的內側
"""
import bpy, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "tools" / "blender" / "assets"
OUT = ROOT / "public" / "models" / "mobs"

# 模型 → 來源檔、要拿掉的節點（連同子節點）、要減面的網格（名稱: 目標三角形數）
MOBS = {
    "slime": {"src": "slime_game_look.glb", "drop": ["SlimePool"]},  # 地上那攤水窪在島上用不到
    # 稻草人的描邊外殼原本有 22 萬個三角形（整個檔案 5MB 幾乎都是它），描邊用幾千個就夠
    # 格子布紋理 512 → 256：在島上稻草人只有一百多像素高
    "scarecrow": {"src": "scarecrow_game_look.glb", "decimate": {"ScarecrowOutline": 4000}, "texture": 256},
    # 寶箱怪（本島山洞裡的寶箱）：有 idle、hop、attack、open_loop 四段動畫，原樣保留
    "mimic": {"src": "mimic_game_look.glb"},
    # 西羅的三隻新怪物（2026-12-18 上島）。這次在沒有 Blender 的環境整理：噗溜王的水窪直接從 glTF 拿掉，另外兩隻原樣複製
    # 大噗溜王：idle、move；地上那攤水窪一樣用不到
    "slime_king": {"src": "slime_king_game_look.glb", "drop": ["SlimePool"]},
    # 石頭怪：stone（裝石頭）、stand_up、walk、to_stone
    "rock": {"src": "rock_game_look.glb"},
    # 小樹精：idle、peek（從樹後面探頭）
    "treant": {"src": "treant_game_look.glb"},
    # 街機小螃蟹（電玩館前面的四腳機器人）：idle、walk、to_wheels、roll、roll_free、to_feet，原樣複製。
    # 座位、手、腳踩的地方是 Seat、HandL／HandR、RestL／RestR，之後給騎士坐
    "walker": {"src": "walker_game_look.glb"},
}


def remove_tree(obj):
    for child in list(obj.children):
        remove_tree(child)
    bpy.data.objects.remove(obj, do_unlink=True)


def decimate(obj, target):
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if tris <= target:
        return
    mod = obj.modifiers.new("decimate", "DECIMATE")
    mod.ratio = target / tris
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    print("DECIMATE", obj.name, tris, "->", sum(len(p.vertices) - 2 for p in obj.data.polygons))


OUT.mkdir(parents=True, exist_ok=True)
for name, cfg in MOBS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC / cfg["src"]))
    for node in cfg.get("drop", []):
        remove_tree(bpy.data.objects[node])
    for node, target in cfg.get("decimate", {}).items():
        decimate(bpy.data.objects[node], target)
    if size := cfg.get("texture"):
        for img in bpy.data.images:
            if img.size[0] > size:
                img.scale(size, size)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / f"{name}.glb"),
        export_format="GLB",
        export_extras=False,
    )
    print("MOB BUILT", name, (OUT / f"{name}.glb").stat().st_size, "bytes")
