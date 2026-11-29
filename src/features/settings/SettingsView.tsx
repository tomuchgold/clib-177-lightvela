import { useEffect, useState } from "react";
import { enable, disable, isEnabled } from "@tauri-apps/plugin-autostart";
import { getSetting, setSetting } from "@/shared/api";

export default function SettingsView() {
  const [captureOn, setCaptureOn] = useState(true);
  const [autostart, setAutostart] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const cap = await getSetting("capture_enabled");
        setCaptureOn(cap !== "0");
        try { setAutostart(await isEnabled()); } catch { /* 平台不支持则忽略 */ }
        setLoaded(true);
      } catch (e) {
        console.error(e);
        setLoaded(true);
      }
    })();
  }, []);

  const toggleCapture = async () => {
    const next = !captureOn;
    setCaptureOn(next);
    await setSetting("capture_enabled", next ? "1" : "0");
  };

  const toggleAutostart = async () => {
    try {
      if (autostart) { await disable(); setAutostart(false); }
      else { await enable(); setAutostart(true); }
    } catch (e) {
      alert(`此平台暂不支持自启设置: ${e}`);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-8">
      <h2 className="text-base font-bold text-neutral-100">设置</h2>
      {!loaded ? (
        <p className="mt-4 text-xs text-neutral-500">加载中…</p>
      ) : (
        <div className="mt-4 max-w-lg space-y-3">
          <label className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3">
            <div>
              <p className="text-sm text-neutral-100">剪贴板捕获</p>
              <p className="text-[11px] text-neutral-500">关闭后不再监听系统剪贴板（写敏感内容时用）</p>
            </div>
            <button
              onClick={toggleCapture}
              className={`rounded px-3 py-1 text-xs ${captureOn ? "bg-emerald-700 text-white" : "bg-neutral-700 text-neutral-300"}`}
            >
              {captureOn ? "● 运行中" : "○ 已停止"}
            </button>
          </label>
          <label className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3">
            <div>
              <p className="text-sm text-neutral-100">开机自启</p>
              <p className="text-[11px] text-neutral-500">登录系统后自动在托盘运行</p>
            </div>
            <button
              onClick={toggleAutostart}
              className={`rounded px-3 py-1 text-xs ${autostart ? "bg-emerald-700 text-white" : "bg-neutral-700 text-neutral-300"}`}
            >
              {autostart ? "已开启" : "未开启"}
            </button>
          </label>
          <p className="px-1 text-[11px] text-neutral-600">
            数据全部本地存储于应用数据目录，不做任何网络上传。
          </p>
        </div>
      )}
    </div>
  );
}
