package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ShareDirectoryTest {

  @TempDir Path temp;

  private Path share(Path root) throws IOException {
    Files.createDirectories(root.resolve("examples"));
    return root;
  }

  @Test
  void beside_the_executable_on_windows_and_the_macos_package() throws IOException {
    Path app = share(temp.resolve("lib/arabicbasic"));
    Path exe = app.resolve("arabicbasic");

    assertEquals(Optional.of(app), ShareDirectory.locate(Map.of(), exe, null));
  }

  @Test
  void in_contents_resources_of_the_macos_app() throws IOException {
    Path contents = temp.resolve("ArabicBASIC.app/Contents");
    Files.createDirectories(contents.resolve("MacOS"));
    Path resources = share(contents.resolve("Resources"));

    Optional<Path> found = ShareDirectory.locate(Map.of(), contents.resolve("MacOS/arabicbasic"), null);

    assertEquals(resources.toRealPath(), found.orElseThrow().toRealPath());
  }

  @Test
  void in_usr_share_for_the_linux_package() throws IOException {
    Files.createDirectories(temp.resolve("usr/bin"));
    Path shared = share(temp.resolve("usr/share/arabicbasic"));

    Optional<Path> found = ShareDirectory.locate(Map.of(), temp.resolve("usr/bin/arabicbasic"), null);

    assertEquals(shared.toRealPath(), found.orElseThrow().toRealPath());
  }

  @Test
  void the_environment_variable_wins() throws IOException {
    Path chosen = share(temp.resolve("chosen"));
    Path beside = share(temp.resolve("bin"));

    Optional<Path> found =
        ShareDirectory.locate(
            Map.of(ShareDirectory.ENVIRONMENT_VARIABLE, chosen.toString()),
            beside.resolve("arabicbasic"),
            null);

    assertEquals(Optional.of(chosen), found);
  }

  @Test
  void a_source_build_run_from_its_jar_finds_the_repository_examples() throws IOException {
    share(temp);
    Files.createDirectories(temp.resolve("target"));

    Optional<Path> found = ShareDirectory.locate(Map.of(), null, temp.resolve("target/app.jar"));

    assertEquals(temp.toRealPath(), found.orElseThrow().toRealPath());
  }

  @Test
  void nothing_is_found_when_nothing_was_installed() {
    assertTrue(ShareDirectory.locate(Map.of(), temp.resolve("bin/arabicbasic"), null).isEmpty());
    assertTrue(ShareDirectory.locate(Map.of(), null, null).isEmpty());
  }

  @Test
  void the_guide_is_only_there_when_its_first_page_is() throws IOException {
    Path shared = share(temp.resolve("share"));
    assertTrue(ShareDirectory.documentation(shared).isEmpty());

    Files.createDirectories(shared.resolve("docs"));
    Files.writeString(shared.resolve("docs/index.html"), "<html>");

    assertEquals(Optional.of(shared.resolve("docs/index.html")), ShareDirectory.documentation(shared));
    assertFalse(ShareDirectory.isShareDirectory(temp.resolve("elsewhere")));
  }
}
