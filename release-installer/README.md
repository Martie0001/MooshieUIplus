# MooshieUIplus v0.6.0｜Windows 模組管理器（MooshieUI 2.4.19）

本版提供 **Creative Tools 1.1.0**（Phase 2–3 編輯器互動與創意功能完整升級），適配 MooshieUI 2.4.19；其他模組維持 LoRA Manager 1.5.1、TAG Manager 1.0.1、Prompt Generator 1.2.0。管理器版本為 0.6.0，沿用 GitHub 差異更新、Windows `mooshieui://` Deep Link、備份及還原。

## 使用方式

安裝前先確認使用者同意並已備份既有版本。完整解壓 B Windows ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇已正常運作的 MooshieUI `comfyui-desktop.exe`。關閉 MooshieUI 並確認 ComfyUI 生圖佇列為空，再使用「本地套件安裝」。備份及還原依現有管理器機制執行。正式發布後，「檢查 GitHub 並更新」會比對雜湊，只有變動才下載相應包；不靜默更新。舊版 VBS 只保留相容用途。

Windows 10／11、.NET Framework 4.x／WPF、PowerShell 5.1、WebView2 必須可用。不需 Node.js、Rust 或 C++ 編譯環境；未簽章的管理器 EXE 應核對雜湊。B 版不是完整 ComfyUI 安裝器，也不會自動安裝選用模型或升級後端。Prompt Generator AI 功能需另備 Ollama 及聊天模型。

## 本次實測與限制

- 已完成本機正式部署與 GUI／ComfyUI 驗收（STA UIA `--force-renderer-accessibility` 讀取 223 介面元素、ComfyUI `/object_info` 28/28 必要節點載入、佇列 `0/0`）；完成隔離 Playwright 7 工具全流程 E2E 驗證（模擬後端），並沿用 v0.5.2 Phase 1 本機 RTX 3070 Ti 實機測試結果（11 擴圖、31 放大＋臉修、22 姿勢辨識與控制、50/60 偵測與遮罩極性、08 Anima 風格參考）。
- 遠端 GPU 沿用上游原生 LoRA 選擇器；Creative Tools AI 操作限本地 ComfyUI，已修正切換遠端 worker 時的介面狀態傳遞。遠端實際連線行為未驗證。
- AnimaRefAdapter、IPAdapter Plus、相容 CLIP ViT-H／Adapter 權重及 SeedVR2 選用模型仍有缺件；本版不附私人模型，未下載選用模型。
- 2.4.19 的 28 個必要 ComfyUI 節點與配套節點資源成套封裝；啟動器按 manifest 和實際節點載入狀態判斷，不以 HTTP 200 取代。
- 保留原有安裝／還原相容範圍及使用者設定、模型、LoRA、圖片、Profile。私有 TAG 詞庫不隨包附帶；第三方授權詳見 NOTICE.md。
- 四個模組共用 EXE，並非熱插拔外掛。Qwen 多圖參考與跨機乾淨安裝尚未全面驗收。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；最新發布版及 SHA256 請以 GitHub Releases 為準。請保留 LICENSE、NOTICE.md、CHANGELOG.md。
