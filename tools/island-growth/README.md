# 小島成長相簿

獨立的一頁（`/<語言>/works/island-growth/`，作品陳列館的「小島的成長」展館），一個版本一張，記錄島怎麼長成現在的樣子。有前後對照滑桿和時間軸。
資料在 `src/app/core/site/island-growth.ts`，照片在 `public/works/island-growth/`。

## 島有明顯的新樣子時，補一張

（新建築、地形改版、換素材包、整座島換風格這種；修 bug 和小調整不用）

1. 建置：`npm run content && npx ng build --configuration development`
2. 拍照：`node tools/island-growth/shoot.mjs dist/hayama-one-web/browser /tmp/island.png`
   （固定 1280×800、白天、中文，才能和前面的照片對照；新東西在碼頭、會被左下角的卡片蓋住時，後面加 `--no-card`）
3. 縮小存檔：`convert /tmp/island.png -resize 1000x -quality 74 public/works/island-growth/<編號>-<名字>.jpg`
   （編號接著最後一張往下排，例如 `20-xxx.jpg`）
4. 在 `ISLAND_GROWTH` 最後面補一筆：日期（台北時間）、標題、一句說明，三種語言都寫
5. 看一下相簿頁，淺色、深色主題都要看過
6. 首頁的替代照片（3D 載不起來時放的）也重拍，才不會又露出舊的島：`tools/art/island-still.mjs`

注意：公開的頁面，說明裡不要寫不能公開的東西（葉山有交代過的內容照規矩處理）。
補不到當時的照片時，用 git 找出那個版本重新建置再拍，並在說明裡寫清楚是重拍的。
