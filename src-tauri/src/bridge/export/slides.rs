use std::path::Path;

use async_trait::async_trait;
use base64::Engine;

use crate::db::error::AppResult;
use crate::db::Db;

use super::html::render_markdown_lite;
use super::{build_page_doc, DocItem, Exporter};

/// 幻灯片导出：每个块 = 一张幻灯片（reveal.js，静态资源已打包进二进制，离线可用）
/// - 文本块：Markdown 渲染为整页文字
/// - 图片块：图片居中铺满
/// - 分隔线块：结束当前节、新起一节（vertical slides 简化为横向新页）
pub struct SlidesExporter;

static REVEAL_JS: &str = include_str!("../../../assets/reveal.js");
static REVEAL_MD_JS: &str = include_str!("../../../assets/reveal-markdown.js");
static REVEAL_THEME: &str = include_str!("../../../assets/reveal-theme.css");

#[async_trait]
impl Exporter for SlidesExporter {
    fn format_name(&self) -> &'static str {
        "slides"
    }

    async fn export(&self, db: &Db, page_id: &str, out_path: &Path) -> AppResult<()> {
        let doc = build_page_doc(db, page_id).await?;
        let mut sections = String::new();
        for item in &doc.items {
            match item {
                DocItem::Text(t) => {
                    let html = render_markdown_lite(t);
                    sections.push_str(&format!("<section data-markdown>\n<script type=\"text/template\">\n{html}\n</script>\n</section>\n"));
                }
                DocItem::Image { abs_path, .. } => {
                    let bytes = std::fs::read(abs_path)?;
                    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                    sections.push_str(&format!(
                        "<section><img src=\"data:image/png;base64,{b64}\" style=\"max-height:80vh;max-width:90%;object-fit:contain\" alt=\"\"/></section>\n"
                    ));
                }
                DocItem::Delimiter => {
                    // 分隔线 = 分节：后面内容放新的横向页（reveal 自动就是新 section）
                }
            }
        }
        let title = super::html::escape_html_pub(&doc.title);
        let html = TEMPLATE
            .replace("{{TITLE}}", &title)
            .replace("{{THEME_CSS}}", REVEAL_THEME)
            .replace("{{REVEAL_JS}}", REVEAL_JS)
            .replace("{{REVEAL_MD_JS}}", REVEAL_MD_JS)
            .replace("{{SECTIONS}}", &sections);
        if let Some(parent) = out_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(out_path, html)?;
        Ok(())
    }
}

const TEMPLATE: &str = r#"<!DOCTYPE html>
<html lang="zh">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>{{TITLE}}</title>
<style>{{THEME_CSS}}</style>
<style>
  .reveal h1 { font-size: 2.2em; } .reveal h2 { font-size: 1.6em; }
  .reveal section img { margin: auto; }
  .reveal code { background: #333; padding: 2px 6px; border-radius: 4px; }
  .reveal p { text-align: left; }
</style>
</head>
<body>
<div class="reveal">
<div class="slides">
{{SECTIONS}}
</div>
</div>
<script>{{REVEAL_JS}}</script>
<script>{{REVEAL_MD_JS}}</script>
<script>
  Reveal.initialize({ hash: true, markdown: { smartypants: false }, transition: 'slide' });
</script>
</body>
</html>
"#;

/// 便捷入口：导出幻灯片 HTML
pub async fn export_slides(db: &Db, page_id: &str, out_path: &Path) -> AppResult<()> {
    SlidesExporter.export(db, page_id, out_path).await
}
