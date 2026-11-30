import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import App from "./App";
import QuickPanel from "./features/quickpanel/QuickPanel";
import "./styles/global.css";
import "./theme.css";

const label = getCurrentWebviewWindow().label;

// 启动即应用主题（settings 'theme' = "dark" | "eye"），护眼模式免闪烁
(async () => {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const theme = await invoke<string | null>("get_setting", { key: "theme" });
    if (theme === "eye") document.documentElement.classList.add("theme-eye");
  } catch {
    /* 主题读取失败则保持默认深色 */
  }
})();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {label === "quick-panel" ? <QuickPanel /> : <App />}
  </React.StrictMode>,
);
