# MooshieUIplus v0.6.5｜Windows 模組管理器（MooshieUI 2.4.30）

支援現有 2.4.27 → 2.4.30；保留 LoRA Manager 1.5.2、TAG Manager 1.0.1、Prompt Generator 1.2.0 和 Creative Tools 1.1.3。四個模組整合於共用 EXE，非熱插拔外掛。

## 使用方式

完整解壓 B Windows ZIP，雙擊 `MooshieUIplus-Manager.exe`，選擇既有 `comfyui-desktop.exe`。關閉主程式且確認生成佇列空閒後，使用本地套件安裝。管理器核對 SHA256、備份並提供還原。GitHub 檢查與更新由使用者確認，非靜默更新。首次跨版請使用新版 Manager 或完整 B 包；VBS 僅供相容。

Windows 10／11、.NET Framework 4.x／WPF、PowerShell 5.1、WebView2；B 不需編譯工具。管理器未簽章，請核對雜湊。Prompt Generator AI 功能需另備 Ollama 及聊天模型。

本版正式環境驗證 ComfyUI 0.49.0；B 包不含整套後端，不自動下載選用模型。28 個必要節點及配套原始碼依當版 manifest 驗證。模型推理與跨機乾淨安裝未重新實測。保留使用者設定、模型、LoRA、圖片及 Profile。授權資訊見 NOTICE.md，變更及驗證見 CHANGELOG.md。

GitHub：<https://github.com/Martie0001/MooshieUIplus>。
