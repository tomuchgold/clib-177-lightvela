use sqlx::SqlitePool;

use crate::compose::model::BlockKind;
use crate::db::{repo, Db};
use crate::db::error::AppResult;

/// bridge：唯一连接 library 与 compose 的模块。
/// 把素材快照复制成独立 Block，并记录 block_sources 溯源。
pub async fn insert_library_item_to_page(
    db: &Db,
    library_item_id: &str,
    page_id: &str,
    position: Option<i64>,
) -> AppResult<repo::page_repo::Block> {
    let lib = repo::library_repo::get(&db.pool, library_item_id).await?;
    make_block(db, page_id, &lib.kind, lib.text_content.as_deref(), lib.image_path.as_deref(), lib.title.as_deref(), Some(&lib.id), Some(&lib.item_id), position).await
}

/// 直接从捕获流水插入（未经收藏）
pub async fn insert_clipboard_item_to_page(
    db: &Db,
    clipboard_item_id: &str,
    page_id: &str,
    position: Option<i64>,
) -> AppResult<repo::page_repo::Block> {
    let item = repo::clipboard_item_repo::get(&db.pool, clipboard_item_id).await?;
    make_block(db, page_id, &item.kind, item.text_content.as_deref(), item.image_path.as_deref(), None, None, Some(&item.id), position).await
}

/// 快照复制核心：图片文件复制到 blocks_assets，文本直接复制字符串
/// position = Some(n) 时插到第 n 块之前（其余块顺次后移）；None 追加到末尾
#[allow(clippy::too_many_arguments)]
async fn make_block(
    db: &Db,
    page_id: &str,
    kind: &str,
    text: Option<&str>,
    image_rel: Option<&str>,
    title: Option<&str>,
    library_item_id: Option<&str>,
    clipboard_item_id: Option<&str>,
    position: Option<i64>,
) -> AppResult<repo::page_repo::Block> {
    let pool: &SqlitePool = &db.pool;
    let sort = match position {
        Some(pos) => {
            sqlx::query("UPDATE blocks SET sort_order = sort_order + 1 WHERE page_id = ? AND sort_order >= ?")
                .bind(page_id)
                .bind(pos)
                .execute(pool)
                .await?;
            pos
        }
        None => repo::page_repo::next_block_sort(pool, page_id).await?,
    };
    let block = match kind {
        "text" => {
            crate::compose::service::insert_block(
                pool, page_id, BlockKind::Text, text.map(|s| s.to_string()), None, None, None, sort,
            )
            .await?
        }
        "image" => {
            let src_rel = image_rel.ok_or(crate::db::error::AppError::Invalid("素材缺少图片".into()))?;
            let src = db.data_dir.join(&src_rel);
            let dst_rel = format!("blocks_assets/{}.png", Db::new_id());
            let dst = db.data_dir.join(&dst_rel);
            std::fs::copy(&src, &dst)?;
            let (w, h) = image::image_dimensions(&src)
                .map(|d| (Some(d.0 as i64), Some(d.1 as i64)))
                .unwrap_or((None, None));
            crate::compose::service::insert_block(
                pool, page_id, BlockKind::Image, None, Some(dst_rel), w, h, sort,
            )
            .await?
        }
        other => {
            return Err(crate::db::error::AppError::Invalid(format!(
                "不支持从类型 {other} 创建块"
            )))
        }
    };
    repo::page_repo::insert_block_source(pool, &block.id, library_item_id, clipboard_item_id, title).await?;
    Ok(block)
}
