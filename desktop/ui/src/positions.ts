// The interpreter reports error ranges against the text it parsed, which is not the text the
// editor holds: it drops directional marks first, ANTLR counts lines by "\n" and columns in code
// points, and the end of a range is exclusive. These functions translate a range back to offsets
// into the editor's text. They mirror BidiControlSanitizer and DocumentText on the Java side.
import type { SessionRange } from "./session";

const DIRECTIONAL_MARKS = new Set([
  0x200e, 0x200f, 0x061c, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
]);

export interface Sanitized {
  text: string;
  /** rawIndex[i] is the offset in the original text of text[i]; the last entry is the original length. */
  rawIndex: number[];
}

/** The text without directional marks outside string literals, as the interpreter sees it. */
export function sanitize(input: string): Sanitized {
  let text = "";
  const rawIndex: number[] = [];
  let inString = false;
  let escaping = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      rawIndex[text.length] = i;
      text += ch;
      if (escaping) {
        escaping = false;
      } else if (ch === "\\") {
        escaping = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      rawIndex[text.length] = i;
      text += ch;
      continue;
    }
    if (DIRECTIONAL_MARKS.has(ch.charCodeAt(0))) {
      continue;
    }
    rawIndex[text.length] = i;
    text += ch;
  }
  rawIndex[text.length] = input.length;
  return { text, rawIndex };
}

/** The offset in {@code text} of a 1-based line and a 0-based column counted in code points. */
function offsetOf(text: string, line: number, column: number): number {
  let offset = 0;
  for (let current = 1; current < line; current++) {
    const next = text.indexOf("\n", offset);
    if (next < 0) {
      return text.length;
    }
    offset = next + 1;
  }
  for (let skipped = 0; skipped < column && offset < text.length; skipped++) {
    offset += (text.codePointAt(offset) as number) > 0xffff ? 2 : 1;
  }
  return offset;
}

/**
 * The part of {@code source} (the text that was sent to the interpreter, before any cleaning) that
 * a reported range covers, as UTF-16 offsets.
 */
export function rangeToOffsets(source: string, range: SessionRange): { from: number; to: number } {
  const { text, rawIndex } = sanitize(source);
  const start = offsetOf(text, range.line, range.column);
  const end = Math.max(start, offsetOf(text, range.endLine, range.endColumn));

  const from = rawIndex[Math.min(start, text.length)];
  if (end <= start) {
    return { from, to: from };
  }
  // the range ends after the last character it covers, which may be followed by dropped marks;
  // every UTF-16 unit has its own entry in rawIndex, so the unit after the last one covered is
  // one past that unit's original position
  return { from, to: Math.max(from, Math.min(source.length, rawIndex[end - 1] + 1)) };
}
