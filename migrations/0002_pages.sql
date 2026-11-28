CREATE TABLE library_items (
    id            TEXT PRIMARY KEY,
    item_id       TEXT NOT NULL,
    title         TEXT,
    kind          TEXT NOT NULL,
    text_content  TEXT,
    image_path    TEXT,
    preview       TEXT,
    pinned        INTEGER NOT NULL DEFAULT 0,
    pinned_order  INTEGER,
    tags          TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL,
    deleted_at    TEXT
);
CREATE INDEX idx_lib_pinned ON library_items(pinned DESC, pinned_order);

CREATE TABLE pages (
    id            TEXT PRIMARY KEY,
    title         TEXT NOT NULL DEFAULT '未命名页面',
    sort_order    INTEGER NOT NULL,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL,
    deleted_at    TEXT
);
