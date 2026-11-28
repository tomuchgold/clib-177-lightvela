CREATE TABLE clipboard_items (
    id            TEXT PRIMARY KEY,
    kind          TEXT NOT NULL CHECK (kind IN ('text','image','file_list')),
    text_content  TEXT,
    image_path    TEXT,
    image_hash    TEXT,
    source_app    TEXT,
    char_count    INTEGER,
    content_hash  TEXT NOT NULL,
    created_at    TEXT NOT NULL
);
CREATE INDEX idx_clip_created ON clipboard_items(created_at DESC);
CREATE INDEX idx_clip_hash    ON clipboard_items(content_hash);
