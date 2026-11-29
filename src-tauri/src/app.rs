use std::sync::mpsc;
use tauri::{Emitter, Manager};
use tauri_plugin_autostart::MacosLauncher;

use crate::db::Db;

pub fn run() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .on_window_event(|window, event| {
            // 主窗口点 ✕ → 隐藏到托盘（捕获继续），退出走托盘菜单
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    window.hide().ok();
                    api.prevent_close();
                }
            }
        })
        .setup(|app| {
            // 初始化数据库
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("app data dir");
            let db = tauri::async_runtime::block_on(Db::open(&data_dir))
                .expect("db init failed");
            app.manage(db.clone());

            // 启动剪贴板捕获线程
            let (tx, rx) = mpsc::channel::<String>();
            crate::capture::start_capture_thread(db.clone(), tx);
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                while let Ok(kind) = rx.recv() {
                    let _ = handle.emit("clip-captured", kind);
                    // 捕获到新内容 → 重建托盘"最近剪贴板"菜单
                    let db = handle.state::<Db>();
                    if let Ok(items) = tauri::async_runtime::block_on(async {
                        crate::db::repo::clipboard_item_repo::list_recent(&db.inner().pool, 5).await
                    }) {
                        crate::platform::tray::update_recent(
                            &handle,
                            items
                                .into_iter()
                                .map(|i| (i.id, i.kind, i.text_content))
                                .collect(),
                        );
                    }
                }
            });

            // 托盘 + 全局快捷键
            crate::platform::tray::setup(app.handle())?;
            if let Err(e) = crate::platform::shortcut::register(app.handle()) {
                log::warn!("global shortcut register failed: {e}");
            }
            Ok(())
        })
        .invoke_handler(crate::commands::handlers())
        .run(tauri::generate_context!())
        .expect("error while running ClipCraft");
}
