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
        // 启动时滚动备份：backups/clipcraft-YYYYMMDD.db，保留最近 3 份
        if db_path.exists() {
            let backups = data_dir.join("backups");
            let _ = std::fs::create_dir_all(&backups);
            let today = chrono::Utc::now().format("%Y%m%d").to_string();
            let target = backups.join(format!("clipcraft-{today}.db"));
            if !target.exists() {
                let _ = std::fs::copy(&db_path, &target);
                // 只保留最近 3 份
                let mut old: Vec<_> = std::fs::read_dir(&backups)
                    .map(|rd| rd.filter_map(|e| e.ok()).map(|e| e.path()).collect())
                    .unwrap_or_default();
                old.sort();
                while old.len() > 3 {
                    let _ = std::fs::remove_file(old.remove(0));
                }
            }
        }
        let url = format!("sqlite://{}?mode=rwc", db_path.display());
        let pool = SqlitePoolOptions::new()
            .max_connections(5)
            .connect(&url)
            .await?;
        sqlx::query("PRAGMA foreign_keys = ON").execute(&pool).await?;
        sqlx::migrate!("../migrations").run(&pool).await?;

        // 备份第二位置：settings.backup_dir 设置了目录时，同时拷一份过去
        if let Ok(Some((dir,))) = sqlx::query_as::<_, (String,)>(
            "SELECT value FROM settings WHERE key = 'backup_dir'",
        )
        .fetch_optional(&pool)
        .await
        {
            if !dir.trim().is_empty() && db_path.exists() {
                let d = std::path::PathBuf::from(dir.trim());
                if d.is_dir() {
                    let today = chrono::Utc::now().format("%Y%m%d").to_string();
                    let _ = std::fs::copy(&db_path, d.join(format!("clipcraft-{today}.db")));
                }
            }
        }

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
