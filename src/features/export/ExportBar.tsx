import { save } from "@tauri-apps/plugin-dialog";
import { copyPageToClipboard, exportPageHtml } from "@/shared/api";

interface Props {
  pageId: string | null;
}

declare global {
  interface Window {
    __clipcraftActivePageId?: string | null;
  }
}

export default function ExportBar({ pageId }: Props) {
  window.__clipcraftActivePageId = pageId;

  const doExportHtml = async () => {
    if (!pageId) return;
    const path = await save({
      title: "导出 HTML",
      defaultPath: "clipcraft.html",
      filters: [{ name: "HTML", extensions: ["html"] }],
    });
    if (!path) return;
    await exportPageHtml(pageId, path);
  };

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={async () => {
          if (!pageId) return;
          await copyPageToClipboard(pageId);
        }}
        className="rounded border border-neutral-700 px-3 py-1 text-xs hover:bg-neutral-800"
        title="把整页内容复制回剪贴板"
      >
        复制整页
      </button>
      <button
        onClick={doExportHtml}
        className="rounded border border-emerald-700 bg-emerald-700/30 px-3 py-1 text-xs text-emerald-300 hover:bg-emerald-700/50"
      >
        导出 HTML
      </button>
      <span className="text-[10px] text-neutral-600" title="PDF 导出将在后续版本接入 WebView 打印">
        导出 PDF（开发中）
      </span>
    </div>
  );
}
