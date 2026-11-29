use serde::Serialize;
use sqlx::SqlitePool;

use crate::db::{Db, AppError};
use crate::db::error::AppResult as Result;

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct LibraryItem {
    pub id: String,
    pub item_id: String,
    pub title: Option<String>,
    pub kind: String,
    pub text_content: Option<String>,
    pub image_path: Option<String>,
    pub preview: Option<String>,
    pub pinned: bool,
    pub pinned_order: Option<i64>,
    pub tags: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

pub async fn insert(pool: &SqlitePool, item: &LibraryItem) -> Result<()> {
    sqlx::query(
        "INSERT INTO library_items (id, item_id, title, kind, text_content, image_path, preview, pinned, pinned_order, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&item.id)
    .bind(&item.item_id)
    .bind(&item.title)
    .bind(&item.kind)
    .bind(&item.text_content)
    .bind(&item.image_path)
    .bind(&item.preview)
    .bind(item.pinned)
    .bind(&item.pinned_order)
    .bind(&item.tags)
    .bind(&item.created_at)
    .bind(&item.updated_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn get(pool: &SqlitePool, id: &str) -> Result<LibraryItem> {
    sqlx::query_as::<_, LibraryItem>(
        "SELECT * FROM library_items WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("library item {id}")))
}

/// search：按标题/正文模糊匹配，置顶优先
pub async fn list(pool: &SqlitePool, query: &str) -> Result<Vec<LibraryItem>> {
    let pattern = format!("%{}%", query.trim());
    Ok(sqlx::query_as::<_, LibraryItem>(
        "SELECT * FROM library_items
         WHERE deleted_at IS NULL
           AND (? = '%%' OR COALESCE(title,'') LIKE ? OR COALESCE(text_content,'') LIKE ?)
         ORDER BY pinned DESC, pinned_order ASC, updated_at DESC",
    )
    .bind(&pattern)
    .bind(&pattern)
    .bind(&pattern)
    .fetch_all(pool)
    .await?)
}

pub async fn toggle_pin(pool: &SqlitePool, id: &str) -> Result<bool> {
    let row: (i64,) = sqlx::query_as(
        "UPDATE library_items SET pinned = 1 - pinned, updated_at = ? WHERE id = ? RETURNING pinned",
    )
    .bind(Db::now())
    .bind(id)
    .fetch_one(pool)
    .await?;
    Ok(row.0 != 0)
}

pub async fn set_pinned_order(pool: &SqlitePool, id: &str, order: i64) -> Result<()> {
    sqlx::query("UPDATE library_items SET pinned_order = ? WHERE id = ?")
        .bind(order)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn rename(pool: &SqlitePool, id: &str, title: &str) -> Result<()> {
    sqlx::query("UPDATE library_items SET title = ?, updated_at = ? WHERE id = ?")
        .bind(title)
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// 软删：素材清理不影响已生成的页面快照
pub async fn soft_delete(pool: &SqlitePool, id: &str) -> Result<()> {
    sqlx::query("UPDATE library_items SET deleted_at = ? WHERE id = ?")
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn list_deleted(pool: &SqlitePool) -> Result<Vec<LibraryItem>> {
    Ok(sqlx::query_as::<_, LibraryItem>(
        "SELECT * FROM library_items WHERE deleted_at IS NOT NULL ORDER BY updated_at DESC",
    )
    .fetch_all(pool)
    .await?)
}

pub async fn restore(pool: &SqlitePool, id: &str) -> Result<()> {
    sqlx::query("UPDATE library_items SET deleted_at = NULL, updated_at = ? WHERE id = ?")
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
