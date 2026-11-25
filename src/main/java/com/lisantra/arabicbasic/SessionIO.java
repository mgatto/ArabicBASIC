package com.lisantra.arabicbasic;

import java.io.IOException;

/**
 * Everything the interpreter reads from or writes to the outside world, so that front ends (the
 * command line, the desktop app's session process, tests) can supply their own streams.
 *
 * <p>Implementations that block in {@link #readLine()} should stop waiting and throw {@link
 * ExecutionCancelledException} once the run's {@link CancellationToken} is cancelled.
 */
public interface SessionIO {

  /** Program output (PRINT, INPUT prompts); no line break is added. */
  void print(String text);

  /** Program output followed by a line break. */
  void println(String text);

  /** A line break on the program output. */
  default void println() {
    println("");
  }

  /** User-facing error text, followed by a line break. */
  void error(String text);

  /**
   * User-facing error text with the source range it refers to ({@link DeclarationSite#UNKNOWN} when
   * there is none). Front ends that can mark ranges, such as the desktop app, override this; the
   * default ignores the range.
   */
  default void error(String text, DeclarationSite site) {
    error(text);
  }

  /** Interpreter trace output used by {@code --debug}, followed by a line break. */
  void debug(String text);

  /**
   * Reads one line for INPUT.
   *
   * @return the line without its terminator, or {@code null} at end of input
   */
  String readLine() throws IOException;
}
