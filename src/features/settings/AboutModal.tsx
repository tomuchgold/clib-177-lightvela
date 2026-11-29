import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";

export default function AboutModal({ onClose }: { onClose: () => void }) {
  const [version, setVersion] = useState<string>("…");

  useEffect(() => {
    getVersion().then(setVersion).catch(() => setVersion("0.2.0"));
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        className="w-80 rounded-xl border border-neutral-700 bg-neutral-900 p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold text-emerald-400">ClipVela</h2>
        <p className="mt-1 text-sm text-neutral-300">v{version}</p>
        <p className="mt-3 text-xs text-neutral-500">以剪贴板为素材来源的轻量创作工具</p>
        <p className="mt-1 text-xs text-neutral-500">vela177</p>
        <p className="mt-3 text-[10px] text-neutral-600">
          数据全部本地存储 · Tauri 2 + React + SQLite
        </p>
        <button
          onClick={onClose}
          className="mt-4 rounded bg-emerald-700 px-4 py-1.5 text-sm hover:bg-emerald-600"
        >
          关闭
        </button>
      </div>
    </div>
  );
}
