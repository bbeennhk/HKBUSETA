# 香港巴士 ETA 看板

以瀏覽器開啟 `index.html` 即可使用，需要網絡連線取得巴士及天氣資料。沒有建置步驟或第三方 JavaScript 套件。部署時請一併上傳 `index.html`、`css/` 和 `js/`，並保持目錄結構。

## 檔案分工

| 檔案 | 修改內容 |
| --- | --- |
| `index.html` | 頁面結構、設定表單、文字及檔案載入順序 |
| `css/styles.css` | 排版、顏色、深淺色模式及手機適配 |
| `js/state.js` | 共用 DOM 元素參照及應用程式狀態 |
| `js/utils.js` | HTML 文字轉義、車站 ID／公司名稱等共用工具 |
| `js/settings.js` | 車站表單、設定儲存、JSON 匯入／匯出、網址參數及設定視窗 |
| `js/eta.js` | 巴士 ETA API、路線分組、到站卡片、時鐘及更新狀態 |
| `js/route-search.js` | 按路線搜尋、方向／班次選擇、車站名稱查詢及加入車站 |
| `js/weather.js` | 天文台七天天氣、預報顯示、自動更新及重試 |
| `js/app.js` | 設定操作事件、每秒更新及頁面啟動入口 |

## 載入與資料流

為保留直接開啟本機 HTML 的方式，使用一般 `<script>`，沒有使用需要 HTTP 伺服器的 ES module 匯入方式。JavaScript 檔案共用全域作用域；新增頂層名稱時請避免重複宣告。

保持 `index.html` 內的載入順序：`state` → `utils` → `settings` → `eta` → `route-search` → `weather` → `app`。所有 script 放在頁面元素之後，請勿加入 `async`，並保持 `app.js` 最後載入。

- 啟動：`app.js` → `loadSettings()` → `fetchEta()` → `renderAllStops()`。
- 搜尋：`searchLookupRoute()` → `loadLookupStops()` → 加入設定表單 → 使用者按「儲存並更新」。搜尋操作的事件綁定位於 `route-search.js`。
- 天氣：`fetchWeather()` 獨立讀取及更新，不依賴已設定的巴士站。
- 設定：沿用 localStorage 的 `hkBusEtaSettings`，既有 JSON 設定檔及網址參數可繼續使用。

## 修改後檢查

有安裝 Node.js 時，可先執行 `node tests/regression.cjs`。這組回歸測試覆蓋設定取消／草稿隔離、車站索引、錯誤設定檔、ETA 失敗重試／部分失敗／請求競態，以及天氣斷線處理；不會呼叫外部 API。以下畫面檢查仍需在瀏覽器完成。

1. 開啟頁面，確認時鐘、七天天氣及設定視窗正常。
2. 分別搜尋九巴及城巴路線，選擇方向和車站，儲存後確認到站卡片。
3. 重新整理，確認設定保留；檢查 JSON 匯入／匯出及深淺色模式。
4. 縮窄視窗，確認手機排版及七天天氣單行排列。

資料來源：九巴／龍運、城巴的公開 API，以及香港天文台開放數據 API。API 網址及更新邏輯位於各功能檔案內。
