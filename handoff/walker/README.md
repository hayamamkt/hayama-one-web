# 街機小螃蟹車（walker.glb）

臉是遊戲機螢幕、把手接在頭上、尾巴是搖桿、背上有坐墊的四腳小車。
做模型的程式在西羅專案的 `blender/make_walker.py`。

臉朝 +Z，腳踩在 y＝0，沒放大（用腳時寬 1.38 公尺，用輪子時寬約 1.41 公尺）。擺位置用 `WalkerRoot`。

## 動作
| 名字 | 做什麼 | 長度 | 循環 |
|---|---|---|---|
| `idle` | 休息：呼吸、左右看、眨眼 | 4 秒 | 要 |
| `walk` | 用腳爬 | 1 秒 | 要 |
| `to_wheels` | 腳抬起來換成輪子 | 1.8 秒 | 不要（停在最後一格） |
| `roll` | 用輪子滑，輪子會轉 | 1 秒 | 要 |
| `roll_free` | 同上，輪子不轉，給程式自己轉 | 1 秒 | 要 |
| `to_feet` | 換回腳 | 1.8 秒 | 不要（停在最後一格） |

順序：`idle`／`walk` → `to_wheels` → `roll` → `to_feet` → `idle`／`walk`

## 走多快腳才不會打滑（沒放大時；放大幾倍就乘幾倍）
- `walk`：每秒 0.429 公尺
- `roll`：每秒 1.571 公尺
- `roll_free`：輪子半徑 0.125 公尺。每一格把 `WheelFL`、`WheelFR`、`WheelBL`、`WheelBR` 的 `rotation.x` 加上「走的距離 ÷ 0.125」（放大過，距離要先除以倍數）

## 騎的人
- `Seat`：坐的地方（跟著身體動）
- `HandL`、`HandR`：手握的地方（跟著頭、把手轉）
- `RestL`、`RestR`：腳踩的地方
- L 是它自己的左邊（+X）

## 顏色
`WalkMint` 薄荷綠、`WalkCream` 奶油白、`WalkCoral` 珊瑚紅、`WalkYellow` 黃、`WalkMetal` 鐵灰、`WalkRubber` 輪胎；
`WalkScreen` 螢幕、`WalkGlow` 眼睛、`WalkLine` 黑框（這三個不受光；黑框是翻面的殼，只能畫正面，不要改成兩面都畫）。

## 接到網站
- `loadMob` 可以直接讀，不用改：黑框的節點都以 `Line` 結尾，材質只畫正面。
- 原點就在腳底（y＝0），`position.y` 放地面高度就好。不要用 `Box3` 的 `min.y` 去墊高：黑框比腳底低 0.02，會浮起來。
- 大小照寬度算（用腳時 1.38 公尺），不要照高度（高度會算到搖桿）。
- `to_wheels`、`to_feet` 用 `LoopOnce`＋`clampWhenFinished = true`。
- 還沒在網站上試過，也還沒放騎士上去坐過。
