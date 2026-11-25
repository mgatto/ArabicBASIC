//! Content-Length framing, as used by the Language Server Protocol and by `arabicbasic session`:
//!
//! ```text
//! Content-Length: <bytes>\r\n\r\n<that many bytes of UTF-8 JSON>
//! ```
//!
//! The web UI deals in whole messages; this turns them into frames and back.

/// Wraps one message in a frame.
pub fn encode(message: &str) -> Vec<u8> {
    let body = message.as_bytes();
    let mut frame = format!("Content-Length: {}\r\n\r\n", body.len()).into_bytes();
    frame.extend_from_slice(body);
    frame
}

/// Why a frame could not be read.
#[derive(Debug, PartialEq, Eq)]
pub enum FrameError {
    /// The header block has no usable `Content-Length`.
    MissingLength(String),
    /// The body is not valid UTF-8.
    NotUtf8,
}

impl std::fmt::Display for FrameError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            FrameError::MissingLength(header) => {
                write!(f, "frame without a Content-Length header: {header:?}")
            }
            FrameError::NotUtf8 => write!(f, "frame body is not valid UTF-8"),
        }
    }
}

/// Collects bytes from a stream and yields the messages in them. Chunks may split a header or a
/// body anywhere, including in the middle of a multi-byte character.
#[derive(Default)]
pub struct FrameParser {
    buffer: Vec<u8>,
}

/// The longest header block accepted: output that never ends its header is not a frame.
const MAX_HEADER_BYTES: usize = 64 * 1024;

/// The largest message accepted, so a corrupt length cannot make the app allocate without bound.
const MAX_MESSAGE_BYTES: usize = 64 * 1024 * 1024;

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|window| window == needle)
}

fn content_length(header: &str) -> Option<usize> {
    header.lines().find_map(|line| {
        let (name, value) = line.split_once(':')?;
        if name.trim().eq_ignore_ascii_case("content-length") {
            value.trim().parse().ok()
        } else {
            None
        }
    })
}

impl FrameParser {
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds bytes and returns the messages they completed.
    pub fn push(&mut self, chunk: &[u8]) -> Result<Vec<String>, FrameError> {
        self.buffer.extend_from_slice(chunk);
        let mut messages = Vec::new();

        loop {
            let Some(header_end) = find(&self.buffer, b"\r\n\r\n") else {
                if self.buffer.len() > MAX_HEADER_BYTES {
                    return Err(FrameError::MissingLength("(no end of header)".to_owned()));
                }
                return Ok(messages);
            };
            let header = String::from_utf8_lossy(&self.buffer[..header_end]).into_owned();
            let length = match content_length(&header) {
                Some(length) if length <= MAX_MESSAGE_BYTES => length,
                _ => return Err(FrameError::MissingLength(header)),
            };
            let body_start = header_end + 4;
            if self.buffer.len() < body_start + length {
                return Ok(messages);
            }
            let body = self.buffer[body_start..body_start + length].to_vec();
            self.buffer.drain(..body_start + length);
            messages.push(String::from_utf8(body).map_err(|_| FrameError::NotUtf8)?);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_bytes_not_characters() {
        let message = r#"{"text":"مرحبا"}"#;
        let framed = String::from_utf8(encode(message)).unwrap();

        assert!(framed.starts_with(&format!("Content-Length: {}\r\n\r\n", message.len())));
        assert!(message.len() > message.chars().count());
    }

    #[test]
    fn reads_back_what_it_wrote() {
        let mut parser = FrameParser::new();

        assert_eq!(parser.push(&encode("one")).unwrap(), ["one"]);
        assert_eq!(parser.push(&encode(r#"{"a":"ب"}"#)).unwrap(), [r#"{"a":"ب"}"#]);
    }

    #[test]
    fn yields_several_messages_from_one_chunk() {
        let mut parser = FrameParser::new();
        let wire = [encode("a"), encode("b"), encode("c")].concat();

        assert_eq!(parser.push(&wire).unwrap(), ["a", "b", "c"]);
    }

    #[test]
    fn copes_with_a_chunk_boundary_anywhere_even_inside_a_character() {
        let wire = [encode(r#"{"x":"أبجد"}"#), encode("second")].concat();

        for split in 1..wire.len() {
            let mut parser = FrameParser::new();
            let mut messages = parser.push(&wire[..split]).unwrap();
            messages.extend(parser.push(&wire[split..]).unwrap());
            assert_eq!(messages, [r#"{"x":"أبجد"}"#, "second"], "split at {split}");
        }
    }

    #[test]
    fn copes_with_one_byte_at_a_time() {
        let wire = encode(r#"{"x":"😀"}"#);
        let mut parser = FrameParser::new();
        let mut messages = Vec::new();

        for byte in wire {
            messages.extend(parser.push(&[byte]).unwrap());
        }

        assert_eq!(messages, [r#"{"x":"😀"}"#]);
    }

    #[test]
    fn ignores_other_headers_and_any_letter_case() {
        let mut parser = FrameParser::new();
        let raw = b"Content-Type: application/vscode-jsonrpc; charset=utf-8\r\ncontent-length: 2\r\n\r\nhi";

        assert_eq!(parser.push(raw).unwrap(), ["hi"]);
    }

    #[test]
    fn rejects_a_frame_with_no_length() {
        let mut parser = FrameParser::new();

        assert!(matches!(
            parser.push(b"Foo: bar\r\n\r\nbody"),
            Err(FrameError::MissingLength(_))
        ));
    }

    #[test]
    fn rejects_an_absurd_length() {
        let mut parser = FrameParser::new();

        assert!(matches!(
            parser.push(b"Content-Length: 99999999999\r\n\r\n"),
            Err(FrameError::MissingLength(_))
        ));
    }

    #[test]
    fn rejects_endless_text_with_no_header_end() {
        let mut parser = FrameParser::new();

        assert!(matches!(
            parser.push(&vec![b'x'; 70 * 1024]),
            Err(FrameError::MissingLength(_))
        ));
    }

    #[test]
    fn rejects_a_body_that_is_not_utf8() {
        let mut parser = FrameParser::new();

        assert_eq!(
            parser.push(b"Content-Length: 2\r\n\r\n\xff\xfe"),
            Err(FrameError::NotUtf8)
        );
    }

    #[test]
    fn waits_for_the_rest_of_a_body() {
        let mut parser = FrameParser::new();

        assert!(parser.push(b"Content-Length: 5\r\n\r\nab").unwrap().is_empty());
        assert_eq!(parser.push(b"cde").unwrap(), ["abcde"]);
    }
}
