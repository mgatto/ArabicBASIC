package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.antlr.v4.runtime.CharStreams;
import org.antlr.v4.runtime.CommonTokenStream;
import org.junit.jupiter.api.Test;

class SyntaxErrorReporterTest {

  private static ArabicBASIC parserWith(String source, SyntaxErrorReporter reporter) {
    ArabicBASICLexer lexer = new ArabicBASICLexer(CharStreams.fromString(source));
    lexer.removeErrorListeners();
    lexer.addErrorListener(reporter);
    ArabicBASIC parser = new ArabicBASIC(new CommonTokenStream(lexer));
    parser.removeErrorListeners();
    parser.addErrorListener(reporter);
    return parser;
  }

  @Test
  void validProgramReportsNothing() {
    SyntaxErrorReporter reporter = new SyntaxErrorReporter();

    parserWith("صار ن = ٦\n", reporter).program();

    assertFalse(reporter.hasErrors(), () -> "diagnostics: " + reporter.diagnostics());
  }

  @Test
  void invalidProgramReportsPositionAndRange() {
    SyntaxErrorReporter reporter = new SyntaxErrorReporter();

    parserWith("ر = ٨\n", reporter).program();

    assertTrue(reporter.hasErrors());
    SyntaxDiagnostic first = reporter.diagnostics().getFirst();
    assertEquals(1, first.line());
    assertEquals(0, first.column());
    assertEquals(1, first.endLine());
    assertTrue(first.endColumn() > first.column(), () -> "diagnostic: " + first);
  }

  @Test
  void declarationSiteCoversTheWholeNode() {
    ArabicBASIC parser = parserWith("صار ن = ٦\n", new SyntaxErrorReporter());

    DeclarationSite site =
        DeclarationSite.from(parser.program().block().statement(0).simpleAssignment());

    assertEquals(1, site.line());
    assertEquals(0, site.charPositionInLine());
    assertEquals(1, site.endLine());
    assertEquals(9, site.endCharPositionInLine());
  }
}
