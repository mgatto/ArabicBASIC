package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.lisantra.arabicbasic.AnalyzedDocument.Declaration;
import com.lisantra.arabicbasic.AnalyzedDocument.Kind;
import java.util.List;
import java.util.Locale;
import org.eclipse.lsp4j.Diagnostic;
import org.eclipse.lsp4j.DiagnosticSeverity;
import org.eclipse.lsp4j.Position;
import org.junit.jupiter.api.Test;

class AnalyzedDocumentTest {
  private static final RuntimeMessages ENGLISH = new RuntimeMessages(Locale.ENGLISH);

  private static AnalyzedDocument analyze(String source) {
    return AnalyzedDocument.analyze(source, ENGLISH);
  }

  private static List<Diagnostic> diagnostics(String source) {
    return analyze(source).diagnostics(ENGLISH);
  }

  private static String underlined(String source, Diagnostic diagnostic) {
    DocumentText text = new DocumentText(source);
    return source.substring(
        text.offsetAt(diagnostic.getRange().getStart()), text.offsetAt(diagnostic.getRange().getEnd()));
  }

  @Test
  void aCorrectProgramHasNoDiagnostics() {
    String source =
        """
        صار ن = ٦
        اطبع ن + ١
        لكل ص = ٠ حتى ٣
        اطبع ص
        ص التالي
        دالة مكعب(أ) = أ ^ ٣
        صار س = اجري مكعب(ن)
        ادخل ك
        اطبع س + ك
        """;

    assertEquals(List.of(), diagnostics(source));
  }

  @Test
  void aNameUsedBeforeItIsDefinedIsAWarningOnThatName() {
    String source = "صار ن = ٦\nاطبع ن + س\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    Diagnostic diagnostic = found.getFirst();
    assertEquals(DiagnosticSeverity.Warning, diagnostic.getSeverity());
    assertEquals("arabicbasic", diagnostic.getSource());
    assertEquals("Variable 'س' has not been declared yet.", diagnostic.getMessage());
    assertEquals(new Position(1, 9), diagnostic.getRange().getStart());
    assertEquals(new Position(1, 10), diagnostic.getRange().getEnd());
    assertEquals("س", underlined(source, diagnostic));
  }

  @Test
  void aValueIsWorkedOutBeforeItsNameExists() {
    String source = "صار س = س + ١\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals(new Position(0, 8), found.getFirst().getRange().getStart());
  }

  @Test
  void aNameDefinedLaterInTheTextIsStillUndefinedWhereItIsUsedFirst() {
    String source = "اطبع س\nصار س = ١\n";

    assertEquals(1, diagnostics(source).size());
  }

  @Test
  void positionsCountUtf16UnitsAfterSupplementaryCharacters() {
    String source = "اطبع \"😀\" , س\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals(new Position(0, 12), found.getFirst().getRange().getStart());
    assertEquals("س", underlined(source, found.getFirst()));
  }

  @Test
  void directionalMarksDoNotShiftOrBreakAnything() {
    String source = "صار ن \u200F=\u200E ٦\nاطبع \u200F س\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals("س", underlined(source, found.getFirst()));
    assertEquals(1, found.getFirst().getRange().getStart().getLine());
  }

  @Test
  void aSyntaxErrorIsAnErrorOnTheOffendingToken() {
    String source = "ر = ٨\n";

    List<Diagnostic> found = diagnostics(source);

    assertFalse(found.isEmpty());
    Diagnostic diagnostic = found.getFirst();
    assertEquals(DiagnosticSeverity.Error, diagnostic.getSeverity());
    assertTrue(diagnostic.getMessage().startsWith("Syntax error:"), diagnostic::getMessage);
    assertEquals("ر", underlined(source, diagnostic));
  }

  @Test
  void anErrorAtTheEndOfTheFileStillMarksSomething() {
    String source = "صار ن =";

    List<Diagnostic> found = diagnostics(source);

    assertFalse(found.isEmpty());
    for (Diagnostic diagnostic : found) {
      assertEquals(DiagnosticSeverity.Error, diagnostic.getSeverity());
      assertFalse(underlined(source, diagnostic).isEmpty(), () -> "diagnostic: " + diagnostic);
    }
  }

  @Test
  void anUnrecognizedCharacterIsReportedOnThatCharacter() {
    String source = "اطبع $\n";

    List<Diagnostic> found = diagnostics(source);

    assertFalse(found.isEmpty());
    assertEquals("$", underlined(source, found.getFirst()));
  }

  @Test
  void aLoopVariableIsDefinedInsideAndAfterItsLoop() {
    String source = "لكل ص = ٠ حتى ٣\nاطبع ص\nص التالي\nاطبع ص\n";

    assertEquals(List.of(), diagnostics(source));
  }

  @Test
  void theNextVariableMustMatchTheLoopVariable() {
    String source = "لكل ص = ٠ حتى ٣\nاطبع ص\nع التالي\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals(DiagnosticSeverity.Error, found.getFirst().getSeverity());
    assertEquals("ع", underlined(source, found.getFirst()));
    assertTrue(found.getFirst().getMessage().contains("'ع'"), () -> found.getFirst().getMessage());
  }

  @Test
  void aFunctionBodySeesItsParameterAndNamesDefinedLater() {
    String source = "دالة ف(س) = س + ي\nصار ي = ١\nاطبع اجري ف(٢)\n";

    assertEquals(List.of(), diagnostics(source));
  }

  @Test
  void aFunctionBodyStillNeedsEveryNameDefinedSomewhere() {
    String source = "دالة ف(س) = س + ك\nاطبع اجري ف(٢)\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals("ك", underlined(source, found.getFirst()));
  }

  @Test
  void aParameterIsNotVisibleOutsideItsFunction() {
    String source = "دالة ف(س) = س + ١\nاطبع س\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals(1, found.getFirst().getRange().getStart().getLine());
  }

  @Test
  void callingAFunctionThatWasNeverDefinedIsAWarning() {
    String source = "اطبع اجري غ(١)\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals(DiagnosticSeverity.Warning, found.getFirst().getSeverity());
    assertEquals("Function 'غ' has not been defined yet.", found.getFirst().getMessage());
    assertEquals("غ", underlined(source, found.getFirst()));
  }

  @Test
  void callingAVariableIsAnError() {
    String source = "صار غ = ١\nاطبع اجري غ(١)\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals(DiagnosticSeverity.Error, found.getFirst().getSeverity());
    assertEquals("'غ' is not a function.", found.getFirst().getMessage());
  }

  @Test
  void arraysAreUsesOfTheirName() {
    String source = "صار ق = مصفوفة(٣)\nق[٠] = ٥\nاطبع ق[٠]\nاطبع ز[٠]\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals("ز", underlined(source, found.getFirst()));
  }

  @Test
  void aSubscriptNameIsAUse() {
    String source = "صار ق = مصفوفة(٣)\nاطبع ق[ع]\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(1, found.size(), () -> "diagnostics: " + found);
    assertEquals("ع", underlined(source, found.getFirst()));
  }

  @Test
  void diagnosticsAreInDocumentOrder() {
    String source = "اطبع ب\nاطبع أ\n";

    List<Diagnostic> found = diagnostics(source);

    assertEquals(2, found.size());
    assertEquals(0, found.get(0).getRange().getStart().getLine());
    assertEquals(1, found.get(1).getRange().getStart().getLine());
  }

  @Test
  void anArabicLocaleGivesArabicMessages() {
    String source = "اطبع س\n";
    RuntimeMessages arabic = new RuntimeMessages(Locale.forLanguageTag("ar"));

    List<Diagnostic> found = AnalyzedDocument.analyze(source, arabic).diagnostics(arabic);

    assertEquals(1, found.size());
    assertTrue(found.getFirst().getMessage().contains("'س'"), () -> found.getFirst().getMessage());
    assertFalse(found.getFirst().getMessage().contains("declared"));
  }

  @Test
  void aNameAtADeclarationOrAUseLeadsToTheSameDeclaration() {
    String source = "صار ن = ١\nاطبع ن\n";
    AnalyzedDocument document = analyze(source);
    DocumentText text = document.text();

    int declarationOffset = source.indexOf('ن');
    int useOffset = source.lastIndexOf('ن');
    Declaration fromDeclaration = document.symbolAt(declarationOffset);
    Declaration fromUse = document.symbolAt(useOffset);

    assertNotNull(fromDeclaration);
    assertEquals(fromDeclaration, fromUse);
    assertEquals(Kind.VARIABLE, fromUse.kind());
    assertEquals(new Position(0, 4), text.positionAt(fromUse.nameSpan().start()));
  }

  @Test
  void aUseResolvesToTheLatestDefinitionBeforeIt() {
    String source = "صار ن = ١\nصار ن = ٢\nاطبع ن\n";
    AnalyzedDocument document = analyze(source);

    Declaration target = document.symbolAt(source.lastIndexOf('ن'));

    assertEquals(new Position(1, 4), document.text().positionAt(target.nameSpan().start()));
  }

  @Test
  void occurrencesCoverEveryAssignmentAndUseOfAVariable() {
    String source = "صار ن = ١\nصار ن = ن + ٢\nاطبع ن\n";
    AnalyzedDocument document = analyze(source);

    List<Span> spans = document.occurrencesOf(document.symbolAt(source.indexOf('ن')));

    assertEquals(4, spans.size(), () -> "spans: " + spans);
  }

  @Test
  void aParameterAndAGlobalWithTheSameNameStayApart() {
    String source = "صار س = ١\nدالة ف(س) = س + ١\nاطبع س\n";
    AnalyzedDocument document = analyze(source);

    int parameterOffset = source.indexOf("(س") + 1;
    Declaration parameter = document.symbolAt(parameterOffset);
    Declaration global = document.symbolAt(source.indexOf('س'));

    assertEquals(Kind.PARAMETER, parameter.kind());
    assertEquals(Kind.VARIABLE, global.kind());
    // the parameter and its use in the body; the global and the use after the function
    assertEquals(2, document.occurrencesOf(parameter).size());
    assertEquals(2, document.occurrencesOf(global).size());
  }

  @Test
  void visibleNamesAreThoseDefinedBeforeTheCursor() {
    String source = "صار أ = ١\nاطبع \nصار ب = ٢\n";
    AnalyzedDocument document = analyze(source);

    List<String> names =
        document.visibleAt(source.indexOf("اطبع ") + 5).stream().map(Declaration::name).toList();

    assertEquals(List.of("أ"), names);
  }

  @Test
  void insideAFunctionBodyTheParameterAndEverythingElseIsVisible() {
    String source = "دالة ف(س) = \nصار ي = ١\n";
    AnalyzedDocument document = analyze(source);

    List<String> names =
        document.visibleAt(source.indexOf("= ") + 2).stream().map(Declaration::name).sorted().toList();

    assertTrue(names.contains("س"), () -> "names: " + names);
    assertTrue(names.contains("ي"), () -> "names: " + names);
  }

  @Test
  void anEmptyDocumentIsFine() {
    assertEquals(List.of(), diagnostics(""));
    assertNull(analyze("").symbolAt(0));
  }

  @Test
  void brokenInputNeverEscapesAsAnException() {
    String[] samples = {
      "(", ")", "صار", "صار ن", "صار ن =", "لكل", "لكل ص", "لكل ص = ٠ حتى", "دالة", "دالة ف(",
      "دالة ف(س) =", "ادخل", "اجري", "اجري ف(", "ق[", "ق[٠", "ق[٠] =", "طالما", "اذا", "اذا ن ثم",
      "\"unterminated", "// comment", "اطبع ((((", "صار ن = ١ ٢ ٣", "\u0000\u0001", "😀😀😀", "ختام اذا",
    };

    for (String sample : samples) {
      AnalyzedDocument document = analyze(sample);
      document.diagnostics(ENGLISH);
      for (int offset = 0; offset <= sample.length(); offset++) {
        document.symbolAt(offset);
        document.visibleAt(offset);
        document.tokenAt(offset);
      }
      SemanticTokenEncoder.encode(document);
    }
  }
}
