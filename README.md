# MooshieUIplus v0.6.4｜MooshieUI 2.4.27 整合模組

本版整合官方 MooshieUI 2.4.27，保留 LoRA 類型／作品篩選、右側詳情、TAG、Prompt Generator 與 Creative Tools，並納入上游 ComfyUI 更新鎖、啟動恢復、關閉視窗及 INT8 原生載入修正。四個模組共用 EXE，並非熱插拔外掛。

**MooshieUIplus 0.6.4 對應 MooshieUI 2.4.27；上游 ComfyUI 基準為 v0.47.0。** LoRA Manager 1.5.2、TAG Manager 1.0.1、Prompt Generator 1.2.0、Creative Tools 1.1.3 維持原版；Module Manager 0.6.4 支援 2.4.25 → 2.4.27。

## 版本與發布資產

| 元件／檔案 | 版本或用途 |
| --- | --- |
| MooshieUIplus | 0.6.4 |
| Module Manager | 0.6.4 |
| Creative Tools | 1.1.3 |
| LoRA Manager／TAG Manager／Prompt Generator | 1.5.2／1.0.1／1.2.0 |
| MooshieUIplus-A-Source-2.4.27-v0.6.4.zip | 對應已編譯 EXE 的整合原始碼及補丁 |
| MooshieUIplus-B-Windows-2.4.27.zip | Windows EXE、配套必要節點、可攜提示詞執行元件、GUI 管理器 |
| MooshieUIplus-Manager-0.6.4.zip | 小型 GUI 管理器更新包 |
| MooshieUIplus-B-Windows-2.4.27.update.json | 版本及 SHA256 更新資訊 |

## Windows 使用方式

正式部署需使用者授權。部署時先確認已安裝且可正常啟動 MooshieUI／ComfyUI，完整解壓 B ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇既有 `comfyui-desktop.exe`；關閉主程式並確認生圖佇列為空後，才使用「本地套件安裝」。管理器會核對 SHA256、備份並提供還原。後續正式發布後，可由管理器檢查 GitHub 更新。保留使用者模型、LoRA、圖片、設定及 Profile；B 安裝包不自行升級整套 ComfyUI 或下載 Creative Tools 的選用模型；建議依官方方式將後端更新至 v0.47.0。

Windows 10／11 需 .NET Framework 4.x／WPF、PowerShell 5.1 及 WebView2。B 版不需要編譯工具。管理器未簽章；應核對雜湊。Prompt Generator 已附可攜 Node.js runtime，AI 生成與翻譯仍需另備 Ollama 及聊天模型。2.4.27 的 Windows `mooshieui://` URI scheme 由 MooshieUIplus installer 以目前使用者 HKCU 註冊，並納入備份／還原。

## Creative Tools 1.1.3（保留既有功能）

- **參考圖（08）**：可指定角色、服裝、畫風、排序與批次載入，支援帶回目前分頁且不覆蓋既有提示詞；08 Anima 風格轉換與啟用中的 22 ControlNet 姿勢衝突時，提示使用新分頁或先停用姿勢；依模型支援能力使用多圖，缺少節點與權重時明確提示，不自動下載。已完成 `anima_style`（`UntwistingRoPE`）本機實機測試。
- **圖片擴圖（11）**：方向、比例（含 `3:4`／`2:3` 預設）、目標尺寸、羽化遮罩與可選覆寫提示詞；使用既有模型及生成設定。已完成本機擴圖與接縫實測。
- **姿勢控制（22）**：多人可編輯骨架、FK 子關節連動（`movePoseJoint`）、COCO-18 鏡像翻轉、8 組預設與姿勢收藏 JSON 匯入匯出、跨畫布比例套用與保留控制回傳；支援照片辨識（同時讀取 `PreviewAny.text` 與 `OpenposePreprocessor.openpose_json`）。已實測 Illustrious `noob_openpose` 與 Anima LLLite Pose（Turbo 低步數引導偏弱）。
- **圖片後製（31）**：本地亮度、對比、飽和度、色溫、銳化、Gamma、暗角、6 組預設濾鏡、split 前後對比拉桿、單項重設與透明 PNG；已實測 `OmniSR_X2_DIV2K`＋`MooshieFaceDetailer` AI 放大與臉修。
- **漫畫製作（40）**：多格版型（含 `2x1`／`1x2` 共 6 種）、圖片互換、向上／向下對話框尾端、粗體文字、複製對話框、24 步 Undo、桌面 PNG 另存匯出、JSON 匯入匯出及可編輯作品管理。
- **智慧去背與合成（50／60）**：50 支援 `0.5x–6x` 縮放／`Space` 平移、柔邊筆刷與 24 步 Undo/Redo；60 支援畫布四角縮放與旋轉控制點（`Shift` 15° 吸附）、滑桿即時預覽、翻轉、7 種混合模式與複製圖層。選用臉部偵測模型時提供明確提示，已實測 `inpainting` 遮罩極性與保護區保留。
- **作品管理與傳遞**：去背、合成、漫畫、色彩後製可儲存多份命名作品，保留舊版草稿讀取入口；輸出可送往其他 Creative Tools，作品儲存於本機、不會跨機同步。

上一版 1.1.0（v0.6.0）已通過 Vite production build、i18n／portal／Svelte type check（0 errors；5,965 i18n keys）、單元／邏輯／幾何回歸測試 **25/25**、Rust server check（0 errors）、隔離 Headless Chromium Playwright 7 工具全流程 E2E（模擬 ComfyUI／Ollama 端點，0 errors），與 Tauri release optimized build（無 `cargo:rustc-cfg=dev`）。EXE ProductVersion／FileVersion 2.4.19，107,549,184 bytes，SHA256 `E0B806E391368D38A12EAF8258F8A62C177B8A38F9F9F4458C8F1E34681681CF`。已完成本機正式部署、Windows STA UIA（含 `--force-renderer-accessibility`）223 介面元素驗收與 ComfyUI `/object_info` 28/28 必要節點載入，並沿用 v0.5.2 Phase 1 本機 RTX 3070 Ti 實機生圖驗收；11 新增覆寫提示詞實機算圖、Qwen 多圖參考、SeedVR2（缺少權重）、實際遠端 worker 與跨機全新安裝未全面驗收。

**本次 v0.6.4 實測：** 59 個變更檔無合併衝突、61/61 相關邏輯測試、Vite／i18n／Portal／Svelte（0 errors、95 warnings）、Rust optimized release（7 warnings，無 cfg(dev)）、安裝器 VerifyOnly、正式本機 EXE 2.4.27 及管理器 0.6.4.0 部署通過。ComfyUI v0.47.0 實際運行、28/28 必要節點載入、queue 0/0，主視窗 UIA 387 元素／151 個可見具名元素；Manager --check exit 0。未重跑各模型 GPU 推理、所有 Creative Tools 實機互動或其他電腦乾淨安裝。首次跨版請使用本版 Manager 或完整 B 包。

## 開發者

A Source 的 `source/` 為 2.4.27 整合來源（source tree `6e604f6a1ea3e6826549ea8137fd6951c3f5b21e`；上游 commit `db33ca02c79baa48f637d541d0e0f360487e820e`），完整補丁為 `module-manager/integrated-2.4.27.patch`。舊版補丁保留作歷史相容用途，不用來覆蓋 2.4.27。

在 `source/` 準備 Node/npm、Rust/Cargo、Git、Windows MSVC C++ Build Tools 與 Windows SDK，執行 `npm ci`、`npm exec -- tauri build --no-bundle --ci`。B 版使用當版 28 個必要 ComfyUI 節點及 32 個配套檔案（含新增 int8_compat.py）；`comfy-nodes.json` 與 `ensure_backend.ps1` 用於完整雜湊與節點驗收。相關授權、第三方資訊、更新流程請見 LICENSE、NOTICE.md、CHANGELOG.md、PUBLISHING.md。TAG 詞庫第三方再散布授權仍待確認。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；最新發布請以 GitHub Releases 頁面為準。
