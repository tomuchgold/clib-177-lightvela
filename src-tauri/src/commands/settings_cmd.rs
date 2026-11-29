use std::path::PathBuf;

use tauri::State;

use crate::db::error::{AppError, AppResult};
use crate::db::Db;

/// 列出 backups/ 下所有备份（文件名 + 修改时间），按时间倒序
#[tauri::command]
pub async fn list_db_backups(db: State<'_, Db>) -> AppResult<Vec<BackupInfo>> {
    let dir = db.data_dir.join("backups");
    let mut out: Vec<BackupInfo> = std::fs::read_dir(&dir)
        .map_err(|e| AppError::Invalid(format!("无备份目录: {e}")))?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().extension().map(|x| x == "db").unwrap_or(false))
        .filter_map(|e| {
            let meta = e.metadata().ok()?;
            Some(BackupInfo {
                filename: e.file_name().to_string_lossy().to_string(),
                size: meta.len(),
                modified: meta
                    .modified()
                    .ok()?
                    .duration_since(std::time::UNIX_EPOCH)
                    .ok()?
                    .as_secs() as i64,
            })
        })
        .collect();
    out.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(out)
}

/// 用指定备份覆盖当前数据库。覆盖后需要重启 ClipVela 才会重新加载。
#[tauri::command]
pub async fn restore_db_backup(db: State<'_, Db>, filename: String) -> AppResult<String> {
    // 防路径穿越：只允许纯文件名
    if filename.contains('/') || filename.contains('\\') || filename.contains("..") {
        return Err(AppError::Invalid("非法备份文件名".into()));
    }
    let backup = db.data_dir.join("backups").join(&filename);
    if !backup.exists() {
        return Err(AppError::NotFound(format!("备份 {filename}")));
    }
    // 还原前先把当前库也存一份，防手滑
    let db_path = db.data_dir.join("clipcraft.db");
    let safety = db
        .data_dir
        .join("backups")
        .join(format!("clipcraft-pre-restore.db"));
    if db_path.exists() {
        std::fs::copy(&db_path, &safety)
            .map_err(|e| AppError::Invalid(format!("备份当前库失败: {e}")))?;
    }
    std::fs::copy(&backup, &db_path)
        .map_err(|e| AppError::Invalid(format!("还原失败: {e}")))?;
    Ok(safety.to_string_lossy().to_string())
}

#[derive(serde::Serialize)]
pub struct BackupInfo {
    pub filename: String,
    pub size: u64,
    pub modified: i64,
}

#[tauri::command]
pub async fn get_setting(db: State<'_, Db>, key: String) -> AppResult<Option<String>> {
    read_setting(&db.pool, &key).await
}

#[tauri::command]
pub async fn set_setting(db: State<'_, Db>, key: String, value: String) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    )
    .bind(&key)
    .bind(&value)
    .bind(Db::now())
    .execute(&db.pool)
    .await?;
    Ok(())
}

async fn read_setting(pool: &sqlx::SqlitePool, key: &str) -> AppResult<Option<String>> {
    let row: Option<(String,)> =
        sqlx::query_as("SELECT value FROM settings WHERE key = ?").bind(key).fetch_optional(pool).await?;
    Ok(row.map(|r| r.0))
}
