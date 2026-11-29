import { useEffect, useRef, useState } from "react";
import { searchAll } from "@/shared/api";

interface Props {
  onClose: () => void;
  onGotoPage: (pageId: string) => void;
}

export default function SearchModal({ onClose, onGotoPage }: Props) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ pages: { blockId: string; pageId: string; pageTitle: string; snippet: string }[]; library: { id: string; label: string; kind: string }[] } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    if (!query.trim()) { setResult(null); return; }
    const t = setTimeout(() => {
      searchAll(query).then(setResult).catch(console.error);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24" onClick={onClose}>
      <div
        className="w-[560px] rounded-xl border border-neutral-700 bg-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
          placeholder="搜索所有页面的文字与素材库…"
          className="w-full rounded-t-xl border-b border-neutral-800 bg-transparent px-4 py-3 text-sm outline-none"
        />
        <div className="max-h-80 overflow-y-auto p-2">
          {!result && <p className="px-2 py-3 text-xs text-neutral-600">输入关键词，稍候即出结果</p>}
          {result && result.pages.length === 0 && result.library.length === 0 && (
            <p className="px-2 py-3 text-xs text-neutral-600">没有匹配内容</p>
          )}
          {result && result.pages.length > 0 && (
            <>
              <p className="px-2 pb-1 pt-2 text-[10px] font-bold text-neutral-500">页面</p>
              {result.pages.map((p) => (
                <button
                  key={p.blockId}
                  onClick={() => { onGotoPage(p.pageId); onClose(); }}
                  className="block w-full rounded px-2 py-2 text-left hover:bg-neutral-800"
                >
                  <span className="text-[11px] font-semibold text-emerald-400">{p.pageTitle}</span>
                  <p className="line-clamp-2 text-xs text-neutral-300">{p.snippet}</p>
                </button>
              ))}
            </>
          )}
          {result && result.library.length > 0 && (
            <>
              <p className="px-2 pb-1 pt-2 text-[10px] font-bold text-neutral-500">素材库</p>
              {result.library.map((l) => (
                <div key={l.id} className="block w-full rounded px-2 py-1.5 hover:bg-neutral-800">
                  <span className={`mr-2 rounded px-1 text-[9px] ${l.kind === "image" ? "bg-blue-900/60 text-blue-300" : "bg-neutral-800 text-neutral-400"}`}>
                    {l.kind === "image" ? "图" : "文"}
                  </span>
                  <span className="text-xs text-neutral-300">{l.label}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
