use tauri::State;

use crate::db::{repo, Db};
use crate::db::error::AppResult;

#[tauri::command]
pub async fn get_clipboard_items(db: State<'_, Db>, limit: Option<i64>) -> AppResult<Vec<repo::clipboard_item_repo::ClipboardItem>> {
    repo::clipboard_item_repo::list_recent(&db.pool, limit.unwrap_or(100)).await
}

#[tauri::command]
pub async fn clear_clipboard_item(db: State<'_, Db>, id: String) -> AppResult<()> {
    repo::clipboard_item_repo::set_deleted(&db.pool, &id).await
}

/// 捕获线程自检：alive + 最近一次非空剪贴板错误
#[tauri::command]
pub async fn capture_status() -> crate::db::error::AppResult<serde_json::Value> {
    Ok(serde_json::json!({
        "alive": crate::capture::status::is_alive(),
        "lastError": crate::capture::status::last_error(),
    }))
}
