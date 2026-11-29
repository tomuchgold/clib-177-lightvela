// 与 Rust 领域模型对应的 TS 类型

export interface ClipboardItem {
  id: string;
  kind: "text" | "image" | "file_list";
  textContent: string | null;
  imagePath: string | null;
  imageHash: string | null;
  sourceApp: string | null;
  charCount: number | null;
  contentHash: string;
  createdAt: string;
}

export interface LibraryItem {
  id: string;
  itemId: string;
  title: string | null;
  kind: "text" | "image";
  textContent: string | null;
  imagePath: string | null;
  preview: string | null;
  pinned: boolean;
  pinnedOrder: number | null;
  tags: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Page {
  id: string;
  title: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type BlockKind = "text" | "image" | "delimiter";

export interface Block {
  id: string;
  pageId: string;
  kind: BlockKind;
  content: string | null;
  imagePath: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  sortOrder: number;
  rotation: number;
  scale: number;
  createdAt: string;
  updatedAt: string;
}
