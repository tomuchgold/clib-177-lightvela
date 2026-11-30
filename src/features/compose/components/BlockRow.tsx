import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState } from "react";
import type { Block } from "@/shared/types";
import { resolveAssetPath, updateBlockTransform } from "@/shared/api";
import ImageEditor from "./ImageEditor";
import { renderMarkdownLite } from "@/shared/md";
import { convertFileSrc } from "@tauri-apps/api/core";

interface Props {
  block: Block;
  onTextSave: (blockId: string, content: string) => Promise<void>;
  onDelete: () => Promise<void>;
  selected?: boolean;
  onToggleSelect?: () => void;
  otherPages?: { id: string; title: string }[];
  onMoveToPage?: (pageId: string) => void;
}

// 文本工具：纯前端内存操作，改完一键写回
const TEXT_TOOLS: { label: string; title: string; fn: (s: string) => string }[] = [
  { label: "去重行", title: "删除重复的行", fn: (s) => [...new Set(s.split("\n"))].join("\n") },
  { label: "排序行", title: "按行排序", fn: (s) => s.split("\n").sort().join("\n") },
  { label: "去空行", title: "删除空行", fn: (s) => s.split("\n").filter((l) => l.trim()).join("\n") },
  { label: "修剪", title: "去掉首尾空白与行尾空格", fn: (s) => s.split("\n").map((l) => l.trimEnd()).join("\n").trim() },
  { label: "A", title: "转大写", fn: (s) => s.toUpperCase() },
  { label: "a", title: "转小写", fn: (s) => s.toLowerCase() },
];

const TABLE_TEMPLATE = "\t列A\t列B\t列C\n行1\t\t\t\n行2\t\t\t\n行3\t\t\t";
void TABLE_TEMPLATE;

function isTable(content: string) {
  return content.includes("\t") && content.split("\n").length >= 2;
}

function TableView({ content, onSave }: { content: string; onSave: (c: string) => void }) {
  const [editing, setEditing] = useState(false);
  const rows = content.split("\n").map((r) => r.split("\t"));
  if (editing) {
    return (
      <textarea
        autoFocus
        value={content}
        onChange={(e) => onSave(e.target.value)}
        onBlur={() => setEditing(false)}
        className="min-h-32 w-full resize-y rounded bg-neutral-800 p-2 font-mono text-xs outline-none"
      />
    );
  }
  return (
    <div onDoubleClick={() => setEditing(true)} className="overflow-x-auto" title="双击编辑原始 TSV">
      <table className="w-full border-collapse text-xs">
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((c, j) => (
                <td
                  key={j}
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) => {
                    rows[i][j] = e.currentTarget.textContent ?? "";
                    onSave(rows.map((r) => r.join("\t")).join("\n"));
                  }}
                  className={`border border-neutral-700 px-2 py-1 ${i === 0 ? "bg-neutral-800 font-semibold" : ""}`}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function BlockRow({ block, onTextSave, onDelete, selected, onToggleSelect, otherPages, onMoveToPage }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });
  const [editing, setEditing] = useState(block.kind === "text" && !block.content);
  const [draft, setDraft] = useState(block.content ?? "");
  const [absPath, setAbsPath] = useState<string | null>(null);
  const [rotation, setRotation] = useState(block.rotation ?? 0);
  const [zoom, setZoom] = useState(block.scale ?? 1);
  const [showTools, setShowTools] = useState(false);
  const [showEditor, setShowEditor] = useState(false);

  useEffect(() => {
    if (!block.imagePath) return;
    resolveAssetPath(block.imagePath).then(setAbsPath).catch(console.error);
  }, [block.imagePath]);

  const applyTool = async (fn: (s: string) => string) => {
    const next = fn(block.content ?? "");
    setDraft(next);
    await onTextSave(block.id, next);
  };

  const taRef = useRef<HTMLTextAreaElement | null>(null);
  // 编辑态富文本按钮：给选中文本（或整个 draft）包裹 Markdown 语法
  const wrap = async (before: string, after: string, linePrefix = "") => {
    const ta = taRef.current;
    if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    const cur = draft;
    let next: string, caret: number;
    if (s === e) {
      // 无选中：整块处理（行前缀逐行加，包裹符加在首尾）
      if (linePrefix) {
        next = cur.split("\n").map((l) => (l.startsWith(linePrefix) ? l.slice(linePrefix.length) : linePrefix + l)).join("\n");
      } else {
        next = before + cur + after;
      }
      caret = next.length;
    } else {
      const sel = cur.slice(s, e);
      const wrapped = linePrefix
        ? sel.split("\n").map((l) => (l.startsWith(linePrefix) ? l.slice(linePrefix.length) : linePrefix + l)).join("\n")
        : before + sel + after;
      next = cur.slice(0, s) + wrapped + cur.slice(e);
      caret = s + wrapped.length;
    }
    setDraft(next);
    await onTextSave(block.id, next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(caret, caret);
    });
  };

  // 记录当前块位置：捕获面板"插入"会插到该块之前（点空白处/页面底部则追加末尾）
  const markActive = () => { window.__clipcraftActiveBlockSort = block.sortOrder; };

  return (
    <div
      ref={setNodeRef}
      onMouseDown={markActive}
      onFocusCapture={markActive}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative my-2 rounded-lg border bg-neutral-900/60 ${selected ? "border-sky-500" : "border-neutral-800"} ${isDragging ? "opacity-50" : ""}`}
    >
      {/* 勾选框（用于合并/批量操作） */}
      {onToggleSelect && (
        <input
          type="checkbox"
          checked={!!selected}
          onChange={onToggleSelect}
          className="absolute left-6 top-2 z-10 accent-sky-500 opacity-0 group-hover:opacity-100"
          title="选中块（可多选合并）"
        />
      )}
      {/* 移动到其他页面 */}
      {otherPages && otherPages.length > 0 && onMoveToPage && (
        <select
          value=""
          onChange={(e) => e.target.value && onMoveToPage(e.target.value)}
          className="absolute right-8 top-2 z-10 cursor-pointer rounded bg-neutral-800 px-1 py-0.5 text-[10px] text-neutral-300 opacity-0 outline-none group-hover:opacity-100"
          title="把此块移动到其他页面（追加到末尾）"
        >
          <option value="">移到页面…</option>
          {otherPages.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      )}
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

      {/* 工具条 */}
      {block.kind === "text" && (
        <div className="flex flex-wrap gap-1 px-4 pt-2 pl-7">
          <button
            onClick={() => setShowTools((v) => !v)}
            className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:bg-neutral-700"
            title="文本工具"
          >
            ⚙ 文本工具
          </button>
          {showTools &&
            TEXT_TOOLS.map((t) => (
              <button
                key={t.label}
                title={t.title}
                onClick={() => applyTool(t.fn)}
                className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:bg-emerald-800"
              >
                {t.label}
              </button>
            ))}
          {isTable(block.content ?? "") && (
            <span className="rounded bg-blue-900/50 px-1.5 py-0.5 text-[10px] text-blue-300">表格模式</span>
          )}
        </div>
      )}
      {block.kind === "image" && (
        <div className="flex gap-1 px-4 pt-2 pl-7">
          <button
            onClick={() => {
              const r = (rotation + 90) % 360;
              setRotation(r);
              updateBlockTransform(block.id, r, zoom).catch(console.error);
            }}
            className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:bg-neutral-700"
            title="旋转 90°（自动保存）"
          >
            ⟳ 旋转
          </button>
          <button
            onClick={() => {
              const z = Math.min(2, zoom + 0.25);
              setZoom(z);
              updateBlockTransform(block.id, rotation, z).catch(console.error);
            }}
            className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:bg-neutral-700"
            title="放大（自动保存）"
          >
            ＋
          </button>
          <button
            onClick={() => {
              const z = Math.max(0.25, zoom - 0.25);
              setZoom(z);
              updateBlockTransform(block.id, rotation, z).catch(console.error);
            }}
            className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:bg-neutral-700"
            title="缩小（自动保存）"
          >
            －
          </button>
          <span className="text-[10px] leading-5 text-neutral-600">{rotation}° ×{zoom}</span>
          <button
            onClick={() => setShowEditor(true)}
            className="rounded bg-sky-800 px-1.5 py-0.5 text-[10px] text-sky-200 hover:bg-sky-700"
            title="裁剪 / 画笔标注"
          >
            ✂️ 编辑图片
          </button>
        </div>
      )}

      <div className="px-4 py-3 pl-7">
        {block.kind === "text" && (
          editing ? (
            <>
              <div className="mb-1 flex flex-wrap gap-1">
                {([
                  { label: "B", t: "粗体 **…**", fn: () => wrap("**", "**") },
                  { label: "`", t: "行内代码 `…`", fn: () => wrap("`", "`") },
                  { label: "H1", t: "标题 #", fn: () => wrap("", "", "# ") },
                  { label: "H2", t: "小标题 ##", fn: () => wrap("", "", "## ") },
                  { label: "H3", t: "三级标题 ###", fn: () => wrap("", "", "### ") },
                ]).map((b) => (
                  <button
                    key={b.label}
                    onClick={b.fn}
                    title={b.t}
                    className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-200 hover:bg-emerald-800"
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <textarea
                ref={taRef}
                autoFocus
                value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={async () => {
                await onTextSave(block.id, draft);
                setEditing(false);
              }}
              className="min-h-24 w-full resize-y rounded bg-neutral-800 p-2 text-sm outline-none"
            />
            </>
          ) : isTable(block.content ?? "") ? (
            <TableView
              content={block.content ?? ""}
              onSave={(c) => onTextSave(block.id, c)}
            />
          ) : (
            <p
              onClick={() => setEditing(true)}
              className="cursor-text whitespace-pre-wrap break-words text-sm text-neutral-100"
              title="单击即可打字编辑（支持 # 标题 **粗体** `代码`）"
              dangerouslySetInnerHTML={
                block.content
                  ? { __html: renderMarkdownLite(block.content) }
                  : undefined
              }
            >
              {block.content ? undefined : <span className="text-neutral-500">（单击编辑文本）</span>}
            </p>
          )
        )}

        {block.kind === "image" && absPath && (
          <div className="flex justify-center overflow-hidden py-1">
            <img
              src={convertFileSrc(absPath)}
              alt=""
              className="max-w-full rounded transition"
              style={{ transform: `rotate(${rotation}deg) scale(${zoom})`, maxHeight: `${320 * zoom}px` }}
            />
          </div>
        )}

        {showEditor && (
          <ImageEditor block={block} onClose={() => setShowEditor(false)} onSaved={() => onTextSave(block.id, block.content ?? "")} />
        )}

        {block.kind === "delimiter" && <hr className="border-dashed border-neutral-600" />}
      </div>
    </div>
  );
}
