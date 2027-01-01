# 奧古斯都的造型

`dragon-original.glb` 是六夏專案交接的龍，不要改它。`restyle.mjs` 讀它，染金、練壯翅膀的手臂、改蹲在塔上的姿勢，
寫出網站用的 `public/models/sigiroll/dragon.glb`。顏色、粗細、角度都是檔案最上面的常數，改完重跑一次就好。

```bash
npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
node tools/dragon/restyle.mjs
```

骨架、零件名稱、動作名稱都跟原本一樣；只有 `perch`（蹲塔上）改過，其他動作一格都沒動。
吊飾小舖的奧古斯都吊飾用同一個檔案，會跟著變。
