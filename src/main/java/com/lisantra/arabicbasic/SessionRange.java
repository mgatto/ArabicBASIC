package com.lisantra.arabicbasic;

/**
 * A range in the program text, in ANTLR's convention: lines are 1-based, columns are 0-based and
 * count code points (not UTF-16 units), and the end is exclusive.
 */
public record SessionRange(int line, int column, int endLine, int endColumn) {

  /** @return the range of {@code site}, or {@code null} if it is unknown */
  static SessionRange of(DeclarationSite site) {
    if (site == null || site.isUnknown()) {
      return null;
    }
    return new SessionRange(
        site.line(), site.charPositionInLine(), site.endLine(), site.endCharPositionInLine());
  }
}
