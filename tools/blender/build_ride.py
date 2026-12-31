"""出海騎車：小帆船開到的島。用 Blender 程式化建模，匯出成網站用的 glTF。

    blender -b --factory-startup --python tools/blender/build_ride.py              （全部，或 npm run ride）
    blender -b --factory-startup --python tools/blender/build_ride.py -- cape      （只建某幾個）
    python3 tools/blender/build_ride.py fuji sunflower                             （用 bpy 模組跑也可以）

產出（public/models/ride/）：
- <島>.glb         地形、道路、碼頭、地標、植物，gltfpack 壓縮過（ride_<島>.py）
- <島>.json        網站要用的資料：海岸線（畫海）、路網（騎車）、船停的位置、會亮的燈

借你騎的腳踏車和騎士不在這裡做：是「六夏箱庭」交接的模型，見 tools/ride-kit/README.md。

島（網站 src/app/core/site/ride.ts 的 RIDE_ISLANDS 要跟這裡一致）：
- fuji       富士山島：環山公路、五合目山路、湖
- cape       燈塔岬：東西長長的島，北邊是斷崖，東邊岬角上一座燈塔
- sunflower  向日葵島：緩緩的丘陵、一片片向日葵花田、紅色穀倉、會轉的風車

共用的工具在 ride_kit.py（海岸線、路網、地形、路面、匯出）。
路網：nodes 是路口（含碼頭 dock），edges 是兩個路口之間的一段路，pts 是沿路每 0.5 取一點 [x, y, z]。
網站只讓腳踏車沿著 pts 走；到了有兩條以上去路的路口，讓騎的人選方向。死路就是碼頭（騎到底就停好）。

島上的物件命名（Three.js 端靠名字辨識）：
- mob_boat                  停在碼頭邊的小帆船（開場從海上開進來）
- spin_<軸>_<名字>          會一直轉的東西（風車葉片、燈塔的燈），繞自己原點的 x/y/z 軸轉
- terrain、lake             地形、湖面（不投影）
- thing_<名字>              拍照時能當主角的東西（同一種好幾個加 _<編號>）；見 README
- 材質 window / lamp_glow 晚上發光，lake 是湖水
"""
import pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import bpy  # noqa: E402,F401（用 pip 裝的 bpy 要先載入，才找得到 mathutils）
import ride_cape, ride_fuji, ride_sunflower  # noqa: E402

BUILDS = {"fuji": ride_fuji.build, "cape": ride_cape.build, "sunflower": ride_sunflower.build}

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [a for a in sys.argv[1:] if a in BUILDS]
for name in args or BUILDS:
    if name not in BUILDS:
        raise SystemExit(f"沒有這一項：{name}（可以建的：{', '.join(BUILDS)}）")
    BUILDS[name]()
