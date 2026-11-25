import java.io.IOException;
import java.lang.reflect.Modifier;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.CodeSource;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;

/**
 * Writes the GraalVM reflection metadata for LSP4J's data model.
 *
 * <p>LSP4J reads and writes its message classes with Gson, which finds their fields and
 * constructors by reflection, and creates the ones without a no-argument constructor through
 * {@code Unsafe}. Native Image only keeps what is registered. The tracing agent registers the types
 * a test run happened to touch, but which types arrive depends on the editor (each sends different
 * client capabilities), so registering only those fails in the field. This registers the whole
 * data model instead.
 *
 * <p>Run it with LSP4J on the class path, for example the fat JAR:
 *
 * <pre>
 * java -cp target/ArabicBASIC-*-jar-with-dependencies.jar scripts/GenerateLsp4jMetadata.java
 * java -cp target/ArabicBASIC-*-jar-with-dependencies.jar scripts/GenerateLsp4jMetadata.java --check
 * </pre>
 */
public class GenerateLsp4jMetadata {
  private static final Path OUTPUT =
      Path.of("src/main/resources/META-INF/native-image/lsp4j/reachability-metadata.json");

  /** Packages whose classes are exchanged as JSON (direct members only, not sub-packages). */
  private static final List<String> PACKAGES =
      List.of("org.eclipse.lsp4j", "org.eclipse.lsp4j.jsonrpc.messages");

  public static void main(String[] args) throws Exception {
    String json = generate();
    if (args.length > 0 && args[0].equals("--check")) {
      String current = Files.exists(OUTPUT) ? Files.readString(OUTPUT, StandardCharsets.UTF_8) : "";
      if (!current.equals(json)) {
        System.err.println(OUTPUT + " is out of date: run scripts/GenerateLsp4jMetadata.java");
        System.exit(1);
      }
      return;
    }
    Files.createDirectories(OUTPUT.getParent());
    Files.writeString(OUTPUT, json, StandardCharsets.UTF_8);
    System.out.println("wrote " + OUTPUT);
  }

  private static String generate() throws IOException, URISyntaxException, ClassNotFoundException {
    List<String> entries = new ArrayList<>();
    for (String pkg : PACKAGES) {
      for (String name : classNamesIn(pkg)) {
        Class<?> type = Class.forName(name, false, GenerateLsp4jMetadata.class.getClassLoader());
        if (type.isInterface() || type.isAnnotation()) {
          continue;
        }
        boolean concrete = !Modifier.isAbstract(type.getModifiers()) && !type.isEnum();
        StringBuilder entry = new StringBuilder();
        entry.append("    {\"type\": \"").append(name).append("\", ");
        entry.append("\"allDeclaredFields\": true, \"allDeclaredConstructors\": true");
        if (concrete) {
          entry.append(", \"unsafeAllocated\": true");
        }
        entry.append("}");
        entries.add(entry.toString());
      }
    }
    entries.sort(Comparator.naturalOrder());
    return "{\n  \"reflection\": [\n" + String.join(",\n", entries) + "\n  ]\n}\n";
  }

  /** Binary names of the classes directly in {@code pkg}, including nested classes. */
  private static List<String> classNamesIn(String pkg)
      throws IOException, URISyntaxException, ClassNotFoundException {
    Class<?> anchor =
        Class.forName(
            pkg.equals("org.eclipse.lsp4j")
                ? "org.eclipse.lsp4j.Position"
                : "org.eclipse.lsp4j.jsonrpc.messages.Message");
    CodeSource source = anchor.getProtectionDomain().getCodeSource();
    Path location = Path.of(source.getLocation().toURI());
    String prefix = pkg.replace('.', '/') + "/";
    List<String> names = new ArrayList<>();
    if (Files.isDirectory(location)) {
      throw new IOException("expected LSP4J in a JAR, found " + location);
    }
    // read the JAR the class came from (with the fat JAR on the class path, that is the fat JAR)
    try (JarFile jar = new JarFile(location.toFile())) {
      for (var entries = jar.entries(); entries.hasMoreElements(); ) {
        JarEntry entry = entries.nextElement();
        String path = entry.getName();
        if (path.startsWith(prefix)
            && path.endsWith(".class")
            && path.indexOf('/', prefix.length()) < 0
            && !path.endsWith("module-info.class")
            && !path.endsWith("package-info.class")) {
          names.add(path.substring(0, path.length() - ".class".length()).replace('/', '.'));
        }
      }
    }
    return names;
  }
}
