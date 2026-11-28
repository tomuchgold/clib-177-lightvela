use std::path::Path;

use async_trait::async_trait;

use crate::db::error::{AppError, AppResult};
use crate::db::Db;

use super::Exporter;

/// PDF 导出：抽象已就位，具体实现后续接入
/// 方案 A（优先）：复用系统 WebView（tauri 的 webview window）加载导出的 HTML 并调用 print-to-pdf
/// 方案 B：headless chromium / printpdf 纯 Rust 生成
pub struct PdfExporter;

#[async_trait]
impl Exporter for PdfExporter {
    fn format_name(&self) -> &'static str {
        "pdf"
    }

    async fn export(&self, _db: &Db, _page_id: &str, _out_path: &Path) -> AppResult<()> {
        // TODO: 接入 WebView print-to-pdf
        Err(AppError::Export(
            "PDF 导出尚未实现：当前版本请先导出 HTML，再用浏览器打印为 PDF".into(),
        ))
    }
}
