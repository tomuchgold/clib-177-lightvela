import { useEffect, useState } from "react";
import { enable, disable, isEnabled } from "@tauri-apps/plugin-autostart";
import { getSetting, setSetting, listTrash, restorePage, restoreLibraryItem } from "@/shared/api";

interface TrashData {
  pages: { id: string; title: string; updatedAt: string }[];
  library: { id: string; title: string | null; kind: string; updatedAt: string }[];
}

export default function SettingsView() {
  const [captureOn, setCaptureOn] = useState(true);
  const [autostart, setAutostart] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [trash, setTrash] = useState<TrashData | null>(null);
  const [trashMsg, setTrashMsg] = useState<string | null>(null);
  const [intervalMs, setIntervalMs] = useState(800);
  const [backupDir, setBackupDir] = useState("");
  const [excludedApps, setExcludedApps] = useState("");

  const loadTrash = () => listTrash().then(setTrash).catch(() => setTrash({ pages: [], library: [] }));

  const doRestorePage = async (id: string) => {
    await restorePage(id);
    setTrashMsg("页面已还原，回「文档」页即可看到。");
    loadTrash();
  };
  const doRestoreLib = async (id: string) => {
    await restoreLibraryItem(id);
    setTrashMsg("素材已还原。");
    loadTrash();
  };

  useEffect(() => {
    (async () => {
      try {
        const cap = await getSetting("capture_enabled");
        setCaptureOn(cap !== "0");
        const iv = await getSetting("capture_interval");
        setIntervalMs(iv ? parseInt(iv, 10) : 800);
        const bd = await getSetting("backup_dir");
        setBackupDir(bd || "");
        const ex = await getSetting("excluded_apps");
        setExcludedApps(ex || "");
        const th = await getSetting("theme");
        if (th === "eye") setTheme("eye");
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

  const changeInterval = async (ms: number) => {
    setIntervalMs(ms);
    await setSetting("capture_interval", String(ms));
  };

  // 主题切换：立即生效（改 documentElement class）
  const [theme, setTheme] = useState<"dark" | "eye">("dark");
  const changeTheme = async (t: "dark" | "eye") => {
    setTheme(t);
    document.documentElement.classList.toggle("theme-eye", t === "eye");
    await setSetting("theme", t);
  };

  const saveBackupDir = async () => {
    await setSetting("backup_dir", backupDir.trim());
    alert(backupDir.trim()
      ? "已保存。下次启动应用时会同时把数据库备份一份到该目录。"
      : "已清空第二备份目录。");
  };

  const saveExcluded = async () => {
    await setSetting("excluded_apps", excludedApps.trim());
    alert("已保存。这些应用复制的剪贴板内容将不被捕获（立即生效）。");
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
          <label className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3">
            <div>
              <p className="text-sm text-neutral-100">主题</p>
              <p className="text-[11px] text-neutral-500">护眼 = 豆沙绿暖色，长时间写作更舒适</p>
            </div>
            <select
              value={theme}
              onChange={(e) => changeTheme(e.target.value as "dark" | "eye")}
              className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 outline-none"
            >
              <option value="dark">深色</option>
              <option value="eye">护眼暖绿</option>
            </select>
          </label>
          <label className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3">
            <div>
              <p className="text-sm text-neutral-100">捕获轮询间隔</p>
              <p className="text-[11px] text-neutral-500">越短捕获越及时、越省事；越长越省资源</p>
            </div>
            <select
              value={intervalMs}
              onChange={(e) => changeInterval(parseInt(e.target.value, 10))}
              className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 outline-none"
            >
              <option value={300}>0.3 秒</option>
              <option value={800}>0.8 秒（默认）</option>
              <option value={1500}>1.5 秒</option>
              <option value={3000}>3 秒</option>
            </select>
          </label>
          <label className="flex flex-col gap-2 rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3">
            <div>
              <p className="text-sm text-neutral-100">备份第二位置</p>
              <p className="text-[11px] text-neutral-500">填一个目录（如 OneDrive 文件夹），每次启动会额外备份数据库到那里；留空关闭</p>
            </div>
            <div className="flex gap-2">
              <input
                value={backupDir}
                onChange={(e) => setBackupDir(e.target.value)}
                placeholder="D:\\Sync\\ClipVelaBackup"
                className="flex-1 rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 outline-none"
              />
              <button
                onClick={saveBackupDir}
                className="rounded bg-emerald-700 px-3 py-1 text-xs text-white hover:bg-emerald-600"
              >
                保存
              </button>
            </div>
          </label>
          <label className="flex flex-col gap-2 rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-3">
            <div>
              <p className="text-sm text-neutral-100">排除应用（仅 Windows）</p>
              <p className="text-[11px] text-neutral-500">这些程序复制的内容不入库，如密码管理器。填进程名，逗号分隔，如 keepass.exe,bitwarden.exe</p>
            </div>
            <div className="flex gap-2">
              <input
                value={excludedApps}
                onChange={(e) => setExcludedApps(e.target.value)}
                placeholder="keepass.exe,bitwarden.exe"
                className="flex-1 rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 outline-none"
              />
              <button
                onClick={saveExcluded}
                className="rounded bg-emerald-700 px-3 py-1 text-xs text-white hover:bg-emerald-600"
              >
                保存
              </button>
            </div>
          </label>
          <p className="px-1 text-[11px] text-neutral-600">
            数据全部本地存储于应用数据目录，不做任何网络上传。
          </p>
        </div>
      )}

      <hr className="my-6 border-neutral-800" />
      <div className="max-w-lg">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-neutral-300">回收站</h3>
          <button
            onClick={loadTrash}
            className="rounded bg-neutral-800 px-2 py-0.5 text-[10px] text-neutral-300 hover:bg-neutral-700"
          >
            刷新
          </button>
        </div>
        {trashMsg && <p className="mt-2 text-[11px] text-amber-300">{trashMsg}</p>}
        {trash === null ? (
          <p className="mt-2 text-[11px] text-neutral-600">点「刷新」查看已删除的页面与素材</p>
        ) : trash.pages.length === 0 && trash.library.length === 0 ? (
          <p className="mt-2 text-[11px] text-neutral-600">回收站是空的</p>
        ) : (
          <>
            {trash.pages.length > 0 && (
              <>
                <p className="mt-2 text-[10px] font-bold text-neutral-500">已删除页面</p>
                {trash.pages.map((p) => (
                  <div key={p.id} className="mt-1 flex items-center justify-between rounded bg-neutral-800/60 px-2 py-1">
                    <span className="text-[11px] text-neutral-300">{p.title}</span>
                    <button onClick={() => doRestorePage(p.id)} className="rounded bg-emerald-800 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-700">还原</button>
                  </div>
                ))}
              </>
            )}
            {trash.library.length > 0 && (
              <>
                <p className="mt-2 text-[10px] font-bold text-neutral-500">已删除素材</p>
                {trash.library.map((l) => (
                  <div key={l.id} className="mt-1 flex items-center justify-between rounded bg-neutral-800/60 px-2 py-1">
                    <span className="line-clamp-1 text-[11px] text-neutral-300">
                      {l.kind === "image" ? "🖼 " : ""}{l.title || "（无标题）"}
                    </span>
                    <button onClick={() => doRestoreLib(l.id)} className="ml-2 shrink-0 rounded bg-emerald-800 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-700">还原</button>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
