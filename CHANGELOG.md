# MooshieUIplus｜版本與修正紀錄

> 本檔只記錄已實際開發的功能及已確認的問題。未通過測試、尚未修復的項目不得標示完成。

## 版本規則

- **MooshieUIplus 版本**：`MAJOR.MINOR.PATCH`，本次版本為 `0.6.6`（MooshieUI 2.4.31），公開版本以 GitHub Releases 為準。
- **官方 MooshieUI 版本**：獨立標示上游版本，本次 v0.6.6 適配 `2.4.31`，上一正式版 v0.6.5 對應 `2.4.30`。
- **模組版本**：沿用各模組 `dev/version.json`，僅在該模組實際有變更時提升；沒有修改的模組不虛增版次。
- **GitHub Release**：每次發布使用新的、不可覆寫的標籤；標籤與下載包必須對應同一份測試過的程式碼及修正紀錄。
- **驗收**：區分「原始碼已修改」、「本地測試通過」、「已發布 GitHub」與「使用者電腦驗證」；不得互相代替。

## [0.6.6] — 2026-12-26（MooshieUI 2.4.31）

### 新增與修復
- 整合上游 2.4.31：SnapRef v3、Role Ref KV、MiniMax H3 參考影片及介面更新，保留四個既有模組。圖庫整列操作保留自訂右鍵入口。
- Module Manager 0.6.6、安裝器及來源補丁支援 2.4.30 → 2.4.31；節點清單增加 `MooshieLoadReferenceVideo`，共 29 個必要節點。
- 本機 ComfyUI 從 0.49.0 升至 0.50.0，保留 PyTorch 2.11.0+cu128、模型與設定。

### 實際驗證
- Vite、i18n、Portal 與 Svelte check 完成，0 errors／96 warnings；圖庫、LoRA、提示詞、姿勢及漫畫等 10 組邏輯測試檔通過。
- Tauri optimized release 建置成功；正式 EXE 2.4.31 SHA256 `635DD2B94CC538D726F2E3FEA5F827825477C531DFFCAD9627B5C224195C67D6`。安裝器 VerifyOnly 成功，本機正式安裝完成。
- 隔離 CPU 後端與正式後端皆載入 29/29 必要節點；正式後端 1,368 個節點、佇列 0/0。主視窗 UIA 可讀取 448 個元素及 Creative Tools 入口；Manager EXE --check 通過。
- 整合來源 commit `9dfe10e25a85537f40221eee88206c93cc9f7b80`，tree `32a39a9e176162efaa5d0682c2d37ec928f1a798`；整合補丁反向檢查通過。

### 已知限制
- 本輪未實測 GPU 生圖、各工具完整 GUI 互動、其他電腦乾淨安裝或 Manager GUI 端到端安裝。B 包不含完整 ComfyUI 後端，建議 0.50.0。TAG 詞庫第三方再散布權利仍待確認。

## [0.6.5] — 2026-12-21（MooshieUI 2.4.30）

### 新增與修復
- 整合 MooshieUI 2.4.30，保留四個既有模組；原生 Live Logs 與自訂入口共存。
- Module Manager 0.6.5 與安裝器、來源整合白名單支援 2.4.27 → 2.4.30。以新版 28 個必要節點及當版來源重新封裝。
- 本機 ComfyUI 0.49.0，frontend 1.61.21；新增 43 個節點，移除兩個舊 Runway 類別。

### 實際驗證
- 合併 59 檔、無未解決衝突；780/780 測試通過；Vite、i18n（6434 keys）、Portal、Svelte check、Rust server check 與 Tauri release 建置通過。
- 本機正式 EXE 2.4.30 SHA256 `DE583988F6DFC3F2FFB42676DD0535550C685AF36CB20AB08E93D8EEDC171EA2`；GUI 985 元素／184 可見具名元素，無錯誤標籤；ComfyUI 28/28 必要節點、1336 個可用節點、佇列 0/0；設定、啟動腳本及模型路徑未變更。
- 來源 commit `0d958f26b5ef169e3c2dda875de36264b6c1ac25`、tree `700b865abada606c572aa0c282ec7c7a0144f7ee`，1246 個 tracked 檔案。

### 已知限制
- B 包不含完整 ComfyUI 後端；建議 0.49.0。GPU 模型推理、跨機乾淨安裝及所有工具實機互動未重跑；PyTorch cu128 保留，CUDA 13 最佳化路徑未啟用。第三方 TAG 詞庫再散布權利仍待確認；未加入私人模型或設定。

## [0.6.4] — 2026-12-15（MooshieUI 2.4.27）

### 新增與修復
- 上游 2.4.26：原生 INT8/ConvRot UNETLoader、舊量化 metadata 相容、ComfyUI 基準 v0.47.0、serde_json 安全更新。
- 上游 2.4.27：更新鎖競爭、更新中誤報啟動失敗、中斷恢復與更新進度、關閉視窗卡死修復。
- 四個原有模組保留；Module Manager 0.6.4 加入 2.4.25 → 2.4.27 的安裝器、GitHub 更新及乾淨來源整合。
- 節點包維持 28 個必要類別、32 檔案；新增 int8_compat.py 並重新計算雜湊。

### 實際驗證
- 整合補丁 59 檔，0 合併衝突，反向檢查通過；source tree `6e604f6a1ea3e6826549ea8137fd6951c3f5b21e`，1168 個原始碼檔案。
- 61/61 邏輯測試，Vite production、12 語系 i18n parity（6308 keys）、Portal、Svelte check（0 errors／95 warnings）通過。
- Rust/Tauri release optimized（12m37s，7 warnings，無 cfg(dev)），EXE 2.4.27／113,761,792 bytes，SHA256 `3AC297BB5EA2B4B3E5F0F87D5212BA80C9D124BD7B212281FB5930E5E91D41E4`。
- 本機 ComfyUI 0.41.1 → 0.47.0，PyTorch 2.11.0+cu128 保留，九個依賴套件更新；正式後端 28/28 必要節點、queue 0/0。
- 安裝器 VerifyOnly、正式 EXE 2.4.25 → 2.4.27、Module Manager 0.6.4.0（--check exit 0）、主視窗 UIA 387 元素／151 個可見具名元素、無啟動或連線錯誤；測試視窗正常關閉。

### 已知限制
- 未重跑實際模型 GPU 推理、完整 Creative Tools 實機互動、Manager GUI 端到端安裝與其他電腦乾淨安裝；上游指定 ComfyUI v0.47.0，B 包不包含整套後端。
- 第三方 TAG 資料再散布權利尚待確認；未新增私人資料或模型權重。

## [0.6.3] — 2026-12-08（MooshieUI 2.4.25）

- 整合上游 v2.4.25，保留 LoRA 類型／作品篩選、右側詳情、TAG、Prompt Generator 與 Creative Tools；合併 9 個衝突檔案。
- Creative Tools 1.1.3：本機工具排除 Comfy Partner／Cloud；其他模組版本維持 LoRA Manager 1.5.2、TAG Manager 1.0.1、Prompt Generator 1.2.0。
- Module Manager 0.6.3：加入 2.4.21 → 2.4.25 的本地、更新與原始碼整合相容條件；修正 GUI worker 已成功產生 `result.json` 時仍可能誤判失敗的結果讀取邏輯。舊版管理器需先更新管理器或使用完整 B 包；未驗證中間版本 2.4.22～2.4.24。
- 前輪實際證據：41/41 相關邏輯測試、Vite production build、i18n、Portal、Svelte check（0 errors／95 warnings）通過。當輪整合補丁反向檢查、管理器 EXE 0.6.3.0 `--check` exit 0、PowerShell 安裝及管理腳本語法檢查通過。
- 來源 staged tree `e112f197581c848beb3e9bf35cb29f888e64e151`，尚未 Commit；原始碼 1165 檔，必要節點 28 類、節點包 31 檔已計算雜湊。影片工作流依上游提示需 ComfyUI 0.46.2+。
- Rust/Tauri optimized release 建置 exit 0（27m32s、7 warnings、無 cfg(dev)）；EXE ProductVersion／FileVersion 2.4.25、115,512,320 bytes、SHA256 `F4B331810218BB60E4D77023B4F93563DB2475199FA8C1EDB19678A2EEE29696`。本輪 Installer／Manager 修正未重新編譯 Rust。
- 安裝與實機驗收：`-VerifyOnly` 以 PowerShell Bypass 執行 exit 0；正式本機由 2.4.21 升至 2.4.25，部署 EXE SHA256 與候選一致；`ensure_backend.ps1` 回報 `COMFY_READY_NODES_OK`，正式後端 `/object_info` 28/28、queue 0/0。主視窗 UIA 取得 775 個元素／211 個可見具名元素，LoRA、Prompt Generator、漫畫頁與反推標籤入口可見，未出現連線或必要節點錯誤。Manager GUI 完成選檔、版本辨識、本地套件辨識、確認對話框與同版本 Local 安裝，最終回報「本地整合模組已安裝。」
- 實際影片模型推理本輪未重跑；其餘本機發布前驗收完成。

## [0.6.2] — 2026-12-03（MooshieUI 2.4.21）

### 模組相容性修正
- LoRA Manager 1.5.2：圖庫、LoRA 與 Checkpoint 封面入口隔離本機及外部 GPU；阻止舊介面在切換遠端後修改本機封面；NovelAI 隱藏 LoRA 資訊分頁。LoRA 資訊載入／儲存期間固定選取，離開頁面釋放預覽 URL。
- Creative Tools 1.1.2：08 Anima 風格轉換與已啟用的 ControlNet 姿勢衝突時阻止直接套用目前分頁，改用新分頁或先停用姿勢；更正套用提示，防止圖庫交接重複觸發，排除影片來源及影片模式的圖片工具入口。
- 跨分頁 Send to tab：比對非同步圖片準備及上傳前後的分頁、GPU、模型、模式與 NovelAI 狀態，明確傳入目標 Worker；失效的預覽 URL 回收，不將圖片寫入已切換的工作分頁。
- 分開上游遠端連線模式與外部模型來源。本機 loopback 連線可搭配本機 ComfyUI 路徑；localhost/127.0.0.1/[::1] 且有本機路徑的非明確遠端 Worker 可使用本機模組。保留上游 server lifecycle/download 的 remote 語意；外部端點與明確遠端 Worker 仍隔離。
- TAG Manager 1.0.1、Prompt Generator 1.2.0 與 Module Manager EXE 0.6.1 維持原版；候選管理器腳本的模組版本顯示同步更新。

### 實際驗證
- 來源提交 `284693e83d92394eb7a8c830090f5ac02ea2e2f9`；15 個變更檔案及四個模組鏡像檔案同步，完整整合補丁反向套用檢查通過。
- 相關邏輯測試 54/54 通過；新增本機 loopback 與外部遠端區分 3/3，合計 57/57。Prompt Generator 套用與還原測試通過。
- Vite production build、i18n、Portal、Svelte check 通過（最終源碼 0 errors／96 warnings；i18n 與 Portal 在先前同批 UI 變更完成後通過，最後僅更動模型來源判斷）。
- 隔離 headless Chrome 使用本版實際 dist 及模擬 ComfyUI 端點：loopback 模式 LoRA 資訊與 Creative Tools 開放、外部模式正確隔離，2/2，0 page errors；已關閉本次瀏覽器與伺服器。
- 隔離前端圖庫交接測試通過：首次傳圖、離開後返回生圖頁不重播舊請求、再次傳圖正常，0 page errors；測試瀏覽器及伺服器已關閉。
- Tauri optimized release 候選 EXE 建置成功（exit 0，7 warnings，5m 59s）；ProductVersion／FileVersion `2.4.21`，108,275,200 bytes，SHA256 `BC992753A8B367C3C86E96AA04994D5DB447391F88AF42C3BE0397D06156F5E2`。本次沿用候選 EXE，未重新編譯。
- A／B 與 Manager 暫存內容已建立，安裝器 `-VerifyOnly` 通過且未修改舊 EXE，兩份 Manager `--check` exit 0。正式部署成功，部署 EXE SHA256 與候選一致；Manager 0.6.1.0 SHA256 `ED794B0D91E403271213F5ADCFB200B92E0E2C8A79D279AB2F527398BA0D100A`，舊 EXE 及管理器已備份。
- 本機實機 `/object_info` 28/28 必要節點載入、佇列 0/0；Windows STA UIA 確認主視窗 292 個元素、162 筆不重複文字及 Creative Tools 入口。正式設定檔 SHA256 前後相同，驗收程序已回收（`CLEANUP_OK=True`）。

### 已知限制
- 未實際連接外部 GPU 或 Colab，未重跑 GPU 生圖、跨機安裝及未驗證選用模型。Anima 目前分頁衝突及單次圖片交接的實機完整互動仍需確認；本次以原始碼修正、邏輯與隔離前端驗收為依據。

## [0.6.1] — 2026-12-03（MooshieUI 2.4.21）

### 相容升版
- 合併上游 2.4.20／2.4.21（8 筆提交），保留 Google Colab GPU Worker、Bearer 驗證與閒置關機、遠端模型下載、遠端診斷與逾時改善、影片模式修正、跨分頁傳圖、圖片編輯器選區移動／縮放及 NovelAI 介面修正。
- Creative Tools 1.1.1：解決 GenerationPage 合併衝突，保留上游傳送至分頁及既有自訂工具選單；沿用 1.1.0 七項工具、作品管理、GPU／圖片資料隔離。LoRA Manager 1.5.1、TAG Manager 1.0.1、Prompt Generator 1.2.0 保留原版次。
- Module Manager 0.6.1：支援 2.4.19／2.4.20 → 2.4.21 安裝與更新，修正 Creative Tools 版本顯示；完整整合補丁及乾淨來源安裝支援 2.4.21。
- 上游必要 ComfyUI 節點仍為 28 個，節點來源檔案未異動，按本版重新封裝及計算雜湊。

### 實際驗證
- 來源合併提交 `3beb7a9fc90800deabdb9faebb7629d5c2b0af54`，上游 `59835e7c5b00df273c02634528bbcff7c3fca88e`；完整補丁反向套用檢查通過。
- Vite production build、i18n、portal、Svelte 型別檢查通過（0 errors／96 warnings）；相關邏輯測試 44/44 通過。
- 隔離 Playwright 使用本版實際 dist（模擬 ComfyUI／Ollama 端點）七項 Creative Tools 流程通過：4 uploads、1 generate、擴圖提示詞覆寫正確、0 errors，已關閉本次瀏覽器和測試伺服器。
- Rust `cargo check --no-default-features --features server` 通過（exit 0，13 warnings）；Tauri 正式 Release 建置通過（exit 0，7 warnings，`cargo:rustc-cfg=dev` 0 次），ProductVersion／FileVersion `2.4.21`，108,271,104 bytes，SHA256 `56A79837BEC406E90FCA6852AEE86C88C3B91E4857D269ADCBC3FCD77A063651`。
- A／B 安裝包候選封裝完成，舊 2.4.19 EXE 的 `-VerifyOnly` 驗證通過且未改動原檔；Manager `0.6.1.0`，SHA256 `ED794B0D91E403271213F5ADCFB200B92E0E2C8A79D279AB2F527398BA0D100A`，`--check` exit 0。
- 正式本機安裝完成（exit 0、部署 EXE 與建置雜湊一致），0.6.0 EXE 和管理器均已備份；本機 `/object_info` 28/28 必要節點載入、佇列 0/0；實機 Windows STA UI Automation 確認 MooshieUI 主視窗 292 個元素、162 筆不重複文字及 Creative Tools 入口。驗收後確認 `remaining_desktop=0`、`remaining_comfy_python=0`。2026-12-03 14:45:51（台灣時間）正式發布 GitHub Release `v0.6.1-mooshieui-2.4.21`（ID 467352242），遠端 main 與 Tag 指向 `f6fdaf5b471f60bba551fadac93735ea3fcfa37e`，四項既有發布資產的遠端大小及 SHA256 均與本機一致；未重新編譯或封裝。

### 已知限制
- Creative Tools AI 操作維持本地 ComfyUI；Colab／其他遠端 GPU 使用上游功能，未連線或進行付費算圖驗證。
- Qwen 多圖參考、SeedVR2 選用權重、跨機乾淨安裝及其他既有未驗證事項仍適用；未下載模型。舊版管理器可能因版本相容白名單無法辨識新包，首次跨版使用新版完整 B ZIP。

## [0.6.0] — 2026-12-03（MooshieUI 2.4.19）

### 新增功能（Creative Tools 1.1.0｜Phase 2 + Phase 3）
- **50 智慧去背（`CreativeCutoutEditor.svelte`、`creativeDraft.ts`）**：新增畫布 `0.5x–6x` 滾輪／按鈕縮放、`Space`＋拖曳與中鍵平移、依縮放倍率即時縮放的畫筆游標、`brushHardness`（0–100%）徑向柔邊筆刷、24 步 Undo/Redo 與快捷鍵（`Space`、`Ctrl+Z`、`Ctrl+Y`、`[`、`]`、`X`、`0`）。
- **60 圖片合成（`creativeRaster.ts`、`creativeDraft.ts`、`CreativeCompositeEditor.svelte`、`CreativeToolsPanel.svelte`）**：新增畫布四角縮放與上方旋轉控制點（按住 `Shift` 15° 吸附）、滑桿 `oninput` 即時預覽（單次拖曳合併為一筆復原紀錄）、圖層 `flipX`／`flipY` 翻轉、7 種 `CREATIVE_BLEND_MODES`（`source-over`、`multiply`、`screen`、`overlay`、`soft-light`、`darken`、`lighten`）、`duplicateLayer`、20 步 Undo/Redo 與方向鍵微調／`Ctrl+Z` 快捷鍵。
- **22 姿勢控制（`creativePose.ts`、`CreativePoseEditor.svelte`、`CreativeToolsPanel.svelte`、`creativeTools.svelte.ts`）**：新增 FK 子關節連動拖曳（`movePoseJoint`）、COCO-18 左右成對關節鏡像翻轉（`mirrorPosePerson`）、3 組新預設姿勢（`wave`、`looking_back`、`running`，共 8 組）、收藏姿勢 JSON 匯入匯出合併（`mergePoseFavorites`），以及「目前分頁（保留現有骨架與提示詞）」／「新分頁」傳遞模式。
- **31 色彩後製（`creativeAdjust.ts`、`CreativeAdjustEditor.svelte`）**：新增左右拉桿原圖／後製即時對比（`split`）、Gamma LUT 與徑向暗角（`vignette`）、6 組預設調色組合（`COLOR_ADJUSTMENT_PRESETS`）、單項參數重設（`↺`）與 `normalizeColorAdjustments` 舊版草稿相容正規化。
- **40 漫畫製作（`CreativeComicEditor.svelte`）**：新增 `2x1` 與 `1x2` 版型（共 6 種）、對話框向上尾端方向（`top-left`／`top-right`）、粗體文字切換、格子互換、複製對話框、24 步 Undo 與快捷鍵（`Delete`／`Ctrl+Z`），以及 `exportCreativePng` 桌面另存對話框支援。
- **08 參考圖與 11 向外延伸（`creativeTools.svelte.ts`、`CreativeToolsPanel.svelte`、`GenerationPage.svelte`）**：08 支援帶回「目前分頁」並保留 22 姿勢 ControlNet 與提示詞；11 新增 `3:4`／`2:3` 比例預設及可選覆寫提示詞欄位（預設為空，不影響既有生圖預設路徑）。

### 修復與工具更新
- **22／40 工具列版面防重疊**：為 `CreativePoseEditor.svelte` 與 `CreativeComicEditor.svelte` 工具視窗補上 `shrink-0` 頁尾與寬高限制，修正底部動作按鈕在縮放視窗下可能與設定欄或預覽區重疊的問題。
- Windows Module Manager 更新為 `0.6.0`（`MooshieUIplus-Manager.exe 0.6.0.0`）；其餘模組（LoRA Manager `1.5.1`、TAG Manager `1.0.1`、Prompt Generator `1.2.0`）維持原版次。

### 實際驗證
- 前端 `vite build`、`check:i18n`（5,965 keys）、`check:portals`、`svelte-check` 通過（0 errors／96 warnings in 28 files）。
- 單元、邏輯與幾何回歸測試 **25/25** 通過（`phase3-logic` 4/4、`phase2-logic` 6/6、`keyedRequestQueue` 3/3、`promptWorkflow` 5/5、`verify-creative-geometry` 7/7）。
- Rust `cargo check --no-default-features --features server` 通過（0 errors，`src-tauri` 0 diff）。
- Headless Chromium Playwright E2E（隔離本機伺服器掛載實編譯 `dist/`，含 `1x1` 測試 PNG 與 ComfyUI／Ollama 模擬端點）：08、11、22、31、40、50、60 全流程 7 項工具互動通過，0 errors（4 uploads、1 generate、`outpaintPrompt="scenic blue sky"`），並檢視 7 張工具實測截圖（紀錄於 `temp/accept-p03-20261203/acceptance-report.md`）。
- Tauri production release build 通過（`0` 次 `cargo:rustc-cfg=dev`，ProductVersion／FileVersion `2.4.19`，`107,549,184 bytes`，SHA256 `E0B806E391368D38A12EAF8258F8A62C177B8A38F9F9F4458C8F1E34681681CF`）。
- 正式本機安裝完成（`Install-MooshieUIplus.ps1` exit 0，部署後 EXE SHA256 與建置一致；0.5.2 舊管理器已備份至 `history/`，新版 Manager `0.6.0.0` SHA256 `C8D4A776BB62C03AC724FEE3A3E83931CB9EEB4305CAF95B4631AC450F57D449`、`--check` exit 0）；本機 ComfyUI `/object_info` 28/28 必要節點載入、佇列 `0/0`；以 `--force-renderer-accessibility` 啟動實機 `comfyui-desktop.exe`，Windows STA UI Automation 讀取 `MooshieUI` 主視窗 223 個介面元素（102 筆不重複文字），確認 Creative Tools 入口可見（`08｜角色／服裝／風格參考`、`40｜漫畫製作`、`50｜智慧去背與遮罩`、`60｜圖片合成`）且無連線拒絕或缺失節點警告，驗收後已結束並確認無殘留程序（`remaining_desktop=0`、`remaining_comfy_python=0`）。

### 已知問題與未驗證範圍
- 本次 Phase 2–3 的 Playwright 端到端測試使用模擬 ComfyUI／Ollama 端點驗證前端工作流編排，未針對 11 新增覆寫提示詞重跑 ComfyUI 實機 GPU 算圖（11 基底擴圖與主要 AI 節點流程已於 v0.5.2 RTX 3070 Ti 實機驗證）。
- Qwen Image Edit 多圖參考、SeedVR2 放大（缺少專用權重）、實際遠端 worker 連線與跨機乾淨安裝尚未全面驗收；選用模型未下載。
- Anima LLLite Pose 在 Turbo 低步數下控制力偏弱；TAG 第三方詞庫再散布授權限制仍適用。

## [0.5.2] — 2026-12-03（MooshieUI 2.4.19）

### 新增與重構（Phase 0 + Phase 1）
- **Creative Tools 1.0.1**：將原寫在 `GenerationPage.svelte` 的約 680 行 Creative Tools 狀態、參考圖／來源載入與 ComfyUI 執行編排抽離為獨立控制器 `src/lib/stores/creativeTools.svelte.ts`（`CreativeToolsController`），降低日後上游升版衝突風險。
- 同步專案根目錄 `source/`、`creative-tools/dev/`、`CHANGELOG.md`、`README.md`、`NOTICE.md`、`PUBLISHING.md` 與 `manifest.json` 至 2.4.19／`0.5.2` 基線。

### 修復
- **遠端 GPU 介面開關修正**：修正 `GenerationPage.svelte` 誤傳 `localBackend={!generation.isNovelAi}` 給 `CreativeToolsPanel` 的問題，改傳 `creative.localBackend`（`!generation.isNovelAi && !models.targetIsRemote`），切換遠端 worker 時介面即正確停用本機專用 AI 操作。
- **22 姿勢照片辨識讀取修正**：本機 ComfyUI 實機驗收發現當僅掛載 `MooshieSaveImage` 時，`/history` `outputs` 會回傳 `OpenposePreprocessor` 的 `openpose_json` 而未必出現 `PreviewAny.text`；已修正 `CreativeToolsController.detectPose()` 同時讀取 `output.text` 與 `output.openpose_json`。
- **50 智慧去背模型提示**：實機測試本機安裝的 `Anzhc Face seg 640 v4 y11n.pt` 時僅偵測臉部區域，於 `CreativeCutoutEditor.svelte` 新增臉部偵測模型提示，避免誤以為支援全身去背。
- Windows Module Manager 更新為 `0.5.2`（`MooshieUIplus-Manager.exe 0.5.2.0`）。

### 實際驗證
- 前端 `vite build`、`check:i18n`、`check:portals`、`svelte-check` 通過（0 errors／96 warnings）；單元與邏輯回歸測試 9/9 通過（`keyedRequestQueue` 3/3、`promptWorkflow` 5/5、`phase0-logic` 1/1）；Rust `cargo check --no-default-features --features server` 通過（0 errors／13 warnings）。
- **Phase 1 本機 ComfyUI 實機生圖驗收（`http://127.0.0.1:18288`，ComfyUI 0.41.1，RTX 3070 Ti）**：
  - 00 基準生圖（`zepmixilLowstep_ilv3nbf2Oriana10s.safetensors`，768×1024，8.16s）；
  - 11 向外延伸（右擴 +25% 至 960×1024、32px 羽化，6.14s，保留區 MAD=2.44、延伸區 MAD=40.03，無明顯接縫）；
  - 31 後製放大＋臉修（`OmniSR_X2_DIV2K`＋`MooshieFaceDetailer`，1536×2048，5.73s，眼部瑕疵修復正常）；
  - 22 姿勢偵測＋生成：`OpenposePreprocessor` 回傳 6,287 bytes 座標經 `parseOpenPoseJson` 成功解析 1 人 15 關節；Illustrious `noob_openpose.safetensors`（19.48s）成功控制舉手姿勢；Anima `anima-lllite-pose-1.safetensors`（24.11s）執行無誤但 Turbo 低步數下引導偏弱，符合介面既有提醒；
  - 50/60 偵測與遮罩極性：`MooshieFaceDetect`（1.05s）回傳臉部框與遮罩；`inpainting` 極性驗證保留區 MAD=2.01、重繪區 MAD=38.40；
  - 08 參考圖 `anima_style`（`anima-turbo-v1.1`＋`RFInversion(rf_gamma_rk2)`＋`UntwistingRoPE`，29.25s）成功完成風格轉換；確認未安裝 `AnimaRefAdapter`／`IPAdapterUnifiedLoader`／`SnapRefSimple` 且未擅自下載。
- Tauri production release build 通過（`0` 次 `cargo:rustc-cfg=dev`，ProductVersion `2.4.19`，`107,520,512 bytes`，SHA256 `66BC72E6ED29629BEB4CFCFB6B0422467729EB12325F8FD883A4F98F0B037899`）。
- 正式本機安裝完成（`Install-MooshieUIplus.ps1` exit 0），部署後 EXE 雜湊一致，Manager `--check` exit 0（已備份 0.5.1 EXE 與舊管理器）；ComfyUI `/object_info` 28/28 必要節點載入、佇列 0/0；Windows STA UI Automation 讀取到 `MooshieUI` 主視窗共 510 個介面元素，Creative Tools 入口可見且無連線拒絕或節點缺失提示，驗收程序已結束回收。

### 已知問題
- Qwen Image Edit 多圖參考、SeedVR2 放大（缺少專用權重）、實際遠端 worker 連線與跨機乾淨安裝尚未全面驗收；選用模型未下載。
- Anima LLLite Pose 在 Turbo 低步數下控制力較弱；TAG 第三方詞庫再散布授權限制仍適用。

## [0.5.1] — 2026-12-02（MooshieUI 2.4.19）

### 升版與相容
- 上游 2.4.16 → 2.4.19，四模組維持原版次；不新增模組功能。
- 保留上游遠端 GPU 路由；遠端採上游 LoRA 選擇器，本地自訂封面、分類、metadata 與關鍵詞不套用到遠端清單。Creative Tools AI 處理限制本地 ComfyUI，手動工具與作品管理保留；參考圖綁定上傳／送出時的 worker，避免跨 worker 混用。
- Module Manager 0.5.1 支援 2.4.16／17／18 → 2.4.19，A 版完整補丁與 B 版新版節點資源成套。

### 實際驗證
- 前端 Vite、i18n 及 portal 檢查通過；Svelte 0 errors／96 warnings；LoRA 佇列與 Prompt Workflow 回歸 8/8。
- Tauri optimized release 建置成功（7 Rust warnings），release build output 無 dev cfg；EXE ProductVersion 2.4.19、107,512,320 bytes。SHA256：8F191F39BC1926F817D99CB4B773D9AB6E6E68A98E13003158D45B1D5D70FB6F。
- A／B／Manager ZIP 逐檔雜湊與更新 JSON 一致性核對通過，B 安裝器 VerifyOnly、Manager --check 均 exit 0。正式安裝器 exit 0，2.4.19 EXE 雜湊與候選一致，0.5.0 主程式及管理器均已備份。
- 實際 ComfyUI /object_info 28/28 必要節點載入，安裝節點檔案雜湊一致，佇列執行 0／等待 0。Windows UIA 506 個介面元素，生成／提示詞／漫畫／去背／合成入口可見，未發現連線拒絕或必要節點缺失提示。驗收啟動的程序已全部回收。

### 已知問題
- 完整生圖品質、實際遠端 worker 行為、跨機安裝尚未驗證；選用模型未下載。
- TAG 第三方資料再散布授權限制仍適用。

## [0.5.0] — 2026-12-01（MooshieUI 2.4.16）

### 新增
- Creative Tools 1.0.0：整合本地去背／遮罩、圖片多圖層合成、漫畫與色彩後製，提供各工具的多份命名作品保存、修改、另存、更名、載入與刪除。
- 姿勢收藏及套用、排序與用途指定的多圖參考、本地亮度／對比／飽和度／色溫／銳化與透明 PNG 處理；跨工具傳遞保留原可編輯內容。
- 舊版去背、合成及漫畫單份草稿保留載入入口，使用者可另存為新作品；不移動或覆寫模型及私人資料。

### 修復與整合
- 重用既有 2.4.16 Tauri 及 ComfyUI 節點資產，整合 1.0.0 來源及版本化完整補丁；Windows Module Manager 更新為 0.5.0。
- 不新增必要模型，已安裝權重才能啟用相應 AI 功能；資料庫作品保存在同一裝置的應用來源，不提供跨機同步。

### 實際驗證
- 本地前端生產建置與型別檢查成功（0 errors）；Tauri release optimized 建置完成、無 dev cfg，EXE ProductVersion 2.4.16。
- Creative Tools 1.0.0 隔離功能實測 3/3：色彩作品保存／另存／載入／更名／刪除，去背／合成的可編輯資料保存載入，漫畫 PNG 傳遞至合成。測試使用真正 Svelte／Chromium IndexedDB／Canvas，模型與來源介面由受控 adapter 提供。
- 正式本機安裝完成，安裝器 exit 0；安裝後 EXE SHA256：`2BFA16B95478C629CDF46D35AA86202933850569C171FA7048AC83005B081D7F`，與正式 Tauri 候選一致，前版 EXE 已由安裝器備份。Windows UI Automation 讀取到 335 個視窗介面節點，生成畫面與 Creative Tools 去背／漫畫／合成入口可見，沒有連線拒絕或節點缺失提示；驗收啟動的程式及子程序已結束。ComfyUI `/object_info` 28/28 必要節點已載入，佇列執行 0、等待 0；B 安裝器 `-VerifyOnly` 與 Manager 0.5.0 `--check` 均 exit 0。

### 已知問題
- 選用 AnimaRefAdapter／IPAdapter／SeedVR2 節點、專用模型與權重可能缺少，未擅自下載。
- 完整模型生圖品質、跨機乾淨安裝及所有 Creative Tools 介面逐項操作尚未全面驗證，不將隔離測試視為全部驗收。

## [0.4.1] — 2026-11-30（MooshieUI 2.4.16）

### 升版與相容
- 上游 MooshieUI 2.4.13 → 2.4.16，保留 2.4.14～2.4.16 的 Genericise、角色 PNG 匯出、`mooshieui://` Deep Link、Enhance live prompt 與 Precise Reference pruning；既有 LoRA Manager 1.5.1、TAG Manager 1.0.1、Prompt Generator 1.2.0、Creative Tools 0.6.0 版次不變。
- Module Manager 0.4.1：允許 2.4.13／2.4.14／2.4.15 升級至 2.4.16；B installer 對目前使用者 HKCU 註冊 `mooshieui://`，並將既有 URI scheme 狀態納入安裝備份、失敗回復與還原。
- 2.4.16 required ComfyUI node class 仍為 28 個，與 2.4.13 清單相同；完整整合補丁與 Creative Tools 版本專用差異補丁已產生並通過 reverse apply check。

### 實際驗證
- Vite production build exit 0；i18n parity、portal check、Svelte type check 均 exit 0。上游 Guardrails 方式 bundled logic tests 40/40 通過，包含 Prompt／LoRA queue、Deep Link、Genericise 與 Precise Reference。
- Rust server-mode `cargo check --no-default-features --features server` 完成，13 warnings、無 error。Tauri production release build 完成（`release` optimized，10m43s），build log 中 `cargo:rustc-cfg=dev` 命中 0；候選 EXE ProductVersion／FileVersion 2.4.16，103,815,168 bytes，SHA256 `D922101F11B265C4E13701E7E480BE866709E0D4CCE3318382F5A8D7686795B4`。候選 EXE 尚未部署或啟動，不宣稱 Windows GUI 啟動驗收通過。

### 已知問題
- 本候選尚未部署、未發布 GitHub；Windows Deep Link 的實際 registry 寫入／還原與外部 `mooshieui://` 點擊行為留待候選安裝驗收。
- 完整桌面互動、端到端生圖與跨機乾淨安裝仍未驗收；選用 AnimaRefAdapter／IPAdapter／SeedVR2 模型未下載。

## [0.4.0] — 2026-11-30（MooshieUI 2.4.13）

### 新增與改善
- Creative Tools 0.6.0：08 參考用途與依賴提示；11 擴圖方向、比例、尺寸預覽、羽化遮罩；22 全身骨架、預設、微調、多人及照片辨識；31 放大、臉修及組合處理；40 漫畫版型、圖片、對話框、草稿與匯出。五項工具使用簡潔中文導覽、基本及進階設定。
- Module Manager 0.4.0：校正套件資訊與顯示版號；原安裝、下載快取、更新、備份及還原機制保留。其他三個模組版號不變。

### 修復
- 參考圖依賴檢查不將 DINOv3 ViT-H 誤認為 CLIP ViT-H；缺少必要節點或權重時給出提示，不由 Creative Tools 自動下載。
- 完整 2.4.13 整合補丁與版本專用 Creative Tools 差異補丁同步。

### 實際驗證
- Svelte 型別檢查 0 errors／96 warnings；最後 TypeScript 單檔修正檢查成功。隔離元件五項測試 5/5、參考邏輯 8/8、姿勢邏輯 10/10 通過。
- Tauri production build exit 0、7 warnings，EXE 版本 2.4.13，105326080 bytes，SHA256 EF473D80A0E13C91EEFBD14BD9B3ED312F0E9C059130B0306C2330DB0B8A0CB7。隔離 Windows 啟動、主視窗建立及正常退出已實測；未執行桌面完整互動或端到端生圖。

### 已知問題
- AnimaRefAdapter／LoRA、IPAdapter Plus／CLIP ViT-H 及 SeedVR2 專用權重缺件；未下載模型。Qwen 參考效果、擴圖接縫與姿勢品質留待使用者驗收。桌面操作工具 DACL 權限阻礙已記錄，未修改權限。
- 0.4.0 已正式部署並發布為 `v0.4.0-mooshieui-2.4.13`；完整生圖與跨機乾淨安裝仍未宣稱通過。

## [0.3.10] — 2026-11-29（整合 MooshieUI 2.4.13）

- **本輪僅做上游升版及既有模組整合**：基底 2.4.11 → 2.4.13，四個 source-level 模組與上游功能並存，沒有將新版 Prompt Assistant Danbooru RAG 或 NovelAI 擴圖／重繪另接入自訂模組。
- **LoRA Manager 1.5.1**：沿用多重分類、作品篩選及資訊管理；新增本地封面優先載入、獨立限流佇列、快取及圖片失敗重試。
- **Prompt Generator 1.2.0**：保留 Ollama 提示詞生成、翻譯及模型選擇；加入結果套用到既有生圖分頁、替換／追加、還原及最近 20 筆雙語歷史。
- **TAG Manager 1.0.1、Creative Tools 0.5.0**：保持既有功能。Creative Tools 08／11／22／31／40 移植與已完成的修正一併保留，尚非完整功能驗收通過。
- **Module Manager 0.3.10**：允許已安裝 2.4.11 升級至 2.4.13，保留雜湊驗證、EXE 備份、修復／還原、單獨更新管理器及正式安裝包更新。
- **本地建置與部署實測**：Vite／i18n／portals／Svelte 檢查通過；Prompt／LoRA 邏輯測試 8／8；Rust/Tauri production Release 建置完成，EXE 版號 2.4.13、SHA256 `19003FF5F70A072200A8A0717F691FDB1D545D326CBEE52E457037796F9A5D5E`；B 包與更新清單雜湊一致，28 個必要 ComfyUI 節點檢查成功；正式電腦安裝至 2.4.13，管理器更新至 0.3.10，舊版備份完整保留；正式 GUI 已開啟。
- **尚未宣稱完成**：四個模組每項操作的完整 GUI／生圖驗收、跨機乾淨安裝與 Creative Tools 模型品質問題；ComfyUI、模型、LoRA 權重及個人設定未因本輪升級被替換。

## [0.3.9] — 2026-11-27（整合 MooshieUI 2.4.11；GitHub 版本 v0.3.9-mooshieui-2.4.11）

**功能完整保留，不精簡：** LoRA Manager 1.5.0、TAG Manager 1.0.1、Prompt Generator 1.1.2、Creative Tools 0.5.0（含 08 參考圖、11 擴圖、22 姿勢控制、31 後製、40 漫畫）均維持原有入口及整合功能；官方原生漫畫、擴圖及 Prompt Assistant 與自製模組並存。Creative Tools 仍標註「功能不完全（待開發）」。

- **升版：** 從官方 MooshieUI v2.4.11 獨立工作樹套用舊版完整模組補丁，人工處理 `GenerationPage.svelte` 圖片匯入與 `BottomPanel.svelte` Precise Reference hover / 自訂分頁拖曳的 2 處衝突；其餘既有模組程式碼保留。v2.4.11 的 NovelAI 角色參考、Anima Camera、Guide Image、原生漫畫、影片及 ComfyUI 維護功能皆保持在新版來源內。
- **Release 編譯：** `npm run check`（Vite、i18n、Portals、Svelte types）及 Rust/Tauri 正式 Release 建置 ExitCode 0；EXE ProductVersion／FileVersion 均為 2.4.11，SHA256 `B8F7FA9099F954E87D633C24E5B52B7E903C0A11786A1BF5AE7DC51000559672`。
- **節點封裝：** 依新上游 `REQUIRED_MOOSHIE_NODE_CLASSES` 比對，仍為 28 個必要節點類別；節點實作程式更新，B 安裝包包含 31 個節點及相依／授權檔，重新計算 manifest 與所有 SHA256。本輪使用暫存整合 EXE 真實開啟 Windows GUI，顯示 v2.4.11 更新內容及提示詞介面；ComfyUI `/object_info` 驗證 28／28 節點載入、佇列 0。
- **管理器：** 更新 Module Manager 為 v0.3.9，允許既有 MooshieUI v2.4.7 升至 v2.4.11。管理器 `--check` 及 B 套件針對本機 v2.4.7 的 `-VerifyOnly` 已通過，沒有因此安裝或修改正式 EXE、模型、LoRA 與個人設定。
- **已知限制：** 尚未實測每一項自製功能的完整生圖及跨電腦乾淨安裝；新版官方 ComfyUI 管理目標 v0.46.2，本機現有 ComfyUI v0.41.1 不於本次自動升級。正式本機部署與其他電腦升級不宣稱已完成。

## [0.3.8] — 2026-11-23（本機部署；對應 GitHub Release `v0.3.8-mooshieui-2.4.7`）

**上游適配：MooshieUI 2.4.7。** 本輪先完成 2.4.6 中繼整合及本機驗收，再追查官方已發布 2.4.7，續行適配並部署。LoRA Manager 1.5.0、TAG Manager 1.0.1、Prompt Generator 1.1.2、Creative Tools 0.5.0 的模組版本不變；Creative Tools 仍為「功能不完全／待開發」。

- v2.4.7 新增多頁漫畫、自由佈局、向量對話框、跨頁角色參考、備份還原及自動更新設定；既有 Creative Tools 保持獨立，與新版原生漫畫功能並存，沒有宣稱 Creative Tools 已完成。
- 以獨立 v2.4.7 工作樹套用 MooshieUIplus 整合補丁，沒有合併衝突；v2.4.6 的原生擴圖與 Creative Tools 圖片轉交入口一併保留。i18n、Portals、Svelte 型別檢查通過；Rust/Tauri Release 建置 ExitCode 0，產出版本 **2.4.7** 的正式 EXE，SHA256 **CCD5F3C32BE4E665322A324643C5E052B96A56F05537989F44185A54D726A483**。
- v2.4.7 的 ComfyUI 官方必要節點仍為 **28 個**，新版 B 套件保留 **31 個節點資源檔案**及版本化 SHA256 清單；已由實際 ComfyUI `/object_info` 查得 **28/28** 節點全部載入、缺漏 0，驗收當時佇列 0。
- 管理器更新至 **0.3.8**，補充 2.4.4／2.4.6 → 2.4.7 的合法升級辨識；安裝包 VerifyOnly、EXE SHA256 與管理器 `--check` 通過。實際部署已備份舊版正式 EXE、舊管理器及必要節點資訊，未改動模型、LoRA 或使用者設定。
- 真實 Windows 桌面視窗已啟動；Win32 `PrintWindow` 擷取到 v2.4.7 的「更新內容」視窗與提示詞介面，非 `ERR_CONNECTION_REFUSED`。上游原生自動更新預設關閉；使用自訂整合版時應改由 MooshieUIplus Manager 更新，避免上游安裝包取代自訂 EXE。
- **尚未完成／不宣稱：** 未進行完整生圖、各模組逐項 GUI 操作與不同 Windows 電腦乾淨安裝驗收；正式 Release 發布狀態以 GitHub 平台實際資料為準。

## [0.3.6] — 2026-11-20（本機部署；GitHub 已發布）

**上游適配：MooshieUI 2.4.4。** 沿用 v0.3.5 已確認的四個模組整合成果；LoRA Manager 1.5.0、TAG Manager 1.0.1、Prompt Generator 1.1.2、Creative Tools 0.5.0 的模組版號不變，Creative Tools 仍標註功能不完全（待開發）。

- 以獨立 2.4.4 工作樹套用 2.4.0 自訂模組補丁，沒有合併衝突；保持現有模型、LoRA、使用者設定及 ComfyUI 後端路徑。
- **節點升版防呆：** 比對 2.4.4 官方 `REQUIRED_MOOSHIE_NODE_CLASSES`，確認與 2.4.0 相同的 **28 個必要節點**；新版 B 安裝包同步更新 2.4.4 節點 manifest，保留 **31 個檔案**及 `custom_nodes/kolors_support/`，各檔 SHA256 與安裝包 manifest 重新核對。
- 修正管理器跨版安裝及 GitHub 更新辨識，使 2.3.51／2.4.0 可升至 2.4.4；管理器升為 **0.3.6**。本地安裝先備份正式 EXE 與原管理器，再更新執行檔及節點資訊。
- **實際完成：** Vite、i18n、portals、Svelte 檢查通過（0 errors、94 warnings）；Tauri/Rust 正式 Release 編譯成功，EXE ProductVersion=2.4.4，建置資訊沒有 `cfg(dev)`；安裝包唯讀預檢通過。正式 EXE SHA256 與 B 套件一致；ComfyUI `/object_info` 必要節點 **28／28** 載入，包含 `MooshieKolorsLoader`；當次佇列為空。新版主視窗實際啟動，Win32 `PrintWindow` 截圖顯示提示詞編輯區正常呈現，而非 `ERR_CONNECTION_REFUSED`；管理器 `--check` ExitCode 0。
- 已在本地完成 B Windows 與 Manager ZIP 封裝及更新 JSON；**已發布 GitHub Release `v0.3.6-mooshieui-2.4.4`**。完整生圖、模組逐項 GUI 操作及跨機全新安裝尚未驗收，不宣稱全部通過。

## [0.3.5] — 2026-11-18（本機部署；GitHub 尚未發布）

**上游適配：MooshieUI 2.4.0。** 保留現有 LoRA、TAG、Prompt Generator 與 Creative Tools，整合新版模型架構註冊表、H3 影片 LoRA 分流及 ControlNet 模型識別。

- **關鍵修復：B Windows 節點安裝包版本未同步。** 2.4.0 Rust 正式 EXE 雖已建置成功，但原節點包仍沿用 2.3.51 只檢查三個節點的清單，導致 ComfyUI 啟動檢查缺少 `MooshieKolorsLoader`。錯誤不是單純 ComfyUI 連線問題，也不能只以 HTTP 200 或前端視窗出現判定可用。
- 修正 v0.3.5 節點包：從官方 2.4.0 `src-tauri/src/comfyui/nodes.rs` 的 `REQUIRED_MOOSHIE_NODE_CLASSES` 取得 **28 個必要節點**；打包 **31 個對應節點及相依／授權檔案**，包含獨立的 `custom_nodes/kolors_support/`。每檔 SHA256、節點 manifest 及安裝包驗證值重新計算。
- 修正 `ensure_backend.ps1`：改從版次對應的 manifest 讀取完整必要節點，檢查 ComfyUI `/object_info`，支援自訂節點套件正確子目錄、原檔備份、佇列非空禁止重啟及辨識實際本機 ComfyUI 埠擁有者。永久來源保存於 `release-installer/ensure_backend.ps1`；安裝器也支援子目錄與失敗回報。
- **已實際驗證：** Svelte 型別檢查 0 errors（94 warnings）；Vite＋Rust 正式 Release 編譯成功（Rust 6 warnings）；EXE ProductVersion 為 2.4.0、建置資訊未含 `cfg(dev)`、安裝包唯讀預檢成功；本機安裝後 ComfyUI 已安全重啟，`/object_info` 的必要節點 **28／28 全部存在**，包含 `MooshieKolorsLoader`，當次佇列為空。重新開啟的本機 MooshieUI 視窗已透過 Win32 實際截圖，原「缺少必要節點」錯誤提示消失、提示詞與生成按鈕正常呈現；完整生圖及跨機乾淨安裝尚未驗收。
- 管理器本機版本已更新到 **0.3.5**，新增 2.3.51 → 2.4.0 安裝路徑。Creative Tools 0.5.0 標示 **「功能不完全（待開發）」**，暫緩非必要開發。
- 已建立 `AGENTS.md` 長期升版規範：**不得只升 EXE、沿用舊節點清單，必須同步 manifest 並核對全部必要節點的實際載入狀態**。正式 GitHub 發布仍待另行授權。

## [0.3.4] — 2026-11-17

**緊急修復：正式 EXE 誤以 Tauri 開發模式建置，導致桌面視窗顯示 `localhost` / `ERR_CONNECTION_REFUSED`，無法載入操作介面。**

- v0.3.3 公開 B Windows 套件的 EXE（SHA256：`F74B3A321A55DAEAB9E52A4BE86BA924328FFD1B7AA3893B5668900ED2654157`）的 Cargo 建置輸出含 `cargo:rustc-cfg=dev`；Windows 有視窗不代表功能正常。
- 改用 Tauri 正式建置流程重新產生 EXE，並在封裝時阻止 `cfg(dev)` 建置產物或相同故障雜湊被重新發布。
- 管理器版號提升至 0.3.4；LoRA Manager 1.5.0、TAG Manager 1.0.1、Prompt Generator 1.1.2、Creative Tools 0.5.0 保持不變。
- **實際驗證：** Rust release 建置 ExitCode 0，新 Cargo 建置輸出不含 `cfg(dev)`；本機已備份原版 EXE 並替換，使用 Win32 PrintWindow 直接擷取新 EXE 的真實視窗，確認工作分頁、尺寸、提示詞、生成按鈕已呈現，不再是 `ERR_CONNECTION_REFUSED`。ComfyUI 生圖佇列當時為空；實際生圖與其他電腦乾淨安裝尚未驗證。

## [0.3.3] — 2026-11-17

**適配：MooshieUI 2.3.51｜LoRA Manager 1.5.0｜Manager 0.3.3**

### LoRA 分類與介面
- 新增「服裝」為獨立類型，保留「全部／角色／風格／效果／其他」及原有縮圖、排序、卡片／清單、右側固定資訊區。
- LoRA 先讀取已存使用者分類及本機 ModelSpec TAG，再以既有資料夾慣例補充推定類型；沒有證據時顯示「其他（待分類）」，不將猜測當成模型已驗證屬性。
- LoRA 允許角色＋風格＋服裝等多重類型，同一權重能在多個篩選結果出現；類型與作品資料夾分離為交集篩選，選取類型時預設全部資料夾。
- 直接放在 LoRA／Anima 根目錄的模型歸入虛擬的「LoRA（主目錄）」選項，不變更實體位置；補上 Granblue_Fantasy 與 kancolle 的角色推定慣例。
- 手動資訊管理新增服裝勾選，儲存後通知 LoRA 瀏覽器即時更新分類；不更動模型權重、既有手動分類及原始 TAG。
- 自動分類批次讀取本機 ModelSpec，不為分類額外計算模型 SHA256 或查詢 CivitAI；縮圖維持原本延遲載入。

### 模組管理器與發布
- LoRA Manager 版號更新至 1.5.0，整合套件及 Windows 管理器版號更新至 0.3.3。
- 延用 MooshieUI 2.3.51 及原有下載驗證／備份／還原機制；其餘 TAG、Prompt Generator、Creative Tools 模組版號不變。

### 實際驗證
- 2.3.51 整合樹 Svelte 型別檢查：0 errors（94 warnings）；Vite 前端建置成功。
- LoRA 分類針對多重類型、角色／服裝／風格、資料夾交集、虛擬主目錄與未知類型的單元測試通過。
- 2.3.51 整合補丁反向套用檢查通過；Rust release 編譯成功（6 warnings）。
- Windows A／B／Manager 三包與 update.json 已封裝，B payload SHA256 與版本相符、管理器五檔 hash 完整；安裝器唯讀預檢通過。
- 本機完成正式 EXE、LoRA Manager 1.5.0 與管理器 0.3.3 更新；更新前備份已建立，正式 EXE 與 B 包 SHA256 一致。
- 已重新開啟 MooshieUI 主視窗且可回應、ComfyUI 健康檢查 HTTP 200；尚未進行 LoRA 各分類的真實 GUI 點選與跨機全新安裝驗收。

## [0.3.2] — 2026-11-17

**修復 v0.3.1 GitHub 更新資訊的 Windows 中文檔名 SHA256 解析問題**

- v0.3.1 的更新 JSON 在 Windows PowerShell 5.1 建置時因來源檔編碼錯誤，`模組管理器.ps1` 與 `啟動模組管理.vbs` 的雜湊鍵名亂碼、值為 `null`，導致「檢查 GitHub 並更新」報錯。v0.3.2 改由實際封裝目錄列舉所有五個管理器檔名，再產生 UTF-8 更新資訊，不再以非 BOM 腳本中的中文字面值當鍵名。
- Manager 版本更新為 0.3.2；MooshieUI 主 EXE、ComfyUI 節點程式、模型與使用者設定均不變。
- v0.3.1 Release 保留供歷史追溯，使用者應升至 v0.3.2，避免有缺陷的更新 JSON。

## [0.3.1] — 2026-11-17

**適配：MooshieUI 2.3.51｜節點同步與啟動修復（管理器 0.3.1）**

### 修復

- Windows B 安裝包附帶對應版本的五個 ComfyUI 節點檔案與 SHA256 清單；安裝器同步至應用程式旁的節點包目錄，並在本地設定存在時嘗試安全同步與重載 ComfyUI。
- 本地啟動器同時檢查 HTTP 與 `MooshieMaskDetailer`、`MooshieSkinContrast`、`MooshieAnimaArtStyle`，避免舊後端 HTTP 200 卻缺少新節點時誤判健康。
- 安裝與啟動同步時保留舊版節點備份；只有佇列空閒、且確認 18288 的執行程序屬於所設定的本地 ComfyUI，才會自動重啟。
- GitHub 更新檢查增加節點包與啟動器雜湊差異判斷，EXE 未改變時仍可偵測必要更新，沿用已驗證的更新包快取。

### 實際驗證與限制

- 本機 ComfyUI 0.41.1 已同步三個新節點，重啟後 `/object_info` 實測三者均已載入（1,185 節點）。
- 安裝器與啟動器的 PowerShell 5.1 語法解析已通過；其餘實測以本次建置／安裝驗收結果為準。
- 不改變外部 ComfyUI 模式、模型、LoRA、使用者設定；非本地受管理的其他電腦／遠端 ComfyUI 不會被自動終止或變更。

## [0.3.0] — 2026-11-17

**適配：MooshieUI 2.3.51｜LoRA Manager 1.4.0｜TAG Manager 1.0.1｜Prompt Generator 1.1.2｜Creative Tools 0.5.0｜Manager 0.3.0**

### 新增

- LoRA 保留既有雙排工具列：類型與作品／資料夾同列、排序與更新、搜尋、卡片／清單切換及縮圖大小滑桿。
- LoRA 左側管理區 70%／右側固定瀏覽區 30%；未選模型時空白，選取後才顯示縮圖、強度、Trigger words 與模型資訊。
- 保留 v2.3.51 官方 Model／CLIP 連動、觸發詞自動加入／移除與原生 LoRA 設定；原本獨立 LoRA 資訊管理仍保留。

### 修復

- 將四個原有 source-level 模組整合至 MooshieUI 2.3.51，另外保留 2.3.49 修補檔供歷史版本使用。
- Windows 管理器支援 2.3.49／2.3.50 至 2.3.51 的明確升級路徑，維持備份、SHA256 驗證與還原。

### 已知限制

- 使用者仍需另外安裝並啟動 Ollama，才能使用 Prompt Generator AI 翻譯與生成。
- v0.2.4 舊管理器只能辨識相同上游版本；首次跨版需使用 v0.3.0 的 Manager ZIP 或 B ZIP。
- 四張圖佇列及 rustc CPU 問題未在本次實際生圖驗收前宣稱解決；其他電腦環境尚未實測。

### 實際驗證

- 2.3.51 整合原始碼：Svelte 型別檢查 0 errors；Vite 前端建置成功。
- 完整整合補丁於另一份乾淨的 v2.3.51 原始碼通過 git apply --check。
- Rust／Tauri v2.3.51 正式 EXE 編譯成功，Windows A／B／Manager 三個 ZIP 與更新 JSON 已產出 SHA256；B 安裝器對正式 2.3.49 的跨版唯讀預檢通過。
- 本機升級完成後確認 EXE ProductVersion 2.3.51、SHA256 與 B 包相同，Manager FileVersion 0.3.0.0；MooshieUI 主視窗可啟動並回應，ComfyUI 後端健康檢查 HTTP 200。
- LoRA 實際滑桿／篩選／Trigger words 與多圖佇列尚未完成真實 GUI／生圖驗收；跨機全新安裝及還原分支未實測。


## [0.2.4] — 2026-11-17

**適配：MooshieUI 2.3.49｜Prompt Generator 1.1.2｜Manager 0.2.4**

### 修復

- **UPD-002｜中文檔名 SHA256 中繼資料損壞**：v0.2.3 的新建發布腳本未含 UTF-8 BOM，Windows PowerShell 5.1 將中文檔名誤解碼，產出更新資訊中 `模組管理器.ps1` 和 `啟動模組管理.vbs` 的亂碼鍵名與 `null` 雜湊，導致舊版自動更新停止。v0.2.4 修正建置腳本編碼並要求更新資訊五個管理器檔名與 SHA256 必須完整吻合。
- 管理器顯示版號同步至 0.2.4；保留 v0.2.3 的圖形啟動回報、診斷與 UAC 改善。本版沒有變動共用 MooshieUI EXE 或四個功能模組。
- v0.2.3 既有 Release 保留不覆寫；使用者應選擇 v0.2.4。

### 實際驗證

- 新版檔案編碼與舊版更新器讀取中文檔名的整合測試以本輪實測結果為準；非開發者全新電腦及實際受限帳號仍未驗證。

## [0.2.3] — 2026-11-17

**適配：MooshieUI 2.3.49｜Prompt Generator 1.1.2｜Manager 0.2.3**

### 修復

- Windows 模組管理器 EXE 不再只檢查 PowerShell 子程序有沒有建立：待 WPF 視窗完成首次呈現並回報啟動訊號後，才回傳成功；PowerShell 於啟動期間退出時，顯示實際錯誤與診斷日誌位置。
- 管理器 UI 啟動或執行錯誤寫入 `%LOCALAPPDATA%\MooshieUIplus\temp`；保留原本的圖形介面及單獨 PowerShell 子程序，以免更新時鎖住 Manager EXE。
- 對 `Program Files` 下的 EXE 安裝／還原及管理器更新新增 UAC 提權流程；使用者拒絕提權時顯示明確錯誤，不無聲失敗。
- GitHub 更新器明確使用 TLS 1.2，以降低舊版 Windows PowerShell／.NET 預設 TLS 設定造成的 HTTPS 連線問題。

### 範圍與已知限制

- 本版只更新 Windows 管理器、安裝／更新腳本與發行說明，**共用 MooshieUI EXE 未重新編譯，Prompt Generator 等四個模組版次不變**。
- B ZIP 仍需完整解壓縮，管理器 EXE 不能單獨拿走使用；Windows 仍需 .NET Framework／WPF、PowerShell 5.1，MooshieUI 桌面程式仍需 WebView2。Ollama 必須由使用者另外安裝。
- 企業 GPO 限制、缺少 .NET／WebView2、UAC 拒絕與全新 Windows 電腦的實際情境，尚未取得跨機驗證，不能宣稱通過。

### 實際驗證

- 本機 Windows 11：三支 PowerShell 腳本語法分析各 0 錯誤；Manager EXE 成功編譯；隔離資料夾 `--check` 返回 0、實際啟動 WPF 視窗並收到啟動確認、成功關閉測試視窗；安裝器 `-VerifyOnly` 對 2.3.49 整合包返回 0，未修改正式 EXE。
- 權限不足的真實非管理員帳號、企業 GPO、缺少 .NET／WebView2 與其他電腦的首次安裝**尚未驗證**；UAC 分支本輪只完成程式碼與語法檢查。

## [0.2.2] — 2026-11-17

**適配：MooshieUI 2.3.49｜Prompt Generator 1.1.2｜Manager 0.2.2（版本列表同步）**

### 介面改善

- 翻譯（Ollama）卡片新增模型選單，使用與上方 Prompt Generator 相同的 Ollama 模型清單與設定，任一處選取即雙向同步，不另建第二份模型偏好。
- 如果上方使用手動輸入的自訂模型，翻譯卡片顯示目前模型名稱；仍可透過下拉選擇已安裝模型。
- 切換模型會清除舊翻譯文字，避免誤認結果的模型來源；未選擇模型時，翻譯按鈕停用。

### 範圍

- 本次只修改 Prompt Generator 的前端與版次，不修改 Ollama API、模型、TAG／LoRA、Creative Tools 或使用者設定。
- Ollama 仍需由使用者自行安裝並啟動；其他電腦 UI 操作尚待實機確認。

## [0.2.1] — 2026-11-17

**適配：MooshieUI 2.3.49｜Prompt Generator 1.1.1｜Manager 0.2.1**

### 修復

- **PG-001**：預設永遠使用新 EXE 內建服務，不再自動採用舊資料目錄中的 `addons/prompt-generator/desktop/service.cjs`；仍尊重使用者明確設定的 `MOOSHIEUI_PROMPT_SERVICE` 路徑，不刪除舊檔或模型／設定。
- 將 B 版新安裝器一次安裝整合 EXE、Node.js 可攜 runtime 與授權檔；遠端更新器保留跨版本 SHA256、必要的 manager EXE 校驗。舊版 v0.1.1 自動更新器本身無法回溯修正，舊版使用者請直接以新 B ZIP 的 EXE 管理器執行本地安裝。
- 模組管理器改用 **`MooshieUIplus-Manager.exe`** 雙擊啟動，不需再找 `.vbs`。啟動器在開啟圖形視窗後立即結束，避免更新管理器時 EXE 被鎖定。

### 相容性與限制

- B ZIP 仍保留舊 `.vbs` 檔案供既有更新器辨識與遷移，但**新使用者入口只使用 `MooshieUIplus-Manager.exe`**；舊版 GitHub Release 不覆寫。
- 使用提示詞生成與翻譯必須**另外安裝並啟動 Ollama**，至少有一個可呼叫的聊天模型；TAG 私有資料不隨包提供。
- Windows EXE 管理器為未簽章的 .NET Framework 啟動器，需與隨附管理器腳本放在同一解壓資料夾，非獨立的 MooshieUI／ComfyUI 安裝程式。
- 其他使用者電腦的實機驗證尚未完成，不宣稱所有環境皆可用。

## [0.2.0] — 2026-11-17

**適配：MooshieUI 2.3.49｜Prompt Generator 1.1.0**

### 修復

- **PG-001**：Prompt Generator 服務內建於新編譯 EXE，不再依賴任何 `D:\\prompt_generator`、`H:\\moon` 等固定開發路徑；仍保留既有自訂服務與舊版服務的相容路徑。
- B 版附 Node.js 22.18.0 x64 可攜 runtime（保留原始授權檔，正式安裝由管理器處理），不需要一般使用者另外安裝 Node.js 或編譯工具。
- AGENT 與 Ollama 清單讀取分別處理；Ollama 未啟動時仍可顯示內建規則及保留使用者手動模型名稱。

### 新增

- 可透過 Ollama 取得已安裝聊天模型清單、刷新清單、手動輸入自訂模型 ID，並明確區分已安裝與已透過 `/api/chat` 呼叫測試。
- 沒有第三方 TAG 詞庫時，以內建基本規則產出自然英文提示詞及逐項繁中對照，明確顯示未載入 TAG 的限制。第三方私有 TAG 詞庫不隨 GitHub 公開包發行。
- B 版安裝與 GitHub 更新資訊納入 runtime 完整性校驗及補裝，沿用 EXE 備份／還原規則。

### 必要依賴與限制

- **使用 Prompt Generator 的 AI 生成、翻譯、模型清單或呼叫測試前，必須另外安裝並啟動 Ollama，且至少準備一個聊天模型。** Ollama 不包含在安裝包內。
- 若使用者自行啟用外部 `MOOSHIEUI_PROMPT_SERVICE`，沿用舊服務功能；自訂服務與模型品質不等於全部逐項驗收。
- 第三方 TAG 詞庫仍需使用者自行合法提供；未載入時，不宣稱具有 TAG canonical 查詢能力。

### 實際驗證

- 驗證結果以本版建置及測試實際記錄為準；未測到的其他電腦環境不標示 PASS。

## [0.1.1] — 2026-11-17

**適配：MooshieUI 2.3.49**

### 修復

- **UPD-001｜GitHub 新版選擇錯誤**：原管理器依 Releases API 回傳陣列順序尋找更新，實測會選到舊版 RC5 而略過後發布的 v0.1.0。更新器改為依 `published_at` 降冪選取符合目前 MooshieUI 主版本的正式發布包。

### 未變更

- 四個模組功能、整合 EXE 與既有模組版本皆未更動。
- **PG-001 Prompt Generator 缺少服務仍未修復**；此版不能視為 Prompt Generator 即裝即用。

## [0.1.0] — 2026-11-17

**適配：MooshieUI 2.3.49**

### 本版新增

- 為 MooshieUIplus 建立明確產品版次，於 Windows 模組管理器的標題、側邊欄及關於頁顯示。
- 模組列表加入各模組的版本資訊，不再把整合套件 Release 編號當成各模組版次。
- 建立這份修正紀錄，後續版本固定記載新增、修復、已知問題及必要驗證結果。

### 已有模組版次（取自本次原始碼）

| 模組 | 版本 | 本次是否修改該模組功能 |
| --- | --- | --- |
| LoRA Manager | 1.3.1 | 否 |
| TAG Manager | 1.0.1 | 否 |
| Prompt Generator | 1.0.2 | 否 |
| Creative Tools | 0.5.0 | 否 |

### 已確認、尚未修復的問題

- **PG-001｜Prompt Generator 缺少服務**：有使用者回報 `H:\moon\addons\prompt-generator\desktop\service.cjs` 不存在。已核對目前 `picture_generator.rs`：若未指定 `MOOSHIEUI_PROMPT_SERVICE`，程式會尋找 MooshieUI 資料夾中的 `addons/prompt-generator/desktop/service.cjs`。B 發布包沒有附上該服務；現有服務還依賴 Node.js、Ollama、外部規則及本機 TAG 路徑。**狀態：已定位原因，未修復，未通過跨電腦驗收。**
- **TAG 授權**：部分第三方中英詞庫資料的公開再散布權利尚待確認。

### 驗證狀態

新增版次資訊的語法與 WPF 視窗載入結果，須以本次實際檢查結果為準；Prompt Generator 原功能**不得因版本號變更而標示為 PASS**。

## 歷史版本索引（原發布編號）

下列為已發布的歷史 GitHub 發行版；它們先前採 RC 編號，並非 0.1.0 版次系統。

| 歷史 Release | 已知交付內容 |
| --- | --- |
| `v2.3.49-plus-rc3` | A 整合原始碼、B Windows 免編譯包與初版圖形化模組管理器 |
| `v2.3.49-plus-rc4` | GitHub 更新資訊比對、管理器小型更新包、SHA256 快取 |
| `v2.3.49-plus-rc5` | ModAssistant 風格 WPF 模組管理器，原始編譯功能保留 |
