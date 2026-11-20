// Content-Length framing, as used by the Language Server Protocol and by `arabicbasic session`:
//
//   Content-Length: <bytes>\r\n\r\n<that many bytes of UTF-8 JSON>
//
// The UI's channels carry whole messages, so the host turns frames into messages and back.

/** Wraps one message in a frame. */
export function frame(message) {
  const body = Buffer.from(message, "utf8");
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "ascii"), body]);
}

/**
 * Collects bytes from a stream and yields the messages in them. Chunks may split a header or a
 * body anywhere, including in the middle of a multi-byte character.
 */
export class FrameParser {
  #buffer = Buffer.alloc(0);

  /**
   * @param {Buffer} chunk
   * @returns {string[]} the messages completed by this chunk
   */
  push(chunk) {
    this.#buffer = Buffer.concat([this.#buffer, chunk]);
    const messages = [];

    for (;;) {
      const headerEnd = this.#buffer.indexOf("\r\n\r\n");
      if (headerEnd < 0) {
        return messages;
      }
      const header = this.#buffer.subarray(0, headerEnd).toString("ascii");
      const match = /^content-length:\s*(\d+)\s*$/im.exec(header);
      if (!match) {
        throw new Error(`frame without a Content-Length header: ${JSON.stringify(header)}`);
      }
      const length = Number(match[1]);
      const bodyStart = headerEnd + 4;
      if (this.#buffer.length < bodyStart + length) {
        return messages;
      }
      messages.push(this.#buffer.subarray(bodyStart, bodyStart + length).toString("utf8"));
      this.#buffer = this.#buffer.subarray(bodyStart + length);
    }
  }
}
