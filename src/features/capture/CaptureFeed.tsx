import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { ClipboardItem } from "@/shared/types";
import { captureStatus, getClipboardItems, insertItemToPage } from "@/shared/api";

/// 右侧捕获流水：最新剪贴板内容，可直接插入页面
export default function CaptureFeed() {
  const [items, setItems] = useState<ClipboardItem[]>([]);
  const [status, setStatus] = useState<{ alive: boolean; lastError: string | null } | null>(null);

  const refresh = () => getClipboardItems(30).then(setItems).catch(console.error);
  useEffect(() => {
    refresh();
    captureStatus().then(setStatus).catch(console.error);
    const un = listen("clip-captured", () => refresh());
    return () => { un.then((f) => f()); };
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-neutral-800 px-3 py-2 text-xs font-semibold text-neutral-400">
        <span>剪贴板捕获</span>
        {status && (
          <span
            className={`text-[10px] font-normal ${status.alive ? "text-emerald-400" : "text-red-400"}`}
            title={status.lastError ?? undefined}
          >
            {status.alive ? "● 运行中" : "○ 已停止"}
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {items.map((it) => (
          <div key={it.id} className="group mb-1.5 rounded border border-neutral-800/70 p-2">
            <p className="line-clamp-3 break-words text-xs text-neutral-300">
              {it.kind === "text"
                ? it.textContent
                : `[${it.kind}]`}
            </p>
            <div className="mt-1 flex gap-2 opacity-0 transition group-hover:opacity-100">
              <button
                onClick={() =>
                  insertItemToPage({ clipboardItemId: it.id, pageId: window.__clipcraftActivePageId! })
                    .catch(console.error)
                }
                className="text-[10px] text-emerald-400 hover:underline"
              >
                插入
              </button>
              <span className="text-[10px] text-neutral-600">
                {new Date(it.createdAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="p-2 text-xs text-neutral-600">暂无捕获内容</p>}
      </div>
    </div>
  );
}
