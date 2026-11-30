import { useState } from "react";
import type { Page } from "@/shared/types";

interface Props {
  pages: Page[];
  activePageId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onMove: (id: string, delta: number) => Promise<void>;
}

export default function PageTabs({ pages, activePageId, onSelect, onNew, onRename, onDelete, onMove }: Props) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  return (
    <div className="flex items-center gap-1 border-b border-neutral-800 px-4 py-1.5">
      {pages.map((p) => (
        <div
          key={p.id}
          className={`group flex items-center rounded px-2 py-1 text-xs ${p.id === activePageId ? "bg-neutral-800 text-white" : "text-neutral-400 hover:bg-neutral-900"}`}
        >
          {renamingId === p.id ? (
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={async () => {
                if (draft.trim()) await onRename(p.id, draft.trim());
                setRenamingId(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-28 rounded bg-neutral-700 px-1 outline-none"
            />
          ) : (
            <button
              onClick={() => onSelect(p.id)}
              onDoubleClick={() => { setRenamingId(p.id); setDraft(p.title); }}
              title="双击重命名"
            >
              {p.title}
            </button>
          )}
          <button
            onClick={() => onMove(p.id, -1)}
            className="hidden text-neutral-500 hover:text-sky-400 group-hover:block"
            title="左移"
          >
            ◀
          </button>
          <button
            onClick={() => onMove(p.id, 1)}
            className="hidden text-neutral-500 hover:text-sky-400 group-hover:block"
            title="右移"
          >
            ▶
          </button>
          <button
            onClick={() => onDelete(p.id)}
            className="ml-1 hidden text-neutral-500 hover:text-red-400 group-hover:block"
            title="删除页面"
          >
            ✕
          </button>
        </div>
      ))}
      <button onClick={onNew} className="rounded px-2 py-1 text-xs text-emerald-400 hover:bg-neutral-800">
        ＋ 新建页面
      </button>
    </div>
  );
}
