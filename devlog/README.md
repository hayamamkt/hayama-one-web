# 開發筆記與每晚的開發日誌

這個資料夾是「白天邊做邊記、晚上整理成文章」的筆記本。這裡的檔案**不會**發布到網站（網站只讀 `content/news/`），
但 repo 是公開的，所以不能公開的東西（還沒宣布的合作、未公開的作品名稱、私人資訊）不要寫進來。

## 白天：每做完一件事就記一筆

- 每天一個資料夾：`devlog/YYYY-MM-DD/index.md`（台北時間的日期），當天第一筆時建立；當天的圖片也放同一個資料夾，用 `![說明](x.jpg)` 插圖
- 裡面放：當天原始紀錄、島和網站的白天筆記。blog.hayama.one 的文章不在這裡處理，由隔天早上 6:30 的排程抓
- 跟著做那件事的 commit 一起提交，不用另外開 commit
- 每筆一個 `##` 小標題，內容寫 commit 寫不出來的東西：
  - **起因**：誰覺得哪裡怪、想要什麼（例如「招牌背面一直閃」）
  - **怎麼解的**：一兩句白話，不用貼程式碼
  - **插曲**：踩到的坑、好笑的發現、改壞又改回來的地方
  - **結果**：上線了沒、PR 連結

## 晚上：整理成一篇開發日誌（排程任務自動做）

每天台北時間晚上八點半左右，排程任務會做這件事：

1. 找出最近一篇開發日誌：`content/news/` 裡 `tags` 含 `island`、`sigiroll`、`ninmei` 或 `bff`，而且沒有 `source` 的那篇。看它的 `date`
2. 收集從那之後的材料：`devlog/` 的筆記、合併進 main 的 PR 與 commit
3. 沒有新材料就什麼都不做
4. 有的話，寫成 `content/news/<slug>/index.zh-tw.md`，開 PR 當草稿。葉山合併 PR 才算發布，網站會自動部署
5. 英文、日文翻譯跟中文稿在同一個 PR 補齊；晚上只處理島的日誌；blog 的文章與短文由隔天早上 6:30 的排程抓並補譯。GitHub Actions 的 Site 流程不負責翻譯，日誌裡的「沒有 ANTHROPIC_API_KEY，略過翻譯」是正常的，不用補 secret

### 文章格式

```markdown
---
title: "開發日誌：<有畫面感的一句話>"
date: <寫稿當下的 ISO 時間，UTC>
summary: "<一兩句，像在跟朋友說今天幹嘛了>"
tags: ["island"]
draft: false
---
```

- `tags` 照文章在講什麼，挑公布欄的一個分類：
  - `island`：島的大小事（hayama.one 這座島、網站本身）。每晚的日誌大多是這個
  - `sigiroll`：西羅開發日誌（希戟羅戰記），front matter 另加 `game: sigiroll-chronicles`
  - `ninmei`：任命開發日誌，另加 `game: not-in-the-job-description`
  - `bff`：BFF開發日誌（Breakout Fever Forever），另加 `game: breakout-fever-forever`

- slug 用簡短的英文小寫連字號，描述當天的主題（例如 `island-flicker-and-sunflowers`）
- 有封面圖就放 `cover.jpg`，front matter 加 `cover: "cover.jpg"`；沒有就省略

### 文風（參考 `content/news/island-genesis`）

- 第一人稱「我」，台灣正體中文，口語、輕鬆、有點自嘲的幽默
- 「我」就是葉山，但文章內文不寫「葉山」和 Claude 的名字，照 `new-riders-crab-museum`（12/24）的寫法；西羅交模型這類分工可以提。詳見 CLAUDE.md「網站文字的口氣」
- 主角是島上的東西，直接講做了什麼、哪裡出包、怎麼修好；不寫 commit、指示、資料夾這類內部流程
- 先講發生什麼事、為什麼要改，再講怎麼改；技術名詞要順手白話解釋一下（例如 z-fighting）
- 用 `##` 分段，一天的事情不多就不用硬分
- 結尾一兩句收尾，可以帶一個 emoji
- 只寫筆記和 PR 裡真的有的事，不要編造
