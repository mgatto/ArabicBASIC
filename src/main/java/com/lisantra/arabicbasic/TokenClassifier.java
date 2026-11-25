package com.lisantra.arabicbasic;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.antlr.v4.runtime.CharStreams;
import org.antlr.v4.runtime.Token;

/**
 * Lexer-driven token classification for syntax highlighting (ANTLR lexer only, no parser pass).
 * Offsets are UTF-16 indexes into the text, as used by Java strings.
 */
public final class TokenClassifier {
  private TokenClassifier() {}

  public record TokenSpan(int start, int end, TokenType type) {}

  public enum TokenType {
    KEYWORD,
    NUMBER,
    STRING,
    COMMENT
  }

  public static List<TokenSpan> classify(String text) {
    List<TokenSpan> spans = new ArrayList<>();
    if (text == null || text.isEmpty()) {
      return spans;
    }

    ArabicBASICLexer lexer = new ArabicBASICLexer(CharStreams.fromString(text));
    lexer.removeErrorListeners();
    for (Token token : lexer.getAllTokens()) {
      TokenType tokenType = classifyToken(token);
      if (tokenType == null) {
        continue;
      }
      /* ANTLR indexes count code points; convert to UTF-16 offsets for Java strings. */
      int start = text.offsetByCodePoints(0, token.getStartIndex());
      int end = text.offsetByCodePoints(start, token.getStopIndex() - token.getStartIndex() + 1);
      if (end > start) {
        spans.add(new TokenSpan(start, end, tokenType));
      }
    }
    return removeOverlaps(spans);
  }

  /** The highlighting class of a lexer token, or {@code null} if it has none (identifiers, operators). */
  public static TokenType classifyToken(Token token) {
    int type = token.getType();
    if (type == Token.EOF) {
      return null;
    }
    if (type == ArabicBASICLexer.STRING) {
      return TokenType.STRING;
    }
    if (type == ArabicBASICLexer.INTEGER || type == ArabicBASICLexer.REAL) {
      return TokenType.NUMBER;
    }
    if (type == ArabicBASICLexer.COMMENT) {
      return TokenType.COMMENT;
    }

    String symbolic = ArabicBASICLexer.VOCABULARY.getSymbolicName(type);
    if (symbolic == null) {
      return null;
    }

    return isKeywordSymbolicName(symbolic) ? TokenType.KEYWORD : null;
  }

  /** Whether the lexer rule with this symbolic name is a keyword, built-in function or constant. */
  static boolean isKeywordSymbolicName(String symbolic) {
    return symbolic != null
        && (symbolic.contains("_KW")
            || symbolic.endsWith("_FN")
            || symbolic.startsWith("BOOL_")
            || "NEXT_ADJ".equals(symbolic)
            || "STACK_EMPTY_PRED".equals(symbolic));
  }

  private static List<TokenSpan> removeOverlaps(List<TokenSpan> spans) {
    if (spans.isEmpty()) {
      return spans;
    }
    spans.sort(Comparator.comparingInt(TokenSpan::start).thenComparingInt(TokenSpan::end));
    List<TokenSpan> filtered = new ArrayList<>();
    int previousEnd = -1;
    for (TokenSpan span : spans) {
      if (span.start() >= previousEnd) {
        filtered.add(span);
        previousEnd = span.end();
      }
    }
    return filtered;
  }
}
