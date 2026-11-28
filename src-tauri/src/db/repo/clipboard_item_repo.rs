use serde::Serialize;
use sqlx::SqlitePool;

use super::{DbResultAlias as Result, *};

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardItem {
    pub id: String,
    pub kind: String,
    pub text_content: Option<String>,
    pub image_path: Option<String>,
    pub image_hash: Option<String>,
    pub source_app: Option<String>,
    pub char_count: Option<i64>,
    pub content_hash: String,
    pub created_at: String,
}

/// capture 领域专用：写入原始捕获流水
pub async fn insert(pool: &SqlitePool, item: &ClipboardItem) -> Result<()> {
    sqlx::query(
        "INSERT INTO clipboard_items (id, kind, text_content, image_path, image_hash, source_app, char_count, content_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&item.id)
    .bind(&item.kind)
    .bind(&item.text_content)
    .bind(&item.image_path)
    .bind(&item.image_hash)
    .bind(&item.source_app)
    .bind(&item.char_count)
    .bind(&item.content_hash)
    .bind(&item.created_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn exists_by_hash(pool: &SqlitePool, hash: &str) -> Result<bool> {
    let row: (i64,) = sqlx::query_as("SELECT COUNT(1) FROM clipboard_items WHERE content_hash = ?")
        .bind(hash)
        .fetch_one(pool)
        .await?;
    Ok(row.0 > 0)
}

pub async fn list_recent(pool: &SqlitePool, limit: i64) -> Result<Vec<ClipboardItem>> {
    Ok(sqlx::query_as::<_, ClipboardItem>(
        "SELECT * FROM clipboard_items ORDER BY created_at DESC LIMIT ?",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

pub async fn get(pool: &SqlitePool, id: &str) -> Result<ClipboardItem> {
    sqlx::query_as::<_, ClipboardItem>("SELECT * FROM clipboard_items WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("clipboard item {id}")))
}

pub async fn set_deleted(pool: &SqlitePool, id: &str) -> Result<()> {
    sqlx::query("DELETE FROM clipboard_items WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

#[allow(unused)]
fn _use_error(e: AppError) -> AppError {
    e
}
