use std::path::Path;

use crate::db::error::AppResult;
use crate::db::Db;

use super::{build_page_doc, DocItem};

/// 导出 Markdown：文本块保持 Markdown 源码原样，图片用相对路径引用
pub async fn export_md(db: &Db, page_id: &str, out_path: &Path) -> AppResult<String> {
    let doc = build_page_doc(db, page_id).await?;
    let mut out = String::new();
    out.push_str(&format!("# {}\n\n", doc.title));
    for item in &doc.items {
        match item {
            DocItem::Text(t) => {
                out.push_str(t.trim());
                out.push_str("\n\n");
            }
            DocItem::Image { abs_path, .. } => {
                // 相对路径引用（md 文件与 images/ 同放 appdata 时可直接显示；
                // 导到别处时用支持相对路径的编辑器打开，或把 images/ 一并拷走）
                let rel = abs_path
                    .strip_prefix(&db.data_dir)
                    .map(|p| p.display().to_string())
                    .unwrap_or_else(|_| abs_path.display().to_string());
                out.push_str(&format!("![图片]({})\n\n", rel.replace('\\', "/")));
            }
            DocItem::Delimiter => {
                out.push_str("---\n\n");
            }
        }
    }
    std::fs::write(out_path, out)?;
    Ok(out_path.display().to_string())
}
