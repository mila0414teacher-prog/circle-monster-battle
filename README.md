# 圓形怪獸討伐記

國小六年級數學打怪遊戲：圓周長、扇形周長、圓面積、扇形面積與複合圖形。

- 26 題、4 個關卡，答對一題就擊敗一隻怪獸
- 每題拆成步驟，先選策略，再用數字鍵盤實際計算
- 有提示、公式卷軸、星等，以及可保留算式的手寫計算紙
- 適用手機、平板和電腦，進度存在自己的瀏覽器裡

遊戲本體是 `index.html`；`auth.js` 負責註冊登入，進度存在 Firebase。

## 開啟登入功能

1. 在 Firebase 主控台建立專案。
2. **Authentication** → 登入方式 → 啟用「電子郵件/密碼」。
3. **Firestore Database** → 建立資料庫（正式版模式），再把 `firestore.rules` 的內容貼到「規則」並發布。
4. 專案設定 → 新增網頁應用程式，把設定填進 `firebase-config.js`。

`firebase-config.js` 的 `apiKey` 留空時，不會出現登入畫面。

- 帳號由班級和座號組成（例如 `601-5@students.example.com`），不是真的信箱，也不會寄信。
- 密碼由 Firebase Authentication 保管，不會寫進資料庫。
- 資料庫只存班級、座號、各題星數和更新時間。學生只能讀寫自己的資料。
- 學生忘記密碼：在 Authentication 刪除該帳號，請學生用同一個班級座號重新註冊，進度會保留。

「檢查手寫算式」需要 Claude，只有在 Claude 的 Artifact 版本才會出現。
