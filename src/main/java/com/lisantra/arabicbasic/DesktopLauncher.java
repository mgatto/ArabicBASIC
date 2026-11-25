package com.lisantra.arabicbasic;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * Opens the ArabicBASIC desktop app, which is what running {@code arabicbasic} with no program on
 * a terminal does.
 *
 * <p>The app starts this same executable as its helper, always with a subcommand ({@code lsp} or
 * {@code session}), never bare, so it cannot launch itself in a loop.
 */
final class DesktopLauncher {
  private DesktopLauncher() {}

  /** The app's name as installed. */
  static final String APP_NAME = "ArabicBASIC";

  /** The app's executable on Windows, in its install folder. */
  static final String WINDOWS_EXE = "arabicbasic-desktop.exe";

  /** The app's executable on Linux, put on the PATH by the package. */
  static final String LINUX_COMMAND = "arabicbasic-desktop";

  /**
   * The commands that might open the app on this system, best first, or an empty list when there is
   * no way to show a window (a Linux session with no display, such as SSH).
   *
   * @param os {@code os.name}
   * @param env reads an environment variable, or null
   * @param exists whether a file exists
   */
  static List<List<String>> candidates(String os, Function<String, String> env, Predicate<Path> exists) {
    String name = os.toLowerCase(Locale.ROOT);
    List<List<String>> commands = new ArrayList<>();

    if (name.contains("mac")) {
      commands.add(List.of("open", "-a", APP_NAME));
    } else if (name.contains("win")) {
      // Where the app's installer puts it: per user (the default) under LOCALAPPDATA, or for all
      // users under Program Files.
      for (String variable : List.of("LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)")) {
        String base = env.apply(variable);
        if (isBlank(base)) {
          continue;
        }
        List<Path> folders =
            variable.equals("LOCALAPPDATA")
                ? List.of(Path.of(base, APP_NAME), Path.of(base, "Programs", APP_NAME))
                : List.of(Path.of(base, APP_NAME));
        for (Path folder : folders) {
          Path exe = folder.resolve(WINDOWS_EXE);
          if (exists.test(exe)) {
            commands.add(List.of(exe.toString()));
          }
        }
      }
    } else {
      if (isBlank(env.apply("DISPLAY")) && isBlank(env.apply("WAYLAND_DISPLAY"))) {
        return List.of();
      }
      commands.add(List.of(LINUX_COMMAND));
    }
    return commands;
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }

  /** Runs a command to open the app: true if it worked. Implemented by {@link #system()}. */
  interface Starter {
    boolean start(List<String> command);
  }

  /** @return true if some candidate opened the app */
  static boolean launch(List<List<String>> candidates, Starter starter) {
    for (List<String> command : candidates) {
      if (starter.start(command)) {
        return true;
      }
    }
    return false;
  }

  /** Opens the app on this system. */
  static boolean launch() {
    return launch(
        candidates(System.getProperty("os.name", ""), System::getenv, Files::exists), system());
  }

  /**
   * Starts a command for real. The app is left running on its own: its output is dropped and
   * nothing waits for it. A command that is not there, or that exits with a failure straight away
   * (as {@code open -a} does for an app that is not installed), does not count.
   */
  static Starter system() {
    return command -> {
      try {
        Process process =
            new ProcessBuilder(command)
                .redirectInput(ProcessBuilder.Redirect.from(nullDevice()))
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start();
        // `open` hands over and exits; a window process keeps running. Either is fine, but a quick
        // failure means the app is not there.
        if (process.waitFor(1500, java.util.concurrent.TimeUnit.MILLISECONDS)) {
          return process.exitValue() == 0;
        }
        return true;
      } catch (IOException e) {
        return false;
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        return false;
      }
    };
  }

  private static java.io.File nullDevice() {
    return new java.io.File(System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win") ? "NUL" : "/dev/null");
  }
}
