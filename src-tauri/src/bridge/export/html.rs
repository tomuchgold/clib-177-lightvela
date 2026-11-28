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
                        escape_html(t).replace('\n', "<br/>")
                    ));
                }
                DocItem::Image { abs_path, width, height } => {
                    let bytes = std::fs::read(abs_path)?;
                    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                    body.push_str(&format!(
                        "<img src=\"data:image/png;base64,{b64}\" style=\"max-width:100%;{size}\" alt=\"\"/>\n",
                        size = match (width, height) {
                            (Some(w), _) if *w > 0 => format!("width:{}px", w),
                            _ => String::new(),
                        }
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
