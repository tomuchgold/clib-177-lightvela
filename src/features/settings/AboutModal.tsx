import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { listDbBackups, restoreDbBackup } from "@/shared/api";

interface Backup {
  filename: string;
  size: number;
  modified: number;
}

export default function AboutModal({ onClose }: { onClose: () => void }) {
  const [version, setVersion] = useState<string>("…");
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);

  useEffect(() => {
    getVersion().then(setVersion).catch(() => setVersion("0.3.0"));
  }, []);

  const loadBackups = () =>
    listDbBackups().then(setBackups).catch(() => setBackups([]));

  const doRestore = async (filename: string) => {
    if (!confirm(`确定用 ${filename} 覆盖当前数据库吗？\n还原后会自动备份当前数据，但需要重启 ClipVela 才能生效。`)) return;
    try {
      await restoreDbBackup(filename);
      setRestoreMsg("已还原，请退出 ClipVela（托盘 → 退出）后重新打开。");
    } catch (e) {
      setRestoreMsg(`还原失败: ${e}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        className="w-96 max-h-[80vh] overflow-y-auto rounded-xl border border-neutral-700 bg-neutral-900 p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold text-emerald-400">ClipVela</h2>
        <p className="mt-1 text-sm text-neutral-300">v{version}</p>
        <p className="mt-3 text-xs text-neutral-500">以剪贴板为素材来源的轻量创作工具</p>
        <p className="mt-1 text-xs text-neutral-500">vela177</p>
        <p className="mt-3 text-[10px] text-neutral-600">
          数据全部本地存储 · Tauri 2 + React + SQLite
        </p>

        <hr className="my-4 border-neutral-800" />
        <div className="text-left">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-neutral-300">数据库备份</h3>
            <button
              onClick={loadBackups}
              className="rounded bg-neutral-800 px-2 py-0.5 text-[10px] text-neutral-300 hover:bg-neutral-700"
            >
              刷新
            </button>
          </div>
          {restoreMsg && (
            <p className="mt-2 text-[11px] text-amber-300">{restoreMsg}</p>
          )}
          {backups === null ? (
            <p className="mt-2 text-[11px] text-neutral-600">点「刷新」查看备份列表</p>
          ) : backups.length === 0 ? (
            <p className="mt-2 text-[11px] text-neutral-600">还没有备份（每天首次启动自动生成）</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {backups.map((b) => (
                <li key={b.filename} className="flex items-center justify-between rounded bg-neutral-800/60 px-2 py-1">
                  <span className="text-[11px] text-neutral-300">
                    {b.filename}（{(b.size / 1024).toFixed(0)}KB）
                  </span>
                  <button
                    onClick={() => doRestore(b.filename)}
                    className="rounded bg-red-900/50 px-2 py-0.5 text-[10px] text-red-300 hover:bg-red-800"
                  >
                    还原
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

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
