import { useCallback, useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { LibraryItem } from "@/shared/types";
import {
  deleteLibraryItem,
  insertItemToPage,
  listLibrary,
  resolveAssetPath,
  saveCurrentClipboardToLibrary,
  toggleLibraryPin,
  updateLibraryTags,
  batchDeleteLibrary,
  batchInsertLibrary,
  batchUpdateTags,
} from "@/shared/api";

/// 素材库图片缩略图（asset 协议直读 appdata 文件；优先 images/thumbs/ 缩略图，失败回退原图）
function LibraryImageThumb({ relPath }: { relPath: string | null }) {
  const [abs, setAbs] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!relPath) return;
    setFailed(false);
    resolveAssetPath(relPath).then(setAbs).catch(console.error);
  }, [relPath]);
  if (!abs) return <p className="mt-1 text-xs text-neutral-500">加载缩略图…</p>;
  const thumbSrc = failed ? convertFileSrc(abs) : convertFileSrc(abs.replace(/images\//, "images/thumbs/"));
  return (
    <img
      src={thumbSrc}
      alt=""
      onError={() => setFailed(true)}
      className="mt-1 max-h-32 max-w-full rounded border border-neutral-800 object-contain"
    />
  );
}

interface Props {
  activePageId: string | null;
  onGotoCompose: () => void;
}

export default function LibraryPanel({ activePageId, onGotoCompose }: Props) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggleSel = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const refresh = useCallback(async () => {
    let list = await listLibrary(query);
    if (tagFilter) {
      list = list.filter((it) => (it.tags ?? "").split(",").map((t) => t.trim()).includes(tagFilter));
    }
    setItems(list);
    // 汇总所有标签供筛选
    const tags = new Set<string>();
    for (const it of await listLibrary("")) {
      (it.tags ?? "").split(",").forEach((t) => t.trim() && tags.add(t.trim()));
    }
    setAllTags([...tags]);
  }, [query, tagFilter]);

  const [allTags, setAllTags] = useState<string[]>([]);

  useEffect(() => { refresh().catch(console.error); }, [refresh]);
  useEffect(() => {
    const handler = () => refresh().catch(console.error);
    window.addEventListener("clipcraft:refresh-library", handler);
    return () => window.removeEventListener("clipcraft:refresh-library", handler);
  }, [refresh]);

  const insert = async (item: LibraryItem) => {
    if (!activePageId) { setToast("请先创建并选择一个页面"); return; }
    await insertItemToPage({
      libraryItemId: item.id,
      pageId: activePageId,
      position: window.__clipcraftActiveBlockSort ?? undefined,
    });
    setToast("已插入页面");
    onGotoCompose();
    window.dispatchEvent(new CustomEvent("clipcraft:blocks-changed", { detail: activePageId }));
  };

  const setTags = async (item: LibraryItem, tags: string) => {
    await updateLibraryTags(item.id, tags);
    refresh();
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-8 py-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-3">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索素材…"
            className="flex-1 rounded border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-sm outline-none focus:border-emerald-600"
          />
          <button
            onClick={async () => {
              try { await saveCurrentClipboardToLibrary(); }
              catch { setToast("剪贴板为空"); }
              refresh();
            }}
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm hover:bg-emerald-500"
          >
            ⤓ 收藏当前剪贴板
          </button>
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setTagFilter(null)}
              className={`rounded px-2 py-0.5 text-[10px] ${tagFilter === null ? "bg-emerald-700 text-white" : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700"}`}
            >
              全部
            </button>
            {allTags.map((t) => (
              <button
                key={t}
                onClick={() => setTagFilter(tagFilter === t ? null : t)}
                className={`rounded px-2 py-0.5 text-[10px] ${tagFilter === t ? "bg-sky-700 text-white" : "bg-neutral-800 text-sky-300 hover:bg-neutral-700"}`}
              >
                #{t}
              </button>
            ))}
          </div>
        )}

        {toast && <div className="rounded bg-emerald-900/60 px-3 py-2 text-xs">{toast}</div>}

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded border border-sky-800 bg-sky-900/30 px-3 py-2">
            <span className="text-xs text-sky-300">已选 {selected.size} 条：</span>
            <button
              onClick={async () => {
                if (!activePageId) { setToast("请先选择页面"); return; }
                const n = await batchInsertLibrary([...selected], activePageId);
                setSelected(new Set());
                setToast(`已批量插入 ${n} 条`);
                onGotoCompose();
              }}
              className="rounded bg-emerald-700 px-2 py-1 text-xs hover:bg-emerald-600"
            >
              插入页面
            </button>
            <button
              onClick={async () => {
                const t = prompt("批量设置标签（覆盖，逗号分隔，留空=清空）", "");
                if (t === null) return;
                await batchUpdateTags([...selected], t);
                setSelected(new Set());
                refresh();
              }}
              className="rounded bg-sky-700 px-2 py-1 text-xs hover:bg-sky-600"
            >
              设标签
            </button>
            <button
              onClick={async () => {
                if (!confirm(`确定删除 ${selected.size} 条素材吗？可在设置页回收站还原。`)) return;
                await batchDeleteLibrary([...selected]);
                setSelected(new Set());
                refresh();
              }}
              className="rounded bg-red-900/60 px-2 py-1 text-xs text-red-300 hover:bg-red-800"
            >
              删除
            </button>
            <button onClick={() => setSelected(new Set())} className="text-xs text-neutral-400 hover:underline">
              取消选择
            </button>
          </div>
        )}

        {items.length === 0 && (
          <p className="mt-16 text-center text-sm text-neutral-500">
            素材库是空的 —— 复制任意文本/图片，捕获后会出现在右上角捕获列表，点击即可收藏
          </p>
        )}

        {items.map((it) => (
          <div key={it.id} className="group rounded-lg border border-neutral-800 bg-neutral-900/60 p-3">
            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={selected.has(it.id)}
                onChange={() => toggleSel(it.id)}
                className="mt-1 accent-emerald-600"
              />
              <button
                onClick={async () => { await toggleLibraryPin(it.id); refresh(); }}
                className={`text-sm ${it.pinned ? "text-amber-400" : "text-neutral-600 hover:text-amber-400"}`}
                title="置顶"
              >
                ★
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-neutral-500">{it.kind === "image" ? "🖼 图片" : "📄 文本"}</p>
                {it.kind === "text" ? (
                  <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-sm">{it.textContent}</p>
                ) : (
                  <LibraryImageThumb relPath={it.imagePath} />
                )}
                {/* 标签行：点击 # 标签筛选；铅笔改标签 */}
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {(it.tags ?? "").split(",").filter((t) => t.trim()).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTagFilter(t.trim())}
                      className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-sky-300 hover:bg-neutral-700"
                    >
                      #{t.trim()}
                    </button>
                  ))}
                  <input
                    defaultValue={it.tags ?? ""}
                    placeholder="加标签，逗号分隔"
                    onBlur={(e) => {
                      if (e.target.value !== (it.tags ?? "")) setTags(it, e.target.value);
                    }}
                    onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                    className="w-40 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-[10px] outline-none focus:border-sky-600"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1 opacity-0 transition group-hover:opacity-100">
                <button onClick={() => insert(it)} className="rounded bg-emerald-700 px-2 py-0.5 text-xs hover:bg-emerald-600">
                  插入页面
                </button>
                <button
                  onClick={async () => { await deleteLibraryItem(it.id); refresh(); }}
                  className="rounded px-2 py-0.5 text-xs text-neutral-400 hover:text-red-400"
                >
                  删除
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
