import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import App from "./App";
import QuickPanel from "./features/quickpanel/QuickPanel";
import "./styles/global.css";

const label = getCurrentWebviewWindow().label;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {label === "quick-panel" ? <QuickPanel /> : <App />}
  </React.StrictMode>,
);
