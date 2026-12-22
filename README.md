# shopping-list
購物車圖鑑

但免費版用量很少，大概圖片辨識5次或是文字20次吧

## 結構

`index.html` 只剩 HTML 本體，邏輯依領域拆在 `assets/js/`（classic scripts，依序載入、共用全域狀態）：

- `firebase-config.js` — Firebase 設定（見下）
- `utils.js` — escape、URL 檢查、toast
- `state.js` — 全域狀態、localStorage、JSON 備份匯出/匯入
- `cards.js` — 卡片渲染、篩選、距離
- `notes.js` — 群組筆記、拖移排序、匯率、純文字匯出
- `map.js` — 單點/多點地圖
- `editor.js` — 新增/編輯、圖片上傳壓縮、AI 解析（Worker）
- `share.js` — 清空、分享房間 UI
- `app.js` — init、Esc 關閉 modal、service worker 註冊
- `firebase-sync.js` — Firebase Auth/Firestore 同步（ES module）

`sw.js` 是 network-first 的 service worker：連線時永遠抓最新版，離線才用快取的 app shell。

## Firebase（資料保留）

原本的執行環境會注入 `__firebase_config` / `__app_id`，GitHub Pages 不會，所以 config 改放在 `assets/js/firebase-config.js`（專案 `shopping-ai-proxy`，owner 自建）。沒設定時是**本機模式**（資料只在該裝置的 localStorage，畫面會明講，不會假裝已同步）。Firestore 路徑完全沒改：

- 個人：`artifacts/{appId}/users/{uid}/items`、`.../groupNotes`
- 房間：`artifacts/{appId}/public/data/rooms_{roomCode}`、`rooms_{roomCode}_notes`

換專案或換 appId 等於換一個空資料庫，不會自動搬資料。另外要在 Firebase console 啟用 Anonymous Auth；web apiKey 只是專案識別碼，真正的權限控制是 Firestore security rules。**rules 必須用 repo 內的 `firestore.rules`**（個人資料限本人、房間限登入者、其餘拒絕），貼到 Firebase console → Firestore Database → Rules 後發布；全開的預設 rules 等於任何人都能讀寫。

本機端個人清單與每個房間各存一份 localStorage（`shopping_catalog_v1` / `shopping_room_{code}_v1`），加入空房間不會洗掉個人清單。

## 圖片容量限制

上傳圖片會在瀏覽器壓成最長邊 800px，優先編碼為 WebP（同畫質較小；瀏覽器不支援 WebP canvas 編碼時自動退回 JPEG），再以 base64 data URL 直接存進項目裡（本機 localStorage + Firestore 文件各一份）。三個上限疊在一起：

1. **base64 膨脹約 33%**：180KB 的 JPEG 存進去變約 240KB 字串。
2. **localStorage 約 5MB/origin**（依瀏覽器而異）：整份清單 JSON 共用這個額度。存不進去時畫面會跳警告，不再默默失敗；可用「備份」匯出 JSON。
3. **Firestore 單一文件上限 1 MiB**：每個項目是一份文件，圖片字串加其他欄位不能超過。

所以程式把單張圖片的 data URL 上限設為 240,000 字元（約 180KB 原始 JPEG）：先降品質、再縮尺寸，壓不下去就拒絕並提示。粗算本機約可放 15–20 張帶圖項目（還要扣其他欄位與群組筆記）；圖片多的話優先用圖片網址（`imageUrl`）而不是上傳，網址只佔幾十 bytes。

## AI 解析

`editor.js` 的 `runAiAutoParse()` POST 到 Cloudflare Worker（`WORKER_API_URL`，在 `state.js`），格式是 Gemini `contents` + `google_search` tool；遇到 429 會自動降級成不連網的純辨識。Worker endpoint 寫在前端是公開的，額度保護（origin 檢查、rate limit）要在 Worker 端做。
