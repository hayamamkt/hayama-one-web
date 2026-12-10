"""借你騎的腳踏車和騎士（每座島共用），匯出成 public/models/ride/bike.glb。

物件命名（Three.js 端靠名字辨識）：
- bike_frame / bike_crank      車身、曲柄（原點在五通，網站讓它轉）
- bike_wheel_f / bike_wheel_r  前後輪（原點在輪軸）
- rider_body                   騎士的上半身
- rider_thigh_l/r、rider_shin_l/r  大腿、小腿（原點在髖、膝，朝正下方），網站依踏板位置擺角度
- 材質 lamp_glow 是車頭燈，晚上發光
"""
import bpy, math
from common import B
from kit import box, cyl, finish, join, mat, set_origin, sphere, tube
from ride_kit import clear_scene, export

WHEEL_R = 0.34
WHEELBASE = 0.5          # 輪軸離車身中心多遠（前後各一）
CRANK = (0.36, -0.04)    # 五通（曲柄中心）的 (高度 y, z)
CRANK_ARM = 0.17
PEDAL_X = 0.14           # 踏板中心離車身中線多遠（左右各一）：腳要踩在這裡，不是踩在車身正中間
GRIP = (0.25, 0.4, 1.04)   # 握把（手握的地方）(x, z, y)；左右各一，騎士的手就放在這裡
HIP = (0.11, 0.98, -0.14)  # 髖關節 (x, y, z)；左右各一
THIGH, SHIN = 0.44, 0.46   # 大腿、小腿長（小腿含鞋）


def build_bike():
    """借你騎的腳踏車（跟葉山的部屋門口那台同款：紫色車架、前面有籃子），和戴紫色安全帽的騎士。
    車頭朝 +z，原點在兩輪中間的地面"""
    frame, tire = mat("#7B4DFF", rough=0.45), mat("#1B2733", rough=0.7)
    metal, dark = mat("#C7CDD3", rough=0.3), mat("#2B2F36", rough=0.5)
    wy = WHEEL_R
    cy, cz = CRANK
    seat = (0.0, 0.93, -0.2)
    head = (0.0, 0.88, 0.3)   # 車頭管頂端
    gx, gz, gy = GRIP
    # 車身：後下叉、座管、上管、下管、前叉、龍頭、座墊、籃子、擋泥板
    p = [tube([(0, -WHEELBASE, wy, 0.025), (0, cz, cy, 0.03)], frame),
         tube([(0, cz, cy, 0.032), (0, seat[2] + 0.02, seat[1] - 0.06, 0.03)], frame),
         tube([(0, seat[2] + 0.02, seat[1] - 0.12, 0.024), (0, -WHEELBASE, wy, 0.022)], frame),
         tube([(0, seat[2] + 0.03, seat[1] - 0.16, 0.03), (0, head[2] - 0.03, head[1] - 0.06, 0.03)], frame),
         tube([(0, cz, cy, 0.034), (0, head[2] - 0.04, head[1] - 0.18, 0.032)], frame),
         tube([(0, head[2] - 0.02, head[1], 0.03), (0, WHEELBASE, wy, 0.022)], frame),
         tube([(0, head[2] - 0.02, head[1], 0.024), (0, gz + 0.03, gy - 0.02, 0.022)], metal),     # 龍頭：往前上方伸到把手
         tube([(-gx, gz, gy, 0.02), (-0.1, gz + 0.03, gy - 0.02, 0.02),                              # 把手：兩端微微往後彎
               (0.1, gz + 0.03, gy - 0.02, 0.02), (gx, gz, gy, 0.02)], metal),
         sphere(0, seat[2], seat[1], 0.09, mat("#3B2F2A"), scale=(0.75, 1.5, 0.45), seg=12),
         box(0, WHEELBASE + 0.02, head[1] - 0.12, 0.36, 0.26, 0.2, mat("#B98552"), bevel=0.03)]
    for s in (-1, 1):  # 握把套：深色的橡膠，騎士的手握在這裡
        p.append(tube([(s * (gx - 0.06), gz + 0.01, gy, 0.03), (s * (gx + 0.05), gz - 0.01, gy, 0.03)], dark))
    for wz in (-WHEELBASE, WHEELBASE):  # 擋泥板：沿著輪胎上緣的弧
        p.append(tube([(0, wz + 0.42 * math.cos(a), wy + 0.42 * math.sin(a), 0.03)
                       for a in (math.radians(d) for d in range(30, 151, 20))], metal, res=6))
    # 車頭燈：晚上網站在這裡放一盞往前照的燈
    p.append(sphere(0, head[2] + 0.1, head[1] - 0.06, 0.06, mat("#FFE9A8", "lamp_glow", rough=0.3, emission=0.2), seg=12))
    join(p, "bike_frame")

    for wz, name in ((WHEELBASE, "bike_wheel_f"), (-WHEELBASE, "bike_wheel_r")):
        w = []
        bpy.ops.mesh.primitive_torus_add(major_radius=WHEEL_R - 0.03, minor_radius=0.035, major_segments=32,
                                         minor_segments=8, location=B(0, wz, wy), rotation=(0, math.pi / 2, 0))
        w.append(finish(bpy.context.object, tire, angle=180))
        w.append(cyl(0, wz, wy, 0.04, 0.1, metal, verts=12, rot=(0, math.pi / 2, 0)))
        for k in range(4):  # 四根粗輻條：輪子轉的時候才看得出來
            a = k * math.pi / 4
            w.append(tube([(0, wz - 0.29 * math.sin(a), wy - 0.29 * math.cos(a), 0.008),
                           (0, wz + 0.29 * math.sin(a), wy + 0.29 * math.cos(a), 0.008)], metal, res=4))
        set_origin(join(w, name), 0, wz, wy)

    c = [cyl(0.05, cz, cy, 0.11, 0.02, metal, verts=24, rot=(0, math.pi / 2, 0))]  # 大齒盤
    for s in (-1, 1):  # 左右曲柄方向相反；踏板一直保持水平就不做了
        x = 0.1 * s
        c += [tube([(x, cz, cy, 0.018), (x, cz, cy - s * CRANK_ARM, 0.018)], dark),
              box(PEDAL_X * s, cz, cy - s * CRANK_ARM - 0.015, 0.1, 0.07, 0.03, dark, bevel=0.01)]
    set_origin(join(c, "bike_crank"), 0, cz, cy)


def build_rider():
    """騎士：大頭的 Q 版，紫色安全帽、湖水綠上衣、深色短褲。上半身一個物件，腿四截（網站擺角度）"""
    skin, shirt, shorts = mat("#F2C7A5", rough=0.7), mat("#4FB3A9", rough=0.75), mat("#2E3440", rough=0.8)
    helmet, shoe = mat("#7B4DFF", rough=0.4), mat("#F7F4EE", rough=0.6)
    hx, hy, hz = HIP
    shoulder = (0.0, 1.42, 0.02)
    p = [sphere(0, hz + 0.02, hy + 0.04, 0.2, shorts, scale=(1.0, 0.8, 0.6), seg=16),           # 屁股
         tube([(0, hz + 0.01, hy + 0.02, 0.15), (0, -0.04, 1.22, 0.16), (0, shoulder[2], shoulder[1], 0.13)], shirt, res=10),
         sphere(0, 0.12, 1.74, 0.25, skin, seg=24),                                              # 頭
         sphere(0, 0.1, 1.79, 0.27, helmet, scale=(1.0, 1.08, 0.82), seg=24),                   # 安全帽
         box(0, 0.33, 1.81, 0.28, 0.12, 0.04, helmet, bevel=0.015, tilt=-0.25)]                  # 帽簷
    for s in (-1, 1):  # 眼睛、手臂、手（手握在車頭的握把 GRIP 上）
        p.append(sphere(0.085 * s, 0.355, 1.72, 0.03, mat("#2B2F36"), scale=(0.8, 0.5, 1.2), seg=8))
        gx, gz, gy = GRIP[0] * s, GRIP[1], GRIP[2]
        p += [tube([(0.17 * s, shoulder[2], shoulder[1] - 0.03, 0.06), (0.23 * s, 0.2, 1.22, 0.05),
                    (gx, gz - 0.03, gy + 0.03, 0.045)], skin),
              sphere(0.17 * s, shoulder[2], shoulder[1] - 0.02, 0.075, shirt, seg=12),
              sphere(gx, gz, gy + 0.03, 0.055, skin, scale=(1.0, 1.0, 0.85), seg=10)]   # 手：握在握把上
    join(p, "rider_body")
    for s, side in ((-1, "l"), (1, "r")):
        x = hx * s
        thigh = join([tube([(x, hz, hy, 0.085), (x, hz, hy - THIGH, 0.07)], shorts)], f"rider_thigh_{side}")
        set_origin(thigh, x, hz, hy)
        shin = join([tube([(x, hz, hy - THIGH, 0.06), (x, hz, hy - THIGH - SHIN + 0.06, 0.045)], skin),
                     box(x, hz + 0.05, hy - THIGH - SHIN, 0.1, 0.22, 0.08, shoe, bevel=0.03)], f"rider_shin_{side}")
        set_origin(shin, x, hz, hy - THIGH)



def build():
    clear_scene()
    build_bike()
    build_rider()
    export("bike")
