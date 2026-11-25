import { describe, expect, it } from "vitest";
import { FrameParser, frame } from "../relay/framing.mjs";

describe("framing", () => {
  it("counts bytes, not characters", () => {
    const message = '{"text":"مرحبا"}';
    const framed = frame(message).toString("utf8");

    expect(framed.startsWith(`Content-Length: ${Buffer.byteLength(message)}\r\n\r\n`)).toBe(true);
    expect(Buffer.byteLength(message)).toBeGreaterThan(message.length);
  });

  it("reads back what it wrote", () => {
    const parser = new FrameParser();

    expect(parser.push(frame("one"))).toEqual(["one"]);
    expect(parser.push(frame('{"a":"ب"}'))).toEqual(['{"a":"ب"}']);
  });

  it("yields several messages from one chunk", () => {
    const parser = new FrameParser();

    const messages = parser.push(Buffer.concat([frame("a"), frame("b"), frame("c")]));

    expect(messages).toEqual(["a", "b", "c"]);
  });

  it("copes with a chunk boundary anywhere, even inside a character", () => {
    const wire = Buffer.concat([frame('{"x":"أبجد"}'), frame("second")]);

    for (let split = 1; split < wire.length; split++) {
      const parser = new FrameParser();
      const messages = [...parser.push(wire.subarray(0, split)), ...parser.push(wire.subarray(split))];
      expect(messages, `split at ${split}`).toEqual(['{"x":"أبجد"}', "second"]);
    }
  });

  it("copes with one byte at a time", () => {
    const wire = frame('{"x":"😀"}');
    const parser = new FrameParser();
    const messages: string[] = [];

    for (const byte of wire) {
      messages.push(...parser.push(Buffer.from([byte])));
    }

    expect(messages).toEqual(['{"x":"😀"}']);
  });

  it("ignores other headers and any letter case", () => {
    const parser = new FrameParser();
    const body = "hi";
    const raw = `Content-Type: application/vscode-jsonrpc; charset=utf-8\r\ncontent-length: ${body.length}\r\n\r\n${body}`;

    expect(parser.push(Buffer.from(raw))).toEqual(["hi"]);
  });

  it("rejects a frame with no length", () => {
    const parser = new FrameParser();

    expect(() => parser.push(Buffer.from("Foo: bar\r\n\r\nbody"))).toThrow(/Content-Length/);
  });
});
