# 作品陳列館（museum.glb）

島上的博物館，之後當作品展頁面（`/works/`）的入口。中間是玻璃圓頂的大廳，左右兩翼一共四間展廳。
重做：`Blender --background --factory-startup --python blender/make_museum.py`（腳本在「六夏」專案）

正門朝 +Z，原點在地面（y＝0），底座往地下多埋 0.2。
**已經是島上的大小，不用再放大 K 倍。** 寬 18、深 12.3、高 11.4；佔地 x -8.5～9.5、z -5.6～6.7（以原點算）。

## 檔案裡有什麼
| 名字 | 是什麼 |
|---|---|
| `bld_works` | 整棟房子（一個物件，照 `bld_<id>` 的規則，可以點） |
| `anchor_works` | 名字標籤掛的位置（空物件） |

約 6 萬個三角形、45 種素色，沒有貼圖、沒有動畫。原檔 1.5 MB，用 gltfpack（跟島一樣的參數）壓完約 340 KB。

## 四間展廳
旗子上的編號、順序跟作品展頁面一樣；屋頂天窗的底座也是同一個顏色。

| 編號 | 展廳 | 顏色 |
|---|---|---|
| 1 | 軟體 | 藍 `#3F86D0` |
| 2 | 遊戲 | 紅 `#E2574C` |
| 3 | 網站 | 綠 `#2FA58C` |
| 4 | 圖像 | 黃 `#F0AE2E` |

## 晚上會亮的
用網站本來就認得的材質名稱：`window`（圓頂、天窗、側面的窗）、`window_warm`（大門、櫥窗、圓頂下面一圈小窗）、`lamp_glow`（路燈、壁燈）。

## 建議放的位置
高台上，電玩館和希戟羅之塔的正中間，正對廣場的階梯。`SPOTS` 寫 `(0.0, -9.25)`（放大後是 x 0、z -37）。

## 接到島上（build_island.py）
1. `museum.glb` 放到 `tools/blender/assets/`，新增 `tools/blender/museum.py`：

```python
"""作品陳列館：讀進 assets/museum.glb，擺到島上。模型已經是島上的大小，不用再放大 K 倍"""
import pathlib, re
import bpy
from common import B
from kit import mat

GLB = pathlib.Path(__file__).parent / "assets" / "museum.glb"
GLOW = {"window": "#BFE3F2", "window_warm": "#F1E4C4", "lamp_glow": "#FFE9A8"}


def place_museum(x, z, y):
    """回傳 (陳列館, 標籤位置)"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(GLB))
    new = {re.sub(r"\.\d+$", "", o.name): o for o in bpy.data.objects if o not in before}
    building, anchor = new["bld_works"], new["anchor_works"]
    building.name = "bld_works"
    building.location = B(x, z, y)
    # 島上已經有 window 時，讀進來的會變成 window.001，網站就認不得、晚上不亮，所以換回島上那一個
    for slot in building.material_slots:
        name = re.sub(r"\.\d+$", "", slot.material.name)
        if name in GLOW:
            slot.material = mat(GLOW[name], name)
    ax, az, ay = anchor.location.x, -anchor.location.y, anchor.location.z
    bpy.data.objects.remove(anchor)  # build_island 最後會自己建 anchor_works
    return building, (x + ax, z + az, y + ay)
```

2. `build_island.py` 要改的地方：

```python
import museum
# SPOTS 加：
"works": (0.0, -9.25),
# FOOTPRINTS 加：
"works": [(0.25, 0.25, 9.1, 6.3)],
# ON_TERRACE 加 "works"；RING 加：
"works": 5.0 * K,
# FOOT 加（門口接到路上的步道）：
[door("works", 3.4), road_point(*door("works", 3.4))],
# 組裝時，放在 build_big_tree() 前面：
x, z = SPOTS["works"]
_, anchors["works"] = museum.place_museum(x, z, ground(x, z))
```

3. 網站：`BuildingId`、`BUILDINGS`（`src/app/core/site/island.ts`）加 `works`，連到 `['works']`；字典補名字；SVG 插畫（`tools/art/hub.py`）也要畫一棟。

## 要注意
- 材質換回島上那一個（`place_museum` 裡那段）不能省：直接讀進來會變成 `window.001`，網站認不得，晚上就不亮。
- 多了一塊佔地，島上的花草樹木會重新洗牌（亂數的順序變了），合併前要看一下樹有沒有擋到別的景點。
- 門前路邊那盞路燈，從左前方看會擋到一點點門面。
- 拍照評語還沒寫，要不要專屬的請問葉山。

## 試過的、沒試過的
- 試過：上面的改法在 `build_island.py` 的副本跑過（Blender 5.3，沒有 Quaternius 的樹），擺放檢查通過，沒壓到路、沒撞到別的房子。glTF 檢查 0 個錯誤、0 個警告。
- 沒試過：真的網站（點選、標籤、日夜切換、手機）。照片是在 Blender 裡拍的，夜景是照網站的亮度設定模擬的。
