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

# 模型 → 要拿掉的節點（連同底下的子節點）
MOBS = {
    "slime": ("slime_game_look.glb", ["SlimePool"]),  # 地上那攤水窪在島上用不到
}


def remove_tree(obj):
    for child in list(obj.children):
        remove_tree(child)
    bpy.data.objects.remove(obj, do_unlink=True)


OUT.mkdir(parents=True, exist_ok=True)
for name, (src, drop) in MOBS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC / src))
    for node in drop:
        remove_tree(bpy.data.objects[node])
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / f"{name}.glb"),
        export_format="GLB",
        export_texcoords=False,
        export_extras=False,
    )
    print("MOB BUILT", name, sorted(o.name for o in bpy.context.scene.objects if o.parent is None))
