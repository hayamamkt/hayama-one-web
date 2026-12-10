"""產生網站圖示：綠底白字的

    h y
    m:o

    pip install fonttools pillow   # 第一次才需要
    python3 tools/art/favicon.py

- public/favicon.svg           主要圖示，字形轉成路徑（瀏覽器畫 favicon 時抓不到網頁字體）
- public/favicon.ico           舊瀏覽器用，16／32／48
- public/apple-touch-icon.png  iOS 主畫面，180×180，底色鋪滿（圓角由系統裁）

字體是 JetBrains Mono ExtraBold（OFL 授權）。左欄 h、m，右欄 y、o，冒號夾在 m 和 o 中間。
"""
import os
import pathlib

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
FONT = os.environ.get("FAVICON_FONT", "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-ExtraBold.ttf")

BG = "#2F6A4C"      # 和葉山的部屋店面同一個綠
FG = "#FFFFFF"
VIEW = 64           # SVG 座標範圍
RADIUS = 14         # SVG 圓角
MARGIN = 6          # 字塊離邊緣至少這麼遠
GAP = 60            # 冒號左右的空隙（字體單位）
ROW_GAP = 40        # 上排下伸部（y 的尾巴）和下排頂端的空隙（字體單位）

font = TTFont(FONT)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()


def glyph(ch):
    return glyphs[cmap[ord(ch)]]


def bounds(ch):
    pen = BoundsPen(glyphs)
    glyph(ch).draw(pen)
    return pen.bounds  # (xMin, yMin, xMax, yMax)，字體單位、y 朝上


def layout():
    """回傳每個字的原點 (字, x, 基線 y)，單位是字體單位、y 朝下；以及整塊字的外框"""
    m, colon, o, h, y = map(bounds, "m:ohy")
    # 下排：m、冒號、o 依墨跡寬度排開
    mx = -m[0]
    cx = mx + m[2] + GAP - colon[0]
    ox = cx + colon[2] + GAP - o[0]
    left = (mx + m[0] + mx + m[2]) / 2       # 左欄中心
    right = (ox + o[0] + ox + o[2]) / 2      # 右欄中心
    hx = left - (h[0] + h[2]) / 2
    yx = right - (y[0] + y[2]) / 2
    # 上排基線在 0，下排基線往下：y 的尾巴＋空隙＋下排最高點
    base2 = -y[1] + ROW_GAP + max(m[3], o[3], colon[3])
    chars = [("h", hx, 0), ("y", yx, 0), ("m", mx, base2), (":", cx, base2), ("o", ox, base2)]
    box = (
        min(x + bounds(c)[0] for c, x, _ in chars),
        min(b - bounds(c)[3] for c, _, b in chars),
        max(x + bounds(c)[2] for c, x, _ in chars),
        max(b - bounds(c)[1] for c, _, b in chars),
    )
    return chars, box


def fit(box, size, margin):
    """把字塊縮放、置中到 size×size 的方框裡，回傳 (縮放, 位移x, 位移y)"""
    w, h = box[2] - box[0], box[3] - box[1]
    s = (size - 2 * margin) / max(w, h)
    return s, (size - w * s) / 2 - box[0] * s, (size - h * s) / 2 - box[1] * s


def svg(chars, box):
    s, dx, dy = fit(box, VIEW, MARGIN)
    paths = []
    for ch, x, base in chars:
        pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
        # 字體 y 朝上，SVG y 朝下：翻轉後移到基線
        glyph(ch).draw(TransformPen(pen, (s, 0, 0, -s, dx + x * s, dy + base * s)))
        paths.append(pen.getCommands())
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VIEW} {VIEW}">'
        f'<rect width="{VIEW}" height="{VIEW}" rx="{RADIUS}" fill="{BG}"/>'
        f'<path fill="{FG}" d="{"".join(paths)}"/></svg>\n'
    )


def raster(chars, box, size, rounded):
    """先畫 8 倍大再縮小，邊緣才會平滑"""
    big = size * 8
    scale = big / VIEW
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    if rounded:
        draw.rounded_rectangle((0, 0, big - 1, big - 1), RADIUS * scale, fill=BG)
    else:
        draw.rectangle((0, 0, big, big), fill=BG)
    s, dx, dy = fit(box, big, MARGIN * scale)
    pil_font = ImageFont.truetype(FONT, round(1000 * s))
    for ch, x, base in chars:
        draw.text((dx + x * s, dy + base * s), ch, font=pil_font, fill=FG, anchor="ls")
    return img.resize((size, size), Image.LANCZOS)


def main():
    chars, box = layout()
    public = ROOT / "public"
    (public / "favicon.svg").write_text(svg(chars, box))
    icons = [raster(chars, box, n, rounded=True) for n in (48, 32, 16)]
    icons[0].save(public / "favicon.ico", sizes=[(n, n) for n in (16, 32, 48)], append_images=icons[1:])
    raster(chars, box, 180, rounded=False).convert("RGB").save(public / "apple-touch-icon.png", optimize=True)
    print("favicon.svg、favicon.ico、apple-touch-icon.png 已更新")


if __name__ == "__main__":
    main()
