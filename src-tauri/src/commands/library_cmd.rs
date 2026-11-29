use tauri::{State, Emitter, Window};

use crate::db::Db;
use crate::db::error::AppResult;
use crate::db::repo::library_repo::LibraryItem;
use crate::library;

#[tauri::command]
pub async fn list_library(db: State<'_, Db>, query: Option<String>) -> AppResult<Vec<LibraryItem>> {
    library::list(&db.pool, &query.unwrap_or_default()).await
}

#[tauri::command]
pub async fn save_current_clipboard_to_library(window: Window, db: State<'_, Db>) -> AppResult<LibraryItem> {
    let item = library::capture_current_to_library(&db).await?;
    let _ = window.emit("library-updated", &item);
    Ok(item)
}

#[tauri::command]
pub async fn save_clipboard_item_to_library(
    window: Window,
    db: State<'_, Db>,
    item_id: String,
    title: Option<String>,
) -> AppResult<LibraryItem> {
    let item = library::save_from_clipboard_item(&db, &item_id, title.as_deref()).await?;
    let _ = window.emit("library-updated", &item);
    Ok(item)
}

/// 更新素材标签（逗号分隔字符串，空串=清空）
#[tauri::command]
pub async fn update_library_tags(
    db: State<'_, Db>,
    id: String,
    tags: String,
) -> AppResult<()> {
    sqlx::query("UPDATE library_items SET tags = ?, updated_at = ? WHERE id = ?")
        .bind(if tags.trim().is_empty() { None } else { Some(tags.trim().to_string()) })
        .bind(Db::now())
        .bind(&id)
        .execute(&db.pool)
        .await?;
    Ok(())
}

#[tauri::command]
pub async fn toggle_library_pin(db: State<'_, Db>, id: String) -> AppResult<bool> {
    library::toggle_pin(&db.pool, &id).await
}

#[tauri::command]
pub async fn rename_library_item(db: State<'_, Db>, id: String, title: String) -> AppResult<()> {
    library::rename(&db.pool, &id, &title).await
}

#[tauri::command]
pub async fn delete_library_item(db: State<'_, Db>, id: String) -> AppResult<()> {
    library::delete(&db.pool, &id).await
}
