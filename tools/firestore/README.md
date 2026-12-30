# 訪客的資料庫（Firestore）

別的訪客騎過的身影和秒數牌放在 Firebase 專案 `hayama-one-alt` 的 Firestore（免費方案）。
照片、照片書和吊飾的收集進度不在這裡，只在訪客自己的瀏覽器。

- `firestore.rules`：誰能看、誰能改、什麼格式才收。**改了檔案不會自動生效**，要到 Firebase 後台整份貼上再發布
- `rules.test.mjs`：規則的測試，在模擬器上跑，不碰正式的資料

## 存什麼

| 位置 | 內容 |
| --- | --- |
| `islands/{島}/plates/{訪客}` | 3 個字元、秒數（0.1 秒）、最多 3 個吊飾、抽籤用的亂數、時間 |
| `islands/{島}/rides/{訪客}` | 路線、穿搭、抽籤用的亂數、時間 |

`{訪客}` 是匿名登入的代號，沒有名字也沒有信箱。`{島}` 在正式網站是 `home`，預覽網站是 `home-test`，兩邊分開。
開新的島時，要把島的 id 加進規則的 `openPlace`。

## 測試規則

套件很大，不加進網站，另外裝在別的資料夾（需要 Java 21）：

```sh
mkdir -p /tmp/rules && cp tools/firestore/* /tmp/rules && cd /tmp/rules
npm init -y && npm i firebase-tools@14 @firebase/rules-unit-testing firebase
npx firebase emulators:exec --only firestore --project demo-hayama 'node --test rules.test.mjs'
```
