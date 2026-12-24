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
1. `museum.glb` 放到 `tools/blender/assets/`，這包的 `museum.py` 放到 `tools/blender/`（擺房子、種周圍的樹）。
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
# 打卡點，跟其他 isl.spot 放一起（最佳拍照點先放正門口的路上，還沒用評分程式試拍過）：
wx_, wz_ = SPOTS["works"]
isl.spot("works", (wx_, ground(wx_, wz_) + 2.4 * K, wz_), (wx_, -22.5), back=5.0, side=1.5, up=2.4, aim=0.7,
         parts=["bld_works"], width=4.0, best=(wx_, -22.5))
```

   周圍的樹（葉山要前後都有樹包圍）：在 `build_nature()` 裡，接在 `clear_walker_loop(...)` 後面。樹用島上原本的樣板，跟其他樹同一套：

```python
    def museum_ok(tpl, x, z, sc, yaw):
        """不在路上、步道上、崖邊、山洞上面、小螃蟹的空地，不碰到房子和路燈"""
        r = 0.4 * sc
        if isl.nearest_road(x, z, 2)[0] < 1.3 + r or foot_dist(x, z) < FOOT_W + r or terrace_dist(x, z) < 1.6 + r:
            return False
        if in_walker_area(x, z, r) or math.hypot(x - CAVE_KEEP_OUT[0], z - CAVE_KEEP_OUT[1]) < CAVE_KEEP_OUT[2]:
            return False
        if any(math.hypot(x - q[0], z - q[2]) < 1.2 for q in lamp_positions):
            return False
        if any(abs(x - bx) < w / 2 + r and abs(z - bz) < d / 2 + r for _, bx, bz, w, d in footprint_boxes()):
            return False
        return not over_road(tpl, x, z, isl.height(x, z), sc, yaw)

    museum.surround(SPOTS["works"], plants, SCENERY["trees"], {"leafy": leafy_, "blossom": blossom, "pines": pines},
                    isl.height, museum_ok)
```

   要多種、少種，改 `museum.py` 的 `TREES`。前面的樹刻意矮，而且讓開大門和四面旗子。某棵的位置不能種（太靠路、已經有樹）會自動跳過、印出來。
3. 網站：`BuildingId`、`BUILDINGS`（`src/app/core/site/island.ts`）加 `works`，連到 `['works']`；字典補名字；SVG 插畫（`tools/art/hub.py`）也要畫一棟。

## 拍照評語（葉山要專屬的）
名字和三句：

| | 中文 | English | 日本語 |
|---|---|---|---|
| 名字（`ride.spots.works`） | 作品陳列館 | Museum | 作品館 |
| 1 | 陳列館：「請勿觸摸展品。我是最大的那一件。」 | Museum: "Please don't touch the exhibits. I'm the biggest one." | 作品館：「展示品にはお手を触れないでください。いちばん大きい展示品は私です。」 |
| 2 | 門口的石頭史萊姆：「儘管拍，我們不會眨眼。」 | Stone slimes at the door: "Take all the photos you want. We never blink." | 入口の石のスライム：「好きなだけ撮って。ぼくたち、まばたきしないから。」 |
| 3 | 裡面有 36 件作品。你拍的這張，可以當第 37 件。 | There are 36 works inside. This photo could be number 37. | 中には 36 点の作品。この写真は 37 点目にできそう。 |

陳列館是景點，不是 `THINGS`，所以照公布欄（`board` → `notice`）的方式接：`RIDE_SPOTS.home` 加 `works`；
`photo-score.ts` 的 `SpotTalk` 加 `'museum'`、`SPOT_TALK` 加 `works: 'museum'`；三份字典裡凡是有 `notice` 評語、評分說明的地方，都補一個 `museum`。
以後作品數量變了，第 3 句的數字要跟著改。

## 要注意
- 材質換回島上那一個（`place_museum` 裡那段）不能省：直接讀進來會變成 `window.001`，網站認不得，晚上就不亮。
- 多了一塊佔地，島上的花草樹木會重新洗牌（亂數的順序變了），合併前要看一下樹有沒有擋到別的景點。補在陳列館周圍的樹不抽亂數，不會再害別的樹搬家。
- 門前路邊那盞路燈，從左前方看會擋到一點點門面。

## 試過的、沒試過的
- 試過：上面的改法在 `build_island.py` 的副本跑過（Blender 5.3，沒有 Quaternius 的樹），擺放檢查通過，沒壓到路、沒撞到別的房子，周圍 25 棵樹種下 21 棵。glTF 檢查 0 個錯誤、0 個警告。
- 沒試過：真的網站（點選、標籤、日夜切換、手機、拍照評語），還有 Quaternius 的樹種在旁邊的樣子（照片裡是程式捏的樹）。照片是在 Blender 裡拍的，夜景是照網站的亮度設定模擬的。
