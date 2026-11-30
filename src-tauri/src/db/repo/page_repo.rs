use serde::Serialize;
use sqlx::SqlitePool;

use crate::db::{Db, AppError};
use crate::db::error::AppResult as Result;

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub id: String,
    pub title: String,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Block {
    pub id: String,
    pub page_id: String,
    pub kind: String, // text | image | delimiter
    pub content: Option<String>,
    pub image_path: Option<String>,
    pub image_width: Option<i64>,
    pub image_height: Option<i64>,
    pub sort_order: i64,
    pub rotation: i64,
    pub scale: f64,
    pub created_at: String,
    pub updated_at: String,
}

// ---------- pages ----------

pub async fn insert_page(pool: &SqlitePool, page: &Page) -> Result<()> {
    sqlx::query(
        "INSERT INTO pages (id, title, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&page.id)
    .bind(&page.title)
    .bind(&page.sort_order)
    .bind(&page.created_at)
    .bind(&page.updated_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn list_pages(pool: &SqlitePool) -> Result<Vec<Page>> {
    Ok(sqlx::query_as::<_, Page>(
        "SELECT id, title, sort_order, created_at, updated_at FROM pages WHERE deleted_at IS NULL ORDER BY sort_order",
    )
    .fetch_all(pool)
    .await?)
}

pub async fn get_page(pool: &SqlitePool, id: &str) -> Result<Page> {
    sqlx::query_as::<_, Page>("SELECT id, title, sort_order, created_at, updated_at FROM pages WHERE id = ? AND deleted_at IS NULL")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("page {id}")))
}

pub async fn rename_page(pool: &SqlitePool, id: &str, title: &str) -> Result<()> {
    let n = sqlx::query("UPDATE pages SET title = ?, updated_at = ? WHERE id = ?")
        .bind(title)
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?
        .rows_affected();
    if n == 0 {
        return Err(AppError::NotFound(format!("page {id}")));
    }
    Ok(())
}

pub async fn next_page_sort(pool: &SqlitePool) -> Result<i64> {
    let row: (Option<i64>,) =
        sqlx::query_as("SELECT MAX(sort_order) FROM pages WHERE deleted_at IS NULL")
            .fetch_one(pool)
            .await?;
    Ok(row.0.unwrap_or(0) + 1)
}

pub async fn delete_page(pool: &SqlitePool, id: &str) -> Result<()> {
    // 软删页面与其块，回收站可整页还原
    sqlx::query("UPDATE pages SET deleted_at = ? WHERE id = ?")
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?;
    sqlx::query("UPDATE blocks SET deleted_at = ? WHERE page_id = ?")
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn list_deleted_pages(pool: &SqlitePool) -> Result<Vec<Page>> {
    Ok(sqlx::query_as::<_, Page>(
        "SELECT id, title, sort_order, created_at, updated_at FROM pages WHERE deleted_at IS NOT NULL ORDER BY updated_at DESC",
    )
    .fetch_all(pool)
    .await?)
}

pub async fn restore_page(pool: &SqlitePool, id: &str) -> Result<()> {
    sqlx::query("UPDATE pages SET deleted_at = NULL, updated_at = ? WHERE id = ?")
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?;
    sqlx::query("UPDATE blocks SET deleted_at = NULL WHERE page_id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// 页面上移/下移（delta=-1 上移，+1 下移），与相邻页交换 sort_order
pub async fn move_page(pool: &SqlitePool, id: &str, delta: i64) -> Result<()> {
    let pages: Vec<(String, i64)> = sqlx::query_as(
        "SELECT id, sort_order FROM pages WHERE deleted_at IS NULL ORDER BY sort_order",
    )
    .fetch_all(pool)
    .await?;
    let idx = match pages.iter().position(|(pid, _)| pid == id) {
        Some(i) => i,
        None => return Ok(()),
    };
    let target = idx as i64 + delta;
    if target < 0 || target as usize >= pages.len() {
        return Ok(());
    }
    let (other_id, _) = &pages[target as usize];
    let my_order = pages[idx].1;
    let other_order = pages[target as usize].1;
    sqlx::query("UPDATE pages SET sort_order = ?, updated_at = ? WHERE id = ?")
        .bind(other_order)
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?;
    sqlx::query("UPDATE pages SET sort_order = ?, updated_at = ? WHERE id = ?")
        .bind(my_order)
        .bind(Db::now())
        .bind(other_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn touch_page(pool: &SqlitePool, page_id: &str) -> Result<()> {
    sqlx::query("UPDATE pages SET updated_at = ? WHERE id = ?")
        .bind(Db::now())
        .bind(page_id)
        .execute(pool)
        .await?;
    Ok(())
}

// ---------- blocks ----------

pub async fn insert_block(pool: &SqlitePool, block: &Block) -> Result<()> {
    sqlx::query(
        "INSERT INTO blocks (id, page_id, kind, content, image_path, image_width, image_height, sort_order, rotation, scale, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&block.id)
    .bind(&block.page_id)
    .bind(&block.kind)
    .bind(&block.content)
    .bind(&block.image_path)
    .bind(&block.image_width)
    .bind(&block.image_height)
    .bind(&block.sort_order)
    .bind(&block.rotation)
    .bind(&block.scale)
    .bind(&block.created_at)
    .bind(&block.updated_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn list_blocks(pool: &SqlitePool, page_id: &str) -> Result<Vec<Block>> {
    Ok(sqlx::query_as::<_, Block>(
        "SELECT * FROM blocks WHERE page_id = ? AND deleted_at IS NULL ORDER BY sort_order",
    )
    .bind(page_id)
    .fetch_all(pool)
    .await?)
}

pub async fn get_block(pool: &SqlitePool, id: &str) -> Result<Block> {
    sqlx::query_as::<_, Block>("SELECT * FROM blocks WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("block {id}")))
}

pub async fn update_block_content(pool: &SqlitePool, id: &str, content: &str) -> Result<()> {
    let n = sqlx::query("UPDATE blocks SET content = ?, updated_at = ? WHERE id = ? AND kind = 'text'")
        .bind(content)
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?
        .rows_affected();
    if n == 0 {
        return Err(AppError::Invalid("只能编辑文本块".into()));
    }
    Ok(())
}

pub async fn delete_block(pool: &SqlitePool, id: &str) -> Result<()> {
    sqlx::query("DELETE FROM block_sources WHERE block_id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    sqlx::query("DELETE FROM blocks WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// 按前端给定的 block id 顺序整页重写 sort_order（MVP 策略）
pub async fn reorder_blocks(pool: &SqlitePool, page_id: &str, block_ids: &[String]) -> Result<()> {
    let mut tx = pool.begin().await?;
    for (i, bid) in block_ids.iter().enumerate() {
        sqlx::query("UPDATE blocks SET sort_order = ? WHERE id = ? AND page_id = ?")
            .bind(i as i64)
            .bind(bid)
            .bind(page_id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn update_block_transform(
    pool: &SqlitePool,
    id: &str,
    rotation: i64,
    scale: f64,
) -> Result<()> {
    let n = sqlx::query("UPDATE blocks SET rotation = ?, scale = ?, updated_at = ? WHERE id = ?")
        .bind(rotation)
        .bind(scale)
        .bind(Db::now())
        .bind(id)
        .execute(pool)
        .await?
        .rows_affected();
    if n == 0 {
        return Err(AppError::NotFound(format!("block {id}")));
    }
    Ok(())
}

pub async fn next_block_sort(pool: &SqlitePool, page_id: &str) -> Result<i64> {
    let row: (Option<i64>,) =
        sqlx::query_as("SELECT MAX(sort_order) FROM blocks WHERE page_id = ?")
            .bind(page_id)
            .fetch_one(pool)
            .await?;
    Ok(row.0.unwrap_or(0) + 1)
}

pub async fn insert_block_source(
    pool: &SqlitePool,
    block_id: &str,
    library_item_id: Option<&str>,
    clipboard_item_id: Option<&str>,
    title: Option<&str>,
) -> Result<()> {
    sqlx::query(
        "INSERT INTO block_sources (block_id, library_item_id, clipboard_item_id, title, created_at)
         VALUES (?, ?, ?, ?, ?)",
    )
    .bind(block_id)
    .bind(library_item_id)
    .bind(clipboard_item_id)
    .bind(title)
    .bind(Db::now())
    .execute(pool)
    .await?;
    Ok(())
}
