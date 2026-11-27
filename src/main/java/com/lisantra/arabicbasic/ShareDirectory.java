package com.lisantra.arabicbasic;

import java.net.URISyntaxException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Finds the folder the installers put next to the program: {@code examples/} (the sample programs)
 * and {@code docs/} (the user guide, as HTML). The desktop shell looks in the same places
 * ({@code desktop/src-tauri/src/share.rs}); change the two together.
 *
 * <p>Where it is, per installer:
 *
 * <ul>
 *   <li>macOS command-line package: beside the executable, {@code /usr/local/lib/arabicbasic}
 *   <li>macOS desktop app: {@code ArabicBASIC.app/Contents/Resources}, next to {@code Contents/MacOS}
 *   <li>Windows (both installers): beside the executable
 *   <li>Linux package: {@code /usr/share/arabicbasic}, next to {@code /usr/bin}
 *   <li>a source build run from its JAR: the repository root, which has {@code examples/} but no
 *       built guide
 * </ul>
 *
 * The environment variable {@code ARABICBASIC_SHARE} overrides all of these.
 */
final class ShareDirectory {
  static final String ENVIRONMENT_VARIABLE = "ARABICBASIC_SHARE";

  private ShareDirectory() {}

  /** The places to look, best first, given where the executable and the JAR are. */
  static List<Path> candidates(Map<String, String> environment, Path executable, Path jar) {
    List<Path> found = new ArrayList<>();
    String override = environment.get(ENVIRONMENT_VARIABLE);
    if (override != null && !override.isBlank()) {
      found.add(Path.of(override));
    }
    if (executable != null && executable.getParent() != null) {
      Path directory = executable.getParent();
      found.add(directory);
      found.add(directory.resolve("..").resolve("Resources").normalize());
      found.add(directory.resolve("..").resolve("share").resolve("arabicbasic").normalize());
    }
    if (jar != null && jar.getParent() != null) {
      Path directory = jar.getParent();
      found.add(directory);
      found.add(directory.resolve("..").normalize());
    }
    return found;
  }

  /** A folder counts as the shared folder when it has an {@code examples} folder. */
  static boolean isShareDirectory(Path directory) {
    return Files.isDirectory(directory.resolve("examples"));
  }

  static Optional<Path> locate(Map<String, String> environment, Path executable, Path jar) {
    return candidates(environment, executable, jar).stream()
        .filter(ShareDirectory::isShareDirectory)
        .findFirst();
  }

  /** The folder for this running program, or empty when none was installed. */
  static Optional<Path> locate() {
    return locate(System.getenv(), executable(), jar());
  }

  static Path examples(Path share) {
    return share.resolve("examples");
  }

  /** The guide's first page, or empty when the guide is not there. */
  static Optional<Path> documentation(Path share) {
    Path index = share.resolve("docs").resolve("index.html");
    return Files.isRegularFile(index) ? Optional.of(index) : Optional.empty();
  }

  /** The real path of the running executable; empty when it is the JVM running a JAR. */
  private static Path executable() {
    try {
      Optional<String> command = ProcessHandle.current().info().command();
      if (command.isEmpty()) {
        return null;
      }
      Path path = Path.of(command.get()).toRealPath();
      String name = path.getFileName().toString().toLowerCase(Locale.ROOT);
      return name.equals("java") || name.equals("java.exe") || name.equals("javaw.exe") ? null : path;
    } catch (Exception e) {
      return null;
    }
  }

  /** The JAR this class was loaded from; empty in a native executable. */
  private static Path jar() {
    try {
      var source = ShareDirectory.class.getProtectionDomain().getCodeSource();
      if (source == null) {
        return null;
      }
      Path path = Path.of(source.getLocation().toURI());
      return Files.isRegularFile(path) ? path.toRealPath() : null;
    } catch (URISyntaxException | java.io.IOException | RuntimeException e) {
      return null;
    }
  }
}
