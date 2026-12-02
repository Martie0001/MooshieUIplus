# MooshieUIplus v0.5.1｜Windows 模組管理器（MooshieUI 2.4.19）

本版僅相容性升版至 MooshieUI 2.4.19，保留 **Creative Tools 1.0.0**；其他模組維持 LoRA Manager 1.5.1、TAG Manager 1.0.1、Prompt Generator 1.2.0。管理器版本為 0.5.1，沿用 GitHub 差異更新、Windows `mooshieui://` Deep Link、備份及還原。

## 使用方式

安裝前先確認使用者同意並已備份既有版本。完整解壓 B Windows ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇已正常運作的 MooshieUI `comfyui-desktop.exe`。關閉 MooshieUI 並確認 ComfyUI 生圖佇列為空，再使用「本地套件安裝」。備份及還原依現有管理器機制執行。正式發布後，「檢查 GitHub 並更新」會比對雜湊，只有變動才下載相應包；不靜默更新。舊版 VBS 只保留相容用途。

Windows 10／11、.NET Framework 4.x／WPF、PowerShell 5.1、WebView2 必須可用。不需 Node.js、Rust 或 C++ 編譯環境；未簽章的管理器 EXE 應核對雜湊。B 版不是完整 ComfyUI 安裝器，也不會自動安裝選用模型或升級後端。Prompt Generator AI 功能需另備 Ollama 及聊天模型。

## 本次限制

- 本機正式安裝及基本 GUI／ComfyUI 驗收已完成。遠端 GPU 使用上游原生 LoRA 選擇器；本地自訂 LoRA metadata 與 Creative Tools AI 操作不套用遠端 worker。遠端實際行為未驗證。

- Creative Tools 1.0.0 包含參考圖、擴圖、姿勢收藏、漫畫、去背、合成、色彩後製及多份可編輯作品草稿；前版本地功能測試通過；本版前端與 LoRA／Prompt 回歸 8/8 通過；本機正式 GUI UIA 506 個介面元素，ComfyUI 28/28 必要節點實際載入。完整模型生圖效果與跨機安裝仍未全面驗收。
- AnimaRefAdapter、IPAdapter Plus、相容 CLIP ViT-H／Adapter 權重及 SeedVR2 選用模型仍有缺件；本版不附私人模型，未下載選用模型。
- 2.4.19 的 28 個必要 ComfyUI 節點與配套節點資源成套封裝；啟動器按 manifest 和實際節點載入狀態判斷，不以 HTTP 200 取代。
- 保留原有安裝／還原相容範圍及使用者設定、模型、LoRA、圖片、Profile。私有 TAG 詞庫不隨包附帶；第三方授權詳見 NOTICE.md。
- 四個模組共用 EXE，並非熱插拔外掛。完整生圖與跨機安裝未全面驗收。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；最新發布版及 SHA256 請以 GitHub Releases 為準。請保留 LICENSE、NOTICE.md、CHANGELOG.md。
