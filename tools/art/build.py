"""把低多邊形插畫產生器的輸出轉成網站用的檔案。

    python3 tools/art/build.py

- hub.py           → src/app/pages/island/island-art.html（Angular 範本，顏色交給 CSS 變數，才能切換白天／夜晚）
- sigiroll_map.py  → public/art/sigiroll-map.svg（一般的 SVG 圖檔）

產生器本身的座標也決定首頁按鈕位置：改動建築位置後，記得同步 src/app/core/site/island.ts。
"""
import pathlib, re, subprocess, sys

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent


def run(script):
    out = subprocess.run([sys.executable, str(HERE / script)], capture_output=True, text=True, check=True)
    print(f"{script} spots: {out.stderr.strip()}")
    return out.stdout


hub = run("hub.py")
# fill="{{sea}}" → class="c-sea"；遮罩改用 class，透明度由 CSS 控制
hub = re.sub(r'fill="\{\{(\w+)\}\}"', r'class="c-\1"', hub)
hub = hub.replace(' opacity="{{shadeOp}}"', ' class="c-shade"')
assert "{{" not in hub and "}}" not in hub, "還有沒轉換的佔位符"
(ROOT / "src/app/pages/island/island-art.html").write_text(
    "<!-- 由 tools/art/build.py 產生，請不要手改 -->\n"
    '<svg viewBox="0 0 1440 720" preserveAspectRatio="xMidYMid slice" focusable="false">\n'
    + hub
    + "</svg>\n",
    encoding="utf-8",
)

sig = run("sigiroll_map.py")
out = ROOT / "public/art/sigiroll-map.svg"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 640">\n' + sig + "</svg>\n", encoding="utf-8"
)
print("✔ 插畫已更新")
