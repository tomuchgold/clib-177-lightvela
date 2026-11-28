use sqlx::SqlitePool;

use crate::db::{repo, Db};
use crate::db::error::{AppError, AppResult};

/// library：素材库 CRUD、搜索、置顶。不负责排版，不认识 Block。
pub async fn list(pool: &SqlitePool, query: &str) -> AppResult<Vec<repo::library_repo::LibraryItem>> {
    Ok(repo::library_repo::list(pool, query).await?)
}

/// 把一条捕获流水收藏进素材库
pub async fn save_from_clipboard_item(
    db: &Db,
    clipboard_item_id: &str,
    title: Option<&str>,
) -> AppResult<repo::library_repo::LibraryItem> {
    let item = repo::clipboard_item_repo::get(&db.pool, clipboard_item_id).await?;
    let lib = repo::library_repo::LibraryItem {
        id: Db::new_id(),
        item_id: item.id,
        title: title.map(|s| s.to_string()),
        kind: item.kind,
        text_content: item.text_content,
        image_path: item.image_path,
        preview: None,
        pinned: false,
        pinned_order: None,
        tags: None,
        created_at: Db::now(),
        updated_at: Db::now(),
    };
    repo::library_repo::insert(&db.pool, &lib).await?;
    Ok(lib)
}

pub async fn toggle_pin(pool: &SqlitePool, id: &str) -> AppResult<bool> {
    Ok(repo::library_repo::toggle_pin(pool, id).await?)
}

pub async fn rename(pool: &SqlitePool, id: &str, title: &str) -> AppResult<()> {
    repo::library_repo::rename(pool, id, title).await?;
    Ok(())
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    repo::library_repo::soft_delete(pool, id).await?;
    Ok(())
}

/// 直接把"当前剪贴板内容"收藏进素材库（capture 读取 + library 落库）
pub async fn capture_current_to_library(db: &Db) -> AppResult<repo::library_repo::LibraryItem> {
    let content = crate::capture::read_clipboard()?;
    let (kind, text, image_rel) = match content {
        crate::capture::ClipContent::Text(t) => ("text".to_string(), Some(t), None),
        crate::capture::ClipContent::Image { png, .. } => {
            let rel = format!("images/{}.png", Db::new_id());
            std::fs::write(db.data_dir.join(&rel), &png)?;
            ("image".to_string(), None, Some(rel))
        }
    };
    let text_content = text;
    let hash = match (&text_content, &image_rel) {
        (Some(t), _) => Db::content_hash_text(t),
        (None, Some(p)) => Db::content_hash_image(&std::fs::read(db.data_dir.join(p))?),
        _ => return Err(AppError::Invalid("empty clipboard".into())),
    };
    let item = repo::clipboard_item_repo::ClipboardItem {
        id: Db::new_id(),
        kind: kind.clone(),
        text_content: text_content.clone(),
        image_path: image_rel,
        image_hash: None,
        source_app: None,
        char_count: text_content.as_ref().map(|t| t.chars().count() as i64),
        content_hash: hash,
        created_at: Db::now(),
    };
    repo::clipboard_item_repo::insert(&db.pool, &item).await?;
    save_from_clipboard_item(db, &item.id, None).await
}
