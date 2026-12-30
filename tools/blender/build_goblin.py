"""哥布林的替身：正式的模型還沒來之前，先用程式捏一隻瘦巴巴的頂著。

    blender -b --factory-startup --python tools/blender/build_goblin.py

輸出 public/models/mobs/goblin.glb。正式的模型來了，照下面的約定直接換掉這個檔案，網站的程式不用改：
- 原點在腳底、臉朝 +Z，多高都可以（網站會縮放）；名字以 Line 結尾的是描邊外殼
- 動畫：idle、walk、run、scoop（彎腰撈一把，1.5 秒，0.8 秒時東西到手）、startle（嚇一跳，0.9 秒）、sleep
- 空節點 Carry 在背上，網站把骨頭掛在這裡

捏形狀的工具跟摳摳共用（build_koko.py）；座標一樣是 (x, y, z)：y 向上、z 向前。
"""
import math
import pathlib
import sys

import bpy

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_koko as kit  # noqa: E402
from build_koko import D, FPS, STEP, ball, ease, hold, joint, lathe, part, tube, turn  # noqa: E402

OUT = kit.OUT.with_name("goblin.glb")

SKIN, DARK, BELLY, NAIL = "#7FA648", "#5E8136", "#A9C46C", "#E9DFC2"
CLOTH, ROPE, INK, EYE, INNER = "#7B5236", "#C9A36A", "#1D1512", "#FFD84A", "#C98A6B"

HIP, CHEST = 0.34, 0.2  # 胯離地、胸離胯
ARM, FORE, THIGH, SHIN = 0.17, 0.17, 0.16, 0.16


def build():
    goblin = joint("Goblin", None)
    root = joint("All", goblin, (0, kit.LINE_WIDTH, 0))
    hips = joint("Hips", root, (0, HIP, 0))
    chest = joint("Chest", hips, (0, 0.06, 0))
    head = joint("Head", chest, (0, 0.29, 0.03))
    joint("Carry", chest, (0, 0.2, -0.17))
    build_body(hips, chest)
    build_head(head)
    for side, s in (("L", 1), ("R", -1)):
        build_arm(chest, side, s)
        build_leg(hips, side, s)


def build_body(hips, chest):
    """瘦到看得見肋骨，肚子卻圓圓的；圍一塊破布，腰上綁繩子"""
    belly = ball((0, 0.02, 0.012), (0.105, 0.1, 0.098), 20)
    cloth = lathe([(0.0, -0.06), (0.12, -0.115), (0.148, -0.12), (0.135, -0.075), (0.118, -0.01), (0.098, 0.03)], 20, 0.92)
    rope = kit.ring((0, 0.022, 0), 0.107, 0.014, 22)
    part("HipsMesh", [(belly, SKIN), (cloth, CLOTH), (rope, ROPE)], hips, [cloth])
    trunk = tube([(0, 0.0, 0.004, 0.092), (0, 0.1, 0, 0.1), (0, 0.19, -0.006, 0.105), (0, 0.255, 0, 0.055), (0, 0.29, 0.02, 0.042)], 18, 14)
    ribs = []
    for y, w in ((0.09, 0.066), (0.13, 0.074), (0.17, 0.078)):
        for s in (-1, 1):
            z = 0.101
            ribs.append(tube([(s * 0.012, y + 0.006, z, 0.007), (s * w * 0.6, y, z - 0.012, 0.0085), (s * w * 1.12, y + 0.016, z - 0.05, 0.006)], 6, 8))
    part("ChestMesh", [(trunk, SKIN)] + [(r, BELLY) for r in ribs], chest, [trunk])


def build_head(head):
    """扁扁的大頭、長耳朵、長鼻子，嘴角露一顆牙"""
    skull = ball((0, 0.115, 0.01), (0.165, 0.128, 0.142), 28, 2.2)
    jaw = ball((0, 0.045, 0.045), (0.112, 0.062, 0.1), 20, 2.2)
    nose = tube([(0, 0.115, 0.13, 0.03), (0, 0.1, 0.19, 0.032), (0, 0.07, 0.245, 0.026), (0, 0.045, 0.262, 0.014)], 12, 12)
    ears, inner = [], []
    for s in (-1, 1):
        ear = ball((0, 0, 0), (0.15, 0.058, 0.02), 18, 1.7, {"z": s * 0.28, "y": s * 0.45})
        ears.append((ear[0] + (s * 0.255, 0.15, -0.045), ear[1]))
        cup = ball((0, 0, 0), (0.105, 0.032, 0.008), 14, 1.7, {"z": s * 0.28, "y": s * 0.45})
        inner.append((cup[0] + (s * 0.25, 0.149, -0.027), cup[1]))
    eyes, brows = [], []
    for s in (-1, 1):
        eyes += [(ball((s * 0.072, 0.142, 0.128), (0.036, 0.034, 0.02), 16, 2, {"y": s * 0.42}), EYE),
                 (ball((s * 0.066, 0.14, 0.148), (0.011, 0.017, 0.006), 10, 2, {"y": s * 0.3}), INK)]
        brows.append((tube([(s * 0.03, 0.17, 0.148, 0.011), (s * 0.075, 0.188, 0.138, 0.013), (s * 0.12, 0.178, 0.105, 0.008)], 8, 8), DARK))
    mouth = tube([(-0.066, 0.052, 0.12, 0.005), (0, 0.032, 0.147, 0.006), (0.066, 0.052, 0.12, 0.005)], 6, 12)
    fang = lathe([(0.0, 0.0), (0.012, 0.0), (0.009, 0.018), (0.0, 0.034)], 8)
    fang = fang[0] + (0.046, 0.036, 0.132), fang[1]
    # 頭頂稀稀疏疏三根毛
    hair = [tube([(x, 0.23, 0, 0.009), (x * 2.2, 0.285, -0.015, 0.007), (x * 4 + 0.01, 0.315, -0.04, 0.003)], 6, 6) for x in (-0.02, 0.0, 0.022)]
    lids = [tube([(s * 0.036, 0.138, 0.148, 0.006), (s * 0.072, 0.125, 0.146, 0.007), (s * 0.108, 0.14, 0.122, 0.006)], 6, 8) for s in (-1, 1)]
    part("EyesMesh", eyes, joint("EyesOpen", head))
    part("LidsMesh", [(lid, INK) for lid in lids], joint("EyesShut", head))
    part("HeadMesh", [(skull, SKIN), (jaw, SKIN), (nose, DARK), (mouth, INK), (fang, NAIL)] + brows
         + [(e, SKIN) for e in ears] + [(c, INNER) for c in inner] + [(h, INK) for h in hair], head, [skull, jaw, nose, *ears])


def build_arm(chest, side, s):
    arm = joint("Arm" + side, chest, (s * 0.115, 0.215, 0))
    fore = joint("Fore" + side, arm, (0, -ARM, 0))
    upper = tube([(0, 0, 0, 0.034), (0, -ARM, 0, 0.026)], 10, 4)
    low = tube([(0, 0, 0, 0.026), (0, -FORE * 0.6, 0, 0.031), (0, -FORE, 0, 0.025)], 10, 6)
    hand = ball((0, -FORE - 0.03, 0.005), (0.038, 0.045, 0.034), 14)
    nails = [tube([(x, -FORE - 0.06, 0.018, 0.011), (x * 1.3, -FORE - 0.098, 0.028, 0.006)], 6, 3) for x in (-0.022, 0.0, 0.022)]
    part(f"Arm{side}Mesh", [(upper, SKIN)], arm, [upper])
    part(f"Fore{side}Mesh", [(low, SKIN), (hand, DARK)] + [(n, NAIL) for n in nails], fore, [low, hand])


def build_leg(hips, side, s):
    leg = joint("Leg" + side, hips, (s * 0.062, -0.02, 0))
    shin = joint("Shin" + side, leg, (0, -THIGH, 0))
    thigh = tube([(0, 0, 0, 0.04), (0, -THIGH, 0, 0.029)], 10, 4)
    calf = tube([(0, 0, 0, 0.029), (0, -SHIN * 0.5, -0.006, 0.032), (0, -SHIN + 0.03, 0, 0.022)], 10, 6)
    foot = ball((s * 0.006, -SHIN + 0.024, 0.038), (0.046, 0.03, 0.088), 16, 2.3)
    toes = [ball((s * 0.006 + x, -SHIN + 0.018, 0.118), (0.013, 0.013, 0.016), 8) for x in (-0.026, 0, 0.026)]
    part(f"Leg{side}Mesh", [(thigh, SKIN)], leg, [thigh])
    part(f"Shin{side}Mesh", [(calf, SKIN), (foot, DARK)] + [(t, NAIL) for t in toes], shin, [calf, foot])


# ---------------------------------------------------------------- 動畫

JOINTS = ("All", "Hips", "Chest", "Head", "ArmL", "ArmR", "ForeL", "ForeR", "LegL", "LegR", "ShinL", "ShinR", "EyesOpen", "EyesShut")
HIDDEN = (0.0001,) * 3


def stand(t, slouch=1.0):
    """駝著背站，兩手垂在前面"""
    b = math.sin(math.pi * t)
    return {
        "All": {}, "EyesOpen": {}, "EyesShut": {"s": HIDDEN}, "Hips": {"p": (0, -0.012 + 0.004 * b, 0)},
        "Chest": {"r": (-16 * slouch + 1.5 * b, 0, 0)}, "Head": {"r": (13 * slouch - b, 0, 0)},
        "ArmL": {"r": (20 + 2 * b, 9, 0)}, "ArmR": {"r": (20 + 2 * b, -9, 0)},
        "ForeL": {"r": (24, 0, 0)}, "ForeR": {"r": (24, 0, 0)},
        "LegL": {"r": (14, 4, 0)}, "LegR": {"r": (14, -4, 0)}, "ShinL": {"r": (-24, 0, 0)}, "ShinR": {"r": (-24, 0, 0)},
    }


def set_to(pose, k, **joints):
    for name, r in joints.items():
        j = pose[name]
        j["r"] = kit.mix(j.get("r", (0, 0, 0)), r, k)


def idle(t):
    """左看右看、抓抓肚子"""
    pose = stand(t)
    look = 26 * (hold(t, 0.4, 0.8, 1.6, 2.0) - hold(t, 1.8, 2.3, 2.9, 3.4))
    set_to(pose, 1, Head=(13, 0, look))
    itch = hold(t, 2.4, 2.8, 3.5, 3.9)
    set_to(pose, itch, ArmR=(26, 12, -14), ForeR=(88 + 9 * math.sin(16 * t), 26, 0))
    return pose


def stride(t, beat, swing, lean, lift):
    w = 2 * math.pi * t / beat
    pose = stand(0)
    pose["Hips"] = {"p": (0, lift * (abs(math.sin(w)) - 0.6), 0), "r": (0, 3 * math.sin(w), 6 * math.sin(w))}
    set_to(pose, 1, Chest=(-lean, 0, -10 * math.sin(w)), Head=(lean * 0.75, 3 * math.sin(w), 4 * math.sin(w)))
    for side, s in (("L", 1), ("R", -1)):
        q = w if s > 0 else w + math.pi
        set_to(pose, 1, **{
            "Leg" + side: (6 + swing * math.sin(q), 3 * s, 0),
            "Shin" + side: (-12 - 1.5 * swing * max(0.0, math.cos(q)), 0, 0),
            "Arm" + side: (14 - swing * 1.1 * math.sin(q), 11 * s, 0),
            "Fore" + side: (30 + lean * 0.9, 0, 0)})
    return pose


def walk(t):
    return stride(t, 1.0, 27, 17, 0.014)


def run(t):
    return stride(t, 0.6, 44, 27, 0.045)


def scoop(t):
    """蹲下去撈一把，往背上一甩"""
    pose = stand(0)
    down = hold(t, 0.05, 0.55, 0.78, 1.15)
    toss = hold(t, 0.8, 1.1, 1.2, 1.5)
    rake = 10 * math.sin(26 * t) * hold(t, 0.45, 0.55, 0.7, 0.8)
    pose["Hips"] = {"p": (0, -0.012 - 0.1 * down, -0.05 * down)}
    set_to(pose, down, Chest=(-58, 0, 0), Head=(34, 0, 0), ArmL=(72 + rake, 6, 0), ArmR=(72 - rake, -6, 0),
           ForeL=(16, 0, 0), ForeR=(16, 0, 0), LegL=(62, 10, 0), LegR=(62, -10, 0), ShinL=(-100, 0, 0), ShinR=(-100, 0, 0))
    set_to(pose, toss, Chest=(-2, 0, 14), ArmR=(168, -16, 0), ForeR=(62, 0, 0), Head=(4, 0, 12))
    return pose


def startle(t):
    """兩手舉高、瞪大眼睛站直，再慢慢縮回來"""
    pose = stand(0)
    k = hold(t, 0.0, 0.12, 0.5, 0.88)
    shake = 5 * math.sin(50 * t) * k
    set_to(pose, k, Chest=(8, 0, shake), Head=(8, 0, -shake), ArmL=(20, 128, 0), ArmR=(20, -128, 0), ForeL=(38, 0, 0), ForeR=(38, 0, 0),
           LegL=(-4, 14, 0), LegR=(-4, -14, 0), ShinL=(-10, 0, 0), ShinR=(-10, 0, 0))
    return pose


def sleep(t):
    """側躺、縮成一團"""
    b = math.sin(2 * math.pi * t / 4)
    pose = stand(0)
    pose["All"] = {"r": (0, 84, 0), "p": (0.4, 0.125, 0)}
    pose["Hips"] = {"p": (0, 0, 0)}
    pose["EyesOpen"], pose["EyesShut"] = {"s": HIDDEN}, {}
    pose["Chest"] = {"r": (-34 + 2 * b, 0, 0), "s": (1 + 0.025 * b, 1, 1 + 0.03 * b)}
    set_to(pose, 1, Head=(-16, 7, 0), ArmL=(64, -4, 0), ArmR=(72, 4, 0), ForeL=(74, 0, 0), ForeR=(66, 0, 0),
           LegL=(84, 2, 0), LegR=(70, 0, 0), ShinL=(-104, 0, 0), ShinR=(-92, 0, 0))
    return pose


CLIPS = {"idle": (idle, 4.0), "walk": (walk, 1.0), "run": (run, 0.6), "scoop": (scoop, 1.5), "startle": (startle, 0.9), "sleep": (sleep, 4.0)}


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
    tris = sum(len(p.vertices) - 2 for m in bpy.data.meshes for p in m.polygons)
    print("GOBLIN BUILT", tris, "三角形", OUT.stat().st_size, "bytes")


main()
