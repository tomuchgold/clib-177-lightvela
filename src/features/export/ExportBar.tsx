import { save } from "@tauri-apps/plugin-dialog";
import { copyPageToClipboard, exportPageHtml, exportPageMarkdown, exportPagePdf, exportPageSlides, previewPage } from "@/shared/api";

interface Props {
  pageId: string | null;
}

declare global {
  interface Window {
    __clipcraftActivePageId?: string | null;
    __clipcraftActiveBlockSort?: number | null;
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

  const doExportPdf = async () => {
    if (!pageId) return;
    // 打开打印视图窗口，自动唤起系统打印对话框，选择「另存为 PDF」
    await exportPagePdf(pageId, "unused");
  };

  const doExportSlides = async () => {
    if (!pageId) return;
    const path = await save({
      title: "导出幻灯片 HTML",
      defaultPath: "clipvela-slides.html",
      filters: [{ name: "HTML", extensions: ["html"] }],
    });
    if (!path) return;
    await exportPageSlides(pageId, path);
    alert(`幻灯片已保存到：\n${path}\n\n用浏览器打开即可放映（←→ 翻页，F11 全屏）。`);
  };

  const doExportMd = async () => {
    if (!pageId) return;
    const path = await save({
      title: "导出 Markdown",
      defaultPath: "clipcraft.md",
      filters: [{ name: "Markdown", extensions: ["md"] }],
    });
    if (!path) return;
    await exportPageMarkdown(pageId, path);
    alert("已导出 Markdown。注意：图片是相对路径引用，如需在其他机器显示，请把应用数据目录里的 images/ 一并拷贝到 md 文件旁边。");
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
      <button
        onClick={doExportMd}
        className="rounded border border-teal-700 bg-teal-700/30 px-3 py-1 text-xs text-teal-300 hover:bg-teal-700/50"
        title="导出 .md 文件（文本源码 + 图片相对路径）"
      >
        导出 MD
      </button>
      <button
        onClick={async () => {
          if (!pageId) return;
          await previewPage(pageId);
        }}
        className="rounded border border-neutral-600 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800"
        title="打开排版预览窗口（不弹打印对话框）"
      >
        预览
      </button>
      <button
        onClick={doExportPdf}
        className="rounded border border-blue-700 bg-blue-700/30 px-3 py-1 text-xs text-blue-300 hover:bg-blue-700/50"
        title="打开打印视图，在系统打印对话框选择「另存为 PDF」"
      >
        导出 PDF
      </button>
      <button
        onClick={doExportSlides}
        className="rounded border border-amber-700 bg-amber-700/30 px-3 py-1 text-xs text-amber-300 hover:bg-amber-700/50"
        title="导出为 reveal.js 幻灯片 HTML：每个块 = 一张幻灯片，浏览器全屏放映（←→ 翻页）"
      >
        导出幻灯片
      </button>
    </div>
  );
}
