use tauri::State;

use crate::compose;
use crate::db::Db;
use crate::db::error::AppResult;
use crate::db::repo::page_repo::{Block, Page};

#[tauri::command]
pub async fn list_pages(db: State<'_, Db>) -> AppResult<Vec<Page>> {
    compose::list_pages(&db.pool).await
}

#[tauri::command]
pub async fn create_page(db: State<'_, Db>, title: Option<String>) -> AppResult<Page> {
    compose::create_page(&db.pool, &title.unwrap_or_default()).await
}

#[tauri::command]
pub async fn rename_page(db: State<'_, Db>, id: String, title: String) -> AppResult<()> {
    compose::rename_page(&db.pool, &id, &title).await
}

#[tauri::command]
pub async fn delete_page(db: State<'_, Db>, id: String) -> AppResult<()> {
    compose::delete_page(&db.pool, &id).await
}

#[tauri::command]
pub async fn list_blocks(db: State<'_, Db>, page_id: String) -> AppResult<Vec<Block>> {
    compose::list_blocks(&db.pool, &page_id).await
}

#[tauri::command]
pub async fn insert_delimiter(
    db: State<'_, Db>,
    page_id: String,
    position: Option<i64>,
) -> AppResult<Block> {
    compose::insert_delimiter(&db.pool, &page_id, position).await
}

#[tauri::command]
pub async fn insert_text_block(
    db: State<'_, Db>,
    page_id: String,
    content: String,
) -> AppResult<Block> {
    compose::insert_text_block(&db.pool, &page_id, &content).await
}

#[tauri::command]
pub async fn update_block_text(
    db: State<'_, Db>,
    block_id: String,
    content: String,
) -> AppResult<()> {
    compose::update_block_text(&db.pool, &block_id, &content).await
}

#[tauri::command]
pub async fn delete_block(db: State<'_, Db>, block_id: String) -> AppResult<()> {
    compose::delete_block(&db.pool, &block_id).await
}

#[tauri::command]
pub async fn update_block_transform(
    db: State<'_, Db>,
    block_id: String,
    rotation: i64,
    scale: f64,
) -> AppResult<()> {
    compose::update_block_transform(&db.pool, &block_id, rotation, scale).await
}

#[tauri::command]
pub async fn reorder_blocks(
    db: State<'_, Db>,
    page_id: String,
    block_ids: Vec<String>,
) -> AppResult<()> {
    compose::reorder_blocks(&db.pool, &page_id, &block_ids).await
}
