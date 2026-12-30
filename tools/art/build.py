"""把低多邊形插畫產生器的輸出轉成網站用的檔案。

    python3 tools/art/build.py

- sigiroll_map.py  → public/art/sigiroll-map.svg（一般的 SVG 圖檔）
"""
import pathlib, subprocess, sys

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent


def run(script):
    out = subprocess.run([sys.executable, str(HERE / script)], capture_output=True, text=True, check=True)
    print(f"{script} spots: {out.stderr.strip()}")
    return out.stdout


sig = run("sigiroll_map.py")
out = ROOT / "public/art/sigiroll-map.svg"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 640">\n' + sig + "</svg>\n", encoding="utf-8"
)
print("✔ 插畫已更新")
