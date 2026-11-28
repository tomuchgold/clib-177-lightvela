/// 过滤规则：内容长度上限、去重由 poller 调用本模块
pub const MAX_TEXT_LEN: usize = 100_000;
pub const MAX_IMAGE_BYTES: usize = 20 * 1024 * 1024;

pub fn accept_text(text: &str) -> bool {
    !text.trim().is_empty() && text.len() <= MAX_TEXT_LEN
}

pub fn accept_image(bytes_len: usize) -> bool {
    bytes_len > 0 && bytes_len <= MAX_IMAGE_BYTES
}
