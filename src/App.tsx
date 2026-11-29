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
      // 捕获到新内容时通知 library 面板刷新（经事件总线，简单起见直接刷新列表）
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

  return (
    <div className="flex h-screen flex-col bg-neutral-950 text-neutral-100">
      <header className="flex items-center gap-3 border-b border-neutral-800 px-4 py-2">
        <h1 className="text-sm font-bold tracking-wide text-emerald-400">ClipVela</h1>
        {captureDot && (
          <span
            className="rounded bg-emerald-900/70 px-2 py-0.5 text-[10px] text-emerald-300"
            title="检测到新的剪贴板内容"
          >
            ● 已捕获
          </span>
        )}
        <nav className="flex gap-1">
          {(["compose", "library", "settings"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded px-3 py-1 text-xs ${tab === t ? "bg-emerald-600 text-white" : "text-neutral-400 hover:bg-neutral-800"}`}
            >
              {t === "compose" ? "文档" : t === "library" ? "素材库" : "设置"}
            </button>
          ))}
        </nav>
        <button
          onClick={() => setShowSearch(true)}
          className="rounded px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-800"
          title="全局搜索（Ctrl+K）"
        >
          🔍 搜索
        </button>
        <div className="flex-1" />
        {tab === "compose" && (
          <ExportBar pageId={activePageId} />
        )}
        <button
          onClick={() => setShowAbout(true)}
          className="rounded px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-800"
          title="关于 ClipVela"
        >
          关于
        </button>
      </header>
      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}
      {showSearch && <SearchModal onClose={() => setShowSearch(false)} onGotoPage={(id) => { setActivePageId(id); setTab("compose"); }} />}

      <div className="flex min-h-0 flex-1">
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
          <LibraryPanel activePageId={activePageId} onGotoCompose={() => setTab("compose")} />
        )}
        <aside className="flex w-64 shrink-0 border-l border-neutral-800">
          <CaptureFeed />
        </aside>
      </div>
    </div>
  );
}
