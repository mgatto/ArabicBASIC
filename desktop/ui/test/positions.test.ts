import { describe, expect, it } from "vitest";
import { rangeToOffsets, sanitize } from "../src/positions";

function covered(source: string, range: { line: number; column: number; endLine: number; endColumn: number }) {
  const { from, to } = rangeToOffsets(source, range);
  return source.slice(from, to);
}

describe("sanitize", () => {
  it("drops directional marks outside strings only", () => {
    expect(sanitize("ن\u200F=\u200E٦").text).toBe("ن=٦");
    expect(sanitize('"أ\u200Fب"').text).toBe('"أ\u200Fب"');
  });

  it("remembers where each kept character was", () => {
    const { text, rawIndex } = sanitize("ن\u200F=");

    expect(text).toBe("ن=");
    expect(rawIndex).toEqual([0, 2, 3]);
  });

  it("is not fooled by an escaped quote", () => {
    const { text } = sanitize('"a\\"\u200F" \u200F x');

    expect(text).toBe('"a\\"\u200F"  x');
  });
});

describe("rangeToOffsets", () => {
  it("maps a range on the first line", () => {
    expect(covered("اطبع س\n", { line: 1, column: 5, endLine: 1, endColumn: 6 })).toBe("س");
  });

  it("counts lines by line feeds", () => {
    expect(covered("اطبع ١\nاطبع س\n", { line: 2, column: 5, endLine: 2, endColumn: 6 })).toBe("س");
  });

  it("counts columns in code points, so an emoji is one column", () => {
    const source = 'اطبع "😀" , س\n';

    // the emoji is one code point but two UTF-16 units: س is at column 11, offset 12
    expect(covered(source, { line: 1, column: 11, endLine: 1, endColumn: 12 })).toBe("س");
  });

  it("accounts for directional marks that the interpreter never saw", () => {
    const source = "صار ن \u200F=\u200E ٦\n";

    // in the cleaned text "صار ن = ٦" the digit is at column 8
    expect(covered(source, { line: 1, column: 8, endLine: 1, endColumn: 9 })).toBe("٦");
    expect(covered(source, { line: 1, column: 6, endLine: 1, endColumn: 7 })).toBe("=");
  });

  it("ends a range after its last character, not after marks that follow it", () => {
    const source = "ن\u200F = ١\n";

    expect(covered(source, { line: 1, column: 0, endLine: 1, endColumn: 1 })).toBe("ن");
  });

  it("covers a range that spans lines", () => {
    const source = "أ\nب\nج\n";

    expect(covered(source, { line: 1, column: 0, endLine: 2, endColumn: 1 })).toBe("أ\nب");
  });

  it("gives an empty range for an empty one", () => {
    const { from, to } = rangeToOffsets("اطبع ", { line: 1, column: 5, endLine: 1, endColumn: 5 });

    expect(from).toBe(to);
  });

  it("stays inside the text for a position past its end", () => {
    const source = "أ";
    const { from, to } = rangeToOffsets(source, { line: 9, column: 9, endLine: 9, endColumn: 10 });

    expect(from).toBeLessThanOrEqual(source.length);
    expect(to).toBeLessThanOrEqual(source.length);
  });
});
