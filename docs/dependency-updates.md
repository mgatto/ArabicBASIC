# Updating dependencies and plugins

Maven downloads dependencies automatically into `~/.m2/repository`, but it has no interactive "check and choose updates" mode. Check first with the Versions plugin, apply the versions you choose, then resolve and test.

The commands below invoke a pinned Versions plugin (`2.23.0`) so the output does not change with whatever plugin version Maven resolves by default.

## 1. Check what has updates

These goals only report; they do not edit `pom.xml`.

```bash
# Libraries: antlr4-runtime, picocli, icu4j, lsp4j, junit-jupiter
./mvnw org.codehaus.mojo:versions-maven-plugin:2.23.0:display-dependency-updates

# Build plugins (compiler, surefire, assembly, ANTLR, native-image, …)
./mvnw org.codehaus.mojo:versions-maven-plugin:2.23.0:display-plugin-updates

# Version properties in pom.xml (antlr4.version, picocli.version, lsp4j.version, …)
./mvnw org.codehaus.mojo:versions-maven-plugin:2.23.0:display-property-updates
```

Most versions in this project live in `<properties>` in `pom.xml`:

| Dependency | Where it is set |
|---|---|
| `antlr4-runtime`, `antlr4-maven-plugin` | `antlr4.version` |
| `picocli` | `picocli.version` |
| `org.eclipse.lsp4j` | `lsp4j.version` |
| `junit-jupiter` | `junit.jupiter.version` |
| `com.ibm.icu:icu4j` | inline `<version>` on the dependency |
| Maven plugins | `maven-*-plugin.version` properties |

## 2. Apply the versions you choose

### One property or one dependency

```bash
# Update a version property, for example picocli.version
./mvnw org.codehaus.mojo:versions-maven-plugin:2.23.0:update-property \
  -Dproperty=picocli.version -DnewVersion=4.7.8 -DgenerateBackupPoms=false

# Update an inline dependency, for example icu4j
./mvnw org.codehaus.mojo:versions-maven-plugin:2.23.0:use-dep-version \
  -Dincludes=com.ibm.icu:icu4j -DdepVersion=78.4 -DgenerateBackupPoms=false
```

### All version properties

```bash
# Major updates disabled; omit the flag if you want them considered too
./mvnw org.codehaus.mojo:versions-maven-plugin:2.23.0:update-properties \
  -DallowMajorUpdates=false -DgenerateBackupPoms=false
```

For inline dependencies, `use-latest-releases` is the bulk equivalent:

```bash
./mvnw org.codehaus.mojo:versions-maven-plugin:2.23.0:use-latest-releases \
  -DallowMajorUpdates=false -DgenerateBackupPoms=false
```

Review the diff before keeping any bulk change:

```bash
git diff pom.xml
```

If an update is wrong, discard it with `git checkout -- pom.xml`.

## 3. Download with the chosen versions

Dependencies are downloaded when Maven needs them; there is no separate install step like `npm install`.

```bash
# Download project dependencies
./mvnw dependency:resolve

# Download dependencies and build plugins needed for an offline build
./mvnw dependency:go-offline

# Download, compile and run the tests
./mvnw clean test
```

`dependency:resolve` covers the project's dependencies; `dependency:go-offline` is more complete when you want to work offline.

`./mvnw clean install` does more than download: it builds the project, runs tests, and installs ArabicBASIC itself into `~/.m2/repository`.

## 4. Verify before committing

```bash
./mvnw clean package
```

A full build runs the JUnit tests, builds the fat JAR, and checks the ANTLR-generated sources. For the dependency changes that have extra requirements:

- **`lsp4j.version`**: regenerate the native-image metadata after bumping it, then rebuild native and run the protocol smoke test (see [`native-build-notes.md`](native-build-notes.md)):
  ```bash
  java -cp target/ArabicBASIC-*-jar-with-dependencies.jar scripts/GenerateLsp4jMetadata.java
  python3 scripts/protocol-smoke.py java -jar target/ArabicBASIC-*-jar-with-dependencies.jar
  ```
- **`antlr4.version`**: it versions both `antlr4-runtime` and `antlr4-maven-plugin`, so check that `mvn clean package` regenerates and compiles the grammar cleanly.
- **Plugin updates**: re-run the build and, for the desktop app, `cd desktop && npm test`; CI runs `cargo fmt --check`, `cargo clippy`, the Rust tests and the build-script tests.

CI also checks that the generated native-image metadata is current:

```bash
java -cp target/ArabicBASIC-*-jar-with-dependencies.jar scripts/GenerateLsp4jMetadata.java --check
```
