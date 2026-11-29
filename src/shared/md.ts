// Markdown 子集渲染（与后端导出 render_markdown_lite 对应）：
// # 标题、**粗体**、`行内代码`、- / 1. 列表、> 引用、[文字](url) 链接。
// 先整体转义再替换，天然防注入。
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(s: string): string {
  return s
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

/** 渲染为可直接注入 innerHTML 的 HTML 片段（已转义源文本） */
export function renderMarkdownLite(text: string): string {
  const out: string[] = [];
  let inUl = false;
  let inOl = false;
  const close = () => {
    if (inUl) { out.push("</ul>"); inUl = false; }
    if (inOl) { out.push("</ol>"); inOl = false; }
  };
  for (const raw of text.split("\n")) {
    const esc = escapeHtml(raw).trim();
    // 无序列表
    const ulMatch = esc.match(/^[-*] (.+)$/);
    if (ulMatch) {
      if (!inUl) { close(); out.push("<ul>"); inUl = true; }
      out.push(`<li>${inline(ulMatch[1])}</li>`);
      continue;
    }
    // 引用
    if (esc.startsWith("> ")) {
      close();
      out.push(`<blockquote class="border-l-2 border-neutral-500 pl-2 text-neutral-300">${inline(esc.slice(2))}</blockquote>`);
      continue;
    }
    // 有序列表
    const olMatch = esc.match(/^\d+\. (.+)$/);
    if (olMatch) {
      if (!inOl) { close(); out.push("<ol>"); inOl = true; }
      out.push(`<li>${inline(olMatch[1])}</li>`);
      continue;
    }
    close();
    if (esc.startsWith("# ")) out.push(`<h2 class="text-lg font-bold mt-1">${inline(esc.slice(2))}</h2>`);
    else if (esc.startsWith("## ")) out.push(`<h3 class="text-base font-bold mt-1">${inline(esc.slice(3))}</h3>`);
    else if (esc.startsWith("### ")) out.push(`<h4 class="text-sm font-bold mt-1">${inline(esc.slice(4))}</h4>`);
    else if (esc === "```") continue;
    else out.push(inline(esc) + "<br/>");
  }
  close();
  return out.join("");
}
