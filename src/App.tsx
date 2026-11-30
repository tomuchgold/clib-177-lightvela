import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import LibraryPanel from "@/features/library/LibraryPanel";
import ComposeView from "@/features/compose/ComposeView";
import ExportBar from "@/features/export/ExportBar";
import CaptureFeed from "@/features/capture/CaptureFeed";
import AboutModal from "@/features/settings/AboutModal";
import SettingsView from "@/features/settings/SettingsView";
import SearchModal from "@/features/search/SearchModal";
import type { Page } from "@/shared/types";
import { createPage, listPages } from "@/shared/api";

type Tab = "compose" | "library" | "settings";

const NAV: { key: Tab | "search"; icon: string; label: string }[] = [
  { key: "compose", icon: "📝", label: "文档" },
  { key: "library", icon: "🗂️", label: "素材库" },
  { key: "search", icon: "🔍", label: "搜索" },
  { key: "settings", icon: "⚙️", label: "设置" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("compose");
  const [showAbout, setShowAbout] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [pages, setPages] = useState<Page[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [captureDot, setCaptureDot] = useState(false);

  const refreshPages = async () => {
    const list = await listPages();
    setPages(list);
    setActivePageId((cur) =>
      cur && list.some((p) => p.id === cur)
        ? cur
        : (list[0]?.id ?? null),
    );
  };

  useEffect(() => {
    refreshPages().catch(console.error);
    const un = listen<string>("clip-captured", () => {
      window.dispatchEvent(new CustomEvent("clipcraft:refresh-library"));
      setCaptureDot(true);
    });
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { un.then((f) => f()); window.removeEventListener("keydown", onKey); };
  }, []);

  const handleNewPage = async () => {
    const p = await createPage(`页面 ${pages.length + 1}`);
    await refreshPages();
    setActivePageId(p.id);
  };

  const activePage = pages.find((p) => p.id === activePageId) ?? null;
  const activeTitle = activePage?.title || (activePage ? "未命名页面" : "");

  return (
    <div className="flex h-screen bg-neutral-950 text-neutral-100">
      {/* 左侧图标导航栏 */}
      <nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-neutral-800 bg-neutral-900/70 py-3">
        <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-black text-white shadow">V</div>
        {NAV.map((n) => (
          <button
            key={n.key}
            onClick={() => (n.key === "search" ? setShowSearch(true) : setTab(n.key as Tab))}
            title={n.label}
            className={`relative flex h-11 w-11 flex-col items-center justify-center rounded-lg text-lg transition ${
              tab === n.key ? "bg-emerald-600/20 text-emerald-300" : "text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200"
            }`}
          >
            {n.icon}
            <span className="mt-0.5 text-[9px] leading-none">{n.label}</span>
            {n.key === "compose" && captureDot && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400" title="有新捕获" />
            )}
          </button>
        ))}
        <div className="flex-1" />
        <button
          onClick={() => setShowAbout(true)}
          title="关于 ClipVela"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200"
        >
          ℹ️
        </button>
      </nav>

      {/* 左侧剪贴板列表（文档页常驻；素材库在主区全宽显示） */}
      {tab === "compose" && (
        <aside className="flex w-72 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900/40">
          <div className="border-b border-neutral-800 px-4 py-2 text-xs font-semibold tracking-wide text-neutral-400">
            剪贴板捕获
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <CaptureFeed />
          </div>
        </aside>
      )}

      {/* 右侧主编辑区 */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* 顶部工具栏 */}
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-neutral-800 bg-neutral-900/70 px-4">
          <h1 className="max-w-56 truncate text-sm font-bold text-neutral-100" title={activeTitle}>
            {tab === "compose" ? activeTitle : tab === "library" ? "素材库" : "设置"}
          </h1>
          {tab === "compose" && captureDot && (
            <span className="rounded bg-emerald-900/70 px-2 py-0.5 text-[10px] text-emerald-300">● 已捕获</span>
          )}
          <div className="flex-1" />
          {tab === "compose" && <ExportBar pageId={activePageId} />}
        </header>

        <div className="flex min-h-0 flex-1 overflow-hidden">
            {tab === "compose" ? (
              <ComposeView
                pages={pages}
                activePageId={activePageId}
                onSelectPage={setActivePageId}
                onNewPage={handleNewPage}
                onPagesChanged={refreshPages}
              />
            ) : tab === "settings" ? (
              <SettingsView />
            ) : (
              <div className="h-full overflow-y-auto p-4">
                <LibraryPanel activePageId={activePageId} onGotoCompose={() => setTab("compose")} />
              </div>
            )}
        </div>
      </main>

      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}
      {showSearch && <SearchModal onClose={() => setShowSearch(false)} onGotoPage={(id) => { setActivePageId(id); setTab("compose"); }} />}
    </div>
  );
}
