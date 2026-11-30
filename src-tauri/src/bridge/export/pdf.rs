use std::path::PathBuf;

use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::db::Db;
use crate::db::error::AppResult;

/// 打开"打印视图"窗口：加载带 autoprint 参数的导出 HTML，
/// 页面加载完成后自动调起系统打印对话框（用户选择"另存为 PDF"）。
/// 说明：wry/tauri 目前没有暴露程序化 print_to_pdf，此方案全平台可用且保留图片与中文字体。
pub async fn open_print_view(
    app: &tauri::AppHandle,
    db: &Db,
    page_id: &str,
    auto_print: bool,
) -> AppResult<PathBuf> {
    let out = db.data_dir.join("exports").join(format!("print-{page_id}.html"));
    super::html::export_html(db, page_id, &out).await?;

    let label = format!("print-view-{page_id}");
    // 已存在则先关掉旧窗口
    if let Some(w) = app.get_webview_window(&label) {
        let _ = w.close();
    }
    // 关键修复：必须用 file:// URL。之前直接把 Windows 路径（C:\Users\...）当 URL 传，
    // url.parse() 失败或得到垃圾地址 → 打印窗口白屏/报错。
    let mut url = tauri::Url::from_file_path(&out)
        .map_err(|_| crate::db::error::AppError::Invalid(format!("非法文件路径: {}", out.display())))?;
    if auto_print {
        url.set_query(Some("autoprint=1"));
    }
    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(url))
    .title("打印 / 另存为 PDF")
    .inner_size(860.0, 900.0)
    .build()
    .map_err(|e| crate::db::error::AppError::Invalid(format!("打开打印窗口失败: {e}")))?;

    // 加载完按需自动唤起打印对话框（预览模式不唤起）
    if auto_print {
        let win = window.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(1200));
            let _ = win.eval("setTimeout(() => window.print(), 300);");
        });
    }
    Ok(out)
}
