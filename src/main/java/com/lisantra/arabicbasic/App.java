package com.lisantra.arabicbasic;

import com.lisantra.arabicbasic.debug.UnicodeDebugFormatter;
import com.lisantra.arabicbasic.debug.UnicodeDebugInfo;
import com.lisantra.arabicbasic.debug.UnicodeInspector;
import picocli.CommandLine;

import java.io.Console;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.concurrent.Callable;

@CommandLine.Command(
    name = "arabicbasic",
    mixinStandardHelpOptions = true,
    versionProvider = ManifestVersionProvider.class,
    resourceBundle = "Messages",
    subcommands = {
      ProtocolCommands.Session.class,
      ProtocolCommands.Lsp.class,
      ShareCommands.Examples.class,
      ShareCommands.Docs.class
    })
public class App implements Callable<Integer> {
  @CommandLine.Parameters(index = "0", arity = "0..1", descriptionKey = "fileParam")
  private File file;

  @CommandLine.Option(
      names = {"-d", "--debug"},
      descriptionKey = "debug",
      scope = CommandLine.ScopeType.INHERIT
      //    description = "Print out the symbol table after running an ArabicBASIC script"
      )
  private boolean showDebug = false;

  @CommandLine.Option(
      names = "--locale",
      descriptionKey = "localeParam",
      scope = CommandLine.ScopeType.INHERIT,
      description = "Language tag for interpreter runtime error messages (e.g. en, en-US, ar). Default is Arabic (ar).")
  private String messageLocaleTag;

  @CommandLine.Option(
      names = {"-u", "--unicode-map"},
      paramLabel = "<file>",
      descriptionKey = "unicodeMapParam")
  private File unicodeMapFile;

  @CommandLine.Spec private CommandLine.Model.CommandSpec spec;

  /**
   * Runs the main interpreter from the command line.
   *
   * @return A system exit code
   * @throws Exception
   */
  @Override
  public Integer call() throws Exception {
    try {
      Locale messageLocaleOverride = messageLocale();

      if (unicodeMapFile != null) {
        return runUnicodeMap(unicodeMapFile.toPath());
      }

      if (file != null) {
        return runScript(file.toPath(), showDebug, messageLocaleOverride);
      }

      /* No script file: a script piped or redirected on stdin runs as one program. On a terminal
       * there is nothing to read, so open the desktop app, or show the usage if that is not
       * possible (no display, or the app is not installed). */
      if (isInteractiveTerminal()) {
        if (DesktopLauncher.launch()) {
          return 0;
        }
        System.err.println(spec.commandLine().getResourceBundle().getString("desktopUnavailable"));
        spec.commandLine().usage(System.err);
        return 2;
      }

      return runStdinScript(showDebug, messageLocaleOverride, new ConsoleSessionIO());
    } catch (IllegalArgumentException e) {
      System.err.println(e.getMessage());
      return 2;
    }
  }

  static int runUnicodeMap(Path source) {
    try {
      String input = Files.readString(source);
      UnicodeDebugInfo info = UnicodeInspector.inspect(input);
      System.out.println(UnicodeDebugFormatter.toMultilineText(info));
      return 0;
    } catch (Exception e) {
      System.err.println("Unable to read unicode-map file: " + source);
      System.err.println(e.getMessage());
      return 1;
    }
  }

  /** The {@code --locale} value, or {@code null} if it was not given. */
  Locale messageLocale() {
    if (messageLocaleTag == null || messageLocaleTag.isBlank()) {
      return null;
    }
    return parseMessageLocaleTag(messageLocaleTag.trim());
  }

  boolean showDebug() {
    return showDebug;
  }

  private static Locale parseMessageLocaleTag(String raw) {
    Locale loc = Locale.forLanguageTag(raw.replace('_', '-'));
    if (loc.getLanguage().isEmpty()) {
      throw new IllegalArgumentException("Invalid --locale value: " + raw);
    }

    return loc;
  }

  /**
   * Parse and run a UTF-8 script using {@link System#in}, {@link System#out}, and {@link
   * System#err}. Used by the CLI and by tests.
   *
   * @return 0 on success, 1 on parse/runtime failure
   */
  public static int runScript(Path source, boolean showDebug) {
    return runScript(source, showDebug, null);
  }

  /**
   * @param messageLocaleOverride if non-null, used for interpreter {@link RuntimeMessages}; if
   *     null, Arabic is used
   */
  public static int runScript(Path source, boolean showDebug, Locale messageLocaleOverride) {
    return runScript(source, showDebug, messageLocaleOverride, new ConsoleSessionIO());
  }

  /** Runs a script file with all input and output going through {@code io}. */
  public static int runScript(
      Path source, boolean showDebug, Locale messageLocaleOverride, SessionIO io) {
    try {
      String scriptText = Files.readString(source);
      return runText(scriptText, source.toString(), showDebug, messageLocaleOverride, io);
    } catch (Exception e) {
      io.error(e.getMessage());
      if (showDebug) {
        e.printStackTrace();
      }

      return 1;
    }
  }

  /**
   * Reads all of {@link System#in} as one UTF-8 script and runs it. INPUT statements then find no
   * input left and report end of input.
   */
  static int runStdinScript(boolean showDebug, Locale messageLocaleOverride, SessionIO io) {
    try {
      String scriptText = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
      return runText(scriptText, "<stdin>", showDebug, messageLocaleOverride, io);
    } catch (IOException e) {
      io.error(e.getMessage());
      return 1;
    }
  }

  private static int runText(
      String scriptText,
      String sourceName,
      boolean showDebug,
      Locale messageLocaleOverride,
      SessionIO io) {
    ReplSession session = new ReplSession(messageLocaleOverride, showDebug, true, io);
    ReplSession.RunStatus status = session.run(scriptText, sourceName, new CancellationToken());
    return status == ReplSession.RunStatus.OK ? 0 : 1;
  }

  /**
   * True when attached to an interactive terminal. On Java 22+ {@link System#console()} is also
   * non-null for redirected streams, so {@link Console#isTerminal()} is what tells them apart.
   */
  static boolean isInteractiveTerminal() {
    Console console = System.console();
    return console != null && console.isTerminal();
  }

  /**
   * Main entry point.
   *
   * @param args Array of command-line arguments
   */
  public static void main(String... args) {
    CommandLine interpreter = new CommandLine(new App());

    // alternate way to add resource bundles
    // interpreter.setResourceBundle(ResourceBundle.getBundle("Messages"));

    int exitCode = interpreter.execute(args);
    System.exit(exitCode);
  }
}
