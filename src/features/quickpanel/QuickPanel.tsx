import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getClipboardItems, pasteClipboardItem, resolveAssetPath } from "@/shared/api";
import type { ClipboardItem } from "@/shared/types";
import { convertFileSrc } from "@tauri-apps/api/core";

/**
 * 快速面板（Alt+Shift+V 唤起的独立窗口）：
 * 列出最近捕获，回车或点击 = 写回剪贴板 + 向上一个应用模拟 Ctrl+V。
 */
export default function QuickPanel() {
  const [items, setItems] = useState<ClipboardItem[]>([]);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const list = await getClipboardItems(30);
    setItems(list);
  };

  useEffect(() => {
    load().catch(console.error);
    const un = listen("clip-captured", () => load().catch(console.error));
    inputRef.current?.focus();
    return () => { un.then((f) => f()); };
  }, []);

  useEffect(() => {
    // 图片缩略图路径
    for (const it of items) {
      if (it.kind === "image" && it.imagePath && !thumbs[it.id]) {
        resolveAssetPath(it.imagePath).then((abs) =>
          setThumbs((t) => ({ ...t, [it.id]: abs })),
        ).catch(console.error);
      }
    }
  }, [items, thumbs]);

  const filtered = items.filter((i) => {
    if (!query) return true;
    return (i.textContent ?? "").toLowerCase().includes(query.toLowerCase());
  });

  useEffect(() => { setActive(0); }, [query]);

  const doPaste = async (id: string) => {
    await pasteClipboardItem(id); // 后端会隐藏本窗口 → 焦点回到上一个应用 → Ctrl+V
    setQuery("");
    window.close?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && filtered[active]) { e.preventDefault(); doPaste(filtered[active].id); }
    else if (e.key === "Escape") { getCurrentWindow().hide(); }
  };

  return (
    <div className="flex h-screen flex-col bg-neutral-950/95 text-neutral-100">
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="搜索剪贴板…  ↑↓ 选择  Enter 粘贴  Esc 关闭"
        className="border-b border-neutral-800 bg-transparent px-4 py-3 text-sm outline-none"
        autoFocus
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <p className="p-4 text-xs text-neutral-500">没有匹配的剪贴板内容</p>
        )}
        {filtered.map((it, i) => (
          <button
            key={it.id}
            onClick={() => doPaste(it.id)}
            onMouseEnter={() => setActive(i)}
            className={`block w-full px-4 py-2 text-left text-xs ${i === active ? "bg-emerald-800/60" : "hover:bg-neutral-800"}`}
          >
            {it.kind === "image" ? (
              thumbs[it.id] ? (
                <img src={convertFileSrc(thumbs[it.id].replace(/images\//, "images/thumbs/"))} alt="" className="max-h-16 rounded border border-neutral-800" />
              ) : (
                <span className="text-neutral-500">🖼 图片</span>
              )
            ) : (
              <span className="line-clamp-2 whitespace-pre-wrap break-all text-neutral-200">
                {it.textContent || "（空）"}
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="border-t border-neutral-800 px-4 py-1 text-[10px] text-neutral-600">
        选择条目后自动写入剪贴板并粘贴到上一个应用
      </p>
    </div>
  );
}
