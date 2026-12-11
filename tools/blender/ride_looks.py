"""換裝面板的穿搭小圖：每一套穿搭（src/app/core/site/ride-looks.json）算一張，加上男生的大頭照。
輸出到 public/art/ride/looks/（WebP、透明背景）。女生是 VRoid 捏的角色，大頭照由 ride_vroid.py 拍。

    python3 tools/blender/build_ride.py looks     （或 blender -b --factory-startup --python tools/blender/build_ride.py -- looks）

騎士的姿勢照網站的算法擺（ride_bike.py 的尺寸、src/app/pages/ride/three/bike.ts 的 poseLeg）：右腳踩在前面。
"""
import bpy, json, math
from mathutils import Vector
from common import hex_rgba
from ride_bike import CRANK, CRANK_ARM, PEDAL_X, SHIN, THIGH, build_bike
from ride_kit import ROOT, clear_scene

LOOKS = json.loads((ROOT / "src" / "app" / "core" / "site" / "ride-looks.json").read_text())
OUT = ROOT / "public" / "art" / "ride" / "looks"
GENDERS = ("boy",)  # Blender 做的騎士只剩男生；女生換成 VRoid 角色（ride_vroid.py）


def paint(name, color):
    bpy.data.materials[f"outfit_{name}"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_rgba(color)


def dress(gender, look):
    """跟網站的 Bike.setOutfit 一樣：只留這一套用得到的物件，再上色（沒戴帽子）"""
    top = "sweater" if look["top"] == "hoodie" else look["top"]
    show = {"rider_head", f"rider_hair_{gender}", f"rider_top_{top}"}
    if look["top"] == "hoodie":
        show.add("rider_hood")
    if gender == "girl":
        show.add("rider_bun")
    if look["pants"] == "long":
        show |= {"rider_cuff_l", "rider_cuff_r"}
    for o in bpy.data.objects:
        if o.name.startswith("rider_") and not o.name.startswith(("rider_thigh", "rider_shin")):
            o.hide_render = o.name not in show
    paint("top", look["topColor"])
    paint("pants", look["pantsColor"])
    paint("calf", look["pantsColor"] if look["pants"] == "long" else "#F6D3BC")
    paint("shoe", look["shoe"])


def pose(crank=0.6):
    """兩腳踩在踏板上（兩節的反向運動學，同網站的 poseLeg）"""
    bpy.context.view_layer.update()
    for side, s in (("l", -1), ("r", 1)):
        thigh, shin = bpy.data.objects[f"rider_thigh_{side}"], bpy.data.objects[f"rider_shin_{side}"]
        hx, hy, hz = thigh.location.x, thigh.location.z, -thigh.location.y
        px = s * PEDAL_X
        py = CRANK[0] - s * CRANK_ARM * math.cos(crank) + 0.03
        pz = CRANK[1] - s * CRANK_ARM * math.sin(crank)
        spread = math.atan2(px - hx, hy - py)
        down, dz = math.hypot(px - hx, hy - py), pz - hz
        d = min(THIGH + SHIN - 0.001, max(abs(THIGH - SHIN) + 0.01, math.hypot(down, dz)))
        bend = math.acos(max(-1.0, min(1.0, (THIGH ** 2 + d * d - SHIN ** 2) / (2 * THIGH * d))))
        a = math.atan2(-dz, down) - bend
        thigh.rotation_mode = shin.rotation_mode = "YXZ"
        thigh.rotation_euler = (a, -spread, 0)  # 網站的 z 軸是 Blender 的 -y
        kd = THIGH * math.cos(a)
        kx, ky, kz = hx + kd * math.sin(spread), hy - kd * math.cos(spread), hz - THIGH * math.sin(a)
        shin.location = (kx, -kz, ky)
        shin.rotation_euler = (math.atan2(-(pz - kz), math.hypot(px - kx, ky - py)), -spread, 0)


def studio():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 64
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.quality = 82
    world = bpy.data.worlds.new("studio")
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.92, 1.0, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    for loc, energy in (((3, -4, 5), 3.5), ((-4, -2, 3), 1.2), ((0, 4, 3), 2.0)):  # 主光、補光、輪廓光
        bpy.ops.object.light_add(type="SUN", location=loc)
        light = bpy.context.object
        light.data.energy, light.data.angle = energy, 0.3
        light.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return cam


def shoot(cam, path, size, angle, target_y, dist, lens):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = size
    a = math.radians(angle)
    target = Vector((0, 0, target_y))
    cam.data.lens = lens
    cam.location = target + Vector((dist * math.sin(a), -dist * math.cos(a), 0.3))  # a=0 是正前方
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def build():
    from ride_rider import build_rider
    clear_scene()
    build_bike()
    build_rider()
    for o in bpy.data.objects:  # 籃子會擋住上衣
        if o.name == "bike_basket":
            o.hide_render = True
    pose()
    cam = studio()
    OUT.mkdir(parents=True, exist_ok=True)
    for gender in GENDERS:
        for name, look in LOOKS.items():
            dress(gender, look)
            shoot(cam, OUT / f"{gender}-{name}.webp", (240, 300), 25, 1.2, 4.6, 92)
        dress(gender, LOOKS["campus"])
        shoot(cam, OUT / f"face-{gender}.webp", (200, 200), 15, 1.7, 4.6, 230)
    print("BUILT looks", len(GENDERS) * (len(LOOKS) + 1))
