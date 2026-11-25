package com.lisantra.arabicbasic;

import java.util.Arrays;
import org.antlr.v4.runtime.ParserRuleContext;
import org.antlr.v4.runtime.Token;
import org.eclipse.lsp4j.Position;
import org.eclipse.lsp4j.Range;

/**
 * An editor document and the text the interpreter would see for it.
 *
 * <p>The interpreter drops directional marks (and needs a final line break) before parsing, and
 * ANTLR counts positions in code points, but editors speak UTF-16 offsets into the text they hold.
 * This class parses the interpreter's text and translates every position back, so squiggles and
 * completions line up with what the user sees.
 */
public final class DocumentText {
  private final String raw;
  private final String parsed;
  /** {@code parsedToRaw[i]}: raw UTF-16 index of {@code parsed.charAt(i)}; last entry is the raw end. */
  private final int[] parsedToRaw;
  /** {@code cpToParsed[c]}: UTF-16 index in {@code parsed} of its code point number {@code c}. */
  private final int[] cpToParsed;
  /** Raw UTF-16 index at which each line starts; lines end at {@code \n}, {@code \r\n} or {@code \r}. */
  private final int[] lineStarts;

  public DocumentText(String raw) {
    this.raw = raw;

    BidiControlSanitizer.Sanitized sanitized =
        raw.isEmpty()
            ? new BidiControlSanitizer.Sanitized("", new int[] {0})
            : BidiControlSanitizer.sanitize(raw);
    String text = sanitized.text();
    int[] map = sanitized.rawIndex();
    if (!text.endsWith("\n") && !text.endsWith("\r")) {
      text += "\n";
      map = Arrays.copyOf(map, map.length + 1);
      map[map.length - 1] = raw.length();
    }
    this.parsed = text;
    this.parsedToRaw = map;

    int codePoints = parsed.codePointCount(0, parsed.length());
    cpToParsed = new int[codePoints + 1];
    int index = 0;
    for (int c = 0; c < codePoints; c++) {
      cpToParsed[c] = index;
      index += Character.charCount(parsed.codePointAt(index));
    }
    cpToParsed[codePoints] = parsed.length();

    lineStarts = computeLineStarts(raw);
  }

  private static int[] computeLineStarts(String text) {
    int[] starts = new int[16];
    int count = 0;
    starts[count++] = 0;
    for (int i = 0; i < text.length(); i++) {
      char ch = text.charAt(i);
      boolean lineBreak = ch == '\n' || (ch == '\r' && (i + 1 >= text.length() || text.charAt(i + 1) != '\n'));
      if (lineBreak) {
        if (count == starts.length) {
          starts = Arrays.copyOf(starts, count * 2);
        }
        starts[count++] = i + 1;
      }
    }
    return Arrays.copyOf(starts, count);
  }

  /** The text exactly as the editor sent it. */
  public String raw() {
    return raw;
  }

  /** The text to hand to the lexer. */
  public String parsed() {
    return parsed;
  }

  /** Where the code point with this ANTLR index starts in the raw text. */
  private int rawStartOfCodePoint(int codePointIndex) {
    int clamped = Math.max(0, Math.min(codePointIndex, cpToParsed.length - 1));
    return parsedToRaw[cpToParsed[clamped]];
  }

  /** Where the code point with this ANTLR index ends in the raw text. */
  private int rawEndOfCodePoint(int codePointIndex) {
    int clamped = Math.max(0, Math.min(codePointIndex, cpToParsed.length - 2));
    int parsedIndex = cpToParsed[clamped];
    int width = Character.charCount(parsed.codePointAt(parsedIndex));
    return Math.min(raw.length(), parsedToRaw[parsedIndex] + width);
  }

  /**
   * The raw range covered by code points {@code startIndex..endIndexExclusive} of the parsed text.
   */
  public Span spanOfCodePoints(int startIndex, int endIndexExclusive) {
    int start = rawStartOfCodePoint(startIndex);
    if (endIndexExclusive <= startIndex) {
      return new Span(start, start);
    }
    return new Span(start, Math.max(start, rawEndOfCodePoint(endIndexExclusive - 1)));
  }

  /** The raw range of a token, or {@code null} for a token ANTLR invented while recovering. */
  public Span spanOf(Token token) {
    if (token == null || token.getStartIndex() < 0 || token.getStopIndex() < token.getStartIndex()) {
      return null;
    }
    return spanOfCodePoints(token.getStartIndex(), token.getStopIndex() + 1);
  }

  /** The raw range from the first to the last token of a rule, or {@code null} if it has none. */
  public Span spanOf(ParserRuleContext ctx) {
    if (ctx == null) {
      return null;
    }
    Span first = spanOf(ctx.getStart());
    Span last = spanOf(ctx.getStop());
    if (first == null) {
      return null;
    }
    if (last == null || last.end() < first.start()) {
      return first;
    }
    return new Span(first.start(), last.end());
  }

  /** The parsed-text offset (UTF-16) at or just after a raw offset. */
  public int parsedOffsetOfRaw(int rawOffset) {
    int low = 0;
    int high = parsedToRaw.length - 1;
    while (low < high) {
      int mid = (low + high) >>> 1;
      if (parsedToRaw[mid] < rawOffset) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    return low;
  }

  public Position positionAt(int rawOffset) {
    int offset = Math.max(0, Math.min(rawOffset, raw.length()));
    int line = Arrays.binarySearch(lineStarts, offset);
    if (line < 0) {
      line = -line - 2;
    }
    return new Position(line, offset - lineStarts[line]);
  }

  public Range rangeOf(Span span) {
    return new Range(positionAt(span.start()), positionAt(span.end()));
  }

  /** The raw offset of a position, clamped into the document and to the end of its line's text. */
  public int offsetAt(Position position) {
    if (position.getLine() < 0) {
      return 0;
    }
    if (position.getLine() >= lineStarts.length) {
      return raw.length();
    }
    int lineStart = lineStarts[position.getLine()];
    return Math.min(lineStart + Math.max(0, position.getCharacter()), lineContentEnd(position.getLine()));
  }

  public int lineCount() {
    return lineStarts.length;
  }

  /** The raw offset at which a line starts. */
  public int lineStart(int line) {
    return lineStarts[Math.max(0, Math.min(line, lineStarts.length - 1))];
  }

  /** The raw offset at which a line's text ends, before its line break. */
  public int lineContentEnd(int line) {
    int clamped = Math.max(0, Math.min(line, lineStarts.length - 1));
    int end = clamped + 1 < lineStarts.length ? lineStarts[clamped + 1] : raw.length();
    while (end > lineStarts[clamped] && (raw.charAt(end - 1) == '\n' || raw.charAt(end - 1) == '\r')) {
      end--;
    }
    return end;
  }

  /** The 1-based line and column (counted in UTF-16 units) of a raw offset, for messages. */
  public int[] lineAndColumn(int rawOffset) {
    Position position = positionAt(rawOffset);
    return new int[] {position.getLine() + 1, position.getCharacter() + 1};
  }
}
