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
  const [toast, setToast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setItems(await listLibrary(query));
  }, [query]);

  useEffect(() => { refresh().catch(console.error); }, [refresh]);
  useEffect(() => {
    const handler = () => refresh().catch(console.error);
    window.addEventListener("clipcraft:refresh-library", handler);
    return () => window.removeEventListener("clipcraft:refresh-library", handler);
  }, [refresh]);

  const insert = async (item: LibraryItem) => {
    if (!activePageId) { setToast("请先创建并选择一个页面"); return; }
    await insertItemToPage({ libraryItemId: item.id, pageId: activePageId });
    setToast("已插入页面");
    onGotoCompose();
    window.dispatchEvent(new CustomEvent("clipcraft:blocks-changed", { detail: activePageId }));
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

        {toast && <div className="rounded bg-emerald-900/60 px-3 py-2 text-xs">{toast}</div>}

        {items.length === 0 && (
          <p className="mt-16 text-center text-sm text-neutral-500">
            素材库是空的 —— 复制任意文本/图片，捕获后会出现在右上角捕获列表，点击即可收藏
          </p>
        )}

        {items.map((it) => (
          <div key={it.id} className="group rounded-lg border border-neutral-800 bg-neutral-900/60 p-3">
            <div className="flex items-start gap-2">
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
