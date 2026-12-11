"""騎腳踏車的人：大頭、大眼睛的 Q 版 3D 角色（男生、女生各一種髮型），跟腳踏車一起匯出到 bike.glb。

姿勢是坐在座墊上、往前握著把手；腿由網站依踏板位置擺角度（見 ride_bike.py 的 THIGH、SHIN）。

物件命名（Three.js 端靠名字辨識，網站一次只顯示需要的那幾個）：
- rider_head                         頭、臉（眼睛、眉毛、嘴巴、腮紅）、耳朵、脖子、手
- rider_hair_girl / rider_hair_boy   女生、男生的頭髮（含女生的睫毛）
- rider_bun / rider_tail             女生綁的頭髮：沒戴帽子是頭頂的包包頭，戴帽子改成後面的低馬尾
- rider_top_sweater / rider_top_tee  上衣：寬鬆大學 T（長袖、羅紋袖口）、短袖 T 恤（露出手臂）
- rider_hood                         帽 T 才有的帽子、抽繩、口袋（跟大學 T 一起顯示）
- rider_hat_helmet / straw / cap     三種帽子
- rider_thigh_l/r、rider_shin_l/r    大腿、小腿（原點在髖、膝，朝正下方），網站依踏板位置擺角度
- rider_cuff_l/r                     長褲反摺的褲管（掛在小腿底下，跟著小腿動；短褲時藏起來）

可以換顏色的材質（outfit_*）：skin 皮膚、hair 頭髮、top 上衣、pants 褲子、calf 小腿（短褲是皮膚色）、
shoe 鞋子、hat 帽子
"""
import bmesh, bpy, math
from mathutils import Vector
from common import B
from kit import box, cyl, finish, join, mat, set_origin, sphere, tube
from ride_bike import GRIP, HIP, SHIN, THIGH

HEAD = (0.0, 0.08, 1.74)    # 頭的中心 (x, z, y)：大約 4.5 頭身
HEAD_R = 0.24
HEAD_S = (1.0, 0.95, 0.98)  # 頭的比例 (x 寬, z 深, y 高)
K = HEAD_R / 0.3            # 頭髮、帽子的尺寸是照半徑 0.3 的頭量的，跟著頭一起縮放
SHOULDER_Y = 1.4


def surface(u, v, out=0.0):
    """頭的表面上一點 (x, z, y) 和那裡朝外的方向（網站座標）。
    u 是水平角（0 是正前方、正值往騎士的左邊 +x），v 是仰角（0 是眼睛那一圈、正值往上）"""
    n = (math.sin(u) * math.cos(v), math.cos(u) * math.cos(v), math.sin(v))
    r = HEAD_R + out
    return (HEAD[0] + n[0] * r * HEAD_S[0], HEAD[1] + n[1] * r * HEAD_S[1], HEAD[2] + n[2] * r * HEAD_S[2]), n


def stick(u, v, size, material, out=0.0):
    """貼在頭上的扁橢圓（眼睛、腮紅）：size 是 (寬, 高, 厚)，厚度朝著表面的法線"""
    (x, z, y), n = surface(u, v, out)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1.0, location=B(x, z, y))
    o = bpy.context.object
    o.scale = size
    o.rotation_euler = Vector(B(*n)).to_track_quat("Z", "Y").to_euler()
    return finish(o, material, angle=180)


def strand(path, r0, r1, material, out=0.02, flat=None):
    """沿著頭的表面長的一撮頭髮：path 是 [(u, v, 離表面多遠)]，從髮根的 r0 漸漸細到髮尾的 r1。
    髮根先埋進頭髮的殼裡，看起來才像從頭上長出來，不會露出切平的斷面。
    flat（0～1）把這撮頭髮往頭上壓扁：圓管變成貼著頭、寬寬的一片髮束（瀏海用）"""
    r0, r1, out = r0 * K, r1 * K, out * K
    (u, v, o) = path[0]
    pts = [(*surface(u, v, out + (o - 0.035) * K)[0], r0 * 0.5)]
    for i, (u, v, o) in enumerate(path):
        (x, z, y), _ = surface(u, v, out + o * K)
        t = i / (len(path) - 1)
        pts.append((x, z, y, r0 + (r1 - r0) * t))
    o = tube(pts, material, res=6)
    if flat is not None:
        c, sc = Vector(B(*HEAD)), Vector(B(HEAD_S[0], HEAD_S[1], HEAD_S[2]))
        sc.y = -sc.y
        rest = HEAD_R * 1.07
        for vert in o.data.vertices:
            d = (vert.co - c) / 1.0
            d = Vector((d.x / sc.x, d.y / sc.y, d.z / sc.z))  # 換到「頭是正圓」的空間
            r = d.length
            d *= (rest + (r - rest) * flat) / r
            vert.co = c + Vector((d.x * sc.x, d.y * sc.y, d.z * sc.z))
    return o


def shell(material, keep, grow=1.08, seg=40, lift=0.0, thick=0.02):
    """比頭大一圈的殼（頭髮的底、帽子）：keep(n) 決定哪裡要留（n 是朝外的方向 (x, z, y)），
    例如挖掉臉的部分；lift 把整個殼往上抬"""
    x, z, y = HEAD
    r = HEAD_R * grow
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=B(x, z, y + lift))
    o = bpy.context.object
    bm = bmesh.new()
    bm.from_mesh(o.data)
    gone = [v for v in bm.verts if not keep((v.co.x / r, -v.co.y / r, v.co.z / r))]
    bmesh.ops.delete(bm, geom=gone, context="VERTS")
    bm.to_mesh(o.data)
    bm.free()
    o.scale = HEAD_S
    o = finish(o, material, angle=180)
    m = o.modifiers.new("solid", "SOLIDIFY")  # 殼要有厚度，從旁邊看過去才不會穿幫
    m.thickness, m.offset = thick, -1
    bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def ring(x, z, y, rx, rz, thick, material, tilt=0.0, n=16):
    """水平的一圈（領口、衣襬、褲管反摺）：rx、rz 是左右、前後的半徑；tilt 讓前面往上翹"""
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        dz = rz * math.cos(a)
        pts.append((x + rx * math.sin(a), z + dz, y + dz * math.tan(tilt), thick))
    return tube(pts, material, res=4, closed=True)


# ---------------------------------------------------------------- 頭、臉

def build_head(skin, hair):
    """臉照參考的角色設定圖：小小的深色橢圓眼睛、一顆亮點，淡淡的眉毛和腮紅，小小的微笑"""
    eye, shine = mat("#2A1B15", rough=0.2), mat("#FFFFFF", rough=0.2)
    mouth, blush = mat("#B0574A", rough=0.6), mat("#F6BFB2", rough=0.8)
    hx, hz, hy = HEAD
    p = [sphere(hx, hz, hy, HEAD_R, skin, scale=HEAD_S, seg=32),
         sphere(hx, hz + 0.025, hy - 0.08, HEAD_R * 0.74, skin, scale=(0.95, 0.9, 0.85), seg=24),  # 下巴、臉頰
         cyl(0, 0.03, SHOULDER_Y, 0.045, 0.2, skin, verts=16)]                                       # 細細的脖子
    for s in (-1, 1):
        u = 0.36 * s
        p += [stick(u, -0.12, (0.033, 0.045, 0.014), eye, out=-0.004),                  # 眼睛
              stick(u - 0.012, -0.08, (0.009, 0.01, 0.008), shine, out=0.006),       # 亮點
              stick(0.6 * s, -0.36, (0.035, 0.02, 0.008), blush, out=-0.004),        # 腮紅
              sphere(*surface(1.5 * s, -0.12, -0.02)[0], 0.045, skin, scale=(0.5, 0.75, 1.0), seg=12)]  # 耳朵
        p.append(strand([(u - 0.08 * s, 0.24, 0), (u, 0.27, 0), (u + 0.08 * s, 0.25, 0)], 0.008, 0.006, hair, out=0.0))  # 眉毛
    p.append(strand([(-0.07, -0.42, 0), (-0.03, -0.46, 0), (0.03, -0.46, 0), (0.07, -0.42, 0)], 0.007, 0.007, mouth, out=-0.004))
    p.append(sphere(*surface(0, -0.26, -0.008)[0], 0.012, skin, seg=10))  # 鼻子：一點點
    # 手：握在把手上（袖子另外跟著上衣）
    gx, gz, gy = GRIP
    for s in (-1, 1):
        p.append(sphere(gx * s, gz, gy + 0.03, 0.046, skin, scale=(1.0, 1.0, 0.85), seg=12))
    join(p, "rider_head")


# ---------------------------------------------------------------- 頭髮

def _hairline(front_v):
    """頭髮殼留下的地方：前面從髮線 front_v 往上，兩側、後面一路到脖子"""
    def keep(n):
        x, z, y = n
        if z > 0.4 and y < front_v and abs(x) < 0.8:  # 臉；兩側的頭髮蓋到耳朵
            return False
        return y > -0.45 if z > -0.3 else y > -0.75   # 後腦勺蓋得比較低
    return keep


def build_girl_hair(hair):
    """照參考的角色設定圖：右邊旁分、大片斜斜蓋下來的瀏海，耳朵前面各垂一撮細細的鬢髮，
    其他頭髮往上綁成頭頂後方的馬尾"""
    lash = mat("#2A1B15", rough=0.4)
    p = [shell(hair, _hairline(0.45), grow=1.06)]
    # 瀏海：從騎士右邊（-x）的分線往左邊掃過去，一片一片貼著頭，髮尾尖尖的停在眉毛、眼睛上方
    for u0, u1, v1, r in ((-0.3, 0.85, 0.15, 0.14), (-0.3, 0.55, 0.1, 0.14), (-0.32, 0.25, 0.04, 0.14),
                          (-0.36, -0.05, 0.08, 0.13), (-0.42, -0.4, 0.12, 0.12), (-0.48, -0.78, 0.0, 0.11)):
        p.append(strand([(u0, 0.95, -0.01), ((u0 * 2 + u1) / 3, 0.72, 0.01), ((u0 + u1 * 2) / 3, 0.45, 0.015),
                         (u1, v1, 0.005)], r, 0.015, hair, flat=0.3))
    # 鬢髮：耳朵前面各一撮，細細長長垂到下巴，尾巴微微往內勾
    for s in (-1, 1):
        p.append(strand([(0.95 * s, 0.45, 0.0), (0.92 * s, 0.05, 0.01), (0.88 * s, -0.4, 0.02), (0.8 * s, -0.95, 0.01)],
                        0.055, 0.01, hair, flat=0.6))
    # 睫毛：眼睛上緣細細一道，外眼角稍微往上
    for s in (-1, 1):
        u = 0.36 * s
        p.append(strand([(u - 0.06 * s, -0.04, 0), (u, -0.01, 0.002), (u + 0.07 * s, -0.04, 0.002)],
                        0.007, 0.005, lash, out=-0.003))
    join(p, "rider_hair_girl")
    # 馬尾（沒戴帽子）：頭頂後方綁起來，髮尾往後垂到後腦勺
    (bx, bz, by), _ = surface(math.pi, 0.6, 0.04)
    tail = [sphere(bx, bz, by, 0.08 * K, hair, scale=(1.1, 1.0, 0.9), seg=20),
            strand([(math.pi, 0.66, 0.16), (math.pi + 0.05, 0.45, 0.26), (math.pi + 0.12, 0.1, 0.22), (math.pi + 0.2, -0.25, 0.1)],
                   0.1, 0.02, hair, out=0.0)]
    join(tail, "rider_bun")
    # 低馬尾（戴帽子時）：從後腦勺垂下來
    join([strand([(math.pi, -0.15, 0.04), (math.pi, -0.45, 0.12), (math.pi + 0.1, -0.85, 0.12)], 0.08, 0.02, hair, out=0.0)],
         "rider_tail")


def build_boy_hair(hair):
    p = [shell(hair, _hairline(0.5), grow=1.06)]
    # 瀏海：從頭頂往前一撮一撮蓋下來，參差一點
    for u, v1, r, bend in ((-0.6, 0.3, 0.07, -0.08), (-0.32, 0.2, 0.08, -0.05), (-0.05, 0.24, 0.085, 0.02),
                           (0.22, 0.18, 0.08, 0.06), (0.48, 0.26, 0.075, 0.08), (0.75, 0.35, 0.065, 0.1)):
        p.append(strand([(u * 0.7, 0.85, -0.012), (u * 0.9, 0.6, 0.01), (u + bend, v1 + 0.12, 0.02), (u + bend * 1.6, v1, 0.0)],
                        r * 1.2, 0.014, hair, flat=0.4))
    # 兩側短短的鬢角、後腦勺翹起來的幾撮
    for s in (-1, 1):
        p.append(strand([(1.0 * s, 0.5, 0.0), (1.02 * s, 0.1, 0.01), (0.95 * s, -0.3, 0.0)], 0.06, 0.016, hair, flat=0.4))
        p.append(strand([(2.85 * s, -0.2, 0.0), (2.9 * s, -0.45, 0.02), (2.95 * s, -0.62, 0.035)], 0.045, 0.014, hair))
    p.append(strand([(math.pi, 1.2, 0.0), (math.pi, 1.35, 0.06), (math.pi + 0.3, 1.25, 0.12)], 0.05, 0.012, hair))  # 呆毛
    join(p, "rider_hair_boy")


# ---------------------------------------------------------------- 上衣

def _torso(top, r=1.0, hem=0.0):
    """身體：坐著往前傾，從腰到肩膀；左右寬一點。hem 是衣襬羅紋往內收多少"""
    hx, hy, hz = HIP
    o = tube([(0, hz - 0.01, hy - 0.01, (0.17 - hem) * r), (0, hz, hy + 0.05, 0.17 * r), (0, -0.08, 1.2, 0.155 * r),
              (0, -0.01, 1.35, 0.14 * r), (0, 0.03, SHOULDER_Y + 0.04, 0.07)], top, res=10)
    for v in o.data.vertices:
        v.co.x *= 1.2
    return o


def _shoulder(s):
    return (0.17 * s, 0.0, SHOULDER_Y - 0.04)


def build_sweater(top):
    """寬鬆的大學 T：落肩、袖子蓬蓬的，袖口、衣襬、領口一圈羅紋"""
    hx, hy, hz = HIP
    gx, gz, gy = GRIP
    p = [_torso(top, hem=0.03),
         ring(0, 0.03, SHOULDER_Y + 0.03, 0.062, 0.056, 0.016, top, tilt=0.2)]  # 領口
    for s in (-1, 1):
        sx, sz, sy = _shoulder(s)
        p += [sphere(sx * 0.95, sz - 0.01, sy, 0.07, top, seg=14),
              tube([(sx, sz, sy, 0.065), (0.25 * s, 0.14, 1.22, 0.068), (0.26 * s, 0.29, 1.1, 0.074),
                    (gx * s, gz - 0.05, gy + 0.04, 0.058)], top, res=8),
              ring(gx * s, gz - 0.045, gy + 0.035, 0.05, 0.05, 0.017, top)]        # 袖口：蓋住半個手
    join(p, "rider_top_sweater")


def build_tee(top, skin):
    """短袖 T 恤：袖子到手肘上面，露出手臂"""
    gx, gz, gy = GRIP
    p = [_torso(top, 0.93), ring(0, 0.03, SHOULDER_Y + 0.03, 0.06, 0.055, 0.014, top, tilt=0.2)]
    for s in (-1, 1):
        sx, sz, sy = _shoulder(s)
        p += [sphere(sx * 0.95, sz, sy, 0.068, top, seg=14),
              tube([(sx * 0.95, sz, sy, 0.064), (0.22 * s, 0.07, 1.28, 0.062)], top, res=6),
              tube([(0.2 * s, 0.03, 1.3, 0.04), (0.24 * s, 0.17, 1.2, 0.038), (gx * s, gz - 0.03, gy + 0.03, 0.033)], skin, res=6)]
    join(p, "rider_top_tee")


def build_hood(top):
    """帽 T 多出來的：背後垂著的帽子、胸前兩條抽繩、肚子前的大口袋"""
    cord = mat("#F7F4EE", rough=0.6)
    p = [sphere(0, -0.13, SHOULDER_Y + 0.02, 0.14, top, scale=(1.15, 0.6, 0.75), seg=18),
         ring(0, -0.02, SHOULDER_Y + 0.05, 0.11, 0.095, 0.03, top, tilt=0.35),
         box(0, 0.04, 1.06, 0.22, 0.05, 0.13, top, bevel=0.022, tilt=0.35)]
    for s in (-1, 1):
        p.append(tube([(0.035 * s, 0.08, SHOULDER_Y + 0.02, 0.008), (0.04 * s, 0.13, 1.3, 0.008), (0.04 * s, 0.16, 1.22, 0.011)], cord, res=4))
    join(p, "rider_hood")


# ---------------------------------------------------------------- 帽子

def dome(material, front, back, grow, lift, thick):
    """帽子的帽殼：比頭大一圈的球，用一個斜的平面切掉下半部，邊緣是平滑的一圈。
    front、back 是前面、後面切在多高（朝外方向的高度分量，-1～1）：前面停在眉毛上方，後面蓋得比較低"""
    x, z, y = HEAD
    r = HEAD_R * grow
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=B(x, z, y + lift))
    o = bpy.context.object
    a, b = (front + back) / 2, (front - back) / 2
    no = Vector((0, b, 1))  # 留下 高度 - b·(往前) > a 的那一側（Blender 的 -y 是前面）
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=no * (a * r / no.length_squared),
                           plane_no=no.normalized(), clear_inner=True)
    bm.to_mesh(o.data)
    bm.free()
    o.scale = HEAD_S
    o = finish(o, material, angle=180)
    m = o.modifiers.new("solid", "SOLIDIFY")
    m.thickness, m.offset = thick, -1
    bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def visor(front, grow, lift, width, reach, tilt, material):
    """帽舌、帽簷：扁扁的半圓片，中心放在帽殼的前緣（front 同 dome），後半片藏進帽殼裡，
    所以一定跟帽子接在一起。reach 是往前伸多長，tilt 是往下垂多少（弧度）"""
    hx, hz, hy = HEAD
    r = HEAD_R * grow
    z = hz + math.sqrt(1 - front * front) * r * HEAD_S[1]
    y = hy + lift + front * r * HEAD_S[2]
    return sphere(hx, z, y - 0.008 * K, 1.0, material, scale=(width, reach, 0.012 * K), rot=(tilt, 0, 0), seg=24)


def build_hats(hat):
    """三種帽子：都是只留上半部的帽殼，蓋在頭髮上、露出整張臉。尺寸跟著頭（K）縮放"""
    hx, hz, hy = HEAD
    join([dome(hat, 0.4, -0.3, grow=1.32, lift=0.03 * K, thick=0.03 * K),
          visor(0.4, 1.32, 0.03 * K, 0.2 * K, 0.1 * K, 0.35, hat)], "rider_hat_helmet")  # 短短的帽簷
    straw = mat("#E9C982", rough=0.9)
    join([cyl(hx, hz - 0.02 * K, hy + 0.12 * K, 0.56 * K, 0.025 * K, straw, verts=40),
          cyl(hx, hz - 0.02 * K, hy + 0.12 * K, 0.37 * K, 0.22 * K, straw, r2=0.33 * K, verts=32),
          cyl(hx, hz - 0.02 * K, hy + 0.14 * K, 0.372 * K, 0.06 * K, hat, r2=0.365 * K, verts=32)], "rider_hat_straw")
    join([dome(hat, 0.46, -0.25, grow=1.3, lift=0.03 * K, thick=0.025 * K),
          visor(0.46, 1.3, 0.03 * K, 0.21 * K, 0.22 * K, 0.12, hat),  # 帽舌
          sphere(hx, hz, hy + 0.42 * K, 0.035 * K, hat, seg=8)], "rider_hat_cap")


# ---------------------------------------------------------------- 腿

def build_legs(pants, calf, shoe):
    """大腿、小腿（含鞋子）各一個物件；網站繞著髖、膝轉。鞋子是厚底的球鞋，長褲的褲管反摺一圈"""
    sole = mat("#ECE9E3", rough=0.7)
    hx, hy, hz = HIP
    foot = hy - THIGH - SHIN  # 鞋底
    for s, side in ((-1, "l"), (1, "r")):
        x = hx * s
        thigh = join([tube([(x, hz, hy, 0.07), (x, hz, hy - THIGH, 0.055)], pants),
                      sphere(x * 0.5, hz + 0.02, hy + 0.04, 0.13, pants, scale=(1.0, 1.0, 0.7), seg=14)],
                     f"rider_thigh_{side}")
        set_origin(thigh, x, hz, hy)
        shin = join([tube([(x, hz, hy - THIGH, 0.052), (x, hz, foot + 0.1, 0.04)], calf),
                     sphere(x, hz + 0.045, foot + 0.055, 0.1, shoe, scale=(0.55, 1.2, 0.55), seg=16),  # 鞋面
                     sphere(x, hz + 0.045, foot + 0.024, 0.1, sole, scale=(0.6, 1.26, 0.24), seg=16)],  # 厚鞋底：圓圓的，比鞋面寬一點點
                    f"rider_shin_{side}")
        set_origin(shin, x, hz, hy - THIGH)
        cuff = ring(x, hz, foot + 0.13, 0.048, 0.048, 0.02, pants)
        cuff.name = cuff.data.name = f"rider_cuff_{side}"
        set_origin(cuff, x, hz, foot + 0.13)
        cuff.parent = shin
        cuff.matrix_parent_inverse = shin.matrix_world.inverted()


def build_rider():
    """預設是白色大學 T、黑長褲、白球鞋（網站換裝時照材質名稱改顏色）"""
    skin, hair = mat("#F6D3BC", "outfit_skin", rough=0.65), mat("#6B4130", "outfit_hair", rough=0.55)
    top, pants = mat("#F4F2EE", "outfit_top", rough=0.85), mat("#2B2F36", "outfit_pants", rough=0.8)
    calf, shoe = mat("#2B2F36", "outfit_calf", rough=0.8), mat("#F7F4EE", "outfit_shoe", rough=0.6)
    hat = mat("#7B4DFF", "outfit_hat", rough=0.4)
    build_head(skin, hair)
    build_girl_hair(hair)
    build_boy_hair(hair)
    build_sweater(top)
    build_tee(top, skin)
    build_hood(top)
    build_hats(hat)
    build_legs(pants, calf, shoe)
