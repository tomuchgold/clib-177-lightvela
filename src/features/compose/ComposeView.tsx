import { useEffect, useState } from "react";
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
  listBlocks,
  renamePage,
  reorderBlocks,
  updateBlockText,
} from "@/shared/api";
import BlockRow from "./components/BlockRow";
import PageTabs from "./components/PageTabs";

interface Props {
  pages: Page[];
  activePageId: string | null;
  onSelectPage: (id: string) => void;
  onNewPage: () => void;
  onPagesChanged: () => void;
}

export default function ComposeView({ pages, activePageId, onSelectPage, onNewPage, onPagesChanged }: Props) {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!activePageId) { setBlocks([]); return; }
    listBlocks(activePageId).then(setBlocks).catch(console.error);
    const handler = (e: Event) => {
      if ((e as CustomEvent).detail === activePageId)
        listBlocks(activePageId).then(setBlocks).catch(console.error);
    };
    window.addEventListener("clipcraft:blocks-changed", handler);
    return () => window.removeEventListener("clipcraft:blocks-changed", handler);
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
        onDelete={async (id) => {
          await deletePage(id);
          onPagesChanged();
        }}
      />

      {activePage ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-8 py-4">
          <div className="mx-auto max-w-3xl">
            <div className="mb-3 flex justify-end">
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
                    onTextSave={async (content) => {
                      await updateBlockText(b.id, content);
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
