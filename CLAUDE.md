# CLAUDE.md

## 語言

我說正體中文。

- 回覆、commit 訊息、PR 說明、程式註解一律用台灣正體中文
- 不用簡體字，也不用中國用語（例如：用「程式」不用「程序」、「檔案」不用「文件」、「預設」不用「默認」）

## 開發筆記（每晚的開發日誌用）

每做完一件事（有 commit 的工作），就在 `devlog/YYYY-MM-DD.md`（台北時間的日期）記一筆：起因、怎麼解的、插曲、結果。
跟那件事的 commit 一起提交。格式與晚上怎麼整理成文章，見 `devlog/README.md`。

## 先預覽，再合併

推到 `claude/` 分支後，GitHub Actions 的 Preview 會把網站放到 Firebase 預覽網址（見 `.github/workflows/preview.yml`）。
每個分支有自己的預覽網址（不會互相蓋掉）。等它跑完，把預覽網址給我看；我說可以了，才開 PR、合併。
