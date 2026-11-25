package com.lisantra.arabicbasic;

import org.antlr.v4.runtime.ParserRuleContext;
import org.antlr.v4.runtime.Token;

/**
 * Source range where a name was introduced or an error was found (ANTLR: 1-based line, 0-based
 * column index counted in code points). The end is exclusive.
 *
 * <p>Use {@link #UNKNOWN} when there is no corresponding source token (e.g. a synthetic binding).
 */
public record DeclarationSite(
    int line, int charPositionInLine, int endLine, int endCharPositionInLine) {

  /** Placeholder when the symbol is not tied to a lexer token in the current file. */
  public static final DeclarationSite UNKNOWN = new DeclarationSite(-1, -1, -1, -1);

  public static DeclarationSite from(Token token) {
    int line = token.getLine();
    int column = token.getCharPositionInLine();
    String text = token.getText();
    if (token.getType() == Token.EOF || text == null || text.isEmpty()) {
      return new DeclarationSite(line, column, line, column);
    }

    int lastBreak = text.lastIndexOf('\n');
    if (lastBreak < 0) {
      return new DeclarationSite(line, column, line, column + text.codePointCount(0, text.length()));
    }

    int breaks = (int) text.chars().filter(c -> c == '\n').count();
    String lastLine = text.substring(lastBreak + 1);
    return new DeclarationSite(line, column, line + breaks, lastLine.codePointCount(0, lastLine.length()));
  }

  /**
   * Best-effort site from a parse-tree node: from its start token to the end of its stop token.
   *
   * @return {@link #UNKNOWN} if {@code ctx} or its start token is null.
   */
  public static DeclarationSite from(ParserRuleContext ctx) {
    if (ctx == null) {
      return UNKNOWN;
    }
    Token start = ctx.getStart();
    if (start == null) {
      return UNKNOWN;
    }
    DeclarationSite first = from(start);
    Token stop = ctx.getStop();
    if (stop == null || stop.getTokenIndex() < start.getTokenIndex()) {
      return first;
    }
    DeclarationSite last = from(stop);
    return new DeclarationSite(
        first.line(), first.charPositionInLine(), last.endLine(), last.endCharPositionInLine());
  }

  public boolean isUnknown() {
    return line < 0;
  }
}
