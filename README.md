# MooshieUIplus v0.5.1｜MooshieUI 2.4.19 整合模組

本次僅進行 MooshieUI 2.4.19 相容性升版，保留 Creative Tools 1.0.0、LoRA Manager 1.5.1、TAG Manager 1.0.1 與 Prompt Generator 1.2.0。遠端 GPU 沿用上游原生 LoRA 清單；本地 Creative Tools AI 處理限本地後端。四模組 source-level 編入共用 EXE，不是熱插拔外掛。已完成本機正式安裝及基本 GUI／ComfyUI 驗收。

## 版本與發布資產

| 元件／檔案 | 版本或用途 |
| --- | --- |
| MooshieUIplus／Module Manager | 0.5.1 |
| Creative Tools | 1.0.0 |
| LoRA Manager／TAG Manager／Prompt Generator | 1.5.1／1.0.1／1.2.0 |
| MooshieUIplus-A-Source-2.4.19-v0.5.1.zip | 對應已編譯 EXE 的整合原始碼及補丁 |
| MooshieUIplus-B-Windows-2.4.19.zip | Windows EXE、配套必要節點、可攜提示詞執行元件、GUI 管理器 |
| MooshieUIplus-Manager-0.5.1.zip | 小型 GUI 管理器更新包 |
| MooshieUIplus-B-Windows-2.4.19.update.json | 版本及 SHA256 更新資訊 |

## Windows 使用方式

正式部署需使用者授權。部署時先確認已安裝且可正常啟動 MooshieUI／ComfyUI，完整解壓 B ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇既有 `comfyui-desktop.exe`；關閉主程式並確認生圖佇列為空後，才使用「本地套件安裝」。管理器會核對 SHA256、備份並提供還原。後續正式發布後，可由管理器檢查 GitHub 更新。保留使用者模型、LoRA、圖片、設定及 Profile；不自動升級 ComfyUI 或下載 Creative Tools 的選用模型。

Windows 10／11 需 .NET Framework 4.x／WPF、PowerShell 5.1 及 WebView2。B 版不需要編譯工具。管理器未簽章；應核對雜湊。Prompt Generator 已附可攜 Node.js runtime，AI 生成與翻譯仍需另備 Ollama 及聊天模型。2.4.19 的 Windows `mooshieui://` URI scheme 由 MooshieUIplus installer 以目前使用者 HKCU 註冊，並納入備份／還原。

## Creative Tools 1.0.0

- **參考圖**：可指定角色、服裝、畫風、排序與批次載入；依模型支援能力使用多圖，缺少節點與權重時明確提示，不自動下載。
- **圖片擴圖**：方向、比例、目標尺寸與羽化遮罩；使用既有模型及生成設定。
- **姿勢控制**：多人可編輯骨架、預設與姿勢收藏、跨畫布比例套用；有相容節點時可使用照片辨識。
- **圖片後製**：本地亮度、對比、飽和度、色溫、銳化、透明 PNG；原有 AI 放大與臉修功能保留。
- **漫畫製作**：格子版型、圖片、對話框、JSON 匯入匯出及可編輯作品管理。
- **智慧去背與合成**：手動遮罩、已安裝模型的主體分割、圖層、混合及可編輯儲存；需要模型的 AI 操作仍須備妥對應依賴。
- **作品管理與傳遞**：去背、合成、漫畫、色彩後製可儲存多份命名作品，保留舊版草稿讀取入口；輸出可送往其他 Creative Tools，作品儲存於本機、不會跨機同步。

本版已通過前端與型別檢查（0 errors）、LoRA／Prompt 回歸 8/8 及 Tauri optimized release 建置；EXE ProductVersion 2.4.19，SHA256 8F191F39BC1926F817D99CB4B773D9AB6E6E68A98E13003158D45B1D5D70FB6F。本機正式安裝成功，Windows UIA 506 個介面元素，ComfyUI /object_info 28/28 必要節點載入，驗收程序已回收。真實遠端 worker、完整生圖與跨機安裝未全面驗證。

## 開發者

A Source 的 source/ 為 2.4.19 完整整合程式碼，來源提交 e9261e5b4f13fe96c0957c7af3ee7aa92e1b237d；上游 68f33c8cd0a107747698d20c9b054ecaa6e1cdda。完整補丁 module-manager/integrated-2.4.19.patch。歷史版模組補丁不可直接重套於 2.4.19。

在 `source/` 準備 Node/npm、Rust/Cargo、Git、Windows MSVC C++ Build Tools 與 Windows SDK，執行 `npm ci`、`npm exec -- tauri build --no-bundle --ci`。B 版使用當版 28 個必要 ComfyUI 節點及配套資源；`comfy-nodes.json` 與 `ensure_backend.ps1` 用於完整雜湊與節點驗收。相關授權、第三方資訊、更新流程請見 LICENSE、NOTICE.md、CHANGELOG.md、PUBLISHING.md。TAG 詞庫第三方再散布授權仍待確認。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；最新發布請以 GitHub Releases 頁面為準。
