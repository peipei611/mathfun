# 數學小遊戲網站：設定教學

網站由兩部分組成：**GitHub Pages** 放網頁，**Firebase** 負責登入和存成績。兩個都免費，照下面步驟大約 30 分鐘可以完成。

> 注意：這些檔案要放到 GitHub Pages 上才能開，在電腦上直接點兩下 HTML 檔會是空白的（Chrome 的安全限制）。
> 上傳到 GitHub 後、還沒設定 Firebase 前，可以先開 `https://你的GitHub帳號.github.io/math-games/index.html?guest=1` 用訪客模式試玩（不需要登入、不存成績）。

---

## 第 1 步：建立 Firebase 專案

1. 用 Google 帳號登入 <https://console.firebase.google.com>
2. 按「建立專案」，名稱自己取（例如 `math-games`）。Google Analytics 可以關掉。

## 第 2 步：開啟帳號密碼登入

1. 左側選單「建構」→「Authentication」→「開始使用」
2. 「登入方式」分頁 →「電子郵件/密碼」→ 開啟第一個開關 → 儲存
   （下面的「電子郵件連結」不用開）

## 第 3 步：建立資料庫

1. 左側選單「建構」→「Firestore Database」→「建立資料庫」
2. 位置選 **asia-east1（台灣）**
3. 選「以正式版模式啟動」→ 建立
4. 進到「規則」分頁，把原本的內容**全部刪掉**，換成本資料夾 `firestore.rules` 的全部內容，按「發布」

## 第 4 步：把 Firebase 設定貼到網站

1. 點左上角齒輪 →「專案設定」→ 下方「你的應用程式」→ 按網頁圖示 `</>`
2. 應用程式暱稱隨便取，**不用**勾選 Firebase Hosting →「註冊應用程式」
3. 畫面會出現一段 `const firebaseConfig = { apiKey: ..., ... }`
4. 用記事本打開 `common/firebase-config.js`，把裡面的 `firebaseConfig = { ... }` 換成你複製的內容，存檔

> apiKey 放在公開網頁上是正常的，資料安全由第 3 步的規則保護。

## 第 5 步：建立老師帳號

1. Firebase「Authentication」→「Users」分頁 →「新增使用者」
2. 電子郵件填 `teacher@mathgame.local`，密碼自己設（至少 6 個字元）
3. 之後在網站登入時，帳號輸入 `teacher`，密碼輸入你剛剛設的

## 第 6 步：放上 GitHub

1. 登入 GitHub → 右上角「+」→「New repository」
2. 名稱例如 `math-games`，選 **Public** → Create repository
3. 在新的 repository 頁面按「uploading an existing file」，把**資料夾裡的所有檔案和資料夾**拖進去（不是拖整個外層資料夾）→ Commit changes
4. 進「Settings」→ 左側「Pages」→ Source 選「Deploy from a branch」，Branch 選 `main`、資料夾 `/ (root)` → Save
5. 等 1～2 分鐘，網址會是 `https://你的GitHub帳號.github.io/math-games/`

## 第 7 步：建立學生帳號

1. 打開網站，用 `teacher` 登入 → 右上角「老師後台」
2. 「建立帳號」分頁，從試算表複製三欄（班級、座號、初始密碼）貼上
3. 按「檢查名單」→ 沒問題後按「建立帳號」，69 個帳號大約 1～2 分鐘

學生帳號是「班級＋兩位數座號」，例如 106 班 5 號是 `10605`。

## 第 8 步：正式使用前測試

- 用一個學生帳號登入，確認會要求改密碼、取暱稱
- 玩一次正式挑戰，確認排行榜有出現成績
- 到後台「作答紀錄」確認看得到紀錄，再把這筆測試紀錄刪掉
- 用學生的手機、學校的電腦和網路各試一次

---

## 日常操作

| 想做的事 | 在哪裡做 |
|---|---|
| 學生忘記密碼 | 後台 → 學生名單 → 重設密碼（成績和暱稱會保留） |
| 改不雅暱稱 | 後台 → 學生名單 → 改暱稱（排行榜會一起更新） |
| 看學生作答、練習紀錄 | 後台 → 作答紀錄（可篩選班級、模式、帳號，可匯出 CSV） |
| 刪除異常成績 | 後台 → 作答紀錄 → 刪除（排行榜自動重算） |
| 換學期重新排名 | 後台 → 排行榜期別 → 開始新的一期（舊紀錄保留） |
| 暫停學生帳號 | 後台 → 學生名單 → 停用 |
| 看雙人對戰紀錄 | 後台 → 對戰紀錄（可依日期、班級、帳號查詢，可匯出 CSV） |
| 學生的裝扮不恰當 | 後台 → 學生名單 → 重置裝扮（學生下次登入重選動物，已解鎖的配件保留） |
| 開放 / 關閉某個遊戲 | 在 GitHub 編輯 `games.json`，把該遊戲的 `"open"` 改成 `true` / `false` |
| 某個遊戲要不要給訪客玩 | 在 GitHub 編輯 `games.json`，把該遊戲的 `"guest"` 改成 `true` / `false` |

## 更新到新版本（例如這次的像素風改版）

1. **更新資料庫規則**：Firebase →「Firestore Database」→「規則」，整份換成新的 `firestore.rules` →「發布」（一定要先做，不然學生選角色會失敗）
2. 在新版的 `common/firebase-config.js` 貼上你的 Firebase 設定（可以直接從 GitHub 上舊的檔案複製）
3. 刪掉 GitHub repository 裡的舊檔案，或刪掉 repository 再用**同一個名稱**重建（記得重新開啟 Pages）
4. 用 Chrome 把所有檔案和資料夾一次拖進去上傳
5. 網址、學生帳號、成績、暱稱都不會變；學生下次登入會被要求挑一隻動物

## 訪客模式

- 登入頁按「訪客試玩」，或直接分享網址 `index.html?guest=1`
- 訪客可以玩正式挑戰和練習區，看得到分數、等級和逐題檢討，但成績不會儲存，也不會讀寫資料庫
- 訪客看不到排行榜、雙人對戰、換裝
- 訪客能玩的遊戲：`games.json` 裡 `"open": true`，而且 `"guest"` 不是 `false`
- 未開放（`"open": false`）的遊戲，只有老師帳號能先試玩

## 雙人對戰

- 首頁遊戲卡片的「雙人對戰」→ 一人按「建立房間」得到 4 位數房號，另一人輸入房號加入
- 一場 5 題，兩人同時作答，兩人都送出或時間到才一起進下一題
- 勝負：先比答對題數，再比總時間（相差 3 秒內平手）；兩人都 0 題答對算平手
- 積分：勝 +10、平 +5、敗 +1；同一對同學每天最多算 3 場、每人每天最多算 10 場
- 中途有人離開或斷線（約 15 秒沒有回應），整場不計分
- 手機螢幕關掉或切到別的 App，也會被當成離開，請學生對戰時不要切換畫面
- 要調整積分或每日場數，改 `common/battle.js` 最上面的數字
- 在 `games.json` 把某個遊戲的 `"battle"` 那一行拿掉，就會隱藏它的對戰按鈕

## 調整等級門檻、解鎖條件

都在 `common/progress.js`：
- `LEVELS`：五個等級的名稱和門檻分數
- `UNLOCKS`：每個配件的解鎖條件

改完上傳這一個檔案就好。

## 新增單元遊戲

1. 在 `games/` 底下新增一個資料夾（可以複製 `line-equation` 改）
2. 在 `games.json` 加一筆：
   ```json
   { "id": "新遊戲id", "title": "遊戲名稱", "unit": "單元", "description": "說明", "folder": "games/資料夾名", "open": true, "guest": true }
   ```
3. 遊戲結束時呼叫 `common/scores.js` 的 `saveResult()`，排行榜、後台紀錄就會自動運作
   （訪客模式用 `common/guest.js` 的 `isGuest`、`enterAsGuest()`，訪客不要呼叫 `saveResult()`）
4. 上傳到 GitHub

## 免費方案的用量

Firebase 免費方案每天可以讀取 5 萬次、寫入 2 萬次。69 位學生每天各玩 10 次，只會用到幾千次，非常夠用。老師後台每次載入名單或紀錄會讀取比較多次，正常使用也不會超過。

## 檔案說明

```
index.html            首頁：登入、第一次設定、遊戲選單
leaderboard.html      排行榜（106 班 / 114 班 / 合併）
admin.html            老師後台
games.json            遊戲清單
firestore.rules       資料庫安全規則（貼到 Firebase）
common/
  firebase-config.js  ← 唯一需要修改的檔案
  progress.js         等級門檻、配件解鎖條件
  battle.js           雙人對戰：房間、積分、每日場數限制
  firebase.js         登入、使用者資料
  scores.js           存成績、排行榜
  guest.js            訪客模式
  player.js           角色裝扮、累積統計
  avatar.js           像素動物和配件的畫法
  dresser.js          換裝介面
  keypad.js           數字鍵盤
  style.css           共用樣式（像素風）
games/line-equation/
  logic.js            出題、檢查答案、計分、解法
  battle.html/js/css  雙人對戰頁面
  game.js             遊戲畫面流程
```
