pub mod html;
pub mod md;
pub mod pdf;
pub mod slides;

use crate::db::error::AppResult;
use async_trait::async_trait;

/// 导出抽象：HTML / PDF 各自实现，后续可加 Markdown 等
#[async_trait]
pub trait Exporter: Send + Sync {
    fn format_name(&self) -> &'static str;
    async fn export(
        &self,
        db: &crate::db::Db,
        page_id: &str,
        out_path: &std::path::Path,
    ) -> AppResult<()>;
}

/// 页面 -> 中间表示（供所有导出器共用）
#[derive(Debug)]
pub struct PageDoc {
    pub title: String,
    pub items: Vec<DocItem>,
}

#[derive(Debug)]
pub enum DocItem {
    Text(String),
    Image {
        abs_path: std::path::PathBuf,
        width: Option<i64>,
        height: Option<i64>,
        rotation: i64,
        scale: f64,
    },
    Delimiter,
}

pub async fn build_page_doc(db: &crate::db::Db, page_id: &str) -> AppResult<PageDoc> {
    let page = crate::db::repo::page_repo::get_page(&db.pool, page_id).await?;
    let blocks = crate::db::repo::page_repo::list_blocks(&db.pool, page_id).await?;
    let items = blocks
        .into_iter()
        .map(|b| match b.kind.as_str() {
            "text" => DocItem::Text(b.content.unwrap_or_default()),
            "image" => DocItem::Image {
                abs_path: db
                    .data_dir
                    .join(b.image_path.unwrap_or_default()),
                width: b.image_width,
                height: b.image_height,
                rotation: b.rotation,
                scale: b.scale,
            },
            _ => DocItem::Delimiter,
        })
        .collect();
    Ok(PageDoc {
        title: page.title,
        items,
    })
}
