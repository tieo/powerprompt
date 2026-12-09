//! Byte offsets to the line, column and UTF-16 offsets the model reports.

use crate::model::Range;

pub struct LineIndex<'a> {
    src: &'a str,
    /// Byte offset of each line start.
    starts: Vec<usize>,
    /// UTF-16 offset of each line start.
    starts16: Vec<usize>,
}

impl<'a> LineIndex<'a> {
    pub fn new(src: &'a str) -> Self {
        let mut starts = vec![0];
        let mut starts16 = vec![0];
        let mut u16 = 0;
        for (i, c) in src.char_indices() {
            u16 += c.len_utf16();
            if c == '\n' {
                starts.push(i + 1);
                starts16.push(u16);
            }
        }
        Self { src, starts, starts16 }
    }

    /// (1-based line, 1-based UTF-16 column, UTF-16 offset) of a byte offset.
    fn pos(&self, byte: usize) -> (u32, u32, u32) {
        let byte = byte.min(self.src.len());
        let line = self.starts.partition_point(|&s| s <= byte) - 1;
        let col: usize = self.src[self.starts[line]..byte].encode_utf16().count();
        (line as u32 + 1, col as u32 + 1, (self.starts16[line] + col) as u32)
    }

    pub fn range(&self, r: std::ops::Range<usize>) -> Range {
        let (line, col, start) = self.pos(r.start);
        let (end_line, end_col, end) = self.pos(r.end);
        Range { line, col, end_line, end_col, start, end }
    }
}
