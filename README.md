# MooshieUIplus v0.4.1｜MooshieUI 2.4.16 整合模組

**正式發行版本；本機已完成 2.4.16／0.4.1 部署與最小整合驗收。** 本次將既有 MooshieUIplus 0.4.0 相容移植至官方 MooshieUI 2.4.16；四個模組功能版次不變。2.4.14～2.4.16 的 Genericise、角色 PNG 匯出、`mooshieui://` Deep Link、Enhance live prompt 與 Precise Reference pruning 均保留。四個模組仍以 source-level 方式編入共用 EXE，非可個別熱插拔的 ComfyUI 外掛。

## 版本與發布資產

| 元件／檔案 | 版本或用途 |
| --- | --- |
| MooshieUIplus／Module Manager | 0.4.1 |
| Creative Tools | 0.6.0 |
| LoRA Manager／TAG Manager／Prompt Generator | 1.5.1／1.0.1／1.2.0 |
| MooshieUIplus-A-Source-2.4.16-v0.4.1.zip | 對應已編譯 EXE 的整合原始碼及補丁 |
| MooshieUIplus-B-Windows-2.4.16.zip | Windows EXE、配套必要節點、可攜提示詞執行元件、GUI 管理器 |
| MooshieUIplus-Manager-0.4.1.zip | 小型 GUI 管理器更新包 |
| MooshieUIplus-B-Windows-2.4.16.update.json | 版本及 SHA256 更新資訊 |

## Windows 使用方式

部署時先確認已安裝且可正常啟動 MooshieUI／ComfyUI，完整解壓 B ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇既有 `comfyui-desktop.exe`；關閉主程式並確認生圖佇列為空後，才使用「本地套件安裝」。管理器會核對 SHA256、備份並提供還原，也可檢查 GitHub 正式更新。保留使用者模型、LoRA、圖片、設定及 Profile；不自動升級 ComfyUI 或下載 Creative Tools 的選用模型。

Windows 10／11 需 .NET Framework 4.x／WPF、PowerShell 5.1 及 WebView2。B 版不需要編譯工具。管理器未簽章；應核對雜湊。Prompt Generator 已附可攜 Node.js runtime，AI 生成與翻譯仍需另備 Ollama 及聊天模型。2.4.16 的 Windows `mooshieui://` URI scheme 由 MooshieUIplus installer 以目前使用者 HKCU 註冊，並納入備份／還原。

## Creative Tools 0.6.0

- 08 參考：用途選擇、相容性與缺件提示；Anima 角色參考及 SDXL IPAdapter 仍需相應節點／權重。
- 11 擴圖：方向、比例、尺寸預覽及羽化遮罩。
- 22 姿勢：全身骨架、預設、關節微調、多人、照片辨識。
- 31 後製：放大、臉部修復、組合處理及依賴檢查；SeedVR2 為選用，需另備模型與 VAE。
- 40 漫畫：版型、圖片、對話框、草稿保留及匯出。

本地 Vite production build、i18n／portal／Svelte type check、Guardrails 邏輯測試與 Rust server-mode check 已完成。Tauri production release build 已完成，未使用 dev cfg；正式 EXE ProductVersion／FileVersion 為 2.4.16，103,815,168 bytes，SHA256 `D922101F11B265C4E13701E7E480BE866709E0D4CCE3318382F5A8D7686795B4`。本機正式部署後 Manager 0.4.1.0 `--check` exit 0，`mooshieui://` 已登錄，ComfyUI 必要節點 28/28 已載入，實際 MooshieUI 視窗已顯示 v2.4.16 且未發現啟動／缺節點錯誤。完整桌面互動、端到端生圖、外部 Deep Link 點擊與跨機乾淨安裝仍未全面驗收；未下載選用模型。

## 開發者

A Source 內的 `source/` 為 2.4.16 整合程式碼（來源提交 `b04d033bf2022ab2353ede4cb1efca78ba60589e`；上游 tag commit `aed0bb4772f6d66f60a3c19011c80f3995114aa0`），不含本機開發計畫。完整補丁為 `module-manager/integrated-2.4.16.patch`，Creative Tools 差異為 `creative-tools/dev/creative-v2.4.16-ux.patch`。舊版版本專用補丁保留作歷史相容用途，不用來覆蓋 2.4.16。

在 `source/` 準備 Node/npm、Rust/Cargo、Git、Windows MSVC C++ Build Tools 與 Windows SDK，執行 `npm ci`、`npm exec -- tauri build --no-bundle --ci`。B 版使用當版 28 個必要 ComfyUI 節點及配套資源；`comfy-nodes.json` 與 `ensure_backend.ps1` 用於完整雜湊與節點驗收。相關授權、第三方資訊、更新流程請見 LICENSE、NOTICE.md、CHANGELOG.md、PUBLISHING.md。TAG 詞庫第三方再散布授權仍待確認。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；本版本對應標籤 `v0.4.1-mooshieui-2.4.16`。
