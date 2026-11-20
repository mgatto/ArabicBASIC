package com.lisantra.arabicbasic;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.antlr.v4.runtime.BaseErrorListener;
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
    if (offendingSymbol instanceof Token token && token.getType() != Token.EOF) {
      DeclarationSite end = DeclarationSite.from(token);
      endLine = end.endLine();
      endColumn = end.endCharPositionInLine();
    }
    diagnostics.add(new SyntaxDiagnostic(line, charPositionInLine, endLine, endColumn, msg));
  }

  public boolean hasErrors() {
    return !diagnostics.isEmpty();
  }

  public List<SyntaxDiagnostic> diagnostics() {
    return Collections.unmodifiableList(diagnostics);
  }
}
