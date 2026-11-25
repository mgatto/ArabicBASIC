package com.lisantra.arabicbasic;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import org.antlr.v4.runtime.CharStreams;

/**
 * A running ArabicBASIC session independent of any front end: it owns the global scope, so
 * variables persist from one {@link #run} to the next until {@link #reset()}. The command line, the
 * desktop app's session process and tests all drive the interpreter through it.
 */
public final class ReplSession {

  /** Outcome of one {@link #run}. */
  public enum RunStatus {
    OK,
    /** A syntax or runtime error was reported through {@link SessionIO#error(String)}. */
    ERROR,
    /** The run was stopped through its {@link CancellationToken}. */
    CANCELLED
  }

  private final Locale arabicLocale = Locales.arabic();
  private final Locale messageLocale;
  private final boolean showDebug;
  private final boolean printDebugSummary;
  private final SessionIO io;

  /* we need separate tables: one for symbols and the other for variable states only = scope */
  /* since BASIC scope is global, we don't need a stack, and a HashMap is great for fast lookup */
  private final Map<String, Variable> globalScope = new LinkedHashMap<>();
  // TODO wrap in a class: Scope {}? and provide methods like resolve() and define()?
  // If so, then remember that Scope has one Symbol table.

  /**
   * @param messageLocale locale for interpreter messages, or {@code null} for Arabic
   * @param printDebugSummary print the scope and a finish line after each run when debugging; used
   *     for whole-script runs
   */
  public ReplSession(
      Locale messageLocale, boolean showDebug, boolean printDebugSummary, SessionIO io) {
    this.messageLocale = messageLocale != null ? messageLocale : arabicLocale;
    this.showDebug = showDebug;
    this.printDebugSummary = printDebugSummary;
    this.io = Objects.requireNonNull(io);
  }

  /** Runs a chunk of source text; errors are reported through the session's {@link SessionIO}. */
  public RunStatus run(String source, CancellationToken cancellation) {
    return run(source, "<input>", cancellation);
  }

  public RunStatus run(String source, String sourceName, CancellationToken cancellation) {
    try {
      String sanitized = BidiControlSanitizer.stripDirectionalMarks(source);
      int exitCode =
          ExecutionEngine.runSource(
              CharStreams.fromString(ensureTrailingLineBreak(sanitized), sourceName),
              arabicLocale,
              messageLocale,
              globalScope,
              showDebug,
              printDebugSummary,
              io,
              cancellation);
      return exitCode == 0 ? RunStatus.OK : RunStatus.ERROR;
    } catch (ExecutionCancelledException e) {
      return RunStatus.CANCELLED;
    } catch (Exception e) {
      DeclarationSite site =
          e instanceof ArabicBasicRuntimeException runtime
              ? runtime.getDeclarationSite()
              : DeclarationSite.UNKNOWN;
      io.error(e.getMessage() != null ? e.getMessage() : e.toString(), site);
      if (showDebug) {
        StringWriter trace = new StringWriter();
        e.printStackTrace(new PrintWriter(trace));
        io.error(trace.toString());
      }
      return RunStatus.ERROR;
    }
  }

  /** Forgets every variable. */
  public void reset() {
    globalScope.clear();
  }

  private static String ensureTrailingLineBreak(String input) {
    if (input.endsWith("\n") || input.endsWith("\r")) {
      return input;
    }
    return input + "\n";
  }
}
