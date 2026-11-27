package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.DynamicTest.dynamicTest;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

/**
 * Every program in {@code examples/} is shipped to users and quoted in the documentation, so each
 * one must run and print what {@code src/test/resources/examples/NAME.out} says. A program that
 * reads input has its lines in {@code NAME.in}. A new example without a {@code .out} file fails.
 */
class ExampleOutputsTest {

  private static final Path EXAMPLES = Paths.get(System.getProperty("user.dir")).resolve("examples");
  private static final Path EXPECTED =
      Paths.get(System.getProperty("user.dir"), "src", "test", "resources", "examples");

  @TestFactory
  Stream<DynamicTest> everyExampleRunsAndPrintsWhatIsExpected() throws IOException {
    try (Stream<Path> files = Files.list(EXAMPLES)) {
      List<Path> scripts =
          files.filter(p -> p.getFileName().toString().endsWith(".bas")).sorted().toList();
      assertTrue(!scripts.isEmpty(), "no examples found in " + EXAMPLES);
      return scripts.stream()
          .map(script -> dynamicTest(script.getFileName().toString(), () -> check(script)));
    }
  }

  private static void check(Path script) throws IOException {
    String name = script.getFileName().toString().replaceFirst("\\.bas$", "");
    Path out = EXPECTED.resolve(name + ".out");
    assertTrue(Files.isRegularFile(out), "add the expected output " + out);
    Path in = EXPECTED.resolve(name + ".in");
    String[] input =
        Files.isRegularFile(in)
            ? Files.readString(in, StandardCharsets.UTF_8).split("\\R")
            : new String[0];

    StringSessionIO io = new StringSessionIO(input);
    int code = App.runScript(script, false, null, io);
    assertEquals(0, code, () -> name + " failed: " + io.err());
    assertEquals(Files.readString(out, StandardCharsets.UTF_8), io.out(), name);
  }
}
