# MooshieUIplus v0.4.1｜Windows 模組管理器（MooshieUI 2.4.16）

**正式發行套件；本機已完成正式安裝與最小整合驗收。** 本次適配 MooshieUI 2.4.16；Creative Tools 維持 0.6.0，其他模組維持 LoRA Manager 1.5.1、TAG Manager 1.0.1、Prompt Generator 1.2.0。管理器版號為 0.4.1，更新機制沿用既有架構，並補上 Windows `mooshieui://` Deep Link 註冊與備份／還原。

## 使用方式

完整解壓 B Windows ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇已正常運作的 MooshieUI `comfyui-desktop.exe`。關閉 MooshieUI 並確認 ComfyUI 生圖佇列為空，再使用「本地套件安裝」。備份及還原依現有管理器機制執行。「檢查 GitHub 並更新」會比對雜湊，只有變動才下載相應包；不靜默更新。舊版 VBS 只保留相容用途。

Windows 10／11、.NET Framework 4.x／WPF、PowerShell 5.1、WebView2 必須可用。不需 Node.js、Rust 或 C++ 編譯環境；未簽章的管理器 EXE 應核對雜湊。B 版不是完整 ComfyUI 安裝器，也不會自動安裝選用模型或升級後端。Prompt Generator AI 功能需另備 Ollama 及聊天模型。

## 本次限制

- 08 參考、11 擴圖、22 姿勢、31 後製、40 漫畫均保留，已完成本地功能與 UI 改善。完整桌面互動及端到端生圖尚待使用者驗收。
- AnimaRefAdapter、IPAdapter Plus、相容 CLIP ViT-H／Adapter 權重及 SeedVR2 選用模型仍有缺件；本版本不附私人模型，不下載。
- 2.4.16 的 28 個必要 ComfyUI 節點與配套節點資源成套封裝；啟動器按 manifest 和實際節點載入狀態判斷，不以 HTTP 200 取代。
- 保留原有安裝／還原相容範圍及使用者設定、模型、LoRA、圖片、Profile。私有 TAG 詞庫不隨包附帶；第三方授權詳見 NOTICE.md。
- 四個模組共用 EXE，並非熱插拔外掛。完整生圖與跨機安裝未全面驗收。

GitHub：<https://github.com/Martie0001/MooshieUIplus>；本版本對應標籤 `v0.4.1-mooshieui-2.4.16`。請保留 LICENSE、NOTICE.md、CHANGELOG.md。
