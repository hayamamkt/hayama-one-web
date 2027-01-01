"""哥布林：西羅的模型接上關節，加上在島上要用的六段動作。

    blender -b --factory-startup --python tools/blender/build_goblin.py

來源 tools/blender/assets/goblin_game_look.glb（沒有動畫；戰鬥用的武器、裝扮已經拿掉），輸出 public/models/mobs/goblin.glb。
網站端的約定（goblin.ts）：
- 原點在腳底、臉朝 +Z，多高都可以（網站會縮放）；名字以 Line 結尾的是描邊外殼
- 動畫：idle、walk、run、scoop（彎腰撈一把，1.5 秒，0.8 秒時東西到手）、give（從背上抓一把往前丟，0.8 秒，0.4 秒時出手）、startle（嚇一跳，0.9 秒）、sleep
- 空節點 Carry 在背上，網站把骨頭掛在這裡

工具跟摳摳共用（build_koko.py）；座標一樣是 (x, y, z)：y 向上、z 向前，L 是角色的左手邊（+x）。
"""
import math
import pathlib
import sys

import bpy

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_koko as kit  # noqa: E402
from build_koko import D, FPS, STEP, hold, joint, part, tube  # noqa: E402

SRC = pathlib.Path(__file__).resolve().parent / "assets" / "goblin_game_look.glb"
OUT = kit.OUT.with_name("goblin.glb")

INK = "#1D1512"
HIP, CHEST, NECK = 0.92, 1.08, 1.55  # 胯、腰、脖子離地多高（來源模型的單位，全身約 2.5）

# 來源裡直接掛在身上的零件歸哪個關節管；沒寫到的（衣服、披肩、皮帶）跟著胸口
WITH_HIPS = ("Hips",)
# 來源的四肢節點 → 這裡的關節（來源的 L 在 -x，左右跟這裡相反）
LIMBS = {"Arm{}": "Arm{}", "GobElbow{}": "Fore{}", "GobLeg{}": "Leg{}", "GobShin{}": "Shin{}", "GobFoot{}": "Foot{}", "Ear{}": "Ear{}"}


def build():
    bpy.ops.import_scene.gltf(filepath=str(SRC))
    src = {o.name: o for o in bpy.data.objects}
    for o in src.values():  # 先讓出名字，關節才能叫原本的名字
        o.name = "src_" + o.name

    goblin = joint("Goblin", None)
    root = joint("All", goblin)
    hips = joint("Hips", root, (0, HIP, 0))
    chest = joint("Chest", hips, (0, CHEST - HIP, 0))
    head = joint("Head", chest, (0, NECK - CHEST, 0))
    joint("Carry", chest, (0, 0.3, -0.42))
    awake, dozing = joint("EyesOpen", head), joint("EyesShut", head)

    for name, o in src.items():
        if o.parent is src["GoblinBody"] and o.type == "MESH":
            move(o, hips if name.removesuffix("Line") in WITH_HIPS else chest)
    move(src["GobCleanBody"], chest)
    move(src["GoblinHead"], head)
    for side, theirs in (("L", "R"), ("R", "L")):
        for name, ours in LIMBS.items():
            src[name.format(theirs)].name = ours.format(side)
        move(src["Arm" + theirs], chest)
        move(src["GobLeg" + theirs], hips)
        move(src["Ear" + theirs], head)
    # 睜眼咧嘴和閉眼偷笑各一組，睡覺時換過去
    for o in [src[n + s] for n in ("Eye", "EyeRim", "EyeWhite") for s in "LR"] + [src["GobFaceNormal"]]:
        move(o, awake)
    move(src["Smirk"], dozing)
    for n in ("LidL", "LidR", "LidLineL", "LidLineR"):
        bpy.data.objects.remove(src[n], do_unlink=True)
    y = 1.98 - NECK
    part("LidsMesh", [(tube([(s * 0.07, y, 0.452, 0.016), (s * 0.19, y - 0.06, 0.442, 0.018), (s * 0.31, y, 0.375, 0.016)], 6, 10), INK) for s in (-1, 1)], dozing)
    merge()


def move(o, parent):
    """換一個爸爸，留在原地"""
    bpy.context.view_layer.update()
    at = o.matrix_world.copy()
    o.parent = parent
    bpy.context.view_layer.update()
    o.matrix_world = at


def merge():
    """同一個關節的零件併成一個網格（描邊另外一個），畫的次數少一半以上；空掉的節點拿掉"""
    bpy.context.view_layer.update()
    joints = set(JOINTS) | {"Carry", "Goblin"}
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    world = {o.name: o.matrix_world.copy() for o in meshes}  # 描邊掛在零件底下，先記好位置再動
    groups = {}
    for o in meshes:
        at = o.parent
        while at.name not in joints:
            at = at.parent
        groups.setdefault((at.name, "Line" if o.name.endswith("Line") else ""), []).append(o)
    for (name, line), parts in groups.items():
        owner = bpy.data.objects[name]
        for o in parts:
            o.data = o.data.copy()
            o.data.transform(owner.matrix_world.inverted() @ world[o.name])
            o.parent = owner
            o.matrix_parent_inverse.identity()
            o.matrix_basis.identity()
        if len(parts) > 1:
            with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts):
                bpy.ops.object.join()
        parts[0].name = f"{name}Mesh{line}"
    for o in [o for o in bpy.data.objects if o.type == "EMPTY" and o.name not in joints]:
        bpy.data.objects.remove(o, do_unlink=True)


# ---------------------------------------------------------------- 動畫

JOINTS = ("All", "Hips", "Chest", "Head", "ArmL", "ArmR", "ForeL", "ForeR", "EarL", "EarR", "LegL", "LegR", "ShinL", "ShinR", "FootL", "FootR",
          "EyesOpen", "EyesShut")
HIDDEN = (0.0001,) * 3


def stand(t):
    """微微蹲著，兩手垂在前面"""
    b = math.sin(math.pi * t)
    return {
        "All": {}, "EyesOpen": {}, "EyesShut": {"s": HIDDEN}, "Hips": {"p": (0, -0.035 + 0.01 * b, 0)},
        "Chest": {"r": (-9 + 1.5 * b, 0, 0)}, "Head": {"r": (7 - b, 0, 0)}, "EarL": {"r": (0, 2 * b, 0)}, "EarR": {"r": (0, -2 * b, 0)},
        "ArmL": {"r": (14 + 2 * b, 6, 0)}, "ArmR": {"r": (14 + 2 * b, -6, 0)},
        "ForeL": {"r": (34, 0, 0)}, "ForeR": {"r": (34, 0, 0)},
        "LegL": {"r": (14, 3, 0)}, "LegR": {"r": (14, -3, 0)}, "ShinL": {"r": (-26, 0, 0)}, "ShinR": {"r": (-26, 0, 0)},
        "FootL": {"r": (12, 0, 0)}, "FootR": {"r": (12, 0, 0)},
    }


def set_to(pose, k, **joints):
    for name, r in joints.items():
        j = pose[name]
        j["r"] = kit.mix(j.get("r", (0, 0, 0)), r, k)


def flat_feet(pose, k=1.0):
    """腳底保持平的：把大腿、小腿的角度轉回來"""
    for side in "LR":
        bend = pose["Leg" + side]["r"][0] + pose["Shin" + side]["r"][0]
        pose["Foot" + side] = {"r": (-bend * k, 0, 0)}


def idle(t):
    """左看右看、抖抖耳朵、抓抓肚子"""
    pose = stand(t)
    look = 28 * (hold(t, 0.4, 0.8, 1.6, 2.0) - hold(t, 1.8, 2.3, 2.9, 3.4))
    set_to(pose, 1, Head=(7, 0, look))
    flick = 16 * math.sin(28 * t) * hold(t, 1.0, 1.1, 1.3, 1.45)
    set_to(pose, 1, EarL=(0, flick, 0))
    itch = hold(t, 2.4, 2.8, 3.5, 3.9)
    set_to(pose, itch, ArmR=(20, 4, 0), ForeR=(82 + 9 * math.sin(16 * t), 38, 0))
    return pose


def stride(t, beat, swing, lean, lift):
    w = 2 * math.pi * t / beat
    pose = stand(0)
    pose["Hips"] = {"p": (0, lift * (abs(math.sin(w)) - 0.6), 0), "r": (0, 3 * math.sin(w), 6 * math.sin(w))}
    flap = 5 * math.cos(2 * w)
    set_to(pose, 1, Chest=(-lean, 0, -10 * math.sin(w)), Head=(lean * 0.75, 3 * math.sin(w), 4 * math.sin(w)),
           EarL=(0, flap, lean * 0.5), EarR=(0, -flap, -lean * 0.5))
    for side, s in (("L", 1), ("R", -1)):
        q = w if s > 0 else w + math.pi
        set_to(pose, 1, **{
            "Leg" + side: (6 + swing * math.sin(q), 2 * s, 0),
            "Shin" + side: (-10 - 1.5 * swing * max(0.0, math.cos(q)), 0, 0),
            "Arm" + side: (10 - swing * 1.1 * math.sin(q), 9 * s, 0),
            "Fore" + side: (34 + lean * 1.2, 0, 0)})
    flat_feet(pose, 0.8)
    return pose


def walk(t):
    return stride(t, 1.0, 26, 9, 0.04)


def run(t):
    return stride(t, 0.6, 42, 17, 0.12)


def scoop(t):
    """蹲下去撈一把，往背上一甩"""
    pose = stand(0)
    down = hold(t, 0.05, 0.55, 0.78, 1.15)
    toss = hold(t, 0.8, 1.1, 1.2, 1.5)
    rake = 10 * math.sin(26 * t) * hold(t, 0.45, 0.55, 0.7, 0.8)
    pose["Hips"] = {"p": (0, -0.035 - 0.25 * down, -0.14 * down)}
    set_to(pose, down, Chest=(-52, 0, 0), Head=(34, 0, 0), ArmL=(62 + rake, 3, 0), ArmR=(62 - rake, -3, 0),
           ForeL=(14, 0, 0), ForeR=(14, 0, 0), LegL=(60, 10, 0), LegR=(60, -10, 0), ShinL=(-92, 0, 0), ShinR=(-92, 0, 0))
    set_to(pose, toss, Chest=(-2, 0, 14), ArmR=(150, -28, 0), ForeR=(70, 0, 0), Head=(4, 0, 12))
    flat_feet(pose)
    return pose


def give(t):
    """手伸到背後抓一把，往前一甩"""
    pose = stand(0)
    back = hold(t, 0.0, 0.22, 0.27, 0.42)
    throw = hold(t, 0.3, 0.42, 0.5, 0.8)
    set_to(pose, back, Chest=(6, 0, 16), ArmR=(150, -28, 0), ForeR=(70, 0, 0), Head=(4, 0, -12))
    set_to(pose, throw, Chest=(-18, 0, -14), ArmR=(92, -4, 0), ForeR=(8, 0, 0), Head=(14, 0, 10))
    flat_feet(pose)
    return pose


def startle(t):
    """兩手舉高、耳朵豎直，再慢慢縮回來"""
    pose = stand(0)
    k = hold(t, 0.0, 0.12, 0.5, 0.88)
    shake = 5 * math.sin(50 * t) * k
    set_to(pose, k, Chest=(8, 0, shake), Head=(8, 0, -shake), ArmL=(20, 112, 0), ArmR=(20, -112, 0), ForeL=(30, 24, 0), ForeR=(30, -24, 0),
           LegL=(-2, 12, 0), LegR=(-2, -12, 0), ShinL=(-8, 0, 0), ShinR=(-8, 0, 0), EarL=(0, 30, 0), EarR=(0, -30, 0))
    flat_feet(pose)
    return pose


def sleep(t):
    """仰著睡成大字形，肚子一起一伏；耳朵太大，側躺會插進土裡"""
    b = math.sin(2 * math.pi * t / 4)
    pose = stand(0)
    pose["All"] = {"r": (88, 0, 0), "p": (0, 0.5, HIP)}
    pose["Hips"] = {"p": (0, 0, 0)}
    pose["EyesOpen"], pose["EyesShut"] = {"s": HIDDEN}, {}
    pose["Chest"] = {"r": (2, 0, 0), "s": (1 + 0.02 * b, 1, 1 + 0.05 * b)}
    set_to(pose, 1, Head=(-10, 6, 9), ArmL=(-14, 62, 0), ArmR=(6, -20, 0), ForeL=(12, 0, 0), ForeR=(84, 42, 0),
           EarL=(0, -4, 0), EarR=(0, 4, 0), LegL=(4, 16, 0), LegR=(34, -14, 0), ShinL=(-4, 0, 0), ShinR=(-74, 0, 0),
           FootL=(-8, 0, 0), FootR=(18, 0, 0))
    return pose


# idle 放最後：匯出時模型停在最後一段的姿勢，網站照這個姿勢量身高
CLIPS = {"walk": (walk, 1.0), "run": (run, 0.6), "scoop": (scoop, 1.5), "give": (give, 0.8), "startle": (startle, 0.9), "sleep": (sleep, 4.0),
         "idle": (idle, 4.0)}


def animate():
    objs = {n: bpy.data.objects[n] for n in JOINTS}
    home = {n: o.location.copy() for n, o in objs.items()}
    for clip, (fn, seconds) in CLIPS.items():
        for n, o in objs.items():
            o.rotation_mode = "XYZ"
            ad = o.animation_data or o.animation_data_create()
            ad.action = bpy.data.actions.new(f"{clip}_{n}")
        for f in range(0, round(seconds * FPS) + 1, STEP if seconds > 1 else 1):
            pose = fn(f / FPS)
            for n, o in objs.items():
                j = pose[n]
                fwd, side, twist = j.get("r", (0, 0, 0))
                o.rotation_euler = (-fwd * D, -side * D, twist * D)
                x, y, z = j.get("p", (0, 0, 0))
                o.location = home[n] + type(home[n])((x, -z, y))
                sx, sy, sz = j.get("s", (1, 1, 1))
                o.scale = (sx, sz, sy)
                for path in ("rotation_euler", "location", "scale"):
                    if path == "rotation_euler" or n in ("All", "Hips", "Chest") or (path == "scale" and n.startswith("Eyes")):
                        o.keyframe_insert(path, frame=f)
        for o in objs.values():
            ad = o.animation_data
            track = ad.nla_tracks.new()
            track.name = clip
            track.strips.new(clip, 0, ad.action)
            ad.action = None
    for n, o in objs.items():  # 沒寫到的關節用原本的姿勢，不要停在最後一段（躺著）
        o.location, o.rotation_euler, o.scale = home[n], (0, 0, 0), (1, 1, 1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    build()
    animate()
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_extras=False,
                              export_animation_mode="NLA_TRACKS", export_optimize_animation_size=True,
                              export_optimize_animation_keep_anim_object=True)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
    print("GOBLIN BUILT", tris, "三角形", OUT.stat().st_size, "bytes")


main()
