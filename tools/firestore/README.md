# 訪客的資料庫（Firestore）

別的訪客騎過的身影和秒數牌放在 Firebase 專案 `hayama-one-alt` 的 Firestore（免費方案）。
照片和照片書不在這裡，只在訪客自己的瀏覽器；吊飾的收集進度也是，綁了 Google 帳號的島民證才會多存一份。

- `firestore.rules`：誰能看、誰能改、什麼格式才收。**改了檔案不會自動生效**，要到 Firebase 後台整份貼上再發布
- `rules.test.mjs`：規則的測試，在模擬器上跑，不碰正式的資料

## 存什麼

| 位置 | 內容 |
| --- | --- |
| `islands/{島}/plates/{訪客}` | 3 個字元、秒數（0.1 秒）、最多 3 個吊飾、抽籤用的亂數、時間 |
| `islands/{島}/rides/{訪客}` | 路線、穿搭、抽籤用的亂數、時間 |
| `residents/{訪客}` | 島民證的存檔：3 個字元、第一次上島的日期、吊飾、穿搭、時間。綁了 Google 帳號的才有，只有本人讀得到；預覽網站是 `residents-test` |
| `islands/{島}/letters/{訪客}_{第幾天}` | 寄到部屋信箱的信：名字（最多 12 個字）、三段定型文的號碼、時間。一人一天一封，寄出就不能改，只有名單上的人讀得到、能丟掉 |
| `requests/{訪客}_{第幾天}` | 請我刪資料的申請：想刪什麼、牌子的 3 個字元、說明、聯絡方式（可以不填）、時間。一人一天一份，只有名單上的人讀得到，處理完就刪；預覽網站是 `requests-test` |
| `judges/{訪客}` | 島主的名單，只能在 Firebase 後台加 |

`{訪客}` 是匿名登入的代號，沒有名字也沒有信箱（綁了 Google 的見下面）。`{島}` 在正式網站是 `home`，預覽網站是 `home-test`，兩邊分開。
開新的島時，要把島的 id 加進規則的 `openPlace`。

## 開通島民證的 Google 登入

後台的 1～5 都在 2026-12-31 做完了，在預覽登入過；還沒開放（`src/app/core/site/resident.ts` 的 `RESIDENT_OPEN`）。要開的時候照順序：

1. **啟用 Google**：Firebase 後台「Authentication → 登入方式」新增 Google、儲存，會自動產生一個「網頁用戶端」
2. **用戶端**：Google Cloud 後台「Google Auth Platform → 用戶端」打開它，在「已授權的 JavaScript 來源」加 `https://hayama.one`
   和要試的預覽網址（只填到網域，後面不帶路徑和斜線），再複製用戶端 ID
   - 預覽網址還要加進網站金鑰的「網站限制」（「API 和服務 → 憑證」，寫成 `<預覽網域>/*`），不然 Google 視窗過了，回到島上還是登入失敗
3. **品牌**：同一區的「品牌」填名稱、首頁 `https://hayama.one`、隱私權政策 `https://hayama.one/zh-tw/privacy/`，
   已授權網域加 `hayama.one`。支援信箱會顯示給登入的訪客看，挑一個可以公開的
4. **規則**：這個資料夾的 `firestore.rules` 整份貼上、發布。秒數牌、身影、島民證、信箱、刪資料的申請都在同一份，貼一次就好
5. 用戶端 ID 填進 `src/app/core/site/google-login.ts` 的 `GOOGLE_CLIENT_ID`（公開的代號，不是密碼），在預覽試過
6. 隱私權說明上線後，到「目標對象」按「發布應用程式」，再把 `RESIDENT_OPEN` 打開

我們只要名字、信箱和大頭貼，所以還沒「發布應用程式」時也能登入，不受測試名單限制，可以先在預覽試；
但對外開放前，Google 要求首頁和隱私權說明打得開，而且從首頁連得過去。想在登入畫面顯示網站名稱和圖示，要另外送品牌驗證。

登入時 Firebase 會留下訪客的名字、信箱和大頭貼網址（Google 給的），島上不顯示；訪客按「註銷」會連同存檔一起刪掉。
多存或少存了什麼，`src/app/pages/privacy/privacy-text.ts` 的隱私權說明要跟著改。

## 處理刪資料的申請

訪客在 `/<語言>/delete-data/` 可以自己收回這台裝置留下的牌子和身影，刪不到的填表單。申請不會寄通知，要自己去看：

1. 打開 `/zh-tw/mailroom/`（網站上沒有連結），按「打開信箱」。第一次會給一串代號，照下面「加進島主名單」做。
   要辦島民證的話先綁好 Google 再加，不然換成別的帳號就要重加一次
2. 秒數牌按「找這塊牌子」，對過秒數再刪；身影到 Firestore 後台找
3. 島民證：到 Authentication 用信箱找到那個人，記下代號，刪掉 Firestore 裡 `residents`、`plates`、`rides` 同代號的那幾筆，再刪帳號。
   對方填的信箱不能證明是本人，先寫信過去，收到回信再刪
4. 按「處理好了」，申請就刪掉

## 加進島主名單

每台瀏覽器做一次：到 Firebase 後台的 Firestore，新增集合 `judges`，文件 ID 貼上頁面給的代號，欄位隨便加一個，再回頁面按一次。

## 開放部屋的信箱

怪物的信跟資料庫無關，打開開關就有；訪客寄信要先發布新規則。

1. 後台發布規則（跟島民證是同一份，貼一次就好）
2. `src/app/core/site/mailbox.ts` 的 `MAILBOX_OPEN` 改成 `true`，`FIRST_LETTER` 改成上線那天，再上線

**先試玩**：預覽網站的網址加 `?mailbox`，寄的信只存在自己的瀏覽器；`?mailbox=all` 一次收到所有的信，校稿用。

**看訪客的信**：打開 `/zh-tw/mailroom/`（網站上沒有連結），按「打開信箱」。第一次會給一串代號，
照上面「加進島主名單」做；已經在名單上的瀏覽器直接就能看。

**加新的信**：`letters.ts` 的 `LETTERS` 寫內容，`mailbox.ts` 的 `POSTED` 把 id 接在最後面。
定型文也只能往後加，資料庫存的是號碼，換順序會讓舊的信變成別句話。

## 測試規則

套件很大，不加進網站，另外裝在別的資料夾（需要 Java 21）：

```sh
mkdir -p /tmp/rules && cp tools/firestore/* /tmp/rules && cd /tmp/rules
npm init -y && npm i firebase-tools@14 @firebase/rules-unit-testing firebase
npx firebase emulators:exec --only firestore --project demo-hayama 'node --test rules.test.mjs'
```
