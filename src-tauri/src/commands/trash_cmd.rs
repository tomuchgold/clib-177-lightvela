use tauri::State;

use crate::db::error::AppResult;
use crate::db::repo;
use crate::db::Db;

/// 回收站：列出软删的页面与素材
#[tauri::command]
pub async fn list_trash(db: State<'_, Db>) -> AppResult<serde_json::Value> {
    let pages = repo::page_repo::list_deleted_pages(&db.pool).await?;
    let library = repo::library_repo::list_deleted(&db.pool).await?;
    Ok(serde_json::json!({
        "pages": pages,
        "library": library,
    }))
}

#[tauri::command]
pub async fn restore_page(db: State<'_, Db>, id: String) -> AppResult<()> {
    repo::page_repo::restore_page(&db.pool, &id).await
}

#[tauri::command]
pub async fn restore_library_item(db: State<'_, Db>, id: String) -> AppResult<()> {
    repo::library_repo::restore(&db.pool, &id).await
}

/// 批量软删素材
#[tauri::command]
pub async fn batch_delete_library(db: State<'_, Db>, ids: Vec<String>) -> AppResult<u32> {
    let mut n = 0;
    for id in &ids {
        repo::library_repo::soft_delete(&db.pool, id).await?;
        n += 1;
    }
    Ok(n)
}

/// 批量插入素材到页面（按列表顺序追加到末尾）
#[tauri::command]
pub async fn batch_insert_library(
    window: tauri::Window,
    db: State<'_, Db>,
    ids: Vec<String>,
    page_id: String,
) -> AppResult<u32> {
    use tauri::Emitter;
    let mut n = 0;
    for id in &ids {
        crate::bridge::insert_library_item_to_page(&db, id, &page_id, None).await?;
        n += 1;
    }
    let _ = window.emit("blocks-changed", &page_id);
    Ok(n)
}

/// 批量设置标签（覆盖）
#[tauri::command]
pub async fn batch_update_tags(
    db: State<'_, Db>,
    ids: Vec<String>,
    tags: String,
) -> AppResult<u32> {
    let value = if tags.trim().is_empty() { None } else { Some(tags.trim().to_string()) };
    let mut n = 0;
    for id in &ids {
        sqlx::query("UPDATE library_items SET tags = ?, updated_at = ? WHERE id = ?")
            .bind(&value)
            .bind(Db::now())
            .bind(id)
            .execute(&db.pool)
            .await?;
        n += 1;
    }
    Ok(n)
}
