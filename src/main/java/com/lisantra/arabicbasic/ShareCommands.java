package com.lisantra.arabicbasic;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.text.MessageFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.ResourceBundle;
import java.util.concurrent.Callable;
import java.util.stream.Stream;
import picocli.CommandLine;

/** The subcommands that reach what the installers put next to the program. */
final class ShareCommands {
  private ShareCommands() {}

  /** Where the shared folder is looked up; tests replace it. */
  static java.util.function.Supplier<Optional<Path>> locator = ShareDirectory::locate;

  private static String message(CommandLine.Model.CommandSpec spec, String key, Object... arguments) {
    ResourceBundle bundle = spec.commandLine().getResourceBundle();
    return new MessageFormat(bundle.getString(key), Locale.ROOT).format(arguments);
  }

  @CommandLine.Command(
      name = "examples",
      mixinStandardHelpOptions = true,
      versionProvider = ManifestVersionProvider.class,
      resourceBundle = "Messages")
  static final class Examples implements Callable<Integer> {
    @CommandLine.Parameters(index = "0", arity = "0..1", descriptionKey = "examplesFolder")
    private Path destination;

    @CommandLine.Spec private CommandLine.Model.CommandSpec spec;

    @Override
    public Integer call() throws IOException {
      Optional<Path> share = locator.get();
      if (share.isEmpty()) {
        System.err.println(message(spec, "share.examplesNotFound"));
        return 1;
      }
      List<Path> programs = programs(ShareDirectory.examples(share.get()));

      if (destination == null) {
        System.out.println(message(spec, "share.examplesIn", ShareDirectory.examples(share.get())));
        for (Path program : programs) {
          System.out.println(program.getFileName());
        }
        return 0;
      }

      Files.createDirectories(destination);
      int copied = 0;
      for (Path program : programs) {
        Path target = destination.resolve(program.getFileName().toString());
        if (Files.exists(target)) {
          System.out.println(message(spec, "share.exampleExists", target));
          continue;
        }
        Files.copy(program, target, StandardCopyOption.COPY_ATTRIBUTES);
        copied++;
      }
      System.out.println(message(spec, "share.examplesCopied", copied, destination));
      return 0;
    }

    private static List<Path> programs(Path folder) throws IOException {
      try (Stream<Path> files = Files.list(folder)) {
        return files
            .filter(file -> file.getFileName().toString().endsWith(".bas"))
            .sorted()
            .toList();
      }
    }
  }

  @CommandLine.Command(
      name = "docs",
      mixinStandardHelpOptions = true,
      versionProvider = ManifestVersionProvider.class,
      resourceBundle = "Messages")
  static final class Docs implements Callable<Integer> {
    @CommandLine.Option(names = "--open", descriptionKey = "docsOpen")
    private boolean open;

    @CommandLine.Spec private CommandLine.Model.CommandSpec spec;

    @Override
    public Integer call() {
      Optional<Path> index = locator.get().flatMap(ShareDirectory::documentation);
      if (index.isEmpty()) {
        System.err.println(message(spec, "share.docsNotFound"));
        return 1;
      }
      System.out.println(index.get());
      if (open && !BrowserLauncher.open(index.get())) {
        System.err.println(message(spec, "share.docsNotOpened"));
        return 1;
      }
      return 0;
    }
  }
}
