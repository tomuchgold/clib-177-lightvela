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
    position: Option<i64>,
) -> AppResult<Block> {
    let block = if let Some(lid) = library_item_id {
        bridge::insert_library_item_to_page(&db, &lid, &page_id, position).await?
    } else if let Some(cid) = clipboard_item_id {
        bridge::insert_clipboard_item_to_page(&db, &cid, &page_id, position).await?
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

/// 导出 Markdown（文本保持源码、图片相对路径引用）
#[tauri::command]
pub async fn export_page_markdown(
    db: State<'_, Db>,
    page_id: String,
    out_path: PathBuf,
) -> AppResult<String> {
    bridge::export::md::export_md(&db, &page_id, &out_path).await
}

/// 页面上移/下移
#[tauri::command]
pub async fn move_page(db: State<'_, Db>, id: String, delta: i64) -> AppResult<()> {
    crate::db::repo::page_repo::move_page(&db.pool, &id, delta).await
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
    let html_path = bridge::export::pdf::open_print_view(&app, &db, &page_id, true).await?;
    Ok(html_path.display().to_string())
}

/// 导出前预览：打开打印视图但不自动唤起打印对话框
#[tauri::command]
pub async fn preview_page(
    app: tauri::AppHandle,
    db: State<'_, Db>,
    page_id: String,
) -> AppResult<String> {
    let html_path = bridge::export::pdf::open_print_view(&app, &db, &page_id, false).await?;
    Ok(html_path.display().to_string())
}

/// 导出幻灯片 HTML（reveal.js，每块一页）
#[tauri::command]
pub async fn export_page_slides(
    db: State<'_, Db>,
    page_id: String,
    out_path: PathBuf,
) -> AppResult<String> {
    // 相对路径落到 appdata/exports/，便于用户在固定位置找到
    let resolved = if out_path.is_absolute() {
        out_path
    } else {
        db.data_dir.join("exports").join(&out_path)
    };
    bridge::export::slides::export_slides(&db, &page_id, &resolved).await?;
    Ok(resolved.display().to_string())
}

/// 全局搜索：同时搜页面块 + 素材库（LIKE，大小写不敏感）
#[tauri::command]
pub async fn search_all(db: State<'_, Db>, query: String) -> AppResult<serde_json::Value> {
    let q = format!("%{}%", query.replace('%', "").replace('_', ""));
    let pages: Vec<(String, String, String, String)> = sqlx::query_as(
        "SELECT b.id, b.page_id, p.title, COALESCE(b.content, '')
         FROM blocks b JOIN pages p ON p.id = b.page_id
         WHERE b.kind = 'text' AND b.content LIKE ? AND p.deleted_at IS NULL
         ORDER BY p.updated_at DESC LIMIT 30",
    )
    .bind(&q)
    .fetch_all(&db.pool)
    .await?;
    let library: Vec<(String, String, String)> = sqlx::query_as(
        "SELECT id, COALESCE(title, substr(COALESCE(text_content,''),1,60)), kind
         FROM library_items
         WHERE deleted_at IS NULL AND (COALESCE(title,'') LIKE ? OR COALESCE(text_content,'') LIKE ?)
         LIMIT 30",
    )
    .bind(&q)
    .bind(&q)
    .fetch_all(&db.pool)
    .await?;
    Ok(serde_json::json!({
        "pages": pages.into_iter().map(|(id, page_id, title, snippet)| {
            serde_json::json!({"blockId": id, "pageId": page_id, "pageTitle": title, "snippet": snippet.chars().take(120).collect::<String>()})
        }).collect::<Vec<_>>(),
        "library": library.into_iter().map(|(id, label, kind)| serde_json::json!({"id": id, "label": label, "kind": kind})).collect::<Vec<_>>()
    }))
}

/// 把指定捕获条目写回剪贴板并向前一个应用模拟 Ctrl+V（快速面板核心）
#[tauri::command]
pub async fn paste_clipboard_item(
    app: tauri::AppHandle,
    db: State<'_, Db>,
    item_id: String,
) -> AppResult<String> {
    use arboard::ImageData;
    use enigo::{Direction, Enigo, Keyboard, Settings};
    use tauri::Manager;
    let item = repo::clipboard_item_repo::get(&db.pool, &item_id).await?;
    // 先隐藏本应用窗口，让上一个应用重新获得焦点
    for label in ["quick-panel", "main"] {
        if let Some(w) = app.get_webview_window(label) {
            let _ = w.hide();
        }
    }
    tokio::time::sleep(std::time::Duration::from_millis(450)).await;
    let mut clip = Clipboard::new().map_err(|e| AppError::Clipboard(e.to_string()))?;
    match item.kind.as_str() {
        "text" => {
            let text = item.text_content.ok_or_else(|| AppError::Invalid("条目无文本".into()))?;
            clip.set_text(text).map_err(|e| AppError::Clipboard(e.to_string()))?;
        }
        "image" => {
            let path = db.data_dir.join(item.image_path.ok_or_else(|| AppError::Invalid("条目无图片".into()))?);
            let bytes = std::fs::read(&path)?;
            let img = image::load_from_memory(&bytes).map_err(|e| AppError::Invalid(format!("图片解码失败: {e}")))?;
            let rgba = img.to_rgba8();
            let (w, h) = (rgba.width() as usize, rgba.height() as usize);
            clip.set_image(ImageData { width: w, height: h, bytes: rgba.into_raw().into() })
                .map_err(|e| AppError::Clipboard(e.to_string()))?;
        }
        other => return Err(AppError::Invalid(format!("类型 {other} 不支持粘贴"))),
    }
    // 模拟 Ctrl+V 粘贴到当前前台应用
    let mut en = Enigo::new(&Settings::default())
        .map_err(|e| AppError::Invalid(format!("模拟按键不可用: {e}")))?;
    let _ = en.key(enigo::Key::Control, enigo::Direction::Press);
    let _ = en.key(enigo::Key::Unicode('v'), enigo::Direction::Click);
    let _ = en.key(enigo::Key::Control, enigo::Direction::Release);
    Ok("pasted".into())
}

/// 把 appdata 相对路径转成前端可用的绝对路径（asset 协议用）
#[tauri::command]
pub async fn resolve_asset_path(db: State<'_, Db>, rel_path: String) -> AppResult<String> {
    Ok(db.data_dir.join(&rel_path).display().to_string())
}

#[allow(unused)]
fn _t(_w: Window, _r: &repo::page_repo::Page) {}
