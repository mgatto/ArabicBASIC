package com.lisantra.arabicbasic;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;

/** Opens a local file in the default program, which for the user guide is the web browser. */
final class BrowserLauncher {
  private BrowserLauncher() {}

  /** The command that opens a file on this system. */
  static List<String> command(String os, Path file) {
    String name = os.toLowerCase(Locale.ROOT);
    if (name.contains("mac")) {
      return List.of("open", file.toString());
    }
    if (name.contains("win")) {
      // the empty string is the window title that `start` would otherwise take the path for
      return List.of("cmd", "/c", "start", "", file.toString());
    }
    return List.of("xdg-open", file.toString());
  }

  /** True if the command started and did not fail at once. */
  static boolean open(Path file) {
    try {
      Process process =
          new ProcessBuilder(command(System.getProperty("os.name", ""), file))
              .redirectErrorStream(true)
              .redirectOutput(ProcessBuilder.Redirect.DISCARD)
              .start();
      return !process.waitFor(1, java.util.concurrent.TimeUnit.SECONDS) || process.exitValue() == 0;
    } catch (IOException e) {
      return false;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return false;
    }
  }
}
