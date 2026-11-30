# MooshieUIplus v0.4.0｜MooshieUI 2.4.13 整合模組

**正式發行版本；本機正式部署與完整互動驗收另行處理。** 本次沿用官方 MooshieUI 2.4.13，改善既有 Creative Tools 的五項工具，不新增模組或升級底模。LoRA Manager、TAG Manager、Prompt Generator 保持既有功能。四個模組皆以 source-level 方式編入共用 EXE，非可個別熱插拔的 ComfyUI 外掛。

## 版本與發布資產

| 元件／檔案 | 版本或用途 |
| --- | --- |
| MooshieUIplus／Module Manager | 0.4.0 |
| Creative Tools | 0.6.0 |
| LoRA Manager／TAG Manager／Prompt Generator | 1.5.1／1.0.1／1.2.0 |
| MooshieUIplus-A-Source-2.4.13-v0.4.0.zip | 對應已編譯 EXE 的整合原始碼及補丁 |
| MooshieUIplus-B-Windows-2.4.13.zip | Windows EXE、配套必要節點、可攜提示詞執行元件、GUI 管理器 |
| MooshieUIplus-Manager-0.4.0.zip | 小型 GUI 管理器更新包 |
| MooshieUIplus-B-Windows-2.4.13.update.json | 版本及 SHA256 更新資訊 |

## Windows 使用方式

正式部署需使用者授權。部署時先確認已安裝且可正常啟動 MooshieUI／ComfyUI，完整解壓 B ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇既有 `comfyui-desktop.exe`；關閉主程式並確認生圖佇列為空後，才使用「本地套件安裝」。管理器會核對 SHA256、備份並提供還原。後續正式發布後，可由管理器檢查 GitHub 更新。保留使用者模型、LoRA、圖片、設定及 Profile；不自動升級 ComfyUI 或下載 Creative Tools 的選用模型。

Windows 10／11 需 .NET Framework 4.x／WPF、PowerShell 5.1 及 WebView2。B 版不需要編譯工具。管理器未簽章；應核對雜湊。Prompt Generator 已附可攜 Node.js runtime，AI 生成與翻譯仍需另備 Ollama 及聊天模型。

## Creative Tools 0.6.0

- 08 參考：用途選擇、相容性與缺件提示；Anima 角色參考及 SDXL IPAdapter 仍需相應節點／權重。
- 11 擴圖：方向、比例、尺寸預覽及羽化遮罩。
- 22 姿勢：全身骨架、預設、關節微調、多人、照片辨識。
- 31 後製：放大、臉部修復、組合處理及依賴檢查；SeedVR2 為選用，需另備模型與 VAE。
- 40 漫畫：版型、圖片、對話框、草稿保留及匯出。

本地 Tauri 正式建置、Svelte 型別檢查、隔離元件測試及 EXE 啟動檢查已完成。完整桌面互動與端到端生圖留待使用者驗收，不宣稱所有功能已完成實機驗收。缺少模型時依工具提示處理；本版本未附選用模型，也未下載選用模型。

## 開發者

A Source 內的 `source/` 為 2.4.13 整合程式碼（來源提交 9cd8afb70a9aca7de54238d6d5ce175845531ed9），不含本機開發計畫。完整補丁為 `module-manager/integrated-2.4.13.patch`，Creative Tools 本輪差異為 `creative-tools/dev/creative-v2.4.13-ux.patch`。舊版平面來源與 2.3.x 安裝器保留作歷史相容用途，不用來覆蓋 2.4.13。

在 `source/` 準備 Node/npm、Rust/Cargo、Git、Windows MSVC C++ Build Tools 與 Windows SDK，執行 `npm ci`、`npm exec -- tauri build --no-bundle --ci`。B 版使用當版 28 個必要 ComfyUI 節點及配套資源；`comfy-nodes.json` 與 `ensure_backend.ps1` 用於完整雜湊與節點驗收。相關授權、第三方資訊、更新流程請見 LICENSE、NOTICE.md、CHANGELOG.md、PUBLISHING.md。TAG 詞庫第三方再散布授權仍待確認。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；本版本對應標籤 `v0.4.0-mooshieui-2.4.13`。
