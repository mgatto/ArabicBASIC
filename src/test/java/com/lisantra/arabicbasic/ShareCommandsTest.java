package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import picocli.CommandLine;

class ShareCommandsTest {

  @TempDir Path temp;

  private PrintStream originalOut;
  private PrintStream originalErr;
  private final ByteArrayOutputStream out = new ByteArrayOutputStream();
  private final ByteArrayOutputStream err = new ByteArrayOutputStream();

  @BeforeEach
  void capture() {
    originalOut = System.out;
    originalErr = System.err;
    System.setOut(new PrintStream(out, true, StandardCharsets.UTF_8));
    System.setErr(new PrintStream(err, true, StandardCharsets.UTF_8));
  }

  @AfterEach
  void restore() {
    System.setOut(originalOut);
    System.setErr(originalErr);
    ShareCommands.locator = ShareDirectory::locate;
  }

  private Path installed() throws IOException {
    Path share = temp.resolve("share");
    Files.createDirectories(share.resolve("examples"));
    Files.writeString(share.resolve("examples/HELLO_Ar.bas"), "اطبع ١");
    Files.writeString(share.resolve("examples/LOOP_Ar.bas"), "اطبع ٢");
    Files.writeString(share.resolve("examples/README.md"), "not a program");
    ShareCommands.locator = () -> Optional.of(share);
    return share;
  }

  private int run(String... args) {
    return new CommandLine(new App()).execute(args);
  }

  @Test
  void examples_lists_the_programs_and_where_they_are() throws IOException {
    Path share = installed();

    assertEquals(0, run("examples"));

    String text = out.toString(StandardCharsets.UTF_8);
    assertTrue(text.contains(share.resolve("examples").toString()), text);
    assertTrue(text.contains("HELLO_Ar.bas") && text.contains("LOOP_Ar.bas"), text);
    assertFalse(text.contains("README.md"), text);
  }

  @Test
  void examples_copies_the_programs_into_a_new_folder() throws IOException {
    installed();
    Path destination = temp.resolve("mine/programs");

    assertEquals(0, run("examples", destination.toString()));

    assertEquals("اطبع ١", Files.readString(destination.resolve("HELLO_Ar.bas")));
    assertTrue(Files.exists(destination.resolve("LOOP_Ar.bas")));
    assertFalse(Files.exists(destination.resolve("README.md")));
  }

  @Test
  void examples_never_overwrites_a_file_that_is_already_there() throws IOException {
    installed();
    Path destination = temp.resolve("mine");
    Files.createDirectories(destination);
    Files.writeString(destination.resolve("HELLO_Ar.bas"), "my own version");

    assertEquals(0, run("examples", destination.toString()));

    assertEquals("my own version", Files.readString(destination.resolve("HELLO_Ar.bas")));
    assertEquals("اطبع ٢", Files.readString(destination.resolve("LOOP_Ar.bas")));
  }

  @Test
  void examples_says_so_when_nothing_is_installed() {
    ShareCommands.locator = Optional::empty;

    assertEquals(1, run("examples"));
    assertTrue(err.toString(StandardCharsets.UTF_8).contains("ARABICBASIC_SHARE"));
  }

  @Test
  void docs_prints_the_path_of_the_first_page() throws IOException {
    Path share = installed();
    Files.createDirectories(share.resolve("docs"));
    Files.writeString(share.resolve("docs/index.html"), "<html>");

    assertEquals(0, run("docs"));

    assertEquals(
        share.resolve("docs/index.html").toString(), out.toString(StandardCharsets.UTF_8).strip());
  }

  @Test
  void docs_says_so_when_the_guide_is_missing() throws IOException {
    installed();

    assertEquals(1, run("docs"));
    assertTrue(err.toString(StandardCharsets.UTF_8).contains("user guide"));
  }

  @Test
  void the_command_that_opens_a_file_depends_on_the_system() {
    Path file = Path.of("/x/index.html");

    assertEquals(List.of("open", file.toString()), BrowserLauncher.command("Mac OS X", file));
    assertEquals(
        List.of("cmd", "/c", "start", "", file.toString()), BrowserLauncher.command("Windows 11", file));
    assertEquals(List.of("xdg-open", file.toString()), BrowserLauncher.command("Linux", file));
  }
}
