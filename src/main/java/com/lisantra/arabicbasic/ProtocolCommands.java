package com.lisantra.arabicbasic;

import java.io.BufferedOutputStream;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.util.Locale;
import java.util.concurrent.Callable;
import picocli.CommandLine;

/**
 * The machine-facing subcommands. Both speak JSON-RPC over standard input and output, so nothing
 * else may write to standard output while they run.
 */
final class ProtocolCommands {
  private ProtocolCommands() {}

  /**
   * Gives the caller the real standard output for the protocol and redirects {@link System#out} to
   * standard error, so a stray print cannot corrupt a message.
   */
  private static OutputStream claimStdout() {
    OutputStream protocolOut = new BufferedOutputStream(new FileOutputStream(FileDescriptor.out));
    System.setOut(new PrintStream(System.err, true));
    return protocolOut;
  }

  @CommandLine.Command(
      name = "session",
      mixinStandardHelpOptions = true,
      versionProvider = ManifestVersionProvider.class,
      resourceBundle = "Messages")
  static final class Session implements Callable<Integer> {
    @CommandLine.ParentCommand private App parent;

    @Override
    public Integer call() {
      Locale messageLocale;
      try {
        messageLocale = parent.messageLocale();
      } catch (IllegalArgumentException e) {
        System.err.println(e.getMessage());
        return 2;
      }
      OutputStream out = claimStdout();
      return new SessionServer(messageLocale, parent.showDebug()).serve(System.in, out);
    }
  }

  @CommandLine.Command(
      name = "lsp",
      mixinStandardHelpOptions = true,
      versionProvider = ManifestVersionProvider.class,
      resourceBundle = "Messages")
  static final class Lsp implements Callable<Integer> {
    @CommandLine.ParentCommand private App parent;

    @Override
    public Integer call() {
      Locale messageLocale;
      try {
        messageLocale = parent.messageLocale();
      } catch (IllegalArgumentException e) {
        System.err.println(e.getMessage());
        return 2;
      }
      OutputStream out = claimStdout();
      return new ArabicBasicLanguageServer(messageLocale).serve(System.in, out);
    }
  }
}
