# MooshieUIplus v0.6.2｜MooshieUI 2.4.21 整合模組

**本版為 MooshieUI 2.4.21 模組相容性修正，LoRA Manager 1.5.2 與 Creative Tools 1.1.2 修正本機／外部 GPU 隔離、圖庫交接及跨分頁傳圖，並保留既有七項工具與作品管理。** 保留官方 2.4.20 Colab GPU Worker、Bearer 驗證、遠端模型下載、閒置關機，以及 2.4.21 跨分頁傳圖、圖片編輯器選區移動／縮放與 NovelAI 介面改善；保留自訂工具入口，本地 AI 工具維持原本本地 ComfyUI 限制。TAG Manager 1.0.1、Prompt Generator 1.2.0 與 Module Manager EXE 0.6.1 維持既有版本。四個模組是 source-level 編入共用 EXE，不是可獨立熱插拔的 ComfyUI 外掛。

## 版本與發布資產

| 元件／檔案 | 版本或用途 |
| --- | --- |
| MooshieUIplus | 0.6.2 |
| Module Manager | 0.6.1 |
| Creative Tools | 1.1.2 |
| LoRA Manager／TAG Manager／Prompt Generator | 1.5.2／1.0.1／1.2.0 |
| MooshieUIplus-A-Source-2.4.21-v0.6.2.zip | 對應已編譯 EXE 的整合原始碼及補丁 |
| MooshieUIplus-B-Windows-2.4.21.zip | Windows EXE、配套必要節點、可攜提示詞執行元件、GUI 管理器 |
| MooshieUIplus-Manager-0.6.1.zip | 小型 GUI 管理器更新包 |
| MooshieUIplus-B-Windows-2.4.21.update.json | 版本及 SHA256 更新資訊 |

## Windows 使用方式

正式部署需使用者授權。部署時先確認已安裝且可正常啟動 MooshieUI／ComfyUI，完整解壓 B ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇既有 `comfyui-desktop.exe`；關閉主程式並確認生圖佇列為空後，才使用「本地套件安裝」。管理器會核對 SHA256、備份並提供還原。後續正式發布後，可由管理器檢查 GitHub 更新。保留使用者模型、LoRA、圖片、設定及 Profile；不自動升級 ComfyUI 或下載 Creative Tools 的選用模型。

Windows 10／11 需 .NET Framework 4.x／WPF、PowerShell 5.1 及 WebView2。B 版不需要編譯工具。管理器未簽章；應核對雜湊。Prompt Generator 已附可攜 Node.js runtime，AI 生成與翻譯仍需另備 Ollama 及聊天模型。2.4.21 的 Windows `mooshieui://` URI scheme 由 MooshieUIplus installer 以目前使用者 HKCU 註冊，並納入備份／還原。

## Creative Tools 1.1.2（保留既有功能）

- **參考圖（08）**：可指定角色、服裝、畫風、排序與批次載入，支援帶回目前分頁且不覆蓋既有提示詞；08 Anima 風格轉換與啟用中的 22 ControlNet 姿勢衝突時，提示使用新分頁或先停用姿勢；依模型支援能力使用多圖，缺少節點與權重時明確提示，不自動下載。已完成 `anima_style`（`UntwistingRoPE`）本機實機測試。
- **圖片擴圖（11）**：方向、比例（含 `3:4`／`2:3` 預設）、目標尺寸、羽化遮罩與可選覆寫提示詞；使用既有模型及生成設定。已完成本機擴圖與接縫實測。
- **姿勢控制（22）**：多人可編輯骨架、FK 子關節連動（`movePoseJoint`）、COCO-18 鏡像翻轉、8 組預設與姿勢收藏 JSON 匯入匯出、跨畫布比例套用與保留控制回傳；支援照片辨識（同時讀取 `PreviewAny.text` 與 `OpenposePreprocessor.openpose_json`）。已實測 Illustrious `noob_openpose` 與 Anima LLLite Pose（Turbo 低步數引導偏弱）。
- **圖片後製（31）**：本地亮度、對比、飽和度、色溫、銳化、Gamma、暗角、6 組預設濾鏡、split 前後對比拉桿、單項重設與透明 PNG；已實測 `OmniSR_X2_DIV2K`＋`MooshieFaceDetailer` AI 放大與臉修。
- **漫畫製作（40）**：多格版型（含 `2x1`／`1x2` 共 6 種）、圖片互換、向上／向下對話框尾端、粗體文字、複製對話框、24 步 Undo、桌面 PNG 另存匯出、JSON 匯入匯出及可編輯作品管理。
- **智慧去背與合成（50／60）**：50 支援 `0.5x–6x` 縮放／`Space` 平移、柔邊筆刷與 24 步 Undo/Redo；60 支援畫布四角縮放與旋轉控制點（`Shift` 15° 吸附）、滑桿即時預覽、翻轉、7 種混合模式與複製圖層。選用臉部偵測模型時提供明確提示，已實測 `inpainting` 遮罩極性與保護區保留。
- **作品管理與傳遞**：去背、合成、漫畫、色彩後製可儲存多份命名作品，保留舊版草稿讀取入口；輸出可送往其他 Creative Tools，作品儲存於本機、不會跨機同步。

上一版 1.1.0（v0.6.0）已通過 Vite production build、i18n／portal／Svelte type check（0 errors；5,965 i18n keys）、單元／邏輯／幾何回歸測試 **25/25**、Rust server check（0 errors）、隔離 Headless Chromium Playwright 7 工具全流程 E2E（模擬 ComfyUI／Ollama 端點，0 errors），與 Tauri release optimized build（無 `cargo:rustc-cfg=dev`）。EXE ProductVersion／FileVersion 2.4.19，107,549,184 bytes，SHA256 `E0B806E391368D38A12EAF8258F8A62C177B8A38F9F9F4458C8F1E34681681CF`。已完成本機正式部署、Windows STA UIA（含 `--force-renderer-accessibility`）223 介面元素驗收與 ComfyUI `/object_info` 28/28 必要節點載入，並沿用 v0.5.2 Phase 1 本機 RTX 3070 Ti 實機生圖驗收；11 新增覆寫提示詞實機算圖、Qwen 多圖參考、SeedVR2（缺少權重）、實際遠端 worker 與跨機全新安裝未全面驗收。

**本次 v0.6.2 已完成本機部署、57/57 邏輯測試、3 項隔離前端情境、28/28 必要節點載入與主視窗 UIA 檢查；實際驗收及未驗證範圍請見 CHANGELOG。** Colab 實際連線與算圖尚未驗證，不自動連線或消耗運算額度。舊版管理器可能因版本白名單無法辨識 2.4.21，首次跨版請使用本版完整 B 包。

## 開發者

A Source 內的 `source/` 為 2.4.21 完整整合程式碼（來源提交 `284693e83d92394eb7a8c830090f5ac02ea2e2f9`；上游 commit `59835e7c5b00df273c02634528bbcff7c3fca88e`），不含本機開發計畫。完整補丁為 `module-manager/integrated-2.4.21.patch`。舊版版本專用補丁保留作歷史相容用途，不用來覆蓋 2.4.21。

在 `source/` 準備 Node/npm、Rust/Cargo、Git、Windows MSVC C++ Build Tools 與 Windows SDK，執行 `npm ci`、`npm exec -- tauri build --no-bundle --ci`。B 版使用當版 28 個必要 ComfyUI 節點及配套資源；`comfy-nodes.json` 與 `ensure_backend.ps1` 用於完整雜湊與節點驗收。相關授權、第三方資訊、更新流程請見 LICENSE、NOTICE.md、CHANGELOG.md、PUBLISHING.md。TAG 詞庫第三方再散布授權仍待確認。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；最新發布請以 GitHub Releases 頁面為準。
