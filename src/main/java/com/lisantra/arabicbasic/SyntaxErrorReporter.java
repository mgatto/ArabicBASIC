package com.lisantra.arabicbasic;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.antlr.v4.runtime.BaseErrorListener;
import org.antlr.v4.runtime.Lexer;
import org.antlr.v4.runtime.RecognitionException;
import org.antlr.v4.runtime.Recognizer;
import org.antlr.v4.runtime.Token;

/**
 * Collects lexer and parser errors instead of letting ANTLR print them. It never throws, so ANTLR
 * keeps recovering and reports every error in one pass.
 */
public final class SyntaxErrorReporter extends BaseErrorListener {
  private final List<SyntaxDiagnostic> diagnostics = new ArrayList<>();

  @Override
  public void syntaxError(
      Recognizer<?, ?> recognizer,
      Object offendingSymbol,
      int line,
      int charPositionInLine,
      String msg,
      RecognitionException e) {
    int endLine = line;
    int endColumn = charPositionInLine + 1;
    int startIndex;
    int endIndex;
    if (offendingSymbol instanceof Token token) {
      if (token.getType() != Token.EOF) {
        DeclarationSite end = DeclarationSite.from(token);
        endLine = end.endLine();
        endColumn = end.endCharPositionInLine();
      }
      startIndex = token.getStartIndex();
      endIndex = Math.max(startIndex, token.getStopIndex() + 1);
    } else if (recognizer instanceof Lexer lexer) {
      /* The lexer reports the characters from the start of the token it was reading up to and
       * including the one it could not match. */
      startIndex = lexer._tokenStartCharIndex;
      endIndex = Math.min(lexer.getInputStream().size(), lexer.getInputStream().index() + 1);
    } else {
      startIndex = 0;
      endIndex = 0;
    }
    diagnostics.add(
        new SyntaxDiagnostic(
            line, charPositionInLine, endLine, endColumn, startIndex, endIndex, msg));
  }

  public boolean hasErrors() {
    return !diagnostics.isEmpty();
  }

  public List<SyntaxDiagnostic> diagnostics() {
    return Collections.unmodifiableList(diagnostics);
  }
}
