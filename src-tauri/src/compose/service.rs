use sqlx::SqlitePool;

use crate::db::{repo, Db};
use crate::db::error::{AppError, AppResult};

use super::model::BlockKind;

/// compose：Page/Block CRUD、排序、块类型校验。
/// 不直接碰系统剪贴板；素材快照由 bridge 负责。
pub async fn create_page(pool: &SqlitePool, title: &str) -> AppResult<repo::page_repo::Page> {
    let page = repo::page_repo::Page {
        id: Db::new_id(),
        title: if title.trim().is_empty() { "未命名页面".into() } else { title.into() },
        sort_order: repo::page_repo::next_page_sort(pool).await?,
        created_at: Db::now(),
        updated_at: Db::now(),
    };
    repo::page_repo::insert_page(pool, &page).await?;
    Ok(page)
}

pub async fn list_pages(pool: &SqlitePool) -> AppResult<Vec<repo::page_repo::Page>> {
    Ok(repo::page_repo::list_pages(pool).await?)
}

pub async fn rename_page(pool: &SqlitePool, id: &str, title: &str) -> AppResult<()> {
    repo::page_repo::rename_page(pool, id, title).await
}

pub async fn delete_page(pool: &SqlitePool, id: &str) -> AppResult<()> {
    repo::page_repo::delete_page(pool, id).await
}

pub async fn list_blocks(
    pool: &SqlitePool,
    page_id: &str,
) -> AppResult<Vec<repo::page_repo::Block>> {
    // 校验页面存在
    repo::page_repo::get_page(pool, page_id).await?;
    Ok(repo::page_repo::list_blocks(pool, page_id).await?)
}

/// 插入分隔线块（compose 内部创建，无需快照）
pub async fn insert_delimiter(
    pool: &SqlitePool,
    page_id: &str,
    position: Option<i64>,
) -> AppResult<repo::page_repo::Block> {
    repo::page_repo::get_page(pool, page_id).await?;
    let sort = match position {
        Some(p) if p >= 0 => p,
        _ => repo::page_repo::next_block_sort(pool, page_id).await?,
    };
    insert_block(pool, page_id, BlockKind::Delimiter, None, None, None, None, sort).await
}

/// 插入一个文本块（如表格 TSV 模板）
pub async fn insert_text_block(
    pool: &SqlitePool,
    page_id: &str,
    content: &str,
) -> AppResult<repo::page_repo::Block> {
    repo::page_repo::get_page(pool, page_id).await?;
    let sort = repo::page_repo::next_block_sort(pool, page_id).await?;
    insert_block(pool, page_id, BlockKind::Text, Some(content.to_string()), None, None, None, sort).await
}

pub async fn update_block_text(pool: &SqlitePool, block_id: &str, content: &str) -> AppResult<()> {
    repo::page_repo::update_block_content(pool, block_id, content).await?;
    let b = repo::page_repo::get_block(pool, block_id).await?;
    repo::page_repo::touch_page(pool, &b.page_id).await
}

pub async fn delete_block(pool: &SqlitePool, block_id: &str) -> AppResult<()> {
    repo::page_repo::delete_block(pool, block_id).await
}

pub async fn reorder_blocks(
    pool: &SqlitePool,
    page_id: &str,
    block_ids: &[String],
) -> AppResult<()> {
    repo::page_repo::get_page(pool, page_id).await?;
    repo::page_repo::reorder_blocks(pool, page_id, block_ids).await?;
    repo::page_repo::touch_page(pool, page_id).await
}

#[allow(clippy::too_many_arguments)]
pub(crate) async fn insert_block(
    pool: &SqlitePool,
    page_id: &str,
    kind: BlockKind,
    content: Option<String>,
    image_path: Option<String>,
    image_width: Option<i64>,
    image_height: Option<i64>,
    sort: i64,
) -> AppResult<repo::page_repo::Block> {
    let block = repo::page_repo::Block {
        id: Db::new_id(),
        page_id: page_id.to_string(),
        kind: kind.as_str().to_string(),
        content,
        image_path,
        image_width,
        image_height,
        sort_order: sort,
        rotation: 0,
        scale: 1.0,
        created_at: Db::now(),
        updated_at: Db::now(),
    };
    repo::page_repo::insert_block(pool, &block).await?;
    Ok(block)
}

/// 持久化图片块的旋转/缩放（0.3：图片变换保存）
pub async fn update_block_transform(
    pool: &SqlitePool,
    block_id: &str,
    rotation: i64,
    scale: f64,
) -> AppResult<()> {
    repo::page_repo::update_block_transform(pool, block_id, rotation, scale).await?;
    Ok(())
}

pub fn validate_kind(kind: &str) -> AppResult<BlockKind> {
    BlockKind::from_str(kind)
        .ok_or_else(|| AppError::Invalid(format!("未知块类型: {kind}")))
}
