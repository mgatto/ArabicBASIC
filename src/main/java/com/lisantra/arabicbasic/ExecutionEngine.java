package com.lisantra.arabicbasic;

import org.antlr.v4.runtime.CharStream;
import org.antlr.v4.runtime.CommonTokenStream;
import org.antlr.v4.runtime.DiagnosticErrorListener;
import org.antlr.v4.runtime.atn.PredictionMode;
import org.antlr.v4.runtime.tree.ParseTree;

import java.util.Locale;
import java.util.Map;

/**
 * Shared interpreter execution helper used by script and REPL flows.
 */
final class ExecutionEngine {
  private ExecutionEngine() {}

  /**
   * Parses and runs {@code source}. Syntax errors are reported through {@code io.error} and make
   * this return 1; runtime errors propagate as {@link ArabicBasicRuntimeException}, and a stopped
   * run as {@link ExecutionCancelledException}.
   */
  static int runSource(
      CharStream source,
      Locale arabicLocale,
      Locale messageLocale,
      Map<String, Variable> globalScope,
      boolean showDebug,
      boolean printDebugSummary,
      SessionIO io,
      CancellationToken cancellation) {
    /* create an input stream from the string */
    ArabicBASICLexer lexer = new ArabicBASICLexer(source);
    ArabicBASIC parser = new ArabicBASIC(new CommonTokenStream(lexer));

    /* collect (never throw) syntax errors so they can be reported with positions and localized.
     * The old BASICErrorListener is not used: it throws a cancellation exception even on resolved
     * ambiguities, which is obviously not desirable. */
    SyntaxErrorReporter syntaxErrors = new SyntaxErrorReporter();
    lexer.removeErrorListeners();
    lexer.addErrorListener(syntaxErrors);
    parser.removeErrorListeners();
    parser.addErrorListener(syntaxErrors);

    /* listen and warn for ambiguous grammar, but recover and continue if possible */
    if (showDebug) {
      parser.addErrorListener(new DiagnosticErrorListener());
      parser.getInterpreter().setPredictionMode(PredictionMode.LL_EXACT_AMBIG_DETECTION);
    }

    /* Instantiate the parse tree */
    ParseTree programTree = parser.program();
    if (syntaxErrors.hasErrors()) {
      RuntimeMessages msgs = new RuntimeMessages(messageLocale);
      for (SyntaxDiagnostic d : syntaxErrors.diagnostics()) {
        DeclarationSite site =
            new DeclarationSite(d.line(), d.column(), d.endLine(), d.endColumn());
        io.error(msgs.fullMessage(site, "error.syntaxError", d.message()), site);
      }
      return 1;
    }

    /* Instantiate my visitor class, which is the actual interpreter */
    InterpreterVisitor interpreter =
        new InterpreterVisitor(arabicLocale, messageLocale, globalScope, showDebug, io, cancellation);

    /* Walk the interpreter through the parse tree */
    interpreter.visit(programTree);

    if (showDebug && printDebugSummary) io.debug(String.valueOf(globalScope));
    if (showDebug && printDebugSummary) io.debug("Finished running ArabicBASIC script");

    /* Be a good Unix system citizen and return a numerical exit code */
    return 0;
  }
}
