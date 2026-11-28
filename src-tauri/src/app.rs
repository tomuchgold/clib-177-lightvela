use std::sync::mpsc;
use tauri::Manager;
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::GlobalShortcutExt;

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

    // dialog/fs 插件已注册；DialogExt 由命令层间接使用
    let _ = std::marker::PhantomData::<fn() -> tauri_plugin_dialog::DialogExt<'static>>;
}
