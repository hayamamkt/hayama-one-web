"""建模腳本共用的小工具：顏色換算、座標換算"""


def hex_rgba(h):
    """#RRGGBB（sRGB）→ Blender 要的線性 RGBA"""
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, 1.0)


def B(x, z, y=0.0):
    """網站座標 (x, z, 高度 y) → Blender 座標"""
    return (x, -z, y)
