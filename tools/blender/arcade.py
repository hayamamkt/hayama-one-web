"""Breakout Fever Forever 電玩館，和旁邊充電中的雙足機器人。

電玩館是一棟窄高的深藍色樓，外牆爬滿管線、冷氣、配電箱，重點是誇張的霓虹招牌：
- 左前方一面直立大招牌 FEVER，旁邊細長的 FOREVER
- 門口上方橫招牌 BREAKOUT
- 二樓牆上一整面「打磚塊」霓虹：三排磚、球拍、球
霓虹材質都叫 neon_<色碼>（見 kit.neon）：白天是沒亮的玻璃管，晚上網站點亮、各自閃爍。

機器人「蛋蛋」：奶油色的蛋形身體、圓形大面罩上兩隻像素眼睛、反關節的雙腳，背著電池、
插著電線在充電。身體（bld_breakout_walker，原點在髖部）網站會讓它像呼吸一樣上下晃、左右看。
"""
import math
from kit import box, cyl, join, mat, neon, set_origin, sphere, text, tube

W, D = 3.0, 2.6     # 一樓寬、深
H1 = 3.0            # 一樓高
H2 = 4.2            # 二樓高（比一樓寬一點）

NAVY, NAVY2 = "#2B3350", "#232A44"
TEAL = "#4E7C7A"
METAL, METAL2 = "#6C7686", "#8B94A3"
DARK = "#171B2B"
PINK, CYAN, YELLOW, ORANGE, WHITE = "#ff3fa4", "#3fe0ff", "#ffd23f", "#ff8a3d", "#fff6c8"


def _neon_frame(cx, cz, y0, w, h, color, r=0.035):
    """招牌外圈一條圓角的霓虹管"""
    c = 0.08
    pts = [(cx - w / 2 + c, y0), (cx + w / 2 - c, y0), (cx + w / 2, y0 + c), (cx + w / 2, y0 + h - c),
           (cx + w / 2 - c, y0 + h), (cx - w / 2 + c, y0 + h), (cx - w / 2, y0 + h - c), (cx - w / 2, y0 + c)]
    return tube([(px, cz, py, r) for px, py in pts], neon(color), closed=True)


def build_arcade(x, z, y):
    """回傳 (電玩館, 標籤位置, 招牌燈光位置)"""
    fz = z + D / 2
    p = []

    # ---- 一樓
    p += [box(x, z, y - 0.05, W + 0.3, D + 0.3, 0.15, mat("#5E6472", rough=0.95), bevel=0.04),
          box(x, z, y + 0.1, W, D, H1 - 0.1, mat(NAVY, rough=0.7), bevel=0.03),
          box(x - 0.75, fz + 0.01, y + 0.15, 1.3, 0.06, 2.3, mat(TEAL, rough=0.75), bevel=0.02)]
    for k in range(6):  # 百葉通風口
        p.append(box(x - 1.05, fz + 0.05, y + 0.35 + k * 0.12, 0.55, 0.04, 0.05, mat(METAL), bevel=0.01))
    for cx_, cy_, w_, h_, col in ((x - 0.45, 1.3, 0.38, 0.5, "#E2574C"), (x - 0.4, 0.55, 0.32, 0.42, "#F2E6C9"),
                                  (x - 1.1, 1.55, 0.3, 0.4, "#5CB8E4")):  # 海報
        p.append(box(cx_, fz + 0.05, y + cy_, w_, 0.02, h_, mat(col), bevel=0.0))
    # 入口：發光的店內、門口一台販賣機
    ex = x + 0.75
    p += [box(ex, fz + 0.02, y + 0.1, 1.25, 0.06, 2.15, mat(DARK)),
          box(ex, fz + 0.05, y + 0.15, 1.05, 0.03, 1.95, mat("#F1E4C4", "window_warm"), bevel=0.0),
          box(ex + 0.05, fz + 0.06, y + 1.55, 0.95, 0.04, 0.5, mat("#3B3A3A"), bevel=0.0)]   # 半拉下的鐵捲門
    for k in range(4):
        p.append(box(ex + 0.05, fz + 0.085, y + 1.6 + k * 0.11, 0.95, 0.02, 0.025, mat("#55534F"), bevel=0.0))
    vx = ex - 0.22
    p += [box(vx, fz + 0.28, y + 0.1, 0.55, 0.42, 1.65, mat("#3FA7B5", rough=0.5), bevel=0.04),
          box(vx - 0.05, fz + 0.5, y + 0.75, 0.38, 0.02, 0.8, mat("#F1E4C4", "window_warm"), bevel=0.0)]
    for r in range(3):
        for c in range(4):
            p.append(cyl(vx - 0.18 + c * 0.088, fz + 0.52, y + 0.82 + r * 0.26, 0.03, 0.15,
                         mat(["#E2574C", "#FFD23F", "#5CB8E4", "#7BD389"][(r + c) % 4], rough=0.4), verts=10))
    p.append(box(vx + 0.2, fz + 0.5, y + 0.95, 0.08, 0.02, 0.3, mat(METAL2), bevel=0.0))  # 投幣口
    # 門口上方的橫招牌 BREAKOUT
    sx, sy = ex - 0.05, y + 2.25
    p += [box(sx, fz + 0.2, sy, 1.95, 0.22, 0.6, mat(DARK), bevel=0.04),
          box(sx, fz + 0.31, sy + 0.06, 1.8, 0.02, 0.48, mat("#3A1030"), bevel=0.0),
          _neon_frame(sx, fz + 0.34, sy + 0.04, 1.86, 0.52, PINK),
          text("BREAKOUT", sx, fz + 0.34, sy + 0.3, 0.3, neon(PINK), depth=0.04)]
    for s in (-0.7, 0.7):
        p.append(box(sx + s, fz + 0.08, sy + 0.55, 0.05, 0.2, 0.05, mat(METAL)))
    # 左上的小招牌 24H
    p += [box(x - 0.75, fz + 0.12, y + 2.55, 0.8, 0.14, 0.34, mat(DARK), bevel=0.03),
          text("24H", x - 0.75, fz + 0.2, y + 2.72, 0.22, neon(YELLOW), depth=0.03)]

    # ---- 二樓：比一樓寬一點，外牆掛滿東西
    U = y + H1
    p += [box(x, z, U - 0.05, W + 0.25, D + 0.25, 0.15, mat(METAL, rough=0.5), bevel=0.03),
          box(x, z, U + 0.1, W + 0.2, D + 0.2, H2 - 0.1, mat(NAVY2, rough=0.7), bevel=0.03),
          box(x, z, U + H2, W + 0.3, D + 0.3, 0.16, mat(METAL, rough=0.5), bevel=0.03)]
    fz2 = z + (D + 0.2) / 2
    # 打磚塊霓虹：深色底板、外框、三排磚、球拍、球
    bx, by, bw, bh = x + 0.55, U + 0.55, 1.75, 2.2
    p += [box(bx, fz2 + 0.05, by, bw, 0.1, bh, mat("#120F1E"), bevel=0.03),
          _neon_frame(bx, fz2 + 0.13, by + 0.05, bw - 0.1, bh - 0.1, CYAN)]
    colors = [PINK, ORANGE, YELLOW]
    for r in range(3):
        for c in range(4):
            if (r, c) in ((1, 2), (2, 0)):
                continue  # 打掉了兩塊
            p.append(box(bx - 0.6 + c * 0.4, fz2 + 0.13, by + bh - 0.45 - r * 0.26, 0.33, 0.06, 0.15,
                         neon(colors[r]), bevel=0.05))
    p += [box(bx - 0.15, fz2 + 0.13, by + 0.25, 0.55, 0.06, 0.1, neon(CYAN), bevel=0.04),   # 球拍
          sphere(bx + 0.25, fz2 + 0.15, by + 0.9, 0.09, neon(WHITE), seg=14)]               # 球
    for k in range(4):  # 球飛過的軌跡（越遠越小）
        p.append(sphere(bx + 0.18 - k * 0.12, fz2 + 0.15, by + 0.75 - k * 0.12, 0.035 - k * 0.006, neon(WHITE), seg=8))
    # 左前方的直立大招牌 FEVER，旁邊細長的 FOREVER
    vx, vz, vy, vh = x - 1.45, fz2 + 0.3, U + 0.1, 4.3
    p += [box(vx, vz, vy, 1.2, 0.36, vh, mat(DARK), bevel=0.05),
          box(vx, vz + 0.17, vy + 0.1, 1.04, 0.03, vh - 0.2, mat("#3A1030"), bevel=0.0),
          _neon_frame(vx, vz + 0.2, vy + 0.08, 1.08, vh - 0.16, PINK, r=0.04),
          _neon_frame(vx, vz + 0.2, vy + 0.2, 0.84, vh - 0.4, "#c64dff", r=0.025)]
    for k, ch in enumerate("FEVER"):
        p.append(text(ch, vx, vz + 0.21, vy + vh - 0.6 - k * 0.78, 0.68, neon(PINK), depth=0.05))
    fx = vx - 0.82
    p += [box(fx, vz - 0.05, vy + 0.4, 0.34, 0.3, 3.4, mat(DARK), bevel=0.04),
          _neon_frame(fx, vz + 0.11, vy + 0.47, 0.24, 3.26, CYAN, r=0.02),
          text("FOREVER", fx, vz + 0.12, vy + 2.1, 0.25, neon(CYAN), depth=0.03, roll=-math.pi / 2)]
    for hy in (0.5, 3.6):  # 招牌固定架
        p += [box(vx + 0.7, vz - 0.3, vy + hy, 0.5, 0.5, 0.07, mat(METAL)),
              box(fx + 0.3, vz - 0.05, vy + hy, 0.35, 0.07, 0.07, mat(METAL))]
    # 右邊外牆：冷氣、配電箱、小窗、管線
    rx = x + (W + 0.2) / 2
    for k, (dz, dy) in enumerate(((0.5, 0.6), (-0.4, 0.6), (0.3, 2.6))):
        p += [box(rx + 0.2, z + dz, U + dy, 0.4, 0.7, 0.55, mat("#C9CED6", rough=0.5), bevel=0.04),
              cyl(rx + 0.41, z + dz, U + dy + 0.27, 0.2, 0.02, mat("#5B6472"), verts=20, rot=(0, math.pi / 2, 0))]
    p += [box(rx + 0.05, z - 0.6, U + 2.3, 0.08, 0.6, 0.7, mat("#BFE3F2", "window", rough=0.2), bevel=0.02),
          box(rx + 0.08, z - 0.6, U + 2.25, 0.06, 0.7, 0.8, mat(METAL2), bevel=0.01),
          box(rx + 0.12, z + 0.85, U + 1.6, 0.18, 0.4, 0.55, mat("#7A8794", rough=0.5), bevel=0.03)]
    for k in range(4):  # 窗上的鐵格
        p.append(box(rx + 0.11, z - 0.84 + k * 0.16, U + 2.25, 0.03, 0.03, 0.8, mat(DARK), bevel=0.0))
    pipe = mat("#5B6472", rough=0.4)
    p += [tube([(rx + 0.08, fz2 - 0.1, y + 0.1, 0.06), (rx + 0.08, fz2 - 0.1, U + H2 + 0.3, 0.06)], pipe),
          tube([(rx + 0.15, z - 1.2, y + 0.1, 0.05), (rx + 0.15, z - 1.2, U + 1.3, 0.05), (rx + 0.15, z - 0.2, U + 1.35, 0.05)],
               pipe),
          tube([(x - 1.2, fz2 + 0.06, U + H2, 0.04), (x - 0.4, fz2 + 0.06, U + H2 - 0.2, 0.04),
                (x + 0.3, fz2 + 0.06, U + H2 - 0.05, 0.04)], mat("#1C1C22")),             # 垂下來的電線
          tube([(x + 1.4, fz2 + 0.06, U + H2 - 0.1, 0.035), (x + 1.2, fz2 + 0.06, U + 2.95, 0.035),
                (x + 1.45, fz2 + 0.06, U + 2.9, 0.035)], mat("#1C1C22"))]
    # 右前角：紅燈籠和探照燈
    lx, lz = rx + 0.35, fz2 - 0.25
    p += [box(rx + 0.15, lz, U + 0.95, 0.35, 0.05, 0.05, mat(METAL)),
          cyl(lx, lz, U + 0.35, 0.008, 0.6, mat(DARK), verts=6),
          sphere(lx, lz, U + 0.1, 0.27, neon("#ff4a3d"), scale=(1, 1, 1.25), seg=20),
          cyl(lx, lz, U + 0.38, 0.12, 0.06, mat(DARK), verts=16),
          cyl(lx, lz, U - 0.26, 0.12, 0.06, mat(DARK), verts=16)]
    for k in range(3):  # 燈籠的骨架
        p.append(cyl(lx, lz, U - 0.08 + k * 0.17, 0.27 - abs(k - 1) * 0.05, 0.015, mat(DARK), verts=24))
    p += [box(rx + 0.12, lz, U + 1.55, 0.25, 0.05, 0.05, mat(METAL)),
          sphere(lx, lz + 0.05, U + 1.55, 0.2, mat("#3B4250", rough=0.3), scale=(1, 0.6, 1), seg=18),
          cyl(lx, lz + 0.15, U + 1.55, 0.14, 0.02, mat("#FFF3C4", "lamp_glow", rough=0.3), verts=20,
              rot=(math.pi / 2, 0, 0))]

    # ---- 屋頂：機房、衛星天線、煙囪、天線燈、紅色警示燈
    R = U + H2 + 0.16
    p += [box(x + 0.35, z - 0.25, R, 1.7, 1.5, 0.75, mat(METAL, rough=0.5), bevel=0.04),
          box(x + 0.35, z - 0.25, R + 0.75, 1.8, 1.6, 0.08, mat(METAL2), bevel=0.02),
          box(x + 0.35, z + 0.51, R + 0.2, 0.9, 0.03, 0.35, mat(DARK), bevel=0.0)]
    p += [cyl(x - 0.9, z - 0.6, R, 0.05, 0.5, mat(METAL2), verts=10),
          sphere(x - 0.9, z - 0.5, R + 0.75, 0.42, mat("#C9CED6", rough=0.4), scale=(1, 0.35, 1), rot=(0.5, 0, 0.4),
                 seg=24),
          sphere(x - 0.9, z - 0.38, R + 0.8, 0.05, mat(DARK), seg=8)]
    p.append(tube([(x + 1.2, z - 1.0, R - 0.1, 0.1), (x + 1.2, z - 1.0, R + 1.0, 0.1), (x + 1.15, z - 0.75, R + 1.3, 0.1),
                   (x + 1.05, z - 0.45, R + 1.3, 0.1)], mat("#9C5A3C", rough=0.6)))
    p += [cyl(x - 0.2, z + 0.5, R, 0.025, 1.4, mat(DARK), verts=8),
          sphere(x - 0.2, z + 0.5, R + 1.45, 0.09, mat("#FFE9A8", "lamp_glow", rough=0.3), seg=12),
          sphere(x + 1.1, fz2, R + 0.05, 0.08, neon("#ff2a2a"), seg=12)]

    # ---- 地上：冷氣室外機、瓦斯桶、垃圾籠
    for k in range(2):
        p += [box(x - 1.1 + k * 0.62, fz + 0.42, y, 0.56, 0.4, 0.5, mat("#C9CED6", rough=0.5), bevel=0.04),
              cyl(x - 1.1 + k * 0.62, fz + 0.63, y + 0.25, 0.18, 0.02, mat("#5B6472"), verts=20, rot=(math.pi / 2, 0, 0))]
    for k in range(2):
        p += [cyl(x - 1.85, z + 0.6 - k * 0.42, y, 0.17, 0.62, mat(["#7E8A96", "#C7B9A3"][k], rough=0.5), verts=20),
              sphere(x - 1.85, z + 0.6 - k * 0.42, y + 0.62, 0.17, mat(["#7E8A96", "#C7B9A3"][k], rough=0.5),
                     scale=(1, 1, 0.5), seg=16)]
    cx_, cz_ = x + 1.25, fz + 0.45
    for dx in (-0.3, 0.3):
        for dz in (-0.25, 0.25):
            p.append(box(cx_ + dx, cz_ + dz, y, 0.04, 0.04, 0.8, mat(METAL2), bevel=0.0))
    for hy in (0.0, 0.4, 0.78):
        p += [box(cx_, cz_ - 0.25, y + hy, 0.64, 0.03, 0.03, mat(METAL2), bevel=0.0),
              box(cx_, cz_ + 0.25, y + hy, 0.64, 0.03, 0.03, mat(METAL2), bevel=0.0)]
    p.append(box(cx_, cz_, y + 0.02, 0.5, 0.4, 0.45, mat("#C24B4B"), bevel=0.04))  # 籠子裡的紅色垃圾袋堆

    # ---- 機器人：腳和電線跟著建築，身體另外一個物件
    wx, wz = x + 2.55, z + 0.35
    p += _walker_legs(wx, wz, y)
    body = _walker_body(wx, wz, y)
    p.append(tube([(wx, wz - 0.72, y + HIP + 0.32, 0.03), (wx - 0.1, wz - 0.95, y + 0.12, 0.03),
                   (wx - 0.7, wz - 0.7, y + 0.03, 0.03), (rx + 0.02, z + 0.1, y + 0.55, 0.03)], mat("#1C1C22")))
    arcade = join(p, "bld_breakout")
    return arcade, (x, z, R + 1.3), (vx, vy + vh * 0.55, vz + 1.0)


# ---------------------------------------------------------------- 雙足機器人

HIP = 1.2
CREAM, MINT, CHAR, ACCENT = "#EFE7D6", "#7FD1C1", "#3B4048", "#FFC83D"


def _walker_legs(x, z, y):
    """反關節的雙腳：大腿往前下、小腿往後下，扁平的大腳掌"""
    p = []
    leg, joint = mat(CHAR, rough=0.45), mat(ACCENT, rough=0.4)
    for s in (-1, 1):
        lx = x + s * 0.33
        hip, knee, ankle = (lx, z, y + HIP), (lx, z + 0.38, y + 0.68), (lx, z - 0.12, y + 0.24)
        p += [tube([(*hip, 0.075), (*knee, 0.065)], leg),
              tube([(lx + s * 0.07, z + 0.05, y + HIP - 0.1, 0.025), (lx + s * 0.07, z + 0.33, y + 0.78, 0.025)],
                   mat("#C7CDD3", rough=0.25)),                                     # 油壓桿
              sphere(*knee, 0.1, joint, seg=16),
              tube([(*knee, 0.06), (*ankle, 0.05)], leg),
              sphere(*ankle, 0.07, joint, seg=14),
              box(lx, z + 0.02, y, 0.3, 0.5, 0.12, leg, bevel=0.05)]
        for t in (-0.09, 0.0, 0.09):  # 腳趾
            p.append(sphere(lx + t, z + 0.3, y + 0.05, 0.055, leg, scale=(1, 1.3, 0.8), seg=10))
    return p


def _walker_body(x, z, y):
    """蛋形身體、大面罩、像素眼睛、耳朵天線、背上的電池。原點在髖部，網站讓它呼吸、左右看"""
    by = y + HIP
    eye = mat("#6CF7FF", "robot_eye", rough=0.3)
    p = [sphere(x, z, by + 0.38, 0.5, mat(CREAM, rough=0.5), scale=(1.25, 1.1, 1.0), seg=32),
         cyl(x, z, by + 0.02, 0.36, 0.14, mat(CHAR, rough=0.45), verts=24, bevel=0.03),
         sphere(x, z + 0.42, by + 0.42, 0.3, mat("#1E2430", rough=0.12), scale=(1.3, 0.45, 0.85), seg=28),
         sphere(x - 0.35, z + 0.3, by + 0.2, 0.06, mat(MINT, rough=0.4), seg=10),
         sphere(x - 0.2, z + 0.42, by + 0.12, 0.05, mat(ACCENT, rough=0.4), seg=10)]
    for s in (-1, 1):  # 像素眼睛：兩個 2×2 的小方塊
        for dx in (0, 1):
            for dy in (0, 1):
                p.append(box(x + s * 0.13 + (dx - 0.5) * 0.055, z + 0.555, by + 0.38 + (dy - 0.5) * 0.055,
                             0.05, 0.03, 0.05, eye, bevel=0.008))
    for s in (-1, 1):  # 耳朵
        p += [sphere(x + s * 0.62, z, by + 0.42, 0.16, mat(MINT, rough=0.4), scale=(0.5, 1, 1), seg=18),
              sphere(x + s * 0.68, z, by + 0.42, 0.07, mat(ACCENT, rough=0.4), scale=(0.5, 1, 1), seg=12)]
    p += [tube([(x + 0.62, z, by + 0.55, 0.018), (x + 0.66, z - 0.05, by + 0.95, 0.015)], mat(CHAR)),
          sphere(x + 0.66, z - 0.05, by + 0.98, 0.05, mat("#FF5F5F", rough=0.4), seg=12),
          cyl(x, z - 0.05, by + 0.86, 0.16, 0.05, mat(MINT, rough=0.4), verts=24, bevel=0.015),   # 頭頂的蓋子
          sphere(x, z - 0.58, by + 0.35, 0.5, mat(ACCENT, rough=0.45), scale=(0.75, 0.3, 0.38), seg=20),   # 電池
          box(x, z - 0.72, by + 0.3, 0.12, 0.06, 0.12, mat(CHAR), bevel=0.02)]
    for k in range(3):  # 電量格
        p.append(box(x - 0.18 + k * 0.12, z - 0.71, by + 0.42, 0.08, 0.02, 0.06, mat("#7BD389", "robot_eye_green", rough=0.3),
                     bevel=0.005))
    return set_origin(join(p, "bld_breakout_walker"), x, z, by)
