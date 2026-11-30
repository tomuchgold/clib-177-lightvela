use std::path::PathBuf;
use std::sync::mpsc::Sender;
use std::time::Duration;

use sqlx::sqlite::SqlitePool;

use crate::db::{repo, Db};

use super::{filter, ClipContent};

const POLL_INTERVAL: Duration = Duration::from_millis(800);

/// Windows：查询剪贴板所有者进程名（用于"排除应用"过滤）
#[cfg(windows)]
pub fn clipboard_source_app() -> Option<String> {
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::DataExchange::GetClipboardOwner;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;

    unsafe {
        let hwnd = GetClipboardOwner();
        if hwnd.is_null() {
            return None;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return None;
        }
        let h: HANDLE = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut len: u32 = 512;
        let ok = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len);
        let _ = CloseHandle(h);
        if ok == 0 || len == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        Some(
            full.rsplit(['\\', '/'])
                .next()
                .unwrap_or(&full)
                .to_lowercase(),
        )
    }
}

/// 非 Windows 暂无来源进程信息
#[cfg(not(windows))]
pub fn clipboard_source_app() -> Option<String> {
    None
}

/// 读取 settings 表的捕获开关（每次轮询都查，开销 <0.1ms；值缺失=开启）
async fn capture_enabled(pool: &SqlitePool) -> bool {
    let row: Option<(String,)> = sqlx::query_as("SELECT value FROM settings WHERE key = 'capture_enabled'")
        .fetch_optional(pool)
        .await
        .ok()
        .flatten();
    row.map(|r| r.0 != "0").unwrap_or(true)
}

/// 读取轮询间隔毫秒数（settings 'capture_interval'，缺省 800，钳在 300..10000）
async fn poll_interval_ms(pool: &SqlitePool) -> u64 {
    let row: Option<(String,)> = sqlx::query_as("SELECT value FROM settings WHERE key = 'capture_interval'")
        .fetch_optional(pool)
        .await
        .ok()
        .flatten();
    row.and_then(|r| r.0.parse::<u64>().ok())
        .map(|ms| ms.clamp(300, 10_000))
        .unwrap_or(800)
}

/// 轮询系统剪贴板。capture 不知道 pages/library 的存在，只写 clipboard_items。
pub fn run(db: Db, notify_tx: Sender<String>) {
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("capture runtime");
    let pool = db.pool.clone();
    let data_dir = db.data_dir.clone();

    // 复用同一个剪贴板句柄，避免每 0.8s OpenClipboard 抢锁
    let mut clip = match arboard::Clipboard::new() {
        Ok(c) => c,
        Err(e) => {
            log::warn!("clipboard init failed, capture disabled: {e}");
            crate::capture::status::set_error(Some(format!("init: {e}")));
            return;
        }
    };

    let mut last_hash: Option<String> = None;
    rt.block_on(async {
        if let Ok(items) = repo::clipboard_item_repo::list_recent(&pool, 1).await {
            last_hash = items.first().map(|i| i.content_hash.clone());
        }
    });

    loop {
        let ms = rt.block_on(poll_interval_ms(&pool));
        std::thread::sleep(Duration::from_millis(ms));
        if !rt.block_on(capture_enabled(&pool)) {
            continue; // 设置页里关掉了捕获
        }
        let content = match super::read_from(&mut clip) {
            Ok(c) => c,
            Err(e) => {
                // 空剪贴板是常态，只记录非"empty"错误
                if !e.to_string().contains("empty") {
                    super::status::set_error(Some(format!("{e}")));
                }
                continue;
            }
        };

        let source = clipboard_source_app();
        let result = rt.block_on(handle_content(&pool, &data_dir, content, &last_hash, &source));
        match result {
            Ok(Some((hash, kind))) => {
                last_hash = Some(hash);
                let _ = notify_tx.send(kind);
            }
            Ok(None) => {} // 重复或被过滤
            Err(e) => {
                super::status::set_error(Some(format!("{e}")));
                log::warn!("capture failed: {e}");
            }
        }
    }
}

/// 读取排除应用列表（settings 'excluded_apps'，逗号分隔，小写）
async fn excluded_apps(pool: &SqlitePool) -> Vec<String> {
    let row: Option<(String,)> = sqlx::query_as("SELECT value FROM settings WHERE key = 'excluded_apps'")
        .fetch_optional(pool)
        .await
        .ok()
        .flatten();
    row.map(|r| {
        r.0.split(',')
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty())
            .collect()
    })
    .unwrap_or_default()
}

/// 来源应用命中排除列表则丢弃
fn is_excluded(source: &Option<String>, excluded: &[String]) -> bool {
    match source {
        Some(name) => excluded
            .iter()
            .any(|x| name == x || name.ends_with(x.as_str())),
        None => false,
    }
}

async fn handle_content(
    pool: &SqlitePool,
    data_dir: &PathBuf,
    content: ClipContent,
    last_hash: &Option<String>,
    source: &Option<String>,
) -> Result<Option<(String, String)>, crate::db::error::AppError> {
    let excluded = excluded_apps(pool).await;
    if is_excluded(source, &excluded) {
        return Ok(None);
    }
    match content {
        ClipContent::Text(text) => {
            if !filter::accept_text(&text) {
                return Ok(None);
            }
            let hash = Db::content_hash_text(&text);
            if Some(&hash) == last_hash.as_ref()
                || repo::clipboard_item_repo::exists_by_hash(pool, &hash).await?
            {
                return Ok(None);
            }
            let item = repo::clipboard_item_repo::ClipboardItem {
                id: Db::new_id(),
                kind: "text".into(),
                text_content: Some(text.clone()),
                image_path: None,
                image_hash: None,
                source_app: None,
                char_count: Some(text.chars().count() as i64),
                content_hash: hash.clone(),
                created_at: Db::now(),
            };
            repo::clipboard_item_repo::insert(pool, &item).await?;
            Ok(Some((hash, "text".to_string())))
        }
        ClipContent::Image { png, .. } => {
            if !filter::accept_image(png.len()) {
                return Ok(None);
            }
            let hash = Db::content_hash_image(&png);
            if Some(&hash) == last_hash.as_ref()
                || repo::clipboard_item_repo::exists_by_hash(pool, &hash).await?
            {
                return Ok(None);
            }
            let (rel, _thumb) = crate::capture::persist_image(data_dir, &png)?;
            let item = repo::clipboard_item_repo::ClipboardItem {
                id: Db::new_id(),
                kind: "image".into(),
                text_content: None,
                image_path: Some(rel.clone()),
                image_hash: Some(hash.clone()),
                source_app: None,
                char_count: None,
                content_hash: hash.clone(),
                created_at: Db::now(),
            };
            repo::clipboard_item_repo::insert(pool, &item).await?;
            Ok(Some((hash, "image".to_string())))
        }
    }
}
