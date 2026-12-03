# MooshieUIplus v0.5.2｜MooshieUI 2.4.19 整合模組

**Creative Tools 1.0.1 修正與解耦版（MooshieUI 2.4.19）。** 本版完成 Phase 0 控制器抽離（`CreativeToolsController` 移出 `GenerationPage.svelte`）與 Phase 1 本機 ComfyUI 實機生圖驗收，修正遠端 GPU `localBackend` 狀態傳遞、`OpenposePreprocessor` `openpose_json` 辨識讀取與去背臉部偵測模型提示；其餘三模組維持既有版本。四個模組是 source-level 編入共用 EXE，不是可獨立熱插拔的 ComfyUI 外掛。

## 版本與發布資產

| 元件／檔案 | 版本或用途 |
| --- | --- |
| MooshieUIplus／Module Manager | 0.5.2 |
| Creative Tools | 1.0.1 |
| LoRA Manager／TAG Manager／Prompt Generator | 1.5.1／1.0.1／1.2.0 |
| MooshieUIplus-A-Source-2.4.19-v0.5.2.zip | 對應已編譯 EXE 的整合原始碼及補丁 |
| MooshieUIplus-B-Windows-2.4.19.zip | Windows EXE、配套必要節點、可攜提示詞執行元件、GUI 管理器 |
| MooshieUIplus-Manager-0.5.2.zip | 小型 GUI 管理器更新包 |
| MooshieUIplus-B-Windows-2.4.19.update.json | 版本及 SHA256 更新資訊 |

## Windows 使用方式

正式部署需使用者授權。部署時先確認已安裝且可正常啟動 MooshieUI／ComfyUI，完整解壓 B ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇既有 `comfyui-desktop.exe`；關閉主程式並確認生圖佇列為空後，才使用「本地套件安裝」。管理器會核對 SHA256、備份並提供還原。後續正式發布後，可由管理器檢查 GitHub 更新。保留使用者模型、LoRA、圖片、設定及 Profile；不自動升級 ComfyUI 或下載 Creative Tools 的選用模型。

Windows 10／11 需 .NET Framework 4.x／WPF、PowerShell 5.1 及 WebView2。B 版不需要編譯工具。管理器未簽章；應核對雜湊。Prompt Generator 已附可攜 Node.js runtime，AI 生成與翻譯仍需另備 Ollama 及聊天模型。2.4.19 的 Windows `mooshieui://` URI scheme 由 MooshieUIplus installer 以目前使用者 HKCU 註冊，並納入備份／還原。

## Creative Tools 1.0.1

- **參考圖**：可指定角色、服裝、畫風、排序與批次載入；依模型支援能力使用多圖，缺少節點與權重時明確提示，不自動下載。已完成 `anima_style`（`UntwistingRoPE`）本機實機測試。
- **圖片擴圖**：方向、比例、目標尺寸與羽化遮罩；使用既有模型及生成設定。已完成本機擴圖與接縫實測。
- **姿勢控制**：多人可編輯骨架、預設與姿勢收藏、跨畫布比例套用；支援照片辨識（同時讀取 `PreviewAny.text` 與 `OpenposePreprocessor.openpose_json`）。已實測 Illustrious `noob_openpose` 與 Anima LLLite Pose（Turbo 低步數引導偏弱）。
- **圖片後製**：本地亮度、對比、飽和度、色溫、銳化、透明 PNG；已實測 `OmniSR_X2_DIV2K`＋`MooshieFaceDetailer` AI 放大與臉修。
- **漫畫製作**：格子版型、圖片、對話框、JSON 匯入匯出及可編輯作品管理。
- **智慧去背與合成**：手動遮罩、已安裝模型的主體分割、圖層、混合及可編輯儲存；選用臉部偵測模型時提供明確提示，已實測 `inpainting` 遮罩極性與保護區保留。
- **作品管理與傳遞**：去背、合成、漫畫、色彩後製可儲存多份命名作品，保留舊版草稿讀取入口；輸出可送往其他 Creative Tools，作品儲存於本機、不會跨機同步。

1.0.1 已通過 Vite production build、i18n／portal／Svelte type check（0 errors）、邏輯與回歸單元測試 9/9、Rust server check（0 errors）與 Tauri release optimized build（無 `cargo:rustc-cfg=dev`）。EXE ProductVersion／FileVersion 2.4.19，107,520,512 bytes，SHA256 `66BC72E6ED29629BEB4CFCFB6B0422467729EB12325F8FD883A4F98F0B037899`。已完成本機正式部署、Windows STA UIA 510 介面元素驗收、ComfyUI `/object_info` 28/28 必要節點載入及 Phase 1 本機實機生圖驗收；Qwen 多圖參考、SeedVR2（缺少權重）、實際遠端 worker 與跨機全新安裝未全面驗收。

## 開發者

A Source 內的 `source/` 為 2.4.19 完整整合程式碼（來源提交 `a4d1ffda4299e0470208b5f5ddfa15cd91a4c3c7`；上游 commit `68f33c8cd0a107747698d20c9b054ecaa6e1cdda`），不含本機開發計畫。完整補丁為 `module-manager/integrated-2.4.19.patch`。舊版版本專用補丁保留作歷史相容用途，不用來覆蓋 2.4.19。

在 `source/` 準備 Node/npm、Rust/Cargo、Git、Windows MSVC C++ Build Tools 與 Windows SDK，執行 `npm ci`、`npm exec -- tauri build --no-bundle --ci`。B 版使用當版 28 個必要 ComfyUI 節點及配套資源；`comfy-nodes.json` 與 `ensure_backend.ps1` 用於完整雜湊與節點驗收。相關授權、第三方資訊、更新流程請見 LICENSE、NOTICE.md、CHANGELOG.md、PUBLISHING.md。TAG 詞庫第三方再散布授權仍待確認。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；最新發布請以 GitHub Releases 頁面為準。
