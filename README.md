# hayama.one — 葉山的遊戲島

獨立遊戲的宣傳站（前期測試版）。首頁只有一座島，點建築就走進對應的頁面。
Angular 22，全站預渲染成靜態檔，部署在 Firebase Hosting。

## 常用指令

| 指令 | 做什麼 |
| --- | --- |
| `npm start` | 建置內容後開本機開發伺服器 |
| `npm run build` | 建置內容 → 預渲染全站 → 輸出到 `dist/hayama-one-web/browser` |
| `npm test` | 單元測試 |
| `npm run sync-blog` | 從 blog.hayama.one 的 RSS 產生「有新文章」預告 |
| `npm run translate` | 用 Claude 產生英文、日文翻譯草稿（需要 `ANTHROPIC_API_KEY`） |
| `npm run island` / `npm run ride` | 重新產生首頁的島／出海騎車的島與腳踏車（需要 Blender，見下面） |
| `npm run art` | 重新產生希戟羅地圖的插畫（需要 Python 3） |
| `python3 tools/art/favicon.py` | 重新產生網站圖示 h y / m:o（需要 fonttools、Pillow 和 JetBrains Mono 字體） |

## 資料夾

```
content/news/<slug>/index.zh-tw.md   新聞原文（必備），index.en.md / index.ja.md 是翻譯
scripts/                             內容管線：同步部落格、翻譯、建置 JSON / RSS / sitemap
tools/art/                           希戟羅地圖的插畫、島的照片（island-still.mjs）、網站圖示（favicon.py）
src/app/core/                        語言、字典、SEO、內容讀取、網站資料
src/app/pages/                       島嶼首頁、遊戲頁、新聞、出海騎車、404
src/app/shared/                      頁面外框、語言切換、遊戲試玩框；three/ 是兩座島共用的 3D 工具
```

## 首頁的 3D 島

島本身在 Blender 裡用程式生成（平滑的一般 3D：圓角、平滑著色，不是低多邊形），網站只負責打光、海、鏡頭和互動。

```bash
npm run island   # 需要 PATH 裡有 blender（4.x），以及 npm ci 裝好的 gltfpack
```

- `tools/blender/build_island.py`：地形（草地、北邊的高山與雪頂、穿過島中間的河、沙灘）、建築、樹、路燈，輸出到 `public/models/`
  - `island.glb`：整座島，帶法線，用 gltfpack 量化＋meshopt 壓縮（網站用 `MeshoptDecoder` 解開）。物件命名規則寫在腳本開頭（`bld_<id>` 可點、`mob_*` 會動、`window` / `lamp_glow` / `neon_*` 材質晚上發光）
  - 地形是 0.25 間距的網格，顏色存在頂點上、彼此漸變；北邊的高山（`PEAKS`、`mountain()`）用高度疊出來，顏色依高度和坡度從苔草、岩石到雪頂；河（`RIVER_CTRL`）是在地形上挖出的水道，河床比兩岸低，水面（`thing_river`）和橋（`thing_bridge_<n>`，全島只有兩座）另外蓋
  - `island.json`：海岸線、小路、建築與路燈位置，海的顏色漸層和小地圖都用它
  - `island.grass.png`：草地遮罩（俯視，R 是這裡長多少草、G 是地面高度），網站拿來鋪會隨風擺的草皮（`shared/three/meadow.ts`）；範圍寫在 `island.json`、`ride/home.json` 的 `grass`
  - 產出的檔案要一起提交（CI 裡沒有 Blender）
- `tools/blender/kit.py`：建模工具（圓角方塊、圓柱、球、凹凸葉團、葉片、圓管、立體字）和幾種植物（盆栽、灌木、花叢、垂藤）
- `tools/blender/room.py`：葉山的部屋（招牌 hayama's room）。兩層樓的綠色小店：條紋遮陽棚、窗台花箱、屋頂和牆角的長春藤、門口一圈盆栽；後面的大樹 `bigtree` 會跟著風輕晃
  - 外面一圈向日葵圍著（`build_island.py` 的 `SUNFLOWER_RING`），碰到小路自動空出來，所以門口的走道是開的
  - 門口的走道直通前面的木棧碼頭（`build_dock`），旁邊停著一艘小帆船 `bld_boat`（`build_boat`，暫定造型，原點在水線中央，網站讓它上下晃、左右搖）。小帆船可以點，入口按鈕「出海」通往出海騎車（見下面）
- `tools/blender/harbor.py`：碼頭與小帆船，兩座島共用；圓樹、松樹在 `kit.py`
- `tools/blender/arcade.py`：Breakout Fever Forever 電玩館。兩層的賽博龐克小樓，重點是誇張招牌：直立的 FEVER、FOREVER 細條、打磚塊遊戲畫面、BREAKOUT 橫招牌和 24H。前面繞圈的四腳機器人「街機小螃蟹」是另外的模型（`public/models/mobs/walker.glb`，動作在 `shared/three/walker.ts`，騎士坐上去在 `pages/ride/three/crab-ride.ts`），繞圈的地方是 `build_island.py` 的 `WALKER_PATH`
  - 霓虹燈管用 `kit.neon(色碼)`：模型裡是淡淡的玻璃管顏色，材質名稱 `neon_<色碼>` 告訴網站晚上要點成什麼顏色
- `tools/sfx/puliu-voice.py`：噗溜喊「噗溜」的聲音（`public/sfx/`），用語音模型 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)（Apache 2.0，聲音 zf_xiaoni，可商用、可散布）念過再加工，不是真人錄音
- `tools/blender/usn.py`：島上的樹、灌木、草、花和沙灘的棕櫚樹用 Quaternius 的 [Ultimate Stylized Nature](https://quaternius.com/packs/ultimatestylizednature.html)（CC0，可商用、不用標示）。素材太大不進 git：
  - 下載整包，把裡面的 `Blends/`、`Textures/` 兩個資料夾放到 `tools/blender/assets/usn/`（已在 `.gitignore`）
  - 沒放的話 `build_island.py` 會印警告，改種程式生成的圓樹、松樹
  - 包裡的材質 glTF 讀不懂，讀進來後重建成「顏色貼圖＋透明裁切」，貼圖縮小（`SIZE`）後包進 `island.plants.glb`
  - 顏色跟島不搭的在縮小時調：`TINT` 整張乘一個顏色（白樺、松針調綠，草提亮），`RECOLOR` 做更細的加工（花提亮、藍綠的花換成白花）
  - 樹皮減面到 `BARK_RATIO`（大多藏在葉子裡看不到）；花挑面數少的幾種，整島約 60 萬個三角形
- 風（`shared/three/breeze.ts`）：地面加深淺花紋和一波波的草浪，草叢、花叢、灌木從根部跟著風彎，全在著色器裡算。
  草地分兩層，由 `shared/three/grassland.ts` 一起載入遮罩、一起收拾：
  - 有厚度的草皮（`shared/three/turf.ts`）：整片草地往上疊十幾層殼（shell texturing），每層在著色器裡挖出一根根草的切面，越往上越細、越亮，草皮底下的地面也壓暗當草根，看起來像毛毯；拉遠時草變成一片有起伏的毯面，不會閃。手機只疊 5 層
  - 長草葉（`shared/three/meadow.ts`）：幾萬根草葉一次畫完，只長在鏡頭附近一塊、跟著鏡頭走，手機只種三分之一
  - 遮罩只排除真的有東西佔著的地（`build_island.py` 的 `OCCUPIED`），拍照景點的視線只擋樹、不擋草
- `tools/blender/common.py`：顏色與座標換算
- `tools/blender/build_mobs.py`（`npm run mobs`）：島民。美術做好的原始模型放在 `tools/blender/assets/`，整理後輸出到 `public/models/mobs/`
  - 約定：原點在腳底、臉朝 +Z；`Face<表情>` 節點是表情（`FaceNormal` 平常、`FaceHurt` 被戳，可省略）；`*Line`（描邊外殼）和 `*Back`（半透明外皮的內壁）法線朝內
  - `*Outline` 同 `*Line`；描邊面數太多時在 `MOBS` 裡用 `decimate` 減面、`texture` 縮貼圖
  - 史萊姆（`three/slime.ts`）繞著廣場外圍一大圈散步，戳牠一下會彈起來。路線是 `build_island.py` 的 `SLIME_LOOP`（控制點連成平滑曲線，存進 `island.json` 的 `slimeWalk`），沿途不種樹、不放路燈；建模時會檢查路線離建築、田、階梯至少 `SLIME_ROOM`。晚上走到路線上離稻草人最近的地方攤平睡覺
  - 稻草人站在田邊，高度由 `island-scene.ts` 的 `SCARECROW_HEIGHT` 決定（共用的載入與縮放在 `three/mob-loader.ts`）
- 希戟羅之塔和龍（`shared/three/sigiroll-tower.ts`）：載入島之後把 `island.glb` 裡的舊塔換掉，窩放在高山南面半山腰的岩台上（`ISLET_AT`、`NEST.y` 要跟 `build_island.py` 的 `SHELF` 一致；開口朝主島，騎不上去，要用拍照的望遠才拍得到）。首頁和騎車頁共用
  - 模型在 `public/models/sigiroll/`，龍的行程、動作、聲音在 `shared/three/sigiroll/`，都是《希戟羅戰記》那邊交接過來的，要改外形或動作去那邊改
  - 白天蹲在塔上，不定時繞島或到海上抓魚（每次地點不同）；晚上回窩睡覺。聲音當場合成，接在音效的總音量後面，跟 🔊 一起開關
  - 開了「減少動態效果」就不飛：白天蹲塔上、晚上睡窩裡
- 霓虹（`three/neon.ts`）：白天不亮；晚上用 shader 點燈，每根燈管各自嗡嗡閃、偶爾暗一下或抖兩下，旁邊的粉紅點光源跟著一起閃
- 背景音樂（`src/app/shared/music/`）：白天輪播三首搖擺爵士，晚上播 city pop。右上角 ♪ 按了才響（瀏覽器規定），音檔也等那時才下載
  - 播放器是整個網站共用的一個服務（`music.ts`），首頁和出海騎車都有 ♪ 按鈕（`music-button.ts`）和歌名標註（`now-playing.ts`）；從首頁出海時音樂不斷，接著播
  - 音檔在 `public/music/`：AAC 96 kbps、音量統一到 -18 LUFS。播放清單寫在 `player.ts` 的 `PLAYLISTS`
  - 用 `<audio>` 串流，接進 Web Audio 淡入淡出；換歌、換日夜時交叉淡入淡出 4 秒，分頁切到背景時暫停
  - 授權：目前的歌是 Suno／AIVA 免費方案做的，只能非商業使用，而且要標註。首頁和出海騎車播放時跟著歌名顯示「Made with …」，其他頁面在頁尾標註（連結在 `src/app/core/site/music.ts`）；換成付費方案做的歌時，`PLAYLISTS` 的 `madeWith` 一起改
  - 加新歌：`ffmpeg -i 原檔 -map 0:a -af loudnorm=I=-18:TP=-1.5:LRA=11 -ar 44100 -c:a aac -b:a 96k -map_metadata -1 -movflags +faststart public/music/<名稱>.m4a`，再加進 `PLAYLISTS`
- 海（`shared/three/sea.ts`）、材質與日夜（`shared/three/look.ts`）、霓虹、島民載入都在 `src/app/shared/three/`，出海騎車也用同一套
  - 海完全在著色器裡算，沒有貼圖：Gerstner 浪（浪頭尖、浪谷圓）、六道小波疊出來的細波紋（看「一個像素幾公尺」自動淡掉，遠處不閃）、
    斜看映天色（菲涅耳）、浪頭透綠、淺水沙底的光紋、往岸上推的碎浪和一團團的泡沫、外海偶爾的白頭浪、陽光月光的碎光。
    顏色和強度都在 `SEA` 的白天、晚上兩組設定
- 風（`three/wind.ts`）：向日葵（`sunflower_<n>`，花頭是子物件）隨陣風搖擺、點頭，稻草人和大樹跟著輕晃
- `src/app/pages/island/three/island-scene.ts`：純 Three.js。透視鏡頭、暖色日光與陰影、海、夜晚路燈；點建築後鏡頭把它移到畫面正中間
  - 海：四道不同方向的浪疊在一起、離岸越遠浪越大（法線跟著浪算，陽光會在浪上閃）；靠岸有一條條往沙灘推的白浪，岸邊白邊跟著潮水進退，外海零星閃著陽光
  - 海鷗 `mob_gull`：翅膀 `mob_gull_wing_l/r` 是子物件、原點在肩膀，拍幾下、滑翔一陣。網站上（`three/gulls.ts`）複製成三隻，在島的南半邊兜圈子（`LOOPS`；北邊是高山，外圈是龍的路線，改島或改龍的路線要一起看），靠近房子或大樹會先爬升到屋頂以上；晚上飛回碼頭末端的木樁上收起翅膀休息
- `island-3d.ts`：Angular 外殼，用 `@defer (on idle)` 延遲載入，只在瀏覽器執行。載好的場景換頁時只暫停不拆掉，回首頁直接接回去（狀態記在 `island-memory.ts`）。騎車頁的本島也一樣（`ride-memory.ts`；`RideScene` 的 `pause()`、`resume()`），回來從碼頭重新出發。所以 `RideScene` 加了新的「正在做什麼」的狀態，要記得在 `unwind()` 收起來。手機把畫布收走時的處理在 `shared/three/canvas-care.ts`
- 右上角的按鈕（手帳、音樂、日夜、語言；騎車頁是換裝、手帳、音效、音樂）包在 `shared/menu/menu.ts` 裡：寬螢幕攤開一排，640px 以下收成一顆 ☰。選單只在再按 ☰、點外面、按 Esc 時收起（手帳的 `<dialog>` 在選單裡，收起來會連手帳一起不見）；要順手收的按鈕由頁面呼叫 `close()`，像換裝
- `island-minimap.ts`：右上角按鈕下面的小地圖，畫出島形與鏡頭正看著的方向，點圓點等於點建築
- 換頁過場（`src/app/core/page-transition.ts`，樣式在 `styles.css`）：用 View Transitions API，新頁面從剛剛點的地方畫圓展開；只換語言、或 `prefers-reduced-motion` 時跳過
- 3D 島載不起來（試兩次）、載超過 20 秒、或沒有 JavaScript 時，放島的照片：`public/art/island/<天色>-<wide|tall>.webp`，用到才下載。島的樣子改了要重拍：`tools/art/island-still.mjs`（用法寫在開頭），標籤位置 `island-still.ts` 會一起產生
- `prefers-reduced-motion` 時關閉海浪、島民動畫、霓虹閃爍與鏡頭飛行
- 改建築位置：`build_island.py` 的 `SPOTS`（佔地大小在 `FOOTPRINTS`），再重拍島的照片（見上面）
  - 田、稻草人在 `GARDENS`，一樣會檢查，樹和路燈也會避開
  - 建模時會檢查每棟建築是否完整坐在同一層地上、離河、山腳和沙灘至少 1.2；太靠邊會直接報錯

### 畫質自動調整

首頁和騎車頁會量每秒真的畫幾格，太慢就自動降畫質（解析度、草、陰影），規則和每一級的內容在 `src/app/shared/three/quality.ts`。
網址加 `?quality=0`（原本的畫面）～`3`（最低）可以固定在某一級，改完畫面用它看舊手機會看到的樣子。

天色有四種：日出、白天、夕陽、夜晚，首頁右上角隨時能按，按了就停在那裡（`core/site/daylight.ts` 管時鐘，`shared/three/sky-cycle.ts` 管怎麼變）。還沒按過的話，訪客的時鐘在清晨 5:30～6:30、傍晚 17:30～18:30 時會自己換成日出、夕陽。
網址加 `?bones=0`～`5` 可以指定塔底下的骨頭堆到第幾層（5 是滿的，哥布林馬上會來清，走地道送去小舖）。

網址加 `?sky=dusk`（`day`、`dusk`、`night`、`dawn`）可以不管幾點直接看那個天色，首頁和騎車頁都有用。
燈的開關一律交給 `shared/three/light-switch.ts`：看得到的燈多一盞，全部材質都要重編，直接打開畫面會凍住。

## 出海騎車

先在本島騎：首頁碼頭的小舖旁邊停著兩排出租腳踏車（`three/rental-bikes.ts`），點它們的「騎腳踏車」到 `/<lang>/ride/home/`，騎的就是首頁這座島（`build_island.py` 順便寫出路網 `public/models/ride/home.json`）。
點小舖會到 `/<lang>/ride/home/?shop=1`：先站到櫃檯前面，出來才換裝、選玩法。葉山的部屋旁邊那台是葉山自己的腳踏車，只能拍照。
本島有九個景點，主要一圈約 340 公尺、一直踩一分鐘左右；挑戰的路線約 700 公尺。上岸先選玩法：

- 逛島：按住空白鍵（手機按住畫面）踩踏板，←→ 選岔路，到景點停下來拍明信片
- 挑戰：路上擺滿星星，左右腳輪流踩（A／← 和 D／→），節奏越穩越快、踩錯腳會打滑。不用選岔路，車子照 `road.ts` 的 `STAR_LAPS` 走，一趟經過每段路；吃完自己騎回碼頭，掛好秒數牌鏡頭會轉去看

本島「逛島騎回碼頭」和「挑戰吃完全部星星」都做過一次（記在 localStorage 的 `hayama.ride.done`），小帆船才能出海；之前點小帆船只會看到「請先逛完本島」和兩個勾勾。
晚上腳踏車和小帆船都鎖著（天黑了，白天再來騎），騎車頁永遠是白天。

首頁點碼頭邊的小帆船的「出海」：畫面上的標籤和卡片淡掉，小帆船掉頭、加速往外海開走，鏡頭跟著看（`island-scene.ts` 的 `depart()`，約 3 秒），開遠了才換頁到 `/<lang>/ride/`。用新分頁開（中鍵、Ctrl＋點）或開了「減少動態效果」就直接換頁；按上一頁回來，船已經停回碼頭。

`/<lang>/ride/`：瀏覽器從海上的島抽一座（不會跟上次同一座，記在 localStorage），換成 `/<lang>/ride/<島>/`。
船載著腳踏車從外海開進來、霧散開，腳踏車跳上碼頭，沿路騎一圈，騎回碼頭可以搭船回家、再騎一圈，或換一座島。
海上每座島的主要路線一直踩不停要三分多鐘（富士山繞去海岸公路、五合目要四分鐘左右），抄捷徑兩分多鐘。

| 島 | 網址 | 特色 |
| --- | --- | --- |
| 本島 | `ride/home` | 首頁那座島放大 4 倍：北邊的高山、穿過島中間的河（兩座橋）、山腳路、廣場路、海邊小路（模型是 `public/models/island.glb`） |
| 富士山島 | `ride/fuji` | 山頂有火口和積雪的富士山、環山公路、五合目山路、湖、鳥居、五重塔 |
| 燈塔岬 | `ride/cape` | 東西長長的島，北邊是白色斷崖、斷崖上的步道；東邊岬角上的燈塔（燈會轉）、台地上的羊 |
| 向日葵島 | `ride/sunflower` | 丘陵和一排排朝南的向日葵花田、紅色穀倉、乾草捆、丘頂會轉的風車、池塘 |

```bash
npm run ride                                                                # 全部重建（需要 Blender），產出 public/models/ride/（要一起提交）
blender -b --factory-startup --python tools/blender/build_ride.py -- cape   # 只重建某幾座島（fuji、cape、sunflower）
```

- `tools/blender/build_ride.py`：入口，依參數建某幾座島
  - `ride_kit.py`：每座島共用的工具（海岸線、路網、地形網格、路面、湖、小房子、匯出）。路的高度沿路平滑、坡度限制在 `MAX_GRADE`，地形再削平或填到路面高度
  - `ride_fuji.py`、`ride_cape.py`、`ride_sunflower.py`：每座島的地形、路網、地標、植物，產出 `<島>.glb`、`<島>.plants.glb`、`<島>.grass.png` 和 `<島>.json`。島的大小用每支開頭的 `K`／`S` 調（只放大水平尺寸），改了記得重算一圈要多久
  - 樹、花、石頭、羊、向日葵這種一模一樣的東西，用 `template()` 做一個樣板、`scatter()` 撒成共用同一份網格的分身（物件名 `inst_*`），另外匯出成 `<島>.plants.glb`，gltfpack 用 `-mi` 轉成 GPU instancing（網站讀成 `InstancedMesh`）。其餘物件要保留名字（`-kn`），但 `-kn` 會讓 `-mi` 失效，所以才分兩個檔
  - 路網 `<島>.json`：`nodes` 是路口（`dock` 是起點也是終點，碼頭一律在島的南邊），`edges` 是兩個路口之間的路，沿路每 0.5 一點 `[x, y, z]`
  - 名字是 `spin_<軸>_…` 的物件（風車葉片、燈塔的燈）網站會讓它繞自己原點的那個軸一直轉
  - 名字是 `thing_<名字>` 的物件（同一種好幾個就 `thing_<名字>_<編號>`），拍照時會被認出來當主角（`ride-scene.ts` 的 `findThings`）。字典還沒有它的評語就用通用的那組；要給它專屬的，把名字加進 `photo-score.ts` 的 `THINGS`，字典的 `ride.score.subjects`、`ride.score.comments` 各補一個名字、三句評語
  - 可以拍的蟲在 `src/app/pages/ride/three/bugs/`：每一種只養一群，待在離騎士最近的「家」（從現成的花、向日葵、河、橋、樹挑，`bug-homes.ts`），島改版後會自己重新找。騎多快會嚇到牠寫在各自的 `nerves`；蟲很小，評分另外用 `photo-score.ts` 的 `BUG_SIZE`、`BUG_POWER`
  - 打卡點（明信片）用 `Island.spot()` 加：給地標要入鏡的點和路上大概的位置，算出打卡點、鏡頭位置、看的方向，寫進 `<島>.json` 的 `spots`；預設會讓視線上不種樹（要在種樹之前呼叫），遠遠拍的可以給比較小的 `fov`
  - `ride_green.py`、`usn_seeds.py`：離島的樹、花、灌木直接從本島的 `island.plants.glb` 借（不需要素材包），離路遠的換省面版；草皮只鋪路兩邊 17 公尺，切成一塊塊（json 的 `grass.tile`）。摳摳分店的位置也在這裡算（json 的 `shop`）
  - 新增一座島：寫一支 `ride_<島>.py`（照著現有的三支）、加進 `build_ride.py` 的 `BUILDS`；網站這邊把名稱加進 `src/app/core/site/ride.ts` 的 `RIDE_ISLANDS`、字典的 `ride.islands`（新的路名加進 `ride.roads` 和 `road.ts` 的 `RoadName`）、`scripts/lib/site.mjs` 的 `STATIC_PAGES`，還有 `road.spec.ts` 的島清單；打卡點的 id 加進 `RIDE_SPOTS`、名稱加進字典的 `ride.spots`、郵票加進 `RIDE_STAMPS`
- `src/app/pages/ride/three/road.ts`：路網的邏輯（在路上的哪裡、到路口能往哪去、左右怎麼排），有單元測試，用每座島真的路網資料測（碼頭只有一條路、沒有死路、至少一個岔路、坡度）
- 路牌手指一碰到就選（`pointerdown`）：一根手指按住踩踏板時再點別的地方，手機瀏覽器會當成多點觸控手勢、不送 click
- 騎士和腳踏車：「六夏箱庭」交接的模型（`public/models/ride/kit/`，怎麼壓縮、怎麼重拍大頭照見 `tools/ride-kit/README.md`）。四個人（女孩、男孩騎小台；大姊姊、大哥哥騎大台），衣服清單在 `src/app/core/site/rider-kit.ts`，3D 在 `src/app/pages/ride/three/rider.ts`、`bike.ts`
- 停下來（還在船上、在碼頭、或騎到一半沒踩）時，車身往右微傾、右腳放到地上撐著
- `src/app/pages/ride/three/ride-scene.ts`：純 Three.js。開場航行（霧散開）→ 跳上碼頭 → 騎車：按住踩踏板，上坡變慢、下坡變快、轉彎車身內傾；快到岔路時問要走哪邊（沒選就走最直的那條），騎到碼頭自動減速停好
  - 斜後方跟拍；陽光的陰影只照車子附近一塊，跟著車走；晚上車頭燈會亮
- `src/app/pages/ride/three/bike.ts`：輪子轉、曲柄轉（滑行時曲柄停住）、把手跟著轉彎轉；騎士的腿照曲柄的角度播 `Ride` 動畫（`rider.ts`）
- 操作：空白鍵／↑／按住畫面踩踏板，↓ 煞車，← → 選岔路；觸控螢幕右下角有踩踏板、煞車按鈕
- `prefers-reduced-motion` 時跳過開場航行

### 計時挑戰

- 從腳踏車開始動算起，吃完最後一顆星星為止。用場景自己的時間計（每格最多算 0.1 秒），裝置卡的時候車子走得慢、時間也算得少
- 右上角碼表；吃完星星顯示這一趟、最佳紀錄或「新紀錄！」。每座島的最佳紀錄記在瀏覽器（`bestRuns`，`src/app/core/site/ride.ts`）
- 「丟挑戰給朋友」：分享（或複製）`/<lang>/ride/<島>/?challenge=<0.1 秒為單位>`。朋友打開就開往同一座島，出航時寫著要打敗的時間，碼表旁邊掛著目標，回到碼頭說贏了還是差幾秒。亂打的參數當作沒有挑戰（`parseChallenge`，有單元測試）
- 手帳裡每座島標著最佳紀錄；從手帳寄明信片時，網址順便變成挑戰連結

### 明信片與旅行手帳

- 每座島有幾個打卡點（富士山 4 個、燈塔岬和向日葵島各 3 個）。騎到打卡點，`RideScene` 那一格改從打卡點的鏡頭畫，馬上把畫面裁成 3:2 的照片交給頁面；畫面白光一閃，左下角跳出小明信片
- `src/app/pages/ride/postcard.ts`：照片合成明信片（米白卡片、郵票、郵戳、地點與島名、HAYAMA.ONE），存成 JPEG
- `src/app/core/site/postcards.ts`：訪客自己的旅行手帳，存在瀏覽器的 IndexedDB（照片放 localStorage 太大），一個打卡點只留最新的一張；去過哪些島記在 localStorage。不會上傳到任何地方
- `src/app/shared/journal/`：📔 按鈕和手帳對話框，首頁和騎車頁都有。每座島一頁，沒拍到的是問號，還沒開放的島整本不顯示，也不留問號（照片留著，把島加進 `ride.ts` 的 `OPEN_SEA` 就回來；一次開一座，公告也只貼那一座）。點明信片放大，「寄給朋友」用系統的分享選單（附上那座島的網址），不支援分享檔案的瀏覽器改成存檔

### 訪客：身影、吊飾、秒數牌

- 存什麼：騎過的路線和穿搭（身影）、秒數牌（3 個字元、秒數、最多 3 個吊飾）放 Firestore，每人各一份，只能改自己的；照片和換到的吊飾只在訪客自己的瀏覽器。留在島上之前都會先問
- `src/app/core/site/visitors.ts`：讀寫資料庫，沒用 Firebase SDK，直接打 REST。正式站用 `islands/home`，預覽和本機用 `islands/home-test`，不會混在一起。連不上或免費額度用完就當作沒有別人，島照常玩
- 資料庫規則和測試在 `tools/firestore/`；改規則要到 Firebase 後台重新發布，合併不會自動套用
- `route.ts`（路線怎麼記）、`initials.ts`（3 個字元、擋不雅的組合，清單要跟規則一致）、`charms.ts`（有哪些吊飾；加新的就多寫一筆，圖放 `public/art/ride/charms/`）
- 畫面：`pages/ride/shop/`（吊飾小舖）、`plate/`（秒數牌）、`ghost/`（要不要留下身影）、`three/ghost-riders.ts`（半透明的騎士，靠近會揮手）
- 碼頭：右邊是吊飾架（`three/charm-rack.ts`，牌子的字在 `charm-signs.ts`、吊飾在 `charm-models.ts`），左邊是小舖和摳摳（`three/koko-stall.ts`）。都是騎車頁載好之後才放進來。進小舖時鏡頭移到櫃檯前（`enterShop`），場景把吊飾和摳摳在畫面上的位置交給 `charm-shop`，疊上看不見的按鈕；兌換時鏡頭再湊近，摳摳掏出換到的那一種。模型沒載到就用小圖（`flat`）。衣服照訪客那邊的星期幾換（`three/koko-outfits.ts`）。離島的分店是同一個攤子，店長的名字和台詞在 `core/site/koko-branch.ts`、變裝在 `three/koko-disguise.ts`；離島沒有吊飾架
- 圖：吊飾小圖 `node tools/charms/portraits.mjs`、摳摳大頭照 `node tools/koko/portraits.mjs`，模型或顏色改了就重拍
- 量順不順：騎車頁網址加 `?fps=1`，可以切空架子、掛滿、真的資料

## 網址

`/zh-tw/`（首頁）、`/zh-tw/games/<slug>/`、`/zh-tw/news/`、`/zh-tw/news/<slug>/`、`/zh-tw/ride/`（出海：抽一座島）、`/zh-tw/ride/<島>/`，英文日文把 `zh-tw` 換成 `en`、`ja`。
RSS 在 `/<lang>/index.xml`。

## 內容規則

- frontmatter：`title`、`date`、`summary`、`cover`（同資料夾檔名或完整網址）、`tags`（`devlog` / `daily`）、`game`、`source`、`draft`
- `draft: true` 不發布；`date` 在未來的文章，等每日排程重建時才上線
- 翻譯缺檔時顯示中文原文並附提示；`translation: machine` 會顯示「AI 草稿」提示，人工校過改成 `human`
- 介面文字在 `src/app/core/i18n/dict.*.ts`，以 `dict.zh-tw.ts` 為正本，其他語言少一個鍵就編譯失敗

## 保密閘門

還不能公開的關鍵字**不要寫進版控**。放在 GitHub Secret `HOLD_KEYWORDS`（逗號分隔），
本機則放在 `.hold-keywords`（已 gitignore）。同步部落格時命中的文章會存成 `draft: true`，
沒設定關鍵字時則一律存成草稿。草稿不會發布，也不會送去翻譯。

## 部署（GitHub Actions）

`.github/workflows/site.yml`：push 到 `main` 時部署；每天台北時間 06:17 先同步部落格與翻譯、提交回 `main`，再部署。

`.github/workflows/preview.yml`：push 到 `claude/` 開頭的分支時，建置一份放到 Firebase 的預覽網址（每個分支一個 channel，名字取自分支名；同一個分支網址固定、7 天沒更新自動過期），正式站不動。網址印在那次執行的 Summary。先看預覽，滿意了再開 PR 合併。

需要的 Secrets：

- `FIREBASE_SERVICE_ACCOUNT_HAYAMA_ONE_ALT`：Firebase 服務帳戶 JSON
- `HOLD_KEYWORDS`：保密關鍵字
- `ANTHROPIC_API_KEY`：翻譯用（沒設就略過翻譯）
