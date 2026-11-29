// Markdown 子集渲染（与后端导出 render_markdown_lite 对应）：
// # / ## / ### 标题、**粗体**、`行内代码`。先整体转义再替换，天然防注入。
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(s: string): string {
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

/** 渲染为可直接注入 innerHTML 的 HTML 片段（已转义源文本） */
export function renderMarkdownLite(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const esc = escapeHtml(line);
      if (esc.startsWith("# ")) return `<h2 class="text-lg font-bold mt-1">${inline(esc.slice(2))}</h2>`;
      if (esc.startsWith("## ")) return `<h3 class="text-base font-bold mt-1">${inline(esc.slice(3))}</h3>`;
      if (esc.startsWith("### ")) return `<h4 class="text-sm font-bold mt-1">${inline(esc.slice(4))}</h4>`;
      return inline(esc);
    })
    .join("<br/>");
}
