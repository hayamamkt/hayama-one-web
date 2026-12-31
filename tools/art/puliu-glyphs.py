"""噗溜對話泡泡的手寫字：從芫荽體（Iansui，SIL OFL 1.1，github.com/ButTaiwan/iansui）描出用到的幾個字。

網站只帶這幾個字的筆畫，不載入字型。要加字就改 CHARS 重跑：
    python3 tools/art/puliu-glyphs.py Iansui-Regular.ttf > src/app/shared/three/puliu-glyphs.ts
（字型在 github.com/google/fonts 的 ofl/iansui；需要 pip install fonttools）
"""
import sys
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

CHARS = '噗溜！…Puli!zプリウ'

font = TTFont(sys.argv[1])
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
k = 1000 / font['head'].unitsPerEm
# 全形標點左右空太多，寬度收窄（字留在正中間）
TIGHT = {'！': 420}

print('// 由 tools/art/puliu-glyphs.py 產生，不要手改。字形出自芫荽體 Iansui（SIL Open Font License 1.1）')
print('/** 一個字：多寬、筆畫（SVG path；一個字高 1000，y 往下，0 是基線） */')
print('export const GLYPHS: Readonly<Record<string, readonly [number, string]>> = {')
for c in CHARS:
    g = glyphs[cmap[ord(c)]]
    wide = TIGHT.get(c, round(g.width * k))
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    g.draw(TransformPen(pen, (k, 0, 0, -k, (wide - g.width * k) / 2, 0)))
    key = c if c.isidentifier() else f"'{c}'"
    print(f"  {key}: [{wide}, '{pen.getCommands()}'],")
print('};')
