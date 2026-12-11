"""用 VRoid Studio 捏的騎士（tools/blender/assets/ride_<名字>.vrm）擺上腳踏車，匯出成 public/models/ride/rider_<名字>.glb。

    python3 tools/blender/build_ride.py girl      （或 blender -b --factory-startup --python tools/blender/build_ride.py -- girl）

VRM 是 glTF 加上 VRoid 的擴充，Blender 內建的 glTF 匯入就讀得進來（卡通材質、頭髮的物理不會跟著進來，網站另外處理）。
這裡做的事：
1. 上半身擺成騎車的樣子：坐在座墊上、背往前傾、雙手握住把手（ride_bike.py 的 GRIP），然後把這個姿勢當成新的「站好」姿勢
2. 腿不動：網站照踏板位置即時擺（src/app/pages/ride/three/vroid-rider.ts）
3. 拿掉表情（形狀鍵）、縮小貼圖、轉成 WebP，再用 gltfpack 壓縮
4. 拍一張大頭照給換裝面板（public/art/ride/looks/face-<名字>.webp）
骨頭照 VRoid 的命名（J_Bip_C_Hips、J_Bip_L_UpperLeg…），網站靠名字找。
"""
import bpy, math, subprocess
from mathutils import Matrix, Vector
from common import B
from ride_bike import GRIP, HIP
from ride_kit import OUT_DIR, ROOT

TEXTURE = 1024  # 貼圖最大邊長：騎士在畫面上不大，1024 就夠


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(name):
    """匯入 VRM。骨頭要指向下一節（TEMPERANCE），手臂的 IK 才會把「手」拉到把手上；預設是全部朝上"""
    bpy.ops.import_scene.gltf(filepath=str(ROOT / "tools" / "blender" / "assets" / f"ride_{name}.vrm"),
                              bone_heuristic="TEMPERANCE")


def bones():
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    return arm, arm.pose.bones


def turn(pb, axis, deg):
    """把一根骨頭繞世界座標的軸轉 deg 度（以骨頭的頭為中心），子骨頭跟著一起轉"""
    rotate(pb, Matrix.Rotation(math.radians(deg), 4, axis))


def rotate(pb, rot):
    """把一根骨頭（以它的頭為中心）套上世界座標的旋轉 rot（4×4），子骨頭跟著一起轉"""
    m = pb.matrix.copy()
    head = m.to_translation()
    pb.matrix = Matrix.Translation(head) @ rot @ Matrix.Translation(-head) @ m
    bpy.context.view_layer.update()


def grip(pb, s, center):
    """一隻手握住把手：手掌朝前下方蓋在把手上，四根手指往掌心彎、包住把手，大拇指從下面扣住。
    center 是握把的中心（Blender 座標）；手腕先由 IK 放到 wrist_at(center)"""
    hand = pb[f"J_Bip_{s}_Hand"]
    wrist = hand.head
    # 手掌的方向（手腕 → 中指根部）轉到「往前、稍微往下」
    now = (pb[f"J_Bip_{s}_Middle1"].head - wrist).normalized()
    rotate(hand, now.rotation_difference(FINGERS).to_matrix().to_4x4())
    # 手指往掌心彎：繞「手指方向 × 掌心方向」這條軸，每一節彎一點
    curl = FINGERS.cross(PALM).normalized()
    for f in ("Index", "Middle", "Ring", "Little"):
        for k, deg in ((1, 45), (2, 60), (3, 45)):
            turn(pb[f"J_Bip_{s}_{f}{k}"], curl, deg)
    for k, deg in ((1, 20), (2, 25), (3, 25)):  # 大拇指：往下扣一點
        turn(pb[f"J_Bip_{s}_Thumb{k}"], curl, deg)


# 握把手時，手指朝前（-y）稍微往下；掌心朝下（跟手指垂直）
FINGERS = Vector((0, -1, -0.45)).normalized()
PALM = (Vector((0, 0, -1)) - FINGERS * FINGERS.dot(Vector((0, 0, -1)))).normalized()


def wrist_at(center):
    """手掌蓋在握把上時，手腕在哪：握把中心往上（手掌的厚度＋握把的半徑），再沿著手指往回退半個手掌"""
    return Vector(center) - PALM * 0.045 - FINGERS * 0.05


def reach(arm, side, target):
    """手伸到 target（Blender 座標）：前臂加一個兩節的 IK，手肘往外、往下彎；算好之後把結果寫回骨頭"""
    s = "L" if side > 0 else "R"
    goal = bpy.data.objects.new(f"goal_{s}", None)
    goal.location = target
    pole = bpy.data.objects.new(f"pole_{s}", None)
    pole.location = (side * 0.6, target[1] + 0.3, target[2] - 0.2)  # 手肘往外、往後下方
    for o in (goal, pole):
        bpy.context.scene.collection.objects.link(o)
    c = arm.pose.bones[f"J_Bip_{s}_LowerArm"].constraints.new("IK")
    c.target, c.pole_target, c.chain_count = goal, pole, 2
    c.pole_angle = math.radians(0 if side > 0 else 180)
    return c


def pose_on_bike():
    arm, pb = bones()
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    # 整個人移到座墊上：兩邊髖關節的中點對齊腳踏車的 HIP
    legs = [arm.matrix_world @ arm.data.bones[f"J_Bip_{s}_UpperLeg"].head_local for s in "LR"]
    _, hy, hz = HIP
    arm.location += Vector(B(0, hz, hy)) - (legs[0] + legs[1]) / 2
    bpy.context.view_layer.update()
    # 背往前傾、頭抬起來看前面（世界座標的 x 軸；正的角度讓上面往前 -y 倒）。
    # VRoid 的手臂比較短，背要傾到 40° 左右手才摸得到把手
    x = Vector((1, 0, 0))
    turn(pb["J_Bip_C_Spine"], x, 20)
    turn(pb["J_Bip_C_Chest"], x, 16)
    turn(pb["J_Bip_C_UpperChest"], x, 10)
    turn(pb["J_Bip_C_Neck"], x, -28)
    turn(pb["J_Bip_C_Head"], x, -14)
    # 肩膀往前推（繞垂直的 z 軸，左右相反），手才伸得到把手
    z = Vector((0, 0, 1))
    turn(pb["J_Bip_L_Shoulder"], z, -30)
    turn(pb["J_Bip_R_Shoulder"], z, 30)
    # 雙手握住把手：先用 IK 把手腕放好，再擺手掌、彎手指
    gx, gz, gy = GRIP
    centers = {s: Vector(B(s * gx, gz, gy)) for s in (1, -1)}
    for s, c in centers.items():
        reach(arm, s, wrist_at(c))
    bpy.context.view_layer.update()
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.pose.visual_transform_apply()
    for b in pb:
        for c in list(b.constraints):
            b.constraints.remove(c)
    for s, c in centers.items():
        grip(pb, "L" if s > 0 else "R", c)
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def bake_rest(arm):
    """把現在的姿勢當成新的「站好」姿勢：網格套用骨架變形、骨架套用姿勢，再把骨架綁回去"""
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.parent == arm]
    for o in meshes:
        if o.data.shape_keys:  # 表情的形狀鍵：先拿掉（不然網格套用不了骨架）
            o.shape_key_clear()
        mod = next(m for m in o.modifiers if m.type == "ARMATURE")
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_copy(modifier=mod.name)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def slim_textures():
    for img in bpy.data.images:
        if img.size[0] > TEXTURE:
            img.scale(TEXTURE, TEXTURE * img.size[1] // img.size[0])


def portrait(name, arm):
    """換裝面板用的大頭照：從斜前方拍頭，透明背景"""
    from ride_looks import OUT, shoot, studio
    cam = studio()
    head = arm.matrix_world @ arm.pose.bones["J_Bip_C_Head"].head
    OUT.mkdir(parents=True, exist_ok=True)
    shoot(cam, OUT / f"face-{name}.webp", (200, 200), 15, head.z + 0.1, 4.6, 260)
    for o in list(bpy.data.objects):  # 燈、鏡頭不要跟著匯出
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o)


def build(name="girl"):
    clear()
    load(name)
    for o in list(bpy.data.objects):  # 匯入時多出來的東西
        if o.type == "MESH" and o.parent is None:
            bpy.data.objects.remove(o)
    arm = pose_on_bike()
    bake_rest(arm)
    slim_textures()
    portrait(name, arm)
    raw = OUT_DIR / f"rider_{name}.raw.glb"
    bpy.ops.export_scene.gltf(filepath=str(raw), export_format="GLB", export_image_format="WEBP", export_image_quality=82,
                              export_skins=True, export_morph=False, export_animations=False, export_yup=True,
                              export_extras=False, use_selection=False)
    # -kv：VRoid 的材質是「不受光」的，gltfpack 會以為法線用不到就刪掉；網站換成卡通材質要用到法線
    subprocess.run(["npx", "--no-install", "gltfpack", "-i", str(raw), "-o", str(OUT_DIR / f"rider_{name}.glb"), "-cc",
                    "-kn", "-km", "-kv"], cwd=ROOT, check=True)
    raw.unlink()
    print("BUILT", f"rider_{name}", (OUT_DIR / f"rider_{name}.glb").stat().st_size)
