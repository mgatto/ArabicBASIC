package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import org.junit.jupiter.api.Test;

/** Smoke tests for Arabic-syntax programs under {@code examples/} (run from module root). */
class ArabicBasicExamplesTest {

  private static Path example(String name) {
    return Paths.get(System.getProperty("user.dir")).resolve("examples").resolve(name);
  }

  private static String run(Path script, boolean debug, String... inputLines) {
    StringSessionIO io = new StringSessionIO(inputLines);
    int code = App.runScript(script, debug, null, io);
    assertEquals(0, code, () -> "script: " + script + ", stderr: " + io.err());
    return io.out();
  }

  @Test
  void conditionalAr_printsAffirmation() {
    Path script = example("CONDITIONAL_Ar.bas");
    assumeTrue(Files.isRegularFile(script), "missing " + script);
    String output = run(script, false);
    assertTrue(output.contains("نعم"), () -> "stdout: " + output);
  }

  @Test
  void loopAr_printsTenLines() {
    Path script = example("LOOP_Ar.bas");
    assumeTrue(Files.isRegularFile(script), "missing " + script);
    String output = run(script, false);
    assertTrue(output.lines().count() >= 10, () -> "stdout: " + output);
  }

  @Test
  void inputAr_runsWithStdin() {
    Path script = example("INPUT_Ar.bas");
    assumeTrue(Files.isRegularFile(script), "missing " + script);
    String output = run(script, false, "4");
    assertTrue(output.length() > 0, () -> "stdout: " + output);
  }
}
