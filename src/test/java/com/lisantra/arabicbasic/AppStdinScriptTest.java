package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import picocli.CommandLine;

/** A script piped or redirected to stdin runs as one program. */
class AppStdinScriptTest {

  @Test
  void pipedScriptRunsAsOneProgram() {
    CliRunResult result = runCli(new String[] {}, "صار ن = ٦\nاطبع ن\n");

    assertEquals(0, result.exitCode(), () -> "stderr: " + result.stderr());
    assertTrue(result.stdout().contains("٦"), () -> "stdout: " + result.stdout());
  }

  @Test
  void pipedScriptMayHaveMultiLineBlocks() {
    String script = "صار ن = ٠\nاذا ن < ١٤ ثم\n    اطبع \"نعم\"\nختام اذا\n";

    CliRunResult result = runCli(new String[] {}, script);

    assertEquals(0, result.exitCode(), () -> "stderr: " + result.stderr());
    assertTrue(result.stdout().contains("نعم"), () -> "stdout: " + result.stdout());
  }

  @Test
  void pipedScriptWithoutTrailingLineBreakStillRuns() {
    CliRunResult result = runCli(new String[] {}, "اطبع ٧");

    assertEquals(0, result.exitCode(), () -> "stderr: " + result.stderr());
    assertTrue(result.stdout().contains("٧"), () -> "stdout: " + result.stdout());
  }

  @Test
  void inputInPipedScriptReportsEndOfInput() {
    CliRunResult result = runCli(new String[] {"--locale", "en"}, "ادخل أ\n");

    assertEquals(1, result.exitCode());
    assertTrue(result.stderr().contains("Input ended"), () -> "stderr: " + result.stderr());
  }

  @Test
  void syntaxErrorInPipedScriptFails() {
    CliRunResult result = runCli(new String[] {"--locale", "en"}, "(\n");

    assertEquals(1, result.exitCode());
    assertTrue(result.stderr().contains("Syntax error"), () -> "stderr: " + result.stderr());
  }

  private static CliRunResult runCli(String[] args, String stdinText) {
    ByteArrayOutputStream stdout = new ByteArrayOutputStream();
    ByteArrayOutputStream stderr = new ByteArrayOutputStream();
    PrintStream outPrev = System.out;
    PrintStream errPrev = System.err;
    InputStream inPrev = System.in;
    try {
      System.setOut(new PrintStream(stdout, true, StandardCharsets.UTF_8));
      System.setErr(new PrintStream(stderr, true, StandardCharsets.UTF_8));
      System.setIn(new ByteArrayInputStream(stdinText.getBytes(StandardCharsets.UTF_8)));
      int exitCode = new CommandLine(new App()).execute(args);
      return new CliRunResult(
          exitCode,
          stdout.toString(StandardCharsets.UTF_8),
          stderr.toString(StandardCharsets.UTF_8));
    } finally {
      System.setOut(outPrev);
      System.setErr(errPrev);
      System.setIn(inPrev);
    }
  }

  private record CliRunResult(int exitCode, String stdout, String stderr) {}
}
