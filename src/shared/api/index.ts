import { invoke } from "@tauri-apps/api/core";
import type { Block, ClipboardItem, LibraryItem, Page } from "@/shared/types";

// capture
export const getClipboardItems = (limit = 100) =>
  invoke<ClipboardItem[]>("get_clipboard_items", { limit });
export const clearClipboardItem = (id: string) =>
  invoke<void>("clear_clipboard_item", { id });

export const captureStatus = () =>
  invoke<{ alive: boolean; lastError: string | null }>("capture_status");

// library
export const listLibrary = (query = "") =>
  invoke<LibraryItem[]>("list_library", { query });
export const saveCurrentClipboardToLibrary = () =>
  invoke<LibraryItem>("save_current_clipboard_to_library");
export const saveClipboardItemToLibrary = (itemId: string, title?: string) =>
  invoke<LibraryItem>("save_clipboard_item_to_library", { itemId, title });
export const toggleLibraryPin = (id: string) =>
  invoke<boolean>("toggle_library_pin", { id });
export const renameLibraryItem = (id: string, title: string) =>
  invoke<void>("rename_library_item", { id, title });
export const deleteLibraryItem = (id: string) =>
  invoke<void>("delete_library_item", { id });

// compose
export const listPages = () => invoke<Page[]>("list_pages");
export const createPage = (title?: string) =>
  invoke<Page>("create_page", { title });
export const renamePage = (id: string, title: string) =>
  invoke<void>("rename_page", { id, title });
export const deletePage = (id: string) => invoke<void>("delete_page", { id });
export const listBlocks = (pageId: string) =>
  invoke<Block[]>("list_blocks", { pageId });
export const insertDelimiter = (pageId: string, position?: number) =>
  invoke<Block>("insert_delimiter", { pageId, position });
export const insertTextBlock = (pageId: string, content: string) =>
  invoke<Block>("insert_text_block", { pageId, content });
export const updateBlockText = (blockId: string, content: string) =>
  invoke<void>("update_block_text", { blockId, content });
export const deleteBlock = (blockId: string) =>
  invoke<void>("delete_block", { blockId });
export const updateBlockTransform = (blockId: string, rotation: number, scale: number) =>
  invoke<void>("update_block_transform", { blockId, rotation, scale });
export const reorderBlocks = (pageId: string, blockIds: string[]) =>
  invoke<void>("reorder_blocks", { pageId, blockIds });
// bridge
export const insertItemToPage = (args: {
  libraryItemId?: string;
  clipboardItemId?: string;
  pageId: string;
  position?: number;
}) =>
  invoke<Block>("insert_item_to_page", {
    libraryItemId: args.libraryItemId ?? null,
    clipboardItemId: args.clipboardItemId ?? null,
    pageId: args.pageId,
    position: args.position ?? null,
  });
export const resolveAssetPath = (relPath: string) =>
  invoke<string>("resolve_asset_path", { relPath });
export const copyPageToClipboard = (pageId: string) =>
  invoke<string>("copy_page_to_clipboard", { pageId });
export const exportPageHtml = (pageId: string, outPath: string) =>
  invoke<string>("export_page_html", { pageId, outPath });
export const exportPagePdf = (pageId: string, outPath: string) =>
  invoke<string>("export_page_pdf", { pageId, outPath });
export const exportPageSlides = (pageId: string, outPath: string) =>
  invoke<string>("export_page_slides", { pageId, outPath });
export const searchAll = (query: string) =>
  invoke<{ pages: { blockId: string; pageId: string; pageTitle: string; snippet: string }[]; library: { id: string; label: string; kind: string }[] }>("search_all", { query });
export const pasteClipboardItem = (itemId: string) =>
  invoke<string>("paste_clipboard_item", { itemId });
export const updateLibraryTags = (id: string, tags: string) =>
  invoke<void>("update_library_tags", { id, tags });

// trash & batch
export const listTrash = () =>
  invoke<{ pages: { id: string; title: string; updatedAt: string }[]; library: { id: string; title: string | null; kind: string; updatedAt: string }[] }>("list_trash");
export const restorePage = (id: string) => invoke<void>("restore_page", { id });
export const restoreLibraryItem = (id: string) =>
  invoke<void>("restore_library_item", { id });
export const batchDeleteLibrary = (ids: string[]) =>
  invoke<number>("batch_delete_library", { ids });
export const batchInsertLibrary = (ids: string[], pageId: string) =>
  invoke<number>("batch_insert_library", { ids, pageId });
export const batchUpdateTags = (ids: string[], tags: string) =>
  invoke<number>("batch_update_tags", { ids, tags });
export const previewPage = (pageId: string) =>
  invoke<string>("preview_page", { pageId });
export const exportPageMarkdown = (pageId: string, outPath: string) =>
  invoke<string>("export_page_markdown", { pageId, outPath });
export const movePage = (id: string, delta: number) =>
  invoke<void>("move_page", { id, delta });
export const mergeBlocks = (blockIds: string[]) =>
  invoke<Block[]>("merge_blocks", { blockIds });
export const moveBlockToPage = (blockId: string, targetPageId: string) =>
  invoke<void>("move_block_to_page", { blockId, targetPageId });
export const readBlockImageBase64 = (blockId: string) =>
  invoke<string>("read_block_image_base64", { blockId });
export const saveBlockImageEdit = (blockId: string, dataUrl: string) =>
  invoke<Block>("save_block_image_edit", { blockId, dataUrl });


// settings
export const getSetting = (key: string) =>
  invoke<string | null>("get_setting", { key });
export const setSetting = (key: string, value: string) =>
  invoke<void>("set_setting", { key, value });

// backups
export const listDbBackups = () =>
  invoke<{ filename: string; size: number; modified: number }[]>("list_db_backups");
export const restoreDbBackup = (filename: string) =>
  invoke<string>("restore_db_backup", { filename });
