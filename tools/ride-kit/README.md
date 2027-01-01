# 騎腳踏車的人和車（交接來的素材）

騎車頁的騎士、衣服、大小兩台腳踏車是「六夏箱庭」工作階段做的，從 `handoff/ride-kit` 分支（commit 4dccd76）交過來。人物後來換成 `handoff/ride-kit` 最新版 796abb1（後背包、圍巾、鞋子修過），並加了坐長椅的動作（`handoff/sit`：`SitDown`、`SitIdle`、`StandUp`，數字在 `rider.ts` 的 `SIT`）。
原檔（沒壓縮、一個人約 3.7 MB）留在那個分支；網站用的是壓過的，放在 `public/models/ride/kit/`。

| 檔案 | 是什麼 |
|---|---|
| `rider_kid.glb` | 小孩（女孩、男孩共用），所有衣服都在裡面 |
| `rider_woman.glb`、`rider_man.glb` | 大人，衣服同一套 |
| `extra_kid.glb`、`extra_woman.glb`、`extra_man.glb` | 後來加的髮型、衣服、帽子（12/31），挑了才下載。見下面「加新的髮型和衣服」 |
| `bike_kid.glb`、`bike_adult.glb` | 小台、大台腳踏車：小孩騎小台、大人騎大台 |

單位是公尺，y 朝上，車頭和人都朝 +z，原點在兩輪中間的地面：人直接放進車子裡就坐好了。

## 網站這邊在哪

- 衣服清單、四個人的預設造型、換裝規則、車子的數字：`src/app/core/site/rider-kit.ts`（從交接的 `catalog.json` 轉過來）
- 三種語言的名稱：字典的 `ride.wardrobe.parts`、`ride.wardrobe.items`（順序跟 `ITEMS` 一一對應）
- 存檔、換人：`src/app/core/site/outfit.ts`
- 臉、花紋的畫法：`src/app/pages/ride/looks/`（`face.ts`、`pattern.ts`；換裝面板的小圖也用同一套）
- 3D：`src/app/pages/ride/three/rider.ts`（換裝、畫臉、身高體型、眨眼、騎車的動畫、晚上調暗）、`bike.ts`（換車、輪子、曲柄、把手、停車）
- 花紋怎麼鋪到衣服上：`src/app/pages/ride/three/fabric.ts`（衣服沒有 UV，第一次穿上花紋時照身體、袖子、褲管各捲一圈算出來）
- 換裝面板：`src/app/pages/ride/wardrobe/`

## 壓縮

照交接的說明用 gltfpack，要保留名字、材質、變形和動畫：

```bash
npx gltfpack -i rider_kid.glb -o public/models/ride/kit/rider_kid.glb -kn -km -ke -cc
```

五個檔都一樣（人三個、車兩台）。壓完 3.7 MB → 約 0.69 MB、車子 400 KB → 約 98 KB。
gltfpack 會把 UV 壓成整數，再用貼圖的位移和縮放（`KHR_texture_transform`）還原，
所以畫臉的貼圖要把原本那組位移和縮放抄過去（`rider.ts` 的 `faceUv`），不然臉會不見。
臉的貼圖是一張分上下兩半：上半張張眼、下半張閉眼，眨眼就是往下挪半張。

## 加新的髮型和衣服

`tools/ride-kit/extra/` 用程式捏，不用開 Blender（只要 Python 和 numpy）：

- `shapes.py`：捏形狀的工具（罩住頭的殼、髮束、麻花辮、球、髮圈、蝴蝶結）
- `hair.py`：髮型，一個函式一頂。座標以小孩的頭骨關節為原點；大人的頭是等比例縮小，寫檔時自動換算
- `clothes.py`：衣服、褲裙、帽子、小東西。衣服大多借原本的來改（剪開、放寬、貼布），骨頭的權重跟著原本的走
- `build.py`、`glb.py`：讀交接的原檔、寫出三個 `.glb`

```bash
git archive origin/handoff/ride-kit handoff/ride-kit | tar -x -C /tmp
python3 tools/ride-kit/extra/build.py /tmp/handoff/ride-kit /tmp
for m in kid woman man; do npx gltfpack -i /tmp/extra_$m.glb -o public/models/ride/kit/extra_$m.glb -kn -km -ke -cc; done
node tools/ride-kit/portraits.mjs   # 髮型那一頁的小照片要重拍
```

做好以後：`rider-kit.ts` 的 `ITEMS` 接在最後面（`extra: true`）、三種語言的名稱、`RULES`（蓋住頭頂的帽子、長褲、洋裝），新裙子要加進 `fabric.ts` 的 `SKIRT`。
戴帽子時頭髮怎麼收在 `hair.py` 的 `under_hat`。
披風飄起來的樣子在 `clothes.py` 的 `flying`（`FLY` 揚多高、`RIPPLE` 波浪多大），多快飄多高在 `three/flutter.ts`。

## 大頭照

換裝面板選人的四張大頭照（`public/art/ride/riders/*.webp`）、髮型的小照片（`public/art/ride/hair.webp`）是用網站同一份 `rider.ts` 拍的。髮型那張的模特兒是沒有五官的素色人偶，看不出性別：

```bash
node tools/ride-kit/portraits.mjs
```

換了模型、臉，或改了 `rider-kit.ts` 的 `LOOKS`（預設造型），就重拍一次。

## 要注意的

- 模型一打開所有衣服都穿在身上，沒穿的要藏起來（`Rider.setOutfit`）
- 材質不吃光（unlit、平塗），晚上自己把顏色乘暗（`Rider.setNight`）
- 衣服、鞋子換色是改材質 `outfit_*` 的顏色。three 載模型時會把某些部分的材質另外複製一份（名字一樣），所以同名的材質要全部一起改（`Rider.paint`）
- 身上的小東西（背包、圍巾、斜背包、圍裙）和眼鏡的鏡框，顏色在頂點上：換色是照每個頂點跟主色的明暗比例重塗（`Rider.dye`）。反光背心、識別證標 `fixed`
- 模型裡的骰子髮夾、骰子 T 恤、骰子裙、骰子項鍊沒放進清單（衣服不要跟骰子扯上關係），一直藏著
- 身高是人和車一起縮放（`HEIGHTS`），手腳才搆得到；體型只改骨架的反矩陣（`BUILDS`），骨頭長度不動，之後每一格不用多算
- 新的部位、選項只能加在最後面：存檔和訪客資料庫都是記號碼（`visitors.ts` 的 `encodeOutfit`，規則最多收 24 組，已經用滿，再加部位要先改規則、重新發布）

首頁碼頭的出租腳踏車（`public/models/rental_bike.glb`）是大台那款簡化過的，一次擺八台也不重：

```bash
npx gltfpack -i public/models/ride/kit/bike_adult.glb -o public/models/rental_bike.glb -km -si 0.35 -se 0.02 -vpf -cc
```
