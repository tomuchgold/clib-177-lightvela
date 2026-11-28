import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useState } from "react";
import type { Block } from "@/shared/types";
import { resolveAssetPath } from "@/shared/api";
import { convertFileSrc } from "@tauri-apps/api/core";

interface Props {
  block: Block;
  onTextSave: (content: string) => Promise<void>;
  onDelete: () => Promise<void>;
}

export default function BlockRow({ block, onTextSave, onDelete }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });
  const [editing, setEditing] = useState(block.kind === "text" && !block.content);
  const [draft, setDraft] = useState(block.content ?? "");
  const [absPath, setAbsPath] = useState<string | null>(null);

  useEffect(() => {
    if (!block.imagePath) return;
    resolveAssetPath(block.imagePath).then(setAbsPath).catch(console.error);
  }, [block.imagePath]);

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative my-2 rounded-lg border border-neutral-800 bg-neutral-900/60 ${isDragging ? "opacity-50" : ""}`}
    >
      {/* 拖拽把手 */}
      <button
        {...attributes}
        {...listeners}
        className="absolute left-1 top-2 cursor-grab px-1 text-neutral-600 opacity-0 group-hover:opacity-100"
        title="拖拽排序"
      >
        ⠿
      </button>
      <button
        onClick={onDelete}
        className="absolute right-2 top-2 text-neutral-600 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
        title="删除块"
      >
        ✕
      </button>

      <div className="px-4 py-3 pl-7">
        {block.kind === "text" && (
          editing ? (
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={async () => {
                await onTextSave(draft);
                setEditing(false);
              }}
              className="min-h-24 w-full resize-y rounded bg-neutral-800 p-2 text-sm outline-none"
            />
          ) : (
            <p
              onDoubleClick={() => setEditing(true)}
              className="whitespace-pre-wrap break-words text-sm text-neutral-100"
            >
              {block.content || <span className="text-neutral-500">（双击编辑文本）</span>}
            </p>
          )
        )}

        {block.kind === "image" && absPath && (
          <img src={convertFileSrc(absPath)} alt="" className="max-h-80 max-w-full rounded" />
        )}

        {block.kind === "delimiter" && <hr className="border-dashed border-neutral-600" />}
      </div>
    </div>
  );
}
