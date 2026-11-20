// A tokenizer for ArabicBASIC that makes the same choices as the ANTLR lexer
// (src/main/antlr4/ArabicBASICLexer.g4): at each position the longest token wins, and a keyword
// beats an identifier of the same length. It exists so the editor can colour text instantly,
// without waiting for the language server; test/integration/drift.test.ts checks it against the
// server's own classification.
import { KEYWORDS } from "./generated/keywords";

export type TokenKind = "keyword" | "number" | "string" | "comment" | "identifier" | "other";

export interface Token {
  kind: TokenKind;
  /** UTF-16 offsets into the text; {@code end} is exclusive. */
  start: number;
  end: number;
}

/** Letters of the Arabic script used in identifiers (ARABIC_LETTER in the lexer). */
const ARABIC_LETTER =
  "\\u0621-\\u063A\\u0641-\\u064A\\u066E-\\u066F\\u0671-\\u06D3\\u06D5\\u06EE-\\u06EF\\u06FA-\\u06FC\\u06FF";
/** Combining marks (ARABIC_MARK). */
const ARABIC_MARK = "\\u064B-\\u065F\\u0670\\u06D6-\\u06ED\\u08D3-\\u08E1\\u08E3-\\u08FF";
/** Western, Arabic-Indic and Eastern Arabic-Indic digits (ID_DIGIT). */
const ID_DIGIT = "0-9\\u0660-\\u0669\\u06F0-\\u06F9";

const IDENTIFIER = new RegExp(
  `[${ARABIC_LETTER}][${ARABIC_LETTER}${ARABIC_MARK}\\u200C\\u200D${ID_DIGIT}_\\u0640]*`,
  "y",
);
// DIGIT is narrower than ID_DIGIT: no Eastern Arabic-Indic digits.
const DIGIT = "0-9\\u0660-\\u0669";
const REAL = new RegExp(`[${DIGIT}][.,\\u060C\\u066B][${DIGIT}]+`, "y");
// The lexer reads a lone zero, or a non-zero digit followed by digits, so "05" is two numbers.
const INTEGER = new RegExp(`[0\\u0660]|[1-9\\u0661-\\u0669][${DIGIT}]*`, "y");
// NEXT_ADJ and STACK_EMPTY_PRED: keywords with an optional feminine ending.
const NEXT_ADJ = /\u0627\u0644\u062A\u0627\u0644\u064A\u0629?/y;
const STACK_EMPTY_PRED = /\u0641\u0627\u0631\u063A\u0629?\u061F/y;
/**
 * What the lexer skips: WS, BOM, and the line terminators (EOL, which has no highlighting). The
 * interpreter also removes directional marks before it lexes, so they count as skipped here.
 */
const SKIPPED =
  /[\t\u000B\u000C \u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF\r\n\u0085\u2028\u2029\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/;
const LINE_BREAK = /[\r\n\u0085\u2028\u2029]/;

function matchAt(pattern: RegExp, text: string, pos: number): number {
  pattern.lastIndex = pos;
  const match = pattern.exec(text);
  return match ? match[0].length : 0;
}

/**
 * The end of a string literal starting at {@code pos} (which holds the opening quote): a backslash
 * protects the character after it, and a string may span lines.
 *
 * @return the offset just past the closing quote, or -1 if the string is never closed
 */
export function stringEnd(text: string, pos: number): number {
  for (let i = pos + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") {
      i++;
    } else if (ch === '"') {
      return i + 1;
    }
  }
  return -1;
}

/** Keywords sorted so that, among those starting with the same character, longer ones come first. */
const KEYWORDS_BY_FIRST_CHAR = (() => {
  const byFirst = new Map<string, string[]>();
  for (const keyword of KEYWORDS) {
    const list = byFirst.get(keyword[0]) ?? [];
    list.push(keyword);
    byFirst.set(keyword[0], list);
  }
  for (const list of byFirst.values()) {
    list.sort((a, b) => b.length - a.length);
  }
  return byFirst;
})();

function keywordLength(text: string, pos: number): number {
  const candidates = KEYWORDS_BY_FIRST_CHAR.get(text[pos]);
  if (candidates) {
    for (const keyword of candidates) {
      if (text.startsWith(keyword, pos)) {
        return keyword.length;
      }
    }
  }
  return Math.max(matchAt(NEXT_ADJ, text, pos), matchAt(STACK_EMPTY_PRED, text, pos));
}

/**
 * The token that starts at the first character at or after {@code from} that the lexer would not
 * skip, or {@code null} if there is none.
 *
 * <p>An unterminated string runs to the end of the text, which is how an editor wants to show one
 * that is still being typed.
 */
export function nextToken(text: string, from: number): Token | null {
  let start = from;
  while (start < text.length && SKIPPED.test(text[start])) {
    start++;
  }
  if (start >= text.length) {
    return null;
  }

  const ch = text[start];

  if (ch === "/" && text[start + 1] === "/") {
    let end = start;
    while (end < text.length && !LINE_BREAK.test(text[end])) {
      end++;
    }
    return { kind: "comment", start, end };
  }

  if (ch === '"') {
    const end = stringEnd(text, start);
    return { kind: "string", start, end: end < 0 ? text.length : end };
  }

  const keyword = keywordLength(text, start);
  const identifier = matchAt(IDENTIFIER, text, start);
  const real = matchAt(REAL, text, start);
  const integer = matchAt(INTEGER, text, start);
  const longest = Math.max(keyword, identifier, real, integer);

  if (longest === 0) {
    // an operator, punctuation, or a character the lexer rejects: one code point, not highlighted
    const codePoint = text.codePointAt(start) as number;
    return { kind: "other", start, end: start + (codePoint > 0xffff ? 2 : 1) };
  }
  // a keyword wins a tie with an identifier, as it comes first in the grammar
  if (keyword === longest) {
    return { kind: "keyword", start, end: start + longest };
  }
  if (identifier === longest) {
    return { kind: "identifier", start, end: start + longest };
  }
  return { kind: "number", start, end: start + longest };
}

/** Every token of the text, in order. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  for (;;) {
    const token = nextToken(text, pos);
    if (!token) {
      return tokens;
    }
    tokens.push(token);
    pos = token.end;
  }
}
