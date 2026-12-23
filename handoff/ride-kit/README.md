# 騎腳踏車用的人、衣服、腳踏車（three.js）

| 檔案 | 是什麼 |
|---|---|
| `rider_kid.glb` | 小孩（女生、男生共用），所有衣服都在裡面 |
| `rider_woman.glb`、`rider_man.glb` | 大人，衣服同一套 |
| `bike_adult.glb`、`bike_kid.glb` | 大台、小台腳踏車。大人騎大台、小孩騎小台 |
| `faces/*.png` | 四張臉：girl、boy、woman、man。上半張張眼、下半張閉眼 |
| `catalog.json` | 創角清單（每件衣服的名字、原色、可選的顏色）、四個人的預設造型、換裝規則、車子的數字 |
| `ride-kit.js` | 換裝、換臉、騎車的小程式，可以直接用或照著改 |
| `preview.jpg` | 用 three 0.187 拍的樣子 |

單位是公尺，y 朝上，車頭和人都朝 +z，原點在兩輪中間的地面。

## 怎麼用

```js
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Rider, RideBike } from './ride-kit.js';

const loader = new GLTFLoader();
const catalog = await (await fetch('catalog.json')).json();
const look = catalog.looks.girl;                       // girl、boy、woman、man
const rider = new Rider(await loader.loadAsync(`rider_${look.model}.glb`), catalog);
rider.setOutfit({ ...look.pick, top: 5, top_color: 3 });   // 數字＝catalog.items 裡第幾個
await rider.setFace(`faces/${look.face}.png`);

const bike = new RideBike(await loader.loadAsync('bike_kid.glb'), catalog.bikes.bike_kid, catalog);
bike.seat(rider);
scene.add(bike.root);
bike.roll(distance, pedaling, steer, stand);           // 每一格叫一次
```

- `steer`：把手轉幾弧度，正＝往左，手跟得上的範圍是 ±0.35。
- `stand`：0＝在騎、1＝停好（車往右斜、右腳踩地）。慢慢從 0 變 1 就會自己放下腳。

## 不用 ride-kit.js 的話，要知道的事

- **一打開 68 件會全部穿在身上**，要自己把沒穿的 `visible = false`。`Body`、`Face` 一直開著。
- 名字：`Hair_`、`Top_`、`Bottom_`、`Socks_`、`Shoes_`、`Hat_`、`Face_`（眼鏡、OK 繃）、`Wear_`。
- 換色改材質的 `color`：`outfit_skin`、`outfit_hair`、`outfit_top`、`outfit_bottom`、`outfit_shoes`、`outfit_socks`。`outfit_fixed` 不要改。
  整個人共用這幾個材質；有些帽子跟上衣同色，是故意的。
- 材質不吃光（unlit），所以晚上要自己把顏色調暗。
- 變形（morph target，0～1），規則在 `catalog.rules`：
  - `under_hat`：戴蓋住頭頂的帽子時＝1，翹起來的頭髮才不會穿出來
  - `in_shoes`：穿包住腳的鞋子時＝1；`under_pants`：穿長褲時＝1（靴子收進褲管）；`snug`：平頭戴帽子時＝1
  - `face_pointy`、`face_round`：臉型。大人預設 `face_pointy` 0.5
- 動畫：`Ride`（1 秒＝踩一圈，把時間設成「曲柄角度 ÷ 2π」）、`RideLeft`／`RideRight`（把手轉 0.35）、`RideStop`（曲柄在 0），還有 `Idle`、`Walk`。

## 還沒有的

- 衣服花紋（格子、點點…）：原本是著色器畫的，這包只有素色。
- 臉只有四張，換髮色時眉毛顏色不會跟著變。
- 身高、體型的調整。
- 檔案沒壓縮，人一個約 3.7 MB。放上網站前先用 gltfpack 壓，要保留名字、材質、變形和動畫（`-kn -km -ke`）；壓完請再看一次換裝。
