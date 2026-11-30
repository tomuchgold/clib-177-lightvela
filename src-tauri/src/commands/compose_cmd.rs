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

/// 合并选中的文本块：按 sort_order 顺序把内容用空行拼接写入第一块，其余块删除
#[tauri::command]
pub async fn merge_blocks(
    db: State<'_, Db>,
    window: tauri::Window,
    block_ids: Vec<String>,
) -> AppResult<Vec<Block>> {
    use tauri::Emitter;
    let pool = &db.pool;
    let mut picked: Vec<Block> = Vec::new();
    for id in &block_ids {
        if let Ok(b) = crate::db::repo::page_repo::get_block(pool, id).await {
            picked.push(b);
        }
    }
    picked.retain(|b| b.kind == "text");
    picked.sort_by(|a, b| a.sort_order.cmp(&b.sort_order));
    if picked.len() < 2 {
        return Ok(Vec::new());
    }
    let page_id = picked[0].page_id.clone();
    let merged = picked
        .iter()
        .map(|b| b.content.clone().unwrap_or_default())
        .collect::<Vec<_>>()
        .join("\n\n");
    crate::db::repo::page_repo::update_block_content(pool, &picked[0].id, &merged).await?;
    for b in &picked[1..] {
        crate::db::repo::page_repo::delete_block(pool, &b.id).await?;
    }
    let _ = window.emit("blocks-changed", &page_id);
    crate::db::repo::page_repo::list_blocks(pool, &page_id).await
}

/// 把块移动到另一个页面（追加到末尾），原块删除
#[tauri::command]
pub async fn move_block_to_page(
    db: State<'_, Db>,
    window: tauri::Window,
    block_id: String,
    target_page_id: String,
) -> AppResult<()> {
    use tauri::Emitter;
    let pool = &db.pool;
    let b = match crate::db::repo::page_repo::get_block(pool, &block_id).await {
        Ok(b) => b,
        Err(_) => return Ok(()),
    };
    if b.page_id == target_page_id {
        return Ok(());
    }
    let sort = crate::db::repo::page_repo::next_block_sort(pool, &target_page_id).await?;
    let mut nb = b.clone();
    nb.id = crate::db::Db::new_id();
    nb.page_id = target_page_id.clone();
    nb.sort_order = sort;
    crate::db::repo::page_repo::insert_block(pool, &nb).await?;
    crate::db::repo::page_repo::delete_block(pool, &block_id).await?;
    let _ = window.emit("blocks-changed", &b.page_id);
    let _ = window.emit("blocks-changed", &target_page_id);
    Ok(())
}
