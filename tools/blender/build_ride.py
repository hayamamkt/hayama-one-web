"""出海騎車：小帆船開到的島，和借你騎的腳踏車。用 Blender 程式化建模，匯出成網站用的 glTF。

    blender -b --factory-startup --python tools/blender/build_ride.py              （全部，或 npm run ride）
    blender -b --factory-startup --python tools/blender/build_ride.py -- cape      （只建某幾個）
    python3 tools/blender/build_ride.py fuji sunflower                             （用 bpy 模組跑也可以）

產出（public/models/ride/）：
- bike.glb         腳踏車和騎士，每座島共用（ride_bike.py、ride_rider.py）
- rider_girl.glb   VRoid Studio 捏的女生騎士（ride_vroid.py；原檔在 tools/blender/assets/ride_girl.vrm）
- ../../art/ride/looks/*.webp  換裝面板的穿搭小圖、大頭照（ride_looks.py、ride_vroid.py；穿搭在 src/app/core/site/ride-looks.json）
- <島>.glb         地形、道路、碼頭、地標、植物，gltfpack 壓縮過（ride_<島>.py）
- <島>.json        網站要用的資料：海岸線（畫海）、路網（騎車）、船停的位置、會亮的燈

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
- 材質 window / lamp_glow 晚上發光，lake 是湖水
"""
import pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ride_bike, ride_cape, ride_fuji, ride_looks, ride_sunflower, ride_vroid  # noqa: E402

BUILDS = {"bike": ride_bike.build, "looks": ride_looks.build, "girl": lambda: ride_vroid.build("girl"),
          "fuji": ride_fuji.build, "cape": ride_cape.build, "sunflower": ride_sunflower.build}

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [a for a in sys.argv[1:] if a in BUILDS]
for name in args or BUILDS:
    if name not in BUILDS:
        raise SystemExit(f"沒有這一項：{name}（可以建的：{', '.join(BUILDS)}）")
    BUILDS[name]()
