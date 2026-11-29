use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Emitter,
};

use crate::db::Db;

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "打开 ClipVela", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .show_menu_on_left_click(false) // 左键交给下面的图标点击事件
        .tooltip("ClipVela")
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if let Some(clip_id) = id.strip_prefix("clip:") {
                crate::platform::tray::handle_clip_menu(app, clip_id);
            } else {
                match id {
                    "show" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                }
            }
        })
        .on_tray_icon_event(|tray, event| {
            // 左键单击托盘图标 → 显示主窗口
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

fn show_main(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

/// 用最近 N 条剪贴板记录重建托盘菜单；点击条目 = 把该内容写回系统剪贴板
pub fn update_recent(app: &AppHandle, items: Vec<(String, String, Option<String>)>) {
    if let Some(tray) = app.tray_by_id("main-tray") {
        rebuild_menu(app, &tray, items);
    }
}

fn rebuild_menu(
    app: &AppHandle,
    tray: &tauri::tray::TrayIcon,
    items: Vec<(String, String, Option<String>)>,
) {
    use tauri::menu::IsMenuItem;
    let mut built: Vec<Box<dyn IsMenuItem<tauri::Wry>>> = Vec::new();

    if let Ok(t) = MenuItem::with_id(app, "recent-title", "最近剪贴板：", false, None::<&str>) {
        built.push(Box::new(t));
    }
    if let Ok(s) = PredefinedMenuItem::separator(app) {
        built.push(Box::new(s));
    }

    for (id, kind, text) in items.iter() {
        let label = match kind.as_str() {
            "image" => "🖼 图片".to_string(),
            _ => {
                let t = text.clone().unwrap_or_default().replace(['\n', '\r'], " ");
                let t: String = t.chars().take(40).collect();
                if t.chars().count() > 39 { format!("{t}…") } else { t }
            }
        };
        let item_id = format!("clip:{id}");
        if let Ok(mi) = MenuItem::with_id(app, &item_id, &label, true, None::<&str>) {
            built.push(Box::new(mi));
        }
    }

    if let Ok(s) = PredefinedMenuItem::separator(app) {
        built.push(Box::new(s));
    }
    if let Ok(show) = MenuItem::with_id(app, "show", "打开 ClipVela", true, None::<&str>) {
        built.push(Box::new(show));
    }
    if let Ok(quit) = MenuItem::with_id(app, "quit", "退出", true, None::<&str>) {
        built.push(Box::new(quit));
    }

    let refs: Vec<&dyn IsMenuItem<tauri::Wry>> = built.iter().map(|b| b.as_ref()).collect();
    if let Ok(menu) = Menu::with_items(app, &refs) {
        let _ = tray.set_menu(Some(menu));
    }
}

/// 菜单点击 clip:<id>：把对应内容写回系统剪贴板并弹窗
pub fn handle_clip_menu(app: &AppHandle, id: &str) {
    let db = app.state::<Db>();
    let result = tauri::async_runtime::block_on(async {
        crate::db::repo::clipboard_item_repo::get(&db.pool, id).await
    });
    let Ok(item) = result else { return };
    let copy = || -> Result<(), String> {
        let mut clip = arboard::Clipboard::new().map_err(|e| e.to_string())?;
        match (item.kind.as_str(), item.text_content.clone()) {
            ("text", Some(t)) => clip.set_text(t).map_err(|e| e.to_string()),
            ("image", _) => {
                let path = db.data_dir.join(item.image_path.clone().unwrap_or_default());
                let img = image::open(&path).map_err(|e| e.to_string())?;
                let rgba = img.to_rgba8();
                let (w, h) = (rgba.width() as usize, rgba.height() as usize);
                clip.set_image(arboard::ImageData {
                    width: w as _,
                    height: h as _,
                    bytes: std::borrow::Cow::Owned(rgba.into_raw()),
                }).map_err(|e| e.to_string())
            }
            _ => Err("不支持的类型".into()),
        }
    };
    match copy() {
        Ok(()) => {
            let _ = app.emit("clip-captured", "tray-copy");
            show_main(app);
        }
        Err(e) => log::warn!("tray copy failed: {e}"),
    }
}
