package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import org.junit.jupiter.api.Test;

class DesktopLauncherTest {

  private static Function<String, String> env(Map<String, String> values) {
    return values::get;
  }

  @Test
  void macOpensTheAppByName() {
    assertEquals(
        List.of(List.of("open", "-a", "ArabicBASIC")),
        DesktopLauncher.candidates("Mac OS X", env(Map.of()), p -> false));
  }

  @Test
  void linuxNeedsADisplay() {
    assertEquals(List.of(), DesktopLauncher.candidates("Linux", env(Map.of()), p -> false));
    assertEquals(List.of(), DesktopLauncher.candidates("Linux", env(Map.of("DISPLAY", "  ")), p -> false));
  }

  @Test
  void linuxRunsTheInstalledCommandWhenThereIsADisplay() {
    List<List<String>> expected = List.of(List.of("arabicbasic-desktop"));

    assertEquals(expected, DesktopLauncher.candidates("Linux", env(Map.of("DISPLAY", ":0")), p -> false));
    assertEquals(
        expected,
        DesktopLauncher.candidates("Linux", env(Map.of("WAYLAND_DISPLAY", "wayland-0")), p -> false));
  }

  @Test
  void windowsLooksWhereTheInstallerPutsTheApp() {
    Path perUser = Path.of("C:\\Users\\me\\AppData\\Local", "ArabicBASIC", "arabicbasic-desktop.exe");
    Path perUserPrograms =
        Path.of("C:\\Users\\me\\AppData\\Local", "Programs", "ArabicBASIC", "arabicbasic-desktop.exe");
    Path system = Path.of("C:\\Program Files", "ArabicBASIC", "arabicbasic-desktop.exe");
    Map<String, String> variables =
        Map.of("LOCALAPPDATA", "C:\\Users\\me\\AppData\\Local", "ProgramFiles", "C:\\Program Files");

    List<List<String>> all =
        DesktopLauncher.candidates(
            "Windows 11", env(variables), p -> p.equals(perUser) || p.equals(perUserPrograms) || p.equals(system));
    List<List<String>> onlySystem = DesktopLauncher.candidates("Windows 11", env(variables), p -> p.equals(system));
    List<List<String>> none = DesktopLauncher.candidates("Windows 11", env(variables), p -> false);

    assertEquals(
        List.of(List.of(perUser.toString()), List.of(perUserPrograms.toString()), List.of(system.toString())), all);
    assertEquals(List.of(List.of(system.toString())), onlySystem);
    assertEquals(List.of(), none);
  }

  @Test
  void windowsToleratesMissingVariables() {
    assertEquals(List.of(), DesktopLauncher.candidates("Windows 11", env(Map.of()), p -> true));
  }

  @Test
  void launchingTriesCandidatesInOrderUntilOneWorks() {
    List<List<String>> tried = new ArrayList<>();
    List<List<String>> candidates = List.of(List.of("a"), List.of("b"), List.of("c"));

    boolean launched =
        DesktopLauncher.launch(
            candidates,
            command -> {
              tried.add(command);
              return command.equals(List.of("b"));
            });

    assertTrue(launched);
    assertEquals(List.of(List.of("a"), List.of("b")), tried);
  }

  @Test
  void launchingWithNothingToTryFails() {
    assertFalse(DesktopLauncher.launch(List.of(), command -> true));
  }

  @Test
  void aCommandThatIsNotThereDoesNotCount() {
    assertFalse(DesktopLauncher.system().start(List.of("/nonexistent/arabicbasic-desktop")));
  }

  @Test
  void aCommandThatFailsAtOnceDoesNotCountEither() {
    // `open -a` for an app that is not installed behaves like this
    assertFalse(DesktopLauncher.system().start(List.of("/bin/sh", "-c", "exit 1")));
  }

  @Test
  void aCommandThatSucceedsCounts() {
    assertTrue(DesktopLauncher.system().start(List.of("/bin/sh", "-c", "exit 0")));
  }
}
