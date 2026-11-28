use tauri::{AppHandle, Manager as _};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// 全局快捷键：Alt+Shift+V 唤起 quick-panel
pub fn register(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let sc: Shortcut = "Alt+Shift+V".parse()?;
    app.global_shortcut().on_shortcut(sc, |app, _sc, event| {
        if event.state() == ShortcutState::Pressed {
            if let Some(win) = app.get_webview_window("quick-panel") {
                if win.is_visible().unwrap_or(false) {
                    let _ = win.hide();
                } else {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
        }
    })?;
    Ok(())
}
