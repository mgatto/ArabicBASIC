import { describe, expect, it } from "vitest";
import { KEYWORDS } from "../src/generated/keywords";
import { nextToken, stringEnd, tokenize, type TokenKind } from "../src/tokenizer";

/** The tokens of a text as [kind, text] pairs, dropping the ones that are not highlighted. */
function kinds(text: string): Array<[TokenKind, string]> {
  return tokenize(text)
    .filter((token) => token.kind !== "other")
    .map((token) => [token.kind, text.slice(token.start, token.end)]);
}

describe("tokenizer", () => {
  it("separates keywords, names, numbers and strings", () => {
    expect(kinds('صار ن = ٦ اطبع "نص"')).toEqual([
      ["keyword", "صار"],
      ["identifier", "ن"],
      ["number", "٦"],
      ["keyword", "اطبع"],
      ["string", '"نص"'],
    ]);
  });

  it("knows every keyword the grammar has", () => {
    for (const keyword of KEYWORDS) {
      expect(kinds(keyword), keyword).toEqual([["keyword", keyword]]);
    }
  });

  it("prefers a longer identifier to a keyword it starts with", () => {
    expect(kinds("اطبعس")).toEqual([["identifier", "اطبعس"]]);
    expect(kinds("صارم")).toEqual([["identifier", "صارم"]]);
  });

  it("reads keywords of two words as one token", () => {
    expect(kinds("ختام اذا")).toEqual([["keyword", "ختام اذا"]]);
    expect(kinds("وإلا اذا")).toEqual([["keyword", "وإلا اذا"]]);
    expect(kinds("ختام طالما")).toEqual([["keyword", "ختام طالما"]]);
    // a lone first word is a keyword (وإلا) or a name (ختام) on its own
    expect(kinds("وإلا")).toEqual([["keyword", "وإلا"]]);
    expect(kinds("ختام")).toEqual([["identifier", "ختام"]]);
  });

  it("recognises the keywords with a feminine ending or question mark", () => {
    expect(kinds("التالي")).toEqual([["keyword", "التالي"]]);
    expect(kinds("التالية")).toEqual([["keyword", "التالية"]]);
    expect(kinds("فارغ؟")).toEqual([["keyword", "فارغ؟"]]);
    expect(kinds("فارغة؟")).toEqual([["keyword", "فارغة؟"]]);
    expect(kinds("فارغ")).toEqual([["identifier", "فارغ"]]);
  });

  it("is case sensitive for the ASCII built-ins", () => {
    expect(kinds("ABS")).toEqual([["keyword", "ABS"]]);
    expect(kinds("abs")).toEqual([]);
  });

  it("reads numbers the way the lexer does", () => {
    expect(kinds("٠")).toEqual([["number", "٠"]]);
    expect(kinds("12")).toEqual([["number", "12"]]);
    expect(kinds("١٢٣")).toEqual([["number", "١٢٣"]]);
    expect(kinds("1.5")).toEqual([["number", "1.5"]]);
    expect(kinds("١٫٥")).toEqual([["number", "١٫٥"]]);
    // a zero does not start a longer number: 05 is the numbers 0 and 5
    expect(kinds("05")).toEqual([
      ["number", "0"],
      ["number", "5"],
    ]);
  });

  it("allows digits, underscores and marks inside a name but not at its start", () => {
    expect(kinds("س١_ب")).toEqual([["identifier", "س١_ب"]]);
    expect(kinds("١س")).toEqual([
      ["number", "١"],
      ["identifier", "س"],
    ]);
  });

  it("reads a comment to the end of its line", () => {
    expect(kinds("اطبع ١ // تعليق\nاطبع ٢")).toEqual([
      ["keyword", "اطبع"],
      ["number", "١"],
      ["comment", "// تعليق"],
      ["keyword", "اطبع"],
      ["number", "٢"],
    ]);
  });

  it("lets a string span lines and protects a quote with a backslash", () => {
    expect(kinds('"أ\nب"')).toEqual([["string", '"أ\nب"']]);
    expect(kinds('"a\\"b" ١')).toEqual([
      ["string", '"a\\"b"'],
      ["number", "١"],
    ]);
  });

  it("runs an unterminated string to the end", () => {
    expect(kinds('اطبع "نص')).toEqual([
      ["keyword", "اطبع"],
      ["string", '"نص'],
    ]);
  });

  it("finds where a string ends", () => {
    expect(stringEnd('"ab" c', 0)).toBe(4);
    expect(stringEnd('"a\\"b"', 0)).toBe(6);
    expect(stringEnd('"abc', 0)).toBe(-1);
  });

  it("steps over a character outside the basic plane in one go", () => {
    const text = "😀 ١";

    expect(kinds(text)).toEqual([["number", "١"]]);
    expect(nextToken(text, 0)).toEqual({ kind: "other", start: 0, end: 2 });
  });

  it("returns null when only whitespace is left", () => {
    expect(nextToken("   \n\t", 0)).toBeNull();
    expect(nextToken("", 0)).toBeNull();
  });
});

describe("tokenizer and directional marks", () => {
  it("steps over marks between tokens, as the interpreter removes them before lexing", () => {
    expect(kinds("صار ن \u200F=\u200E ٦")).toEqual([
      ["keyword", "صار"],
      ["identifier", "ن"],
      ["number", "٦"],
    ]);
  });
});
