use std::path::PathBuf;

use clipcraft_lib::bridge::export::html::export_html;
use clipcraft_lib::bridge::export::Exporter;
use clipcraft_lib::compose;
use clipcraft_lib::db::Db;

#[tokio::test]
async fn full_flow_snapshot_and_export() {
    let dir = PathBuf::from("/tmp/clipcraft-test-db");
    let _ = std::fs::remove_dir_all(&dir);
    let db = Db::open(&dir).await.expect("db open");

    // compose：建页面
    let page = compose::create_page(&db.pool, "测试页面").await.expect("create page");
    let pages = compose::list_pages(&db.pool).await.expect("list pages");
    assert_eq!(pages.len(), 1);
    assert_eq!(pages[0].title, "测试页面");

    // bridge：从捕获流水插入文本块（模拟一条捕获记录）
    let item = clipcraft_lib::db::repo::clipboard_item_repo::ClipboardItem {
        id: "it1".into(),
        kind: "text".into(),
        text_content: Some("hello <clipcraft>\n第二行".into()),
        image_path: None,
        image_hash: None,
        source_app: None,
        char_count: Some(20),
        content_hash: "text:abc".into(),
        created_at: Db::now(),
    };
    clipcraft_lib::db::repo::clipboard_item_repo::insert(&db.pool, &item)
        .await
        .expect("insert item");
    let block = clipcraft_lib::bridge::insert_clipboard_item_to_page(&db, "it1", &page.id, None)
        .await
        .expect("insert to page");
    assert_eq!(block.kind, "text");
    assert_eq!(block.content.as_deref(), Some("hello <clipcraft>\n第二行"));

    // 溯源记录
    let (n,): (i64,) = sqlx::query_as("SELECT COUNT(1) FROM block_sources WHERE block_id = ?")
        .bind(&block.id)
        .fetch_one(&db.pool)
        .await
        .expect("count sources");
    assert_eq!(n, 1);

    // 分隔线 + 拖拽排序
    compose::insert_delimiter(&db.pool, &page.id, None).await.expect("delimiter");
    compose::reorder_blocks(&db.pool, &page.id, &[block.id.clone().to_string()]).await.expect("reorder");

    // 块内编辑
    compose::update_block_text(&db.pool, &block.id, "编辑后的文本").await.expect("edit");

    // HTML 导出
    let out = dir.join("out.html");
    export_html(&db, &page.id, &out).await.expect("export html");
    let html = std::fs::read_to_string(&out).expect("read html");
    assert!(html.contains("编辑后的文本"));
    assert!(html.contains("<hr/>"), "缺少分隔线");

    // PDF 不再是 stub：open_print_view 需要 AppHandle，纯 db 层测 markdown 渲染
    let md = clipcraft_lib::bridge::export::html::render_markdown_lite("# 标题\n**粗体** `代码`");
    assert!(md.contains("<h2>标题</h2>"));
    assert!(md.contains("<strong>粗体</strong>"));
    assert!(md.contains("<code>代码</code>"));

    // 幻灯片导出：reveal.js 模板 + 列表渲染
    let slides = clipcraft_lib::bridge::export::html::render_markdown_lite("- 甲\n- 乙\n1. 一\n2. 二\n> 引用");
    assert!(slides.contains("<ul>"), "缺 ul");
    assert!(slides.contains("<ol>"), "缺 ol");
    assert!(slides.contains("<blockquote>引用</blockquote>"), "缺引用");
    let slides_path = dir.join("slides.html");
    clipcraft_lib::bridge::export::slides::export_slides(&db, &page.id, &slides_path)
        .await
        .expect("slides export");
    let slides_html = std::fs::read_to_string(&slides_path).expect("read slides");
    assert!(slides_html.contains("Reveal.initialize"), "缺 reveal 初始化");
    assert!(slides_html.contains("<section"), "缺幻灯片 section");

    // Markdown 导出：标题 + 文本内容 + 分隔线
    let md_path = dir.join("page.md");
    let written = clipcraft_lib::bridge::export::md::export_md(&db, &page.id, &md_path)
        .await
        .expect("md export");
    assert_eq!(written, md_path.display().to_string());
    let md = std::fs::read_to_string(&md_path).expect("read md");
    assert!(md.starts_with("# "), "缺标题");
    assert!(md.contains("---"), "缺分隔线");

    // 页面上移/下移
    clipcraft_lib::db::repo::page_repo::move_page(&db.pool, &page.id, -1)
        .await
        .expect("move_page");

    // 素材软删不影响页面
    clipcraft_lib::db::repo::library_repo::soft_delete(&db.pool, "whatever").await.ok();
    let blocks = compose::list_blocks(&db.pool, &page.id).await.expect("blocks");
    assert_eq!(blocks.len(), 2); // text + delimiter

    // 去重：同 hash 内容不重复入库
    let dup = clipcraft_lib::db::repo::clipboard_item_repo::exists_by_hash(&db.pool, "text:abc")
        .await
        .expect("exists");
    assert!(dup);
}
