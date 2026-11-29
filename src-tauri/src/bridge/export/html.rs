use std::path::Path;

use async_trait::async_trait;
use base64::Engine;

use crate::db::error::{AppError, AppResult};
use crate::db::Db;

use super::{build_page_doc, DocItem, Exporter};

pub struct HtmlExporter;

#[async_trait]
impl Exporter for HtmlExporter {
    fn format_name(&self) -> &'static str {
        "html"
    }

    async fn export(&self, db: &Db, page_id: &str, out_path: &Path) -> AppResult<()> {
        let doc = build_page_doc(db, page_id).await?;
        let mut body = String::new();
        for item in &doc.items {
            match item {
                DocItem::Text(t) => {
                    body.push_str(&format!(
                        "<p>{}</p>\n",
                        render_markdown_lite(t)
                    ));
                }
                DocItem::Image { abs_path, width, rotation, scale, .. } => {
                    let bytes = std::fs::read(abs_path)?;
                    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                    let w = match width {
                        Some(w) if *w > 0 => format!("width:{}px;", w),
                        _ => String::new(),
                    };
                    body.push_str(&format!(
                        "<img src=\"data:image/png;base64,{b64}\" style=\"{w}max-width:100%;transform:rotate({rot}deg) scale({s});\" alt=\"\"/>\n",
                        rot = rotation, s = scale
                    ));
                }
                DocItem::Delimiter => {
                    body.push_str("<hr/>\n");
                }
            }
        }
        let html = TEMPLATE
            .replace("{{TITLE}}", &escape_html(&doc.title))
            .replace("{{BODY}}", &body);
        if let Some(parent) = out_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(out_path, html)?;
        Ok(())
    }
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

/// Markdown 子集渲染（0.3 富文本）：# 标题、**粗体**、`行内代码`，逐行处理
pub fn render_markdown_lite(text: &str) -> String {
    text.lines()
        .map(|line| {
            let esc = escape_html(line);
            if let Some(h) = esc.strip_prefix("# ") {
                format!("<h2>{h}</h2>")
            } else if let Some(h) = esc.strip_prefix("## ") {
                format!("<h3>{h}</h3>")
            } else if let Some(h) = esc.strip_prefix("### ") {
                format!("<h4>{h}</h4>")
            } else if esc.trim() == "```" {
                String::new() // 代码围栏行本身不输出
            } else {
                render_inline(&esc)
            }
        })
        .collect::<Vec<_>>()
        .join("<br/>")
}

fn render_inline(s: &str) -> String {
    // **bold** 与 `code`（先 code 后 bold，避免嵌套干扰）
    let mut out = String::new();
    let mut rest = s;
    while let Some(pos) = rest.find('`') {
        let before = &rest[..pos];
        out.push_str(&render_bold(before));
        if let Some(end) = rest[pos + 1..].find('`') {
            out.push_str(&format!("<code>{}</code>", &rest[pos + 1..pos + 1 + end]));
            rest = &rest[pos + 2 + end..];
        } else {
            out.push('`');
            rest = &rest[pos + 1..];
        }
    }
    out.push_str(&render_bold(rest));
    out
}

fn render_bold(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(pos) = rest.find("**") {
        out.push_str(&rest[..pos]);
        if let Some(end) = rest[pos + 2..].find("**") {
            out.push_str(&format!("<strong>{}</strong>", &rest[pos + 2..pos + 2 + end]));
            rest = &rest[pos + 4 + end..];
        } else {
            out.push_str("**");
            rest = &rest[pos + 2..];
        }
    }
    out.push_str(rest);
    out
}

const TEMPLATE: &str = r#"<!DOCTYPE html>
<html lang="zh">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>{{TITLE}}</title>
<style>
  body { font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
         max-width: 760px; margin: 40px auto; padding: 0 20px; color: #1f2328; line-height: 1.7; }
  h1 { font-size: 1.8rem; border-bottom: 1px solid #e5e7eb; padding-bottom: 12px; }
  img { border-radius: 6px; }
  hr { border: none; border-top: 1px dashed #d0d7de; margin: 24px 0; }
  p { white-space: pre-wrap; word-break: break-word; }
</style>
</head>
<body>
<h1>{{TITLE}}</h1>
{{BODY}}
<script>
  // 带 ?autoprint=1 打开时自动唤起系统打印对话框（PDF 导出走这里）
  window.addEventListener('load', () => {
    if (new URLSearchParams(location.search).has('autoprint')) {
      setTimeout(() => window.print(), 500);
    }
  });
</script>
</body>
</html>
"#;

/// 便捷入口：导出 HTML
pub async fn export_html(db: &Db, page_id: &str, out_path: &Path) -> AppResult<()> {
    HtmlExporter.export(db, page_id, out_path).await
}

#[allow(unused)]
fn _doc_err(e: AppError) -> AppError {
    e
}
