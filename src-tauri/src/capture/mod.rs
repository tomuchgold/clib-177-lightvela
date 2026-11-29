pub mod filter;
pub mod poller;

use arboard::Clipboard;
use std::path::Path;
use std::sync::mpsc;

/// 持久化图片：原图 + 缩略图（前端列表用缩略图，点击看原图）
/// 返回 (原图相对路径, 缩略图相对路径)
pub fn persist_image(data_dir: &Path, png: &[u8]) -> std::io::Result<(String, String)> {
    let id = crate::db::Db::new_id();
    let rel = format!("images/{id}.png");
    std::fs::write(data_dir.join(&rel), png)?;

    let thumbs_dir = data_dir.join("images/thumbs");
    std::fs::create_dir_all(&thumbs_dir)?;
    let thumb_rel = format!("images/thumbs/{id}.png");

    // 生成最大边 320px 的缩略图；失败则回退复制原图
    let thumb = image::load_from_memory(png).ok().and_then(|img| {
        let mut buf = std::io::Cursor::new(Vec::new());
        img.thumbnail(320, 320)
            .write_to(&mut buf, image::ImageFormat::Png)
            .ok()?;
        Some(buf.into_inner())
    });
    match thumb {
        Some(bytes) => std::fs::write(data_dir.join(&thumb_rel), bytes)?,
        None => std::fs::write(data_dir.join(&thumb_rel), png)?,
    }
    Ok((rel, thumb_rel))
}

/// 从系统剪贴板读取当前内容（阻塞调用，勿在 async 上下文直接用）
pub fn read_clipboard() -> Result<ClipContent, crate::db::error::AppError> {
    let mut clip =
        Clipboard::new().map_err(|e| crate::db::error::AppError::Clipboard(e.to_string()))?;
    read_from(&mut clip)
}

/// 复用已有剪贴板句柄读取（poller 用，避免频繁 OpenClipboard 抢锁）
pub fn read_from(clip: &mut Clipboard) -> Result<ClipContent, crate::db::error::AppError> {
    if let Ok(text) = clip.get_text() {
        if !text.trim().is_empty() {
            return Ok(ClipContent::Text(text));
        }
    }
    if let Ok(img) = clip.get_image() {
        let w = img.width as i64;
        let h = img.height as i64;
        // ARGB8 -> RGBA8 PNG
        let mut rgba = Vec::with_capacity(img.bytes.len());
        for px in img.bytes.chunks(4) {
            rgba.extend_from_slice(&[px[0], px[1], px[2], px[3]]);
        }
        let dyn_img =
            image::RgbaImage::from_raw(img.width as u32, img.height as u32, rgba)
                .ok_or_else(|| crate::db::error::AppError::Clipboard("bad image data".into()))?;
        return Ok(ClipContent::Image {
            png: encode_png(&dyn_img)?,
            width: w,
            height: h,
        });
    }
    Err(crate::db::error::AppError::Clipboard("empty".into()))
}

pub fn encode_png(img: &image::RgbaImage) -> Result<Vec<u8>, crate::db::error::AppError> {
    let mut buf = std::io::Cursor::new(Vec::new());
    img.write_to(&mut buf, image::ImageFormat::Png)?;
    Ok(buf.into_inner())
}

#[derive(Debug, Clone)]
pub enum ClipContent {
    Text(String),
    Image {
        png: Vec<u8>,
        width: i64,
        height: i64,
    },
}

/// capture 对外只暴露这一个接口：把新内容交给本模块处理
pub fn start_capture_thread(
    db: crate::db::Db,
    tx: mpsc::Sender<String>,
) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        crate::capture::status::set_alive(true);
        poller::run(db, tx)
    })
}

/// 诊断状态（供 capture_status 命令读取）
pub mod status {
    use std::sync::atomic::{AtomicBool, Ordering};

    static ALIVE: AtomicBool = AtomicBool::new(false);
    static LAST_ERROR: once_cell::sync::Lazy<std::sync::Mutex<Option<String>>> =
        once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

    pub fn set_alive(v: bool) {
        ALIVE.store(v, Ordering::Relaxed);
    }
    pub fn is_alive() -> bool {
        ALIVE.load(Ordering::Relaxed)
    }
    pub fn set_error(e: Option<String>) {
        *LAST_ERROR.lock().unwrap() = e;
    }
    pub fn last_error() -> Option<String> {
        LAST_ERROR.lock().unwrap().clone()
    }
}
