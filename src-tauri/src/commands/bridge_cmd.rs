use std::path::PathBuf;

use arboard::Clipboard;
use tauri::{State, Emitter, Window};

use crate::bridge;
use crate::bridge::export::Exporter;
use crate::db::{repo, Db};
use crate::db::error::{AppError, AppResult};
use crate::db::repo::page_repo::Block;

/// 把素材（library item 或 clipboard item）插入页面，生成快照块
#[tauri::command]
pub async fn insert_item_to_page(
    window: Window,
    db: State<'_, Db>,
    library_item_id: Option<String>,
    clipboard_item_id: Option<String>,
    page_id: String,
) -> AppResult<Block> {
    let block = if let Some(lid) = library_item_id {
        bridge::insert_library_item_to_page(&db, &lid, &page_id).await?
    } else if let Some(cid) = clipboard_item_id {
        bridge::insert_clipboard_item_to_page(&db, &cid, &page_id).await?
    } else {
        return Err(AppError::Invalid("需要 library_item_id 或 clipboard_item_id".into()));
    };
    let _ = window.emit("blocks-changed", &page_id);
    Ok(block)
}

/// 把整个页面按导出格式复制到剪贴板（HTML → 富文本；降级为纯文本）
#[tauri::command]
pub async fn copy_page_to_clipboard(db: State<'_, Db>, page_id: String) -> AppResult<String> {
    let doc = bridge::export::build_page_doc(&db, &page_id).await?;
    let mut plain = String::new();
    for item in &doc.items {
        match item {
            bridge::export::DocItem::Text(t) => plain.push_str(t),
            bridge::export::DocItem::Image { .. } => plain.push_str("[图片]"),
            bridge::export::DocItem::Delimiter => plain.push_str("\n---\n"),
        }
        plain.push('\n');
    }
    let mut clip = Clipboard::new().map_err(|e| AppError::Clipboard(e.to_string()))?;
    clip.set_text(plain.trim())
        .map_err(|e| AppError::Clipboard(e.to_string()))?;
    Ok("copied".into())
}

#[tauri::command]
pub async fn export_page_html(
    db: State<'_, Db>,
    page_id: String,
    out_path: PathBuf,
) -> AppResult<String> {
    bridge::export::html::export_html(&db, &page_id, &out_path).await?;
    Ok(out_path.display().to_string())
}

#[tauri::command]
pub async fn export_page_pdf(
    app: tauri::AppHandle,
    db: State<'_, Db>,
    page_id: String,
    _out_path: PathBuf,
) -> AppResult<String> {
    // tauri/wry 尚未提供直接 print_to_pdf API（0.57 仍无）。
    // 落地方案：生成打印视图 HTML，打开独立打印窗口并自动唤起系统"打印 → 另存为 PDF"。
    let html_path = bridge::export::pdf::open_print_view(&app, &db, &page_id).await?;
    Ok(html_path.display().to_string())
}

/// 把 appdata 相对路径转成前端可用的绝对路径（asset 协议用）
#[tauri::command]
pub async fn resolve_asset_path(db: State<'_, Db>, rel_path: String) -> AppResult<String> {
    Ok(db.data_dir.join(&rel_path).display().to_string())
}

#[allow(unused)]
fn _t(_w: Window, _r: &repo::page_repo::Page) {}
