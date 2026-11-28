CREATE TABLE blocks (
    id            TEXT PRIMARY KEY,
    page_id       TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    kind          TEXT NOT NULL CHECK (kind IN ('text','image','delimiter')),
    content       TEXT,
    image_path    TEXT,
    image_width   INTEGER,
    image_height  INTEGER,
    sort_order    INTEGER NOT NULL,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
);
CREATE INDEX idx_blocks_page ON blocks(page_id, sort_order);

CREATE TABLE block_sources (
    block_id           TEXT PRIMARY KEY REFERENCES blocks(id) ON DELETE CASCADE,
    library_item_id    TEXT,
    clipboard_item_id  TEXT,
    title              TEXT,
    created_at         TEXT NOT NULL
);

CREATE TABLE settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

PRAGMA foreign_keys = ON;
