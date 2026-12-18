# ArabicBASIC

![Project Hero Image](media/arabicbasic.png)

<!-- *الحوسبة الآمنة بلغتك* -->
## برمجة آمنة بلغتك الأم

A standalone **interpreter** for Arabic BASIC: programs use **Arabic keywords and identifiers** (and may use **Eastern Arabic–Indic digits** in numeric literals). The runtime is written in **Java** (ANTLR 4, Picocli). It ships as a native command-line program and a **desktop app** (an editor and interactive session in their own window), and as a JAR for any platform with a **Java 25+** runtime.

### Design Principles

- Safe computing in your own language
- A programming language should do what you mean
- Wholly localized: numbers are printed with the Arabic locale **`ar-u-nu-arab`** (Eastern Arabic–Indic digits). The interpreter formats with that locale explicitly and never changes the JVM's default locale. Error messages are in Arabic or English: pick with `--locale ar` or `--locale en`.

---

## Installing (no Java needed)

Download an installer from the [latest release](https://github.com/mgatto/ArabicBASIC/releases/latest):

- **Desktop app** (an editor with syntax colouring, error underlines and completion, and an interactive session, in its own window; Arabic by default, English available):
  - **macOS:** `ArabicBASIC-Desktop-<version>-macos-arm64.dmg` (Apple Silicon only). It does not put the `arabicbasic` command on the PATH; install the `.pkg` below as well for that.
  - **Windows:** `ArabicBASIC-Desktop-<version>-windows-x64-setup.exe`.
  - **Linux:** `ArabicBASIC-Desktop-<version>-linux-amd64.deb` or `-linux-arm64.deb` (Ubuntu 24.04 or newer, Debian 13 or newer). It also installs the `arabicbasic` command.
  - Until the apps are signed they are not trusted by the system: on macOS right-click > **Open** the first time; on Windows choose **More info**, then **Run anyway**.
- **Command line only, macOS:** `ArabicBASIC-<version>-macos-arm64.pkg` (Apple Silicon only). Until the installer is signed with an Apple Developer ID, right-click the downloaded file and choose **Open** the first time.
- **Command line only, Windows:** `ArabicBASIC-<version>-windows-x64-setup.exe`. The installer is intentionally unsigned for now: code-signing is planned once funding allows. Until then, Windows SmartScreen may show "Windows protected your PC"; choose **More info**, then **Run anyway**.

**Verify your download.** Each release includes `sha256sums.txt`. Compare the hash of the file you downloaded with its line in that file:

```powershell
# Windows (PowerShell)
(Get-FileHash .\ArabicBASIC-<version>-windows-x64-setup.exe -Algorithm SHA256).Hash
```

```bash
# macOS / Linux, with sha256sums.txt in the same folder
shasum -a 256 ArabicBASIC-<version>-macos-arm64.pkg
sha256sum -c --ignore-missing sha256sums.txt   # Linux
```

Then open a new terminal and run:

```bash
arabicbasic --version
arabicbasic path/to/script.bas
cat path/to/script.bas | arabicbasic   # a piped script runs as one program
```

The installers also put the sample programs (`examples/`) and the user guide (`docs/`) next to the program.

Run `arabicbasic` with no program, in a terminal, to open the desktop app. If the app is not installed, or there is no display (an SSH session, say), it prints the usage instead.

`arabicbasic session` and `arabicbasic lsp` speak JSON-RPC over standard input and output. They are what the desktop app runs behind the scenes, and what an editor would connect to for diagnostics and completion; they are not for typing into. There is no interactive terminal REPL: terminals lay text out left to right, which breaks right-to-left input, so the interactive session lives in the desktop app. [`docs/future/rtl-repl-options.md`](docs/future/rtl-repl-options.md) has the reasoning and the design.

Build details: [`docs/native-build-notes.md`](docs/native-build-notes.md).

---

## Requirements (running the JAR)

- **Java 25 or higher** on your `PATH`
- Scripts saved as **UTF-8** (without BOM is fine). The lexer reads the source file as Unicode text.

Helpful links:

- OpenJDK install: <https://openjdk.org/install/>
- Command-line basics: <https://tutorial.djangogirls.org/en/intro_to_command_line/>

---

## Language and samples

The **[user guide](docs/user/src/introduction.md)** teaches the language and describes every keyword, with sample programs, a tour of the desktop app, the error messages and a list of what does not work yet. It is installed with the program (`arabicbasic docs --open`, or **Help → Documentation** in the app) and published at <https://mgatto.github.io/ArabicBASIC/docs/>.

The grammar is split between `src/main/antlr4/ArabicBASIC.g4` (parser rules) and `src/main/antlr4/ArabicBASICLexer.g4` (lexer/token rules). Together they define the syntax; the guide's [grammar page](docs/user/src/language/grammar.md) is the readable summary.

Boolean and predicate wording conventions are documented in [`docs/boolean-style-guide.md`](docs/boolean-style-guide.md) (for example, canonical `صحيح` / `خطأ` literals and `...؟` predicate naming).

**Sample programs** live under **`examples/`** (see [`examples/README.md`](examples/README.md)) and are installed next to the program. Open them from the desktop app's **File → Open example** menu, list them with `arabicbasic examples`, or copy them into a folder with `arabicbasic examples my-programs`. The old Latin-keyword demos are in `admin/archive/`.

---

## Building from source (recommended for latest grammar)

This project uses **Maven**. From the repository root:

```bash
mvn clean package
```

That produces a dependency-fat JAR:

```text
target/ArabicBASIC-<version>-jar-with-dependencies.jar
```

(The version segment matches `<version>` in `pom.xml`.)

Run an Arabic script:

```bash
java -jar target/ArabicBASIC-*-jar-with-dependencies.jar examples/CONDITIONAL_Ar.bas
```

With debug:

```bash
java -jar target/ArabicBASIC-*-jar-with-dependencies.jar --debug examples/INPUT_Ar.bas
```

The Java tests (interpreter, language server, session protocol, and the Arabic programs under `examples/`, each checked against its expected output) run with:

```bash
mvn test
```

### The desktop app from source

The desktop app is a [Tauri 2](https://tauri.app) window around a web UI, and lives in [`desktop/`](desktop/README.md) (needs Node 22+ and Rust). With the JAR built as above:

```bash
cd desktop && npm ci && npm --prefix ui ci
npm run dev      # opens the app with hot reload; uses the JAR as its helper, so no GraalVM is needed
```

The web UI alone (editor and session in a browser tab, for development) is in [`desktop/ui/`](desktop/ui/README.md).

### In an IDE

Use the IDE’s Maven integration and run the **`package`** lifecycle on the project, then run the same `java -jar …` command in a terminal, or configure a run configuration with main class **`com.lisantra.arabicbasic.App`** and the path to your `.bas` file as the first program argument.

---

## What to expect

- **Normal mode:** Program output goes to **stdout**; errors to **stderr**. A script given as a file can read INPUT from stdin (`arabicbasic prog.bas < answers.txt`); a script piped *in* on stdin uses up the input, so its INPUT statements report end of input.
- **Debug mode (`-d` / `--debug`):** Extra diagnostics (e.g. ambiguous-parse warnings via ANTLR’s diagnostic listener when enabled in code) and, when wired in your tree, a dump of the global variable map after a successful run.

Variables are global and mutable like classic BASIC; the Arabic samples illustrate typical usage.

---

<!-- ## Agent / contributor notes

For build commands, layout, ANTLR regeneration, and verification checklists, see **[AGENTS.md](AGENTS.md)**. -->
