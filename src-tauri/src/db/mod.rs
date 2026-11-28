pub mod error;
pub mod repo;

use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};
use std::path::Path;

use error::{AppError, AppResult};

#[derive(Clone)]
pub struct Db {
    pub pool: SqlitePool,
    /// appdata 根目录（图片资产等放在这里）
    pub data_dir: std::path::PathBuf,
}

impl Db {
    pub async fn open(data_dir: &Path) -> AppResult<Self> {
        std::fs::create_dir_all(data_dir)?;
        let images = data_dir.join("images");
        let blocks = data_dir.join("blocks_assets");
        std::fs::create_dir_all(&images)?;
        std::fs::create_dir_all(&blocks)?;

        let db_path = data_dir.join("clipcraft.db");
        let url = format!("sqlite://{}?mode=rwc", db_path.display());
        let pool = SqlitePoolOptions::new()
            .max_connections(5)
            .connect(&url)
            .await?;
        sqlx::query("PRAGMA foreign_keys = ON").execute(&pool).await?;
        sqlx::migrate!("../../migrations").run(&pool).await?;

        Ok(Self {
            pool,
            data_dir: data_dir.to_path_buf(),
        })
    }

    pub fn now() -> String {
        chrono::Utc::now().to_rfc3339()
    }

    pub fn new_id() -> String {
        uuid::Uuid::now_v7().to_string()
    }

    /// 规范化文本后取 hash，用于去重
    pub fn content_hash_text(text: &str) -> String {
        let normalized = text.trim().replace("\r\n", "\n");
        format!("text:{:x}", sha2::Sha256::digest(normalized.as_bytes()))
    }

    pub fn content_hash_image(bytes: &[u8]) -> String {
        format!("img:{:x}", sha2::Sha256::digest(bytes))
    }
}

use sha2::Digest;

pub fn map_err(e: sqlx::Error) -> AppError {
    e.into()
}

pub use error::{AppError as DbErrorAlias, AppResult as DbResultAlias};
