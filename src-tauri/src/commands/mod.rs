pub mod bridge_cmd;
pub mod capture_cmd;
pub mod compose_cmd;
pub mod library_cmd;
pub mod settings_cmd;
pub mod trash_cmd;

use tauri::generate_handler;

pub fn handlers() -> impl Fn(tauri::ipc::Invoke) -> bool {
    generate_handler![
        capture_cmd::get_clipboard_items,
        capture_cmd::clear_clipboard_item,
        capture_cmd::capture_status,
        library_cmd::list_library,
        library_cmd::save_current_clipboard_to_library,
        library_cmd::save_clipboard_item_to_library,
        library_cmd::toggle_library_pin,
        library_cmd::rename_library_item,
        library_cmd::update_library_tags,
        library_cmd::delete_library_item,
        compose_cmd::list_pages,
        compose_cmd::create_page,
        compose_cmd::rename_page,
        compose_cmd::delete_page,
        compose_cmd::list_blocks,
        compose_cmd::insert_delimiter,
        compose_cmd::insert_text_block,
        compose_cmd::update_block_text,
        compose_cmd::delete_block,
        compose_cmd::update_block_transform,
        compose_cmd::reorder_blocks,
        bridge_cmd::insert_item_to_page,
        bridge_cmd::copy_page_to_clipboard,
        bridge_cmd::resolve_asset_path,
        bridge_cmd::export_page_html,
        bridge_cmd::export_page_pdf,
        bridge_cmd::export_page_slides,
        bridge_cmd::search_all,
        bridge_cmd::paste_clipboard_item,
        bridge_cmd::preview_page,
        bridge_cmd::export_page_markdown,
        bridge_cmd::move_page,
        compose_cmd::merge_blocks,
        compose_cmd::move_block_to_page,
        compose_cmd::read_block_image_base64,
        compose_cmd::save_block_image_edit,
        settings_cmd::get_setting,
        settings_cmd::set_setting,
        settings_cmd::list_db_backups,
        settings_cmd::restore_db_backup,
        trash_cmd::list_trash,
        trash_cmd::restore_page,
        trash_cmd::restore_library_item,
        trash_cmd::batch_delete_library,
        trash_cmd::batch_insert_library,
        trash_cmd::batch_update_tags
    ]
}
