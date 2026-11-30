import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { Block, Page } from "@/shared/types";
import {
  deleteBlock,
  deletePage,
  insertDelimiter,
  insertTextBlock,
  listBlocks,
  mergeBlocks,
  moveBlockToPage,
  movePage,
  renamePage,
  reorderBlocks,
  updateBlockText,
} from "@/shared/api";
import BlockRow from "./components/BlockRow";
import PageTabs from "./components/PageTabs";

// 3×3 表格模板（TSV，前端渲染为可编辑表格）
const TABLE_TEMPLATE = "\t列A\t列B\t列C\n行1\t\t\t\n行2\t\t\t\n行3\t\t\t";

interface Props {
  pages: Page[];
  activePageId: string | null;
  onSelectPage: (id: string) => void;
  onNewPage: () => void;
  onPagesChanged: () => void;
}

export default function ComposeView({ pages, activePageId, onSelectPage, onNewPage, onPagesChanged }: Props) {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [selBlocks, setSelBlocks] = useState<Set<string>>(new Set());
  const toggleBlockSel = (id: string) =>
    setSelBlocks((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!activePageId) { setBlocks([]); setSelBlocks(new Set()); return; }
    setSelBlocks(new Set());
    listBlocks(activePageId).then(setBlocks).catch(console.error);
    // 后端在任何插入（素材库/捕获列表）后都会 emit blocks-changed，页面 id 作为 payload
    const unTauri = listen<string>("blocks-changed", (e) => {
      if (e.payload === activePageId)
        listBlocks(activePageId).then(setBlocks).catch(console.error);
    });
    const handler = (e: Event) => {
      if ((e as CustomEvent).detail === activePageId)
        listBlocks(activePageId).then(setBlocks).catch(console.error);
    };
    window.addEventListener("clipcraft:blocks-changed", handler);
    return () => {
      unTauri.then((f) => f());
      window.removeEventListener("clipcraft:blocks-changed", handler);
    };
  }, [activePageId]);

  const persistOrder = async (next: Block[]) => {
    setBlocks(next);
    if (!activePageId) return;
    await reorderBlocks(activePageId, next.map((b) => b.id));
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIdx = blocks.findIndex((b) => b.id === active.id);
    const newIdx = blocks.findIndex((b) => b.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    persistOrder(arrayMove(blocks, oldIdx, newIdx)).catch(console.error);
  };

  const addDelimiter = async () => {
    if (!activePageId) return;
    await insertDelimiter(activePageId);
    const list = await listBlocks(activePageId);
    setBlocks(list);
  };

  const activePage = pages.find((p) => p.id === activePageId);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageTabs
        pages={pages}
        activePageId={activePageId}
        onSelect={onSelectPage}
        onNew={onNewPage}
        onRename={async (id, title) => {
          await renamePage(id, title);
          onPagesChanged();
        }}
        onMove={async (id, delta) => {
          await movePage(id, delta);
          onPagesChanged();
        }}
        onDelete={async (id) => {
          await deletePage(id);
          onPagesChanged();
        }}
      />

      {activePage ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-8 py-4">
          <div className="mx-auto max-w-3xl">
            <div className="mb-3 flex justify-end gap-2">
              {selBlocks.size >= 2 && (
                <>
                  <button
                    onClick={async () => {
                      const next = await mergeBlocks([...selBlocks]);
                      setSelBlocks(new Set());
                      if (next.length > 0) setBlocks(next);
                      else if (activePageId) setBlocks(await listBlocks(activePageId));
                    }}
                    className="rounded border border-sky-600 bg-sky-600/30 px-3 py-1 text-xs text-sky-300 hover:bg-sky-600/50"
                    title="把选中的文本块按顺序合并成一块（用空行分隔）"
                  >
                    合并选中 {selBlocks.size} 块
                  </button>
                  <button
                    onClick={() => setSelBlocks(new Set())}
                    className="rounded border border-neutral-700 px-3 py-1 text-xs text-neutral-400 hover:bg-neutral-800"
                  >
                    取消选择
                  </button>
                </>
              )}
              <button
                onClick={async () => {
                  if (!activePageId) return;
                  await insertTextBlock(activePageId, TABLE_TEMPLATE);
                  setBlocks(await listBlocks(activePageId));
                }}
                className="rounded border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800"
              >
                ＋ 表格
              </button>
              <button
                onClick={addDelimiter}
                className="rounded border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800"
              >
                ＋ 分隔线
              </button>
            </div>
            {blocks.length === 0 && (
              <p className="mt-20 text-center text-sm text-neutral-500">
                页面还是空的 —— 去素材库把内容插入进来，或复制点东西让剪贴板捕获开始工作
              </p>
            )}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                {blocks.map((b) => (
                  <BlockRow
                    key={b.id}
                    block={b}
                    selected={selBlocks.has(b.id)}
                    onToggleSelect={() => toggleBlockSel(b.id)}
                    otherPages={pages.filter((p) => p.id !== activePageId).map((p) => ({ id: p.id, title: p.title }))}
                    onMoveToPage={async (targetPageId) => {
                      await moveBlockToPage(b.id, targetPageId);
                      if (activePageId) setBlocks(await listBlocks(activePageId));
                      onPagesChanged();
                    }}
                    onTextSave={async (blockId, content) => {
                      await updateBlockText(blockId, content);
                      setBlocks((cur) => cur.map((x) => (x.id === blockId ? { ...x, content } : x)));
                    }}
                    onDelete={async () => {
                      await deleteBlock(b.id);
                      if (activePageId) setBlocks(await listBlocks(activePageId));
                    }}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-neutral-500">
          还没有页面，点击「新建页面」开始创作
        </div>
      )}
    </div>
  );
}
