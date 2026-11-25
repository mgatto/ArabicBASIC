# RTL-friendly REPL and editor: options and recommendation

Status: **implemented** (Milestones 0–6), with the verification gaps listed in section 13. Written and carried out in November 2026. Sections 1–7 are the reasoning that led to the design and are kept as written, so they describe the code as it was *before* the work (JLine REPL, hardcoded `System.out`); sections 8–10 hold the decisions and the milestone-by-milestone record; section 13 is what is still open.

Direction chosen so far:

- **Requirements:** a dedicated desktop window with no browser chrome. It must offer syntax highlighting, error squiggles and an LSP-backed editing experience (completion and so on), as in any modern editing environment.
- **Not now:** a VS Code extension. It may come later, as a separate task.
- **Decisions and the milestone plan** are in sections 8 and 9.

## 1. Problem

The interactive REPL (`ReplRunner.java`, JLine 4.4.8) shows Arabic text badly when it is mixed with operators, digits or Latin text. The cursor drifts, text reflows while you type, and copied text contains invisible marks.

The current mitigations work around the terminal; they cannot fix it:

- An RLI+ALM input prefix with the ASCII header `arabicbasic>` on its own line (`ReplRunner.java:32-39`, `:74`, `:313-322`).
- A JLine widget, `bidi-neutral-insert`, that wraps `= + - * / < > ^` in RLM as they are typed (`ReplRunner.java:236-297`).
- `addRtlMarksAroundNeutralOperators` for the buffered (non-TTY) path (`ReplRunner.java:445-478`).
- `BidiControlSanitizer` strips these marks from source before parsing, but keeps them inside string literals (`BidiControlSanitizer.java:6-51`).

A known side effect: the prefix is redrawn on every keystroke, and copying from the terminal picks up the marks (`docs/repl-friendly-syntax-errors-plan.md`).

### Why terminals get this wrong

- A terminal is a grid of cells with the cursor moving left to right. Most terminals don't apply the Unicode Bidirectional Algorithm (UAX #9). Those that do (Terminal.app, Konsole, mlterm, VTE) each do it differently, per line rather than per paragraph, and most can't be switched off ([terminal-wg survey](https://terminal-wg.pages.freedesktop.org/bidi/prior-work/terminals.html), about 2019).
- JLine works out cursor columns, redraws and wrapping as if every line were LTR. Once the terminal reorders the line, JLine's idea of the screen and what is actually shown drift apart.

## 2. The principle behind every option

**RTL works when a real text layout engine draws the text. It fails when text goes into a plain character grid.**

| Correct bidi, Arabic letter joining, cursor and selection | Grid, no bidi or unreliable bidi |
|---|---|
| Browsers and webviews (VS Code panels, Tauri, Electron) | Most terminal emulators |
| OS text layout via Swing `JTextPane` or SWT `StyledText` | xterm.js (browser terminal emulators, VS Code's integrated terminal) |
| mlterm's C engine (FriBidi, HarfBuzz) | OpenTUI (opencode's terminal UI), Ink, Bubble Tea, JLine |

How the UI is built (reactive or not, Node or Java) doesn't matter. What matters is who lays out the RTL text.

A web page alone isn't enough, though: the **code editor component** inside it has to support RTL too (section 5.1).

## 3. State of the code before this work (relevant constraints)

*All of the problems below were fixed in Milestone 0; this is the starting point, not the present.*

- **Output is hardcoded.** `InterpreterVisitor.visitPrint` writes directly to `System.out` (`InterpreterVisitor.java:738-820`). Debug traces also go to `System.out` (`if (showDebug) ...` throughout; `ExecutionEngine.java:56-57`).
- **Input is hardcoded and buggy.** `visitInput` creates a new `BufferedReader(new InputStreamReader(System.in))` for every variable, using the platform default charset (`InterpreterVisitor.java:849`). Consequences:
  - INPUT inside the JLine REPL bypasses JLine.
  - Encoding depends on the platform.
  - Buffered bytes can be lost between reads.
- **The locale is process-wide.** `Locale.setDefault(...)` is set and restored per run (`App.java:129/167`, `ReplRunner.java:57/133`).
- **Scope is already per session.** Each run creates its own `LinkedHashMap<String, Variable>` (`App.java:136`, `ReplRunner.java:60`), and `InterpreterVisitor` has only instance state.
- **REPL strings are English and hardcoded.** These include "REPL input had parse errors." and the help text (`ReplRunner.java:40`, `:109`, `:183`, `:378`, `:400-434`).
- **The ICU4J dependency is barely used.** ICU4J 78.3 is already in `pom.xml`, but only for charset detection (`debug/UnicodeInspector.java`). Its `Bidi` and `ArabicShaping` are unused.

## 4. Options evaluated

### A. Standalone local web REPL that looks like a terminal

- **How it works:**
  - `arabicbasic --web` starts a server on `127.0.0.1` and opens a page styled like a terminal: dark background, monospace font, prompt, history, keyboard-driven.
  - The page uses `<html lang="ar" dir="rtl">`. The input box uses `dir="auto"` or `rtl`. Each output line uses `unicode-bidi: plaintext` or `<bdi>`.
- **Transport:**
  - The JDK's built-in `com.sun.net.httpserver` needs no new dependencies. Each line is sent with an HTTP POST, and output streams back over Server-Sent Events.
  - INPUT blocks the interpreter's worker thread on a queue that the next POST fills.
  - Alternative: Javalin or Jetty for WebSockets, at the cost of extra dependencies and native-image configuration.
- **Must-haves:**
  - A stop button, backed by an interrupt check in the loop statements.
  - Local security: bind to localhost only, a random token in the URL, and a `Host` header check.
  - Web assets bundled with `-H:IncludeResources=web/.*` for the native image.
- **Trade-offs:**
  - Gains: correct bidi, clean copy/paste, room for an editor panel.
  - Costs: it runs in a browser tab with browser chrome, a local server is a security surface, no piping, awkward over SSH.
- **Verdict:** superseded by the desktop app (section 5), which hosts the same web UI in its own window. A browser tab remains useful during development, for example in Chrome's app mode (section 5.4).

### B. VS Code extension

**Evidence that VS Code webviews handle RTL.** The [RTL Editor](https://marketplace.visualstudio.com/items?itemName=aminadav.rtl-editor) extension ([source](https://github.com/Aminadav/vscode-rtl-editor), MIT) is already used to edit this repo's examples, with no display problems. Reading its source shows how it works:

- It does not change VS Code's normal code editor (Monaco). It registers a custom editor (`registerCustomEditorProvider`) that opens a webview containing a plain `<textarea>` (`src/rtlEditorProvider.ts:202`).
- Direction is set with CSS, `direction: rtl; unicode-bidi: embed` (`media/editor.css:143-145`). Auto-detection counts RTL versus LTR characters across the whole document (`media/editor.js:335-339`). `Ctrl/Cmd+Shift+X` toggles it.
- Each edit is posted from the webview and applied with a `WorkspaceEdit` (`src/rtlEditorProvider.ts:116-123`), so saving, undo and dirty state go through VS Code normally.
- Limits: no syntax highlighting, diagnostics or completion, and only basic editing. Monaco's own RTL support is weak, which is why the extension avoids it.

**Why it doesn't meet the requirements.** A plain `<textarea>` can't provide highlighting, squiggles or completion. Getting them inside VS Code would mean embedding CodeMirror 6 in a custom-editor webview and connecting it to a language server ourselves, which rebuilds most of the desktop app inside VS Code.

**Do not use VS Code's integrated terminal.** It is xterm.js, a cell grid with no bidi support, so the existing REPL breaks there just as it does in Terminal.app.

**Verdict:** deferred; it is a separate future task. The Java language server from section 5.2 would serve a future extension unchanged, which keeps that option cheap.

### C. Jupyter kernel, or JTaccuino

- **Jupyter:** notebook cells are drawn by the browser, so RTL works. The work is an ArabicBASIC kernel, a Java adapter for the Jupyter messaging protocol. The cost is that users must install Python and Jupyter. It's viable for classrooms that already use Jupyter.
- **[JTaccuino](https://github.com/jtaccuino/jtaccuino)** (Apache-2.0, about 79 stars) is a JavaFX notebook. It is a poor fit:
  - Execution is tied to JShell through its `shell` module, with no way to plug in another language, so it would need a fork.
  - JavaFX in a GraalVM native image needs Gluon's tooling.
  - It builds with Gradle.
  - Editing mixed Arabic and Latin text in its text area has not been checked.
- **Verdict:** Jupyter is optional, later. JTaccuino is rejected.

### D. Bundle mlterm, or embed it through SWT/JNI

- **mlterm** ([repo](https://github.com/arakiken/mlterm), BSD-3) has the best terminal bidi and Arabic letter joining via FriBidi ([README.bidi](https://github.com/arakiken/mlterm/blob/master/doc/en/README.bidi)).
- **It can't be built into the native image.** It's a separate C program. You'd ship a build per platform, and `arabicbasic` would run `mlterm -e arabicbasic --repl` on a double-click or when no TTY is attached.
- **macOS is weak.** The Cocoa build is labelled "Experimental" and tested only up to 10.13 ([README.cocoa](https://github.com/arakiken/mlterm/blob/master/doc/en/README.cocoa)). There are no signed builds, so you'd sign and notarize it yourself. Windows builds via MSYS2; Linux uses distribution packages.
- **It only helps inside mlterm.** Running `arabicbasic --repl` in the user's own terminal still breaks.
- **Java/SWT front end** (`java/` in mlterm):
  - How it works: `MLTerm extends StyledText` (`java/mlterm/MLTerm.java:16`). `MLTermPty` loads a JNI library built from `MLTermPty.c` and calls `nativeOpen(host, pass, cols, rows, encoding, argv)`, `nativeWrite`, `nativeGetRedrawString` and so on (`java/mlterm/MLTermPty.java:140-277`). The C engine does emulation and bidi; SWT draws the lines it returns.
  - Tested environments: mlterm's main README lists "Java 26.0.1 / SWT (Arch Linux)" and "Java 1.8.0 / SWT (Windows 11)". `java/README` lists only older Java 6/7 tests. macOS is not listed for the Java front end.
  - It still starts a child process on a PTY. Embedding it means a terminal window running `arabicbasic --repl`, i.e. the bundling option plus SWT.
  - Costs: a JNI library per OS and architecture, a platform-specific `swt.jar`, `-XstartOnFirstThread` on macOS, and an untested combination of JNI, SWT and GraalVM native image. It needs a graphical event loop and is not headless.
- **A terminal can't meet the editor requirements.** A terminal offers no highlighting, squiggles or completion that work with RTL text.
- **Verdict:** rejected as a main route. Bundling mlterm is at most a stopgap, and since the terminal REPL is being removed it is no longer pursued.

### E. Terminal UI framework like opencode's (OpenTUI, Ink, Bubble Tea)

- It still paints a cell grid. OpenTUI does layout in native Zig with no bidi support.
- A community PR adding bidi to opencode's terminal UI ([opencode#48587](https://github.com/anomalyco/opencode/pull/48587)) had to subclass the renderables and reorder text itself. It was closed without merging.
- opencode maintainers say the v2 terminal UI "doesn't handle bidirectional text yet". The v2 desktop and web app has RTL support ([opencode#16875](https://github.com/anomalyco/opencode/issues/16875)).
- It would also add a second runtime and lose the single native executable.
- **Verdict:** rejected. Reactive rendering doesn't change who lays out the RTL text.

### F. Terminal REPL that reorders and joins Arabic itself (ICU4J + JLine)

- ICU4J is already a dependency. `com.ibm.icu.text.Bidi` would reorder each line into display order, and `ArabicShaping` would join letters using presentation forms. JLine would draw lines that are already in display order and move the cursor in display positions. This is what the opencode PR did in TypeScript.
- **Risk of double reordering.** Terminals that apply bidi themselves (Terminal.app, Konsole, mlterm) would reverse text that is already in display order, and the standard escape codes can't switch that off. VTE (GNOME Terminal) can switch it off with `\e[8l` ([announcement](https://mail.gnome.org/archives/gnome-announce-list/2019-July/msg00003.html)). These findings are from around 2019; re-check current versions.
- **Verdict:** not pursued. It can't be correct everywhere, and the terminal REPL is being removed.

### G. Java desktop REPL window (Swing or SWT)

- Swing `JTextPane` and SWT `StyledText` lay out mixed-direction text through the platform text stack. No mlterm is needed.
- No server and no security surface. The UI looks dated, and Swing or AWT in a GraalVM native image needs extra reflection and JNI configuration; SWT needs per-platform jars.
- There's no modern code editor component with an LSP client for these toolkits, so highlighting, squiggles and completion would be built by hand.
- **Verdict:** rejected now that the requirements include a modern editing environment.

### H. Run the interpreter inside the browser (TeaVM, GraalVM WebAssembly)

- No server, static hosting.
- The browser sandbox blocks the filesystem, processes and so on, which breaks ArabicBASIC's premise as a general-purpose language. ANTLR plus ICU4J under these toolchains is also experimental.
- **Verdict:** rejected, except perhaps later as a sandboxed classroom or playground demo.

### I. Dedicated desktop app: web UI in its own window (recommended)

See section 5 for the full design.

## 5. Recommended route: desktop app

### 5.1 The editor component decides more than the shell

| | Monaco (VS Code's editor) | CodeMirror 6 |
|---|---|---|
| RTL text | Not supported. Microsoft closed the request as "not planned" ([monaco-editor#2371](https://github.com/microsoft/monaco-editor/issues/2371)). Setting the container to `dir="rtl"` makes the editor render blank ([monaco-editor#5291](https://github.com/microsoft/monaco-editor/issues/5291), open). The VS Code RTL request has been open since 2016 ([vscode#11770](https://github.com/microsoft/vscode/issues/11770)). | Supported. It has per-line text direction (`perLineTextDirection`), handles mixed-direction text inside a line (`bidiSpans`, `bidiIsolatedRanges`), and moves the cursor in visual order. Bidi cursor fixes were still landing in Sept–Oct 2026 ([changelog](https://codemirror.net/docs/changelog/)). |
| Language server client | `monaco-languageclient` (third party) | [`@codemirror/lsp-client`](https://www.npmjs.com/package/@codemirror/lsp-client), from CodeMirror's own author (MIT, v6.3.1, Nov 2026). It covers completion, hover, signature help, go-to-definition, rename, formatting and references. Error squiggles come through `@codemirror/lint`. |

An Arabic-first editor built on Monaco would fight Monaco's lack of RTL support everywhere. CodeMirror 6 is the only mainstream web code editor known to offer both proper RTL editing and a maintained language server client. **Use CodeMirror 6.**

### 5.2 Architecture (the same for every shell)

```
┌─ Desktop shell (Tauri / Electron / …) ─────────────┐
│  Web UI: CodeMirror 6 editor + REPL panel          │
│     │ LSP JSON-RPC            │ run/REPL JSON lines │
│  ───┼─────────────────────────┼──────────────────  │
│  Shell relays messages to two child processes      │
└─────┼─────────────────────────┼────────────────────┘
      ▼                         ▼
 arabicbasic lsp          arabicbasic --protocol
 (LSP4J, ANTLR parse,     (ReplSession, runs user
  diagnostics, completion) code with full FS access)
```

- **The language server is written in Java with LSP4J.** It reuses the ANTLR parser for error squiggles, completion and so on. The same server would power a future VS Code extension with no changes.
- **Use two processes.** A user program stuck in an infinite loop can't freeze completion, and a language server crash doesn't take the user's running program down with it.
- **User code runs in a normal native process with full filesystem access** (section 6).
- **Keep the shell-specific code to a small adapter that relays messages,** and the rest of the UI stays portable. Then switching from Tauri to Electron later costs days, not a rewrite.
- **Native-image caveat:** LSP4J uses reflection (Gson) for its JSON, so the GraalVM native image will need reflection configuration. It's routine work, but plan for it.

### 5.3 Shell options

#### Tauri 2 (Rust shell, the operating system's built-in webview)

- **For:**
  - Small: an installer of a few MB, plus the roughly 21 MB native binary.
  - Built-in support for bundling an extra binary ("sidecar"): the GraalVM native image is shipped per platform (one file per target triple, e.g. `arabicbasic-aarch64-apple-darwin`) and started with stdin/stdout available ([docs](https://v2.tauri.app/develop/sidecar/), [shell plugin](https://v2.tauri.app/reference/javascript/shell/)). This matches the existing native build almost exactly.
  - Locked down by default (explicit permissions per capability), with signed installers and an updater plugin.
- **Against:**
  - Three different browser engines: WebKit on macOS, WebView2 (Chromium-based) on Windows, WebKitGTK on Linux. They render RTL text and move the cursor slightly differently, and WebKitGTK is the weakest.
  - It needs a Rust toolchain, although the Rust code would be a thin relay.
- **Use it if** a small download and reuse of the native binary matter most, which suits the current setup.

#### Electron (bundled Chromium plus Node)

- **For:**
  - Identical rendering on every OS: the same Chromium version, the same bidi engine, the same cursor behaviour. For an editor that is mostly Arabic, that predictability is a real advantage.
  - The most mature ecosystem, and Node makes starting child processes and relaying their output trivial.
  - It's what VS Code, Cursor and opencode's desktop app are built on.
- **Against:** installers of roughly 100–150 MB, heavy memory use, and a security update to keep up with roughly every Chromium release.
- **Use it if** the rendering check in Milestone 4 (section 9) shows the different engines in Tauri behave badly with RTL text.

#### Others

| Option | Verdict | Why |
|---|---|---|
| **Wails** (Go) / **Electrobun** (Bun) / **Neutralinojs** | Skip | Same model as Tauri (OS webview), but in a third language with a smaller ecosystem. No advantage for a Java project. |
| **A Java app that embeds a webview directly** (SWT `Browser`, JavaFX `WebView`, JCEF, the `webview` C library through Java's foreign-function API) | Not for now | Appealing because it's a single program and a single language. But each needs GUI and native libraries inside the GraalVM native image, which is untested ground. macOS also requires the window code on the main thread. JavaFX's WebKit is also old. |
| **Flutter / Compose Multiplatform** | Skip | They draw their own text, and RTL is decent. But there's no editor of CodeMirror's quality and no mature language server client, so you'd be building an editor yourself. |
| **Chrome "app" mode** (`chrome --app=http://127.0.0.1:…`) | Use as a stepping stone | Opens a window with no browser chrome and needs no packaging. Useful for developing the UI before choosing a shell, but it depends on the user having a Chromium-based browser installed. |

### 5.4 Recommendation

1. **Build the UI shell-agnostic:** CodeMirror 6, the LSP client, the REPL panel, and one small message-relay adapter.
2. **Start with Tauri 2,** with the native image as a sidecar.
3. **Check rendering on real builds** (Milestone 4, section 9). If WebKitGTK or WKWebView misbehave, switch to Electron; with a thin adapter that's cheap.
4. **The groundwork is unchanged:** Phase 0 (Milestone 0, section 9), plus new `arabicbasic lsp` and `session` subcommands.

## 6. Filesystem access and sandboxing

Concern: would a web UI stop scripts from reading or writing files? No, as long as only the screen lives in the webview.

- In the desktop app (and in A), the interpreter remains the native `arabicbasic` process (or the JVM), with the user's normal permissions. File and process operations run in Java.
- The webview only displays text and sends key presses, lines and LSP messages. The shell relays them to the child processes over stdin/stdout.
- Tauri's sidecar, Electron's main process and VS Code's extension host all use this split: the native side has full access, only the web view is sandboxed.
- Only option H puts the interpreter itself in the sandbox, which is why it is rejected.

## 7. Comparison

| Option | RTL quality | Highlighting, squiggles, LSP | Filesystem | Native image impact | User install | Effort | Upkeep |
|---|---|---|---|---|---|---|---|
| A. Local web REPL (browser tab) | Excellent | Possible (CodeMirror 6) | Full | Small (`jdk.httpserver`, resources) | Browser | Medium | Low–medium |
| B. VS Code extension | Excellent in webview | Only by embedding CodeMirror 6 | Full | None (child process) | VS Code + binary | Medium–high | Medium (TypeScript) |
| C. Jupyter kernel | Excellent | Limited | Full | None | Python + Jupyter | Medium | Medium |
| C. JTaccuino fork | Unknown | Limited | Full | Large (JavaFX/Gluon) | Desktop app | High | High |
| D. Bundled mlterm | Good | No | Full | None (separate binary) | Shipped per OS | Medium (packaging) | High (C builds, signing) |
| D. mlterm via SWT/JNI | Good | No | Full | Large, untested | Shipped per OS | High | High |
| E. OpenTUI-style TUI | Poor | Poor | Full | Second runtime | Node/Bun | High | High |
| F. ICU4J + JLine | Varies by terminal | No | Full | None | None | Low–medium | Medium |
| G. Swing/SWT window | Good | Hand-built | Full | Medium–large | None | High | Medium |
| H. In-browser interpreter | Excellent | Possible | **None** | N/A | None | High | High |
| **I. Desktop app, Tauri 2** | Excellent (engine varies by OS) | Yes (CodeMirror 6 + LSP4J) | Full | LSP4J reflection config | Installer, a few MB + binary | Medium–high | Medium (TS + thin Rust) |
| **I. Desktop app, Electron** | Excellent (same everywhere) | Yes (CodeMirror 6 + LSP4J) | Full | LSP4J reflection config | Installer, ~100–150 MB | Medium–high | Medium–high (Chromium updates) |

## 8. Decisions (final)

| Topic | Decision |
|---|---|
| Main route | Dedicated desktop app (no browser chrome) with a web UI, syntax highlighting, error squiggles and LSP-backed editing |
| Desktop shell | **Tauri 2**, with the GraalVM native image as a sidecar. The UI stays shell-agnostic behind one small message-relay adapter, so a later switch to Electron stays cheap |
| Editor | CodeMirror 6 (`perLineTextDirection`, `@codemirror/lsp-client`, `@codemirror/lint`) |
| Language server | Java, with LSP4J, in the same native binary: `arabicbasic lsp` |
| Wire format for `lsp` and `session` | JSON-RPC 2.0 with `Content-Length` framing (LSP4J's `jsonrpc` module). The Rust relay needs one message reader for both processes |
| Order of work | Phase 0 (interpreter groundwork) first |
| JLine REPL | **Removed** in Phase 0; it stays in git history. This includes its RLM/RLI workarounds, history file, `--repl` and `--repl-history-file` |
| Piped stdin | The whole of stdin is one script (`cat prog.bas \| arabicbasic`). No line-by-line REPL and no `:` commands. A script read from stdin has no input left for INPUT; that is reported as a clear error. `arabicbasic prog.bas < answers.txt` keeps working |
| Bare `arabicbasic` | Interactive terminal and display available: open the desktop app. Piped/redirected stdin: run as a script. Otherwise (no display, app not installed): print help and exit non-zero. Detection uses `System.console().isTerminal()`; on Java 22+ `System.console()` is non-null even when stdin is redirected |
| CLI shape | Picocli subcommands: `arabicbasic file.bas`, `arabicbasic lsp`, `arabicbasic session`. A script literally named `lsp` or `session` needs `./lsp` |
| Platforms | macOS (arm64, x64), Windows (x64), Linux (x86_64, arm64) |
| Packaging | Tauri installers ship **alongside** the existing `.pkg` and Inno Setup installers, so the CLI binary stays on PATH. Linux: `.deb` only for now, which installs both the app and the CLI on PATH |
| File access | The user picks folders; Tauri's filesystem plugin is limited to them. The interpreter keeps full process permissions (section 6) |
| Repo layout | `desktop/` at the repo root (npm + Cargo), separate from Maven |
| UI language | Arabic default, English available, using the same locale tags as `--locale`. The window direction follows the language (`ar` gives `dir="rtl"`, `en` gives `dir="ltr"`). The code editor always uses per-line direction. UI strings live in `desktop/ui/locales/{ar,en}.json` (and Tauri's native menus), not in the Java bundles |
| VS Code extension | Not now; a separate future task. The Java language server serves it unchanged |
| Experiments | None. The cross-platform rendering check happens as part of Milestone 4 on real builds, and Electron remains the fallback |

## 9. Implementation plan

Each milestone is a separate change (Conventional Commits), with `mvn clean package` and `mvn test` green before moving on.

### Milestone 0: Phase 0, interpreter groundwork (Java only, first)

**Status: implemented**. Notes on how it landed:

- `ReplSession.run(source, sourceName, token)` serves both the one-shot script runs (`App.runScript`) and the future session process; only `reset()` is kept from the old `:` commands.
- Lexer errors now make a run fail, as parser errors always did; before, a stray unlexable character was printed but the program still ran.
- A script that doesn't end in a line break now runs; a trailing break is always added.
- Syntax errors print through the localized `error.syntaxError` key, but the ANTLR message inside it is still English. Friendlier wording and the missing-`صار` hint stay in `docs/repl-friendly-syntax-errors-plan.md`.
- The Arabic strings `error.inputEndOfInput` and `error.syntaxError` are drafts that need a native speaker's review.
- Not verified here: the GraalVM native image build (no GraalVM in this environment); CI covers it.

1. **`SessionIO`:** an interface with print, print error, read line and debug output. Pass it through `ExecutionEngine.runSource` and `InterpreterVisitor`, replacing every direct `System.out`, `System.err` and `System.in` use.
   - A console implementation keeps `arabicbasic file.bas` working as today.
   - INPUT reads through one UTF-8 reader per session, instead of a new `BufferedReader` per variable (`InterpreterVisitor.java:849`). End of input becomes a clear localized error, not a `NullPointerException`.
2. **Explicit locale:** remove `Locale.setDefault` from `App.runScript`.
3. **`SyntaxErrorReporter`:** collects syntax errors (line, start column, end column, message) instead of letting ANTLR print them. `DeclarationSite` gains an end position. This replaces the commented-out listener at `ExecutionEngine.java:29-35`.
4. **`ReplSession`:** scope, `:reset`, and execution of one chunk of source on a `SessionIO`, independent of any front end. It is what the `session` subcommand and the desktop REPL panel will use.
5. **Cancellation:** a cancellation token checked in `visitStatement` and in the for and while loops, so "Stop" works without killing the process. INPUT must be interruptible too.
6. **Remove JLine:**
   - `ReplRunner` (all of it, including the RLM/RLI helpers and history), `ReplSyntaxHighlighter`, the `org.jline` dependency;
   - the JLine-only native flags `-H:+SharedArenaSupport` and `--enable-native-access=ALL-UNNAMED` (`pom.xml`);
   - `scripts/repl-smoke.py` and its CI step in `release.yml`;
   - the `-r/--repl` and `--repl-history-file` options and their `Messages*.properties` entries.
   - Existing comments in the deleted code go with it (approved).
7. **`TokenClassifier`:** move the lexer-only `detectTokenSpans` logic out of `ReplSyntaxHighlighter` (minus the REPL `:command` span and the JLine styling). The language server will use it.
8. **Piped stdin** runs as one script (section 8). Bare `arabicbasic` on a terminal prints help until Milestone 4 adds the app launcher.
9. **Tests:** replace `AppReplModeTest` with tests for `ReplSession` using an in-memory `SessionIO`, plus tests for INPUT (including end of input), cancellation, syntax error collection and piped scripts. `ReplSyntaxHighlighterTest` becomes `TokenClassifierTest`.

### Milestone 1: command structure and `arabicbasic session`

**Status: implemented**. Notes on how it landed:

- **Wire protocol**, JSON-RPC 2.0 with `Content-Length` framing. Method names are `session/<method>`.
  - From the app, requests: `session/run {source, name?}` returns `{status: "ok" | "error" | "cancelled"}` when the program finishes, and `session/reset` (both fail with `InvalidRequest` while a program runs; a second `run` is rejected the same way).
  - From the app, notifications: `session/input {text}` (`null` or absent text means end of input), `session/stop`, `session/exit`. Closing stdin also ends the session.
  - From the interpreter, notifications, in program order: `session/output {text}`, `session/error {text, range?}`, `session/debug {text}` (only with `--debug`), `session/inputRequest`. An INPUT prompt arrives as `output`, then `inputRequest`.
  - `range` is `{line, column, endLine, endColumn}` in ANTLR's convention: lines 1-based, columns 0-based and counted in code points (not UTF-16 units), end exclusive. The CodeMirror adapter must convert.
- `session` and `lsp` are Picocli subcommands of `arabicbasic`. `--locale` and `--debug` are inherited by `session`. They take over stdout for the protocol and redirect `System.out` to stderr.
- `arabicbasic lsp` only completes the handshake and advertises full-text sync (Milestone 2 adds the features). Exit code follows the LSP rule: 0 after `shutdown` then `exit`, otherwise 1.
- **Native image:** LSP4J needs reflection metadata (dynamic proxies for `SessionClient`/`LanguageClient`, and the message classes Gson reads). It was generated with the tracing agent while `scripts/protocol-smoke.py` ran, and merged into `reachability-metadata.json`. Because the agent only records what a run touched, **new protocol classes need the metadata regenerated** (see `docs/native-build-notes.md`). The GraalVM CE 25 build and the smoke test pass locally on macOS arm64; CI now runs the smoke test on each native build.
- `SessionIO` gained `error(String, DeclarationSite)` so the session can send error ranges; console output ignores the range.
- Tests: `SessionServerTest` and `ArabicBasicLanguageServerTest` drive real JSON-RPC over a loopback socket. `scripts/protocol-smoke.py` drives a real process, JAR or native.
- Not done: bare `arabicbasic` on a terminal still prints usage; launching the desktop app is Milestone 4.

- **Picocli:** root command plus the `lsp` and `session` subcommands. The root keeps `file`, `--debug`, `--locale` and `--unicode-map`.
- **`session`:** JSON-RPC over stdio with `Content-Length` framing, through LSP4J's `jsonrpc` module. Messages:
  - from the UI: `run`, `input`, `stop`, `reset`;
  - from the interpreter: `output`, `error` (with a range), `inputRequest`, `done`.
- **Threads:** one thread reads the protocol and one runs the interpreter, so `stop` and INPUT work while a program runs.
- **Tests:** JUnit drives the protocol with scripted messages.

### Milestone 2: `arabicbasic lsp` (LSP4J over stdio)

**Status: implemented.** Notes on how it landed:

- **Features:** diagnostics (pushed with `publishDiagnostics` on open, change and close), completion, hover, go to definition, find references, document symbols and semantic tokens. Not done: rename, signature help, formatting, code actions (the editor only gets what the server advertises).
- **Diagnostics:** syntax errors (Error), a name used before any definition (Warning), calling a function that was never defined (Warning), calling a name that is a variable (Error), and a `NEXT` variable that doesn't match its `FOR` (Error). The two "undefined" checks are warnings only because an interactive session may have defined the name in an earlier run; everything else would fail the run for certain.
- **How names resolve:** BASIC scope is one global table, so a use resolves to the latest definition before it in the text, which is what runs the first time control reaches it. A function body runs at call time, so its uses resolve against every definition in the document, and its parameter shadows globals. The value of `صار س = …` is analysed before `س` exists, so `صار س = س + ١` needs an earlier `س`. Code in `StaticAnalyzer`; results in `AnalyzedDocument`.
- **Positions:** the interpreter drops directional marks and needs a final line break, and ANTLR counts code points, but editors speak UTF-16 offsets into the text they hold. `DocumentText` parses the interpreter's text and maps every position back to the editor's, and counts lines the way editors do (`\n`, `\r\n`, `\r`), not as ANTLR does. All positions inside the server are UTF-16 offsets (`Span`); the server advertises `positionEncoding: utf-16`. This replaces the code-point columns that `session/error` ranges still use.
- **Messages:** localized with the existing `RuntimeMessages`. Language comes from `arabicbasic lsp --locale`, else the editor's `initialize` locale, else Arabic. Draft Arabic strings (`error.functionUndefined`, `hover.*`) need a native speaker's review.
- **Syntax error text** is still ANTLR's English message inside the localized `error.syntaxError` wrapper; see `docs/repl-friendly-syntax-errors-plan.md`. While a line is being typed (for example `اط`) that wording shows as a squiggle.
- **Completion:** keywords and built-in functions are read from the lexer's vocabulary, so they cannot drift from the grammar (ANTLR stores non-ASCII literals as `\uXXXX` text, which has to be decoded), plus every name defined before the cursor, plus the parameter inside a function definition. Nothing is offered inside a string or comment. Each item replaces the word being typed. Names sort before keywords. Not done: context-sensitive filtering (offering only what is legal at that point).
- **Semantic tokens:** `TokenClassifier` supplies keywords, numbers, strings and comments; the analysis tells variables, functions and parameters apart and marks declarations. `@codemirror/lsp-client` does not use them, so the web UI still needs its own tokenizer (Milestone 3).
- **Robustness:** a half-typed program leaves holes in the parse tree. Analysis guards for them, and if it fails anyway the server falls back to syntax errors alone instead of dying. A test feeds a list of broken programs through every feature.
- **Concurrency:** LSP4J calls handlers one message at a time on its reader thread, so a request always sees the edit before it, and analysis runs synchronously on each change. Fine for the size of programs this language has; move it behind a debounce if that ever shows up in typing latency.
- **Native image:** the reflection entries were regenerated with the tracing agent while `scripts/protocol-smoke.py` ran (it now exercises every feature); 251 entries. The CI smoke test covers the new features on each native build.

- **Static analysis pass** over the parse tree, separate from execution. It builds a symbol table of declarations and uses; today the only table is the runtime scope map.
- **Features, in order:**
  1. diagnostics: syntax errors, plus cheap static checks such as use before assignment;
  2. completion: keywords (including the Arabic spelling aliases) and identifiers in scope;
  3. hover, go-to-definition and document symbols.
- **Semantic tokens** from `TokenClassifier`, ready for a future VS Code extension. `@codemirror/lsp-client` doesn't consume them, so the web UI colours text with its own tokenizer.
- **Native image:** reflection metadata for LSP4J and Gson, generated with GraalVM's tracing agent while the tests run. CI checks that `initialize` works in the native binary.

### Milestone 3: web UI (`desktop/ui/`, Vite + TypeScript)

**Status: implemented** (see `desktop/ui/README.md` for the layout and commands). Notes on how it landed:

- **What exists:** a CodeMirror 6 editor with colouring, per-line direction, squiggles, completion, hover, go to definition and find references from the language server; a REPL panel with a terminal-like log, a coloured input line with history, multi-line blocks (kept open while a `FOR`, `WHILE`, block `IF` or string is unfinished), INPUT answers written after their prompt, Stop, and error lines that jump to the place in the editor; Arabic and English interface text with the window mirrored for Arabic; and a dev relay so all of it runs in a browser against the real `arabicbasic` processes.
- **The Adapter is the only shell seam.** `src/adapter.ts` is two message channels. The relay and the future Tauri shell both implement it; nothing else in the UI knows about processes or sockets.
- **Verified:** 104 unit and integration tests (the integration ones drive the real interpreter and language server through the relay), and 21 end-to-end tests in real Chrome, all against both the JAR and the native binary. The end-to-end tests check, in a rendered page, that an Arabic line starts at the right edge and a Latin one at the left in both window languages, that the cursor keys move the way each line reads, squiggles land on exactly the right word, completion works, and a program runs, asks for input and stops.
- **Not verified:** WebKit (Safari / WKWebView) and WebKitGTK, which is the point of the rendering check in Milestone 4, and typing with a real Arabic keyboard layout and IME (the tests insert text programmatically).
- **Things that did not work as hoped, and what was done:**
  - `@codemirror/lint`'s hover tooltip never shows over right-to-left text after the first line: it compares a bidi span's line-relative offsets with a document offset. `src/diagnosticTooltip.ts` replaces it. The underline styling had to move into our CSS too.
  - The editor's own highlighter only knows ASCII word characters, so completion did not trigger on Arabic letters. The server now advertises every identifier letter as a trigger character (a test checks the list against the lexer), and the client's `validFor` accepts Arabic.
  - Hovering an undefined name showed a hover that hid the warning; the server now leaves it to the diagnostic.
  - The first native build worked in the smoke test but failed with a real editor: Gson needs `unsafeAllocated` reflection metadata for message classes with no no-argument constructor (for example `ClientInfo`), and the tracing agent only records what a test happened to send. The metadata for the whole LSP4J data model is now **generated** (`scripts/GenerateLsp4jMetadata.java`, output in `META-INF/native-image/lsp4j/`), CI checks it is current, and the smoke test sends the full capability set an editor sends.
- **Left for later:** a file/folder picker and saving (Milestone 4, with the shell), a sample program that is not Arabic-only, a light theme, and proper keyboard shortcuts help. The language server's `SessionRange` columns are code points; the UI converts them (`positions.ts`), which is covered by tests.

- **Editor:** CodeMirror 6 with per-line direction, a small ArabicBASIC tokenizer for instant colouring (tested against `TokenClassifier` so they can't silently drift apart), `@codemirror/lsp-client` and `@codemirror/lint`.
- **REPL panel** styled like a terminal: output lines use `unicode-bidi: plaintext`, input history is kept, and no invisible direction marks are inserted anywhere.
- **Interface text:** `ar.json` and `en.json`, with the window mirrored in Arabic.
- **Adapter:** the only shell-specific code, exposing two message channels (language server and session). A small dev relay lets the UI run in Chrome's app mode before the shell exists.
- **Font:** a bundled Arabic-capable font.

### Milestone 4: Tauri 2 shell (`desktop/src-tauri/`, Rust)

**Status: implemented** (see `desktop/README.md`). Notes on how it landed:

- **What exists:** the Tauri 2 app builds as a 22 MB `.app` (and an 11 MB `.dmg`) with the native interpreter as its sidecar. It starts `lsp` and `session` on demand, relays whole messages (Content-Length framing in Rust), shows a file tree for a folder the user picked, opens, edits and saves `.bas` files with an unsaved-changes mark, asks before discarding, has a native menu in the window's language, ends a program that ignores Stop after 3 seconds, and asks the page before the window closes or the app quits. `arabicbasic` with no program on a terminal now opens the app (`DesktopLauncher.java`).
- **Where things differ from the plan:**
  - The menu is built in Rust but *described by the page* (`set_menu`), so the interface text stays in one place, `ar.json` / `en.json`, instead of being duplicated in Rust.
  - The shell does not use the shell, fs or dialog plugins from JavaScript. The page has no permission for any of them; it calls a short list of our own commands, and the dialogs are opened from Rust. Granting happens when the user picks something, and `scope.rs` checks every later path (no `..`, links resolved first, prefix look-alikes refused).
  - The child processes are plain `std::process` children, not the shell plugin's, because that plugin splits output into lines and the protocol is framed.
  - Undo and redo are left out of the menu on purpose: a native undo would act on the web view's history, not CodeMirror's.
- **The macOS (WKWebView) rendering check** ran inside the real web view, in both window languages (`npm run selftest`, 26 checks each): line directions, where Arabic and Latin lines start, cursor movement and selection in right-to-left text, squiggle and hover placement, completion, running, INPUT, Stop, killing and restarting the interpreter, and the file operations including refusing paths outside the granted folder. It found one real WebKit-only bug: CodeMirror measures a character's width on a Latin line it adds itself, and in a right-to-left window WebKit splits that line into one rectangle per word, so the width came out as a third of a letter and hover tooltips never appeared. `styles.css` forces that line left to right, and both this self-test and the Chrome end-to-end test check the width. **I could not look at the window**: screenshots need the Screen Recording permission, which this environment does not have, so the layout was checked by measurement, not by eye.
- **Checked on the release build:** the `.app` starts, spawns its bundled native `lsp` and `session`, and the helpers exit when the app is killed with `kill -9`. `arabicbasic` on a terminal opened the app through `open -a`.
- **Not checked:** WebView2 (Windows) and WebKitGTK (Linux), native dialogs, menu clicks, the close prompt (a checklist is in `desktop/README.md`), typing with a real Arabic keyboard layout and IME, code signing.
- **Left for Milestone 5 (now written, see below):** CI, installers, the version from `pom.xml`, Linux `.deb`. A real icon is still outstanding (the current one is cropped from `media/arabicbasic.png`).

- **Sidecar:** the native image is registered once in `externalBin` (one file per target triple) and started twice, as `lsp` and as `session`.
- **Rust relay:** forwards messages between the two processes and the webview, kills or restarts `session` if Stop doesn't take effect, and builds the native menus with localized strings.
- **Files:** a folder picker opens a workspace; filesystem access is limited to the chosen folders. Open and save `.bas` files with a "modified" indicator.
- **Permissions:** only those sidecars and the chosen folders.
- **Launcher:** bare `arabicbasic` on an interactive terminal with a display starts the installed app (`open -a ArabicBASIC` on macOS, the install path recorded by the installer on Windows, `arabicbasic-desktop` on Linux). The app always passes a subcommand to its sidecar, so it can never launch itself in a loop.
- **Rendering check:** run the app on macOS (WKWebView), Windows (WebView2) and Linux (WebKitGTK) with a mixed Arabic/Latin `.bas` file, checking cursor movement, selection, typing operators between Arabic words, squiggle and popup placement, and copy/paste returning logical text. If WebKitGTK or WKWebView misbehave, switch to Electron behind the same adapter.

### Milestone 5: CI and packaging

**Status: written and partly verified. No workflow has run on GitHub.** The workflows passed `actionlint`, and what could be run on a Mac was run. Everything marked "unverified" below is the first thing to look at after the first release run. Details are in `docs/native-build-notes.md`.

- **Done and verified locally (macOS arm64):**
  - The version comes from `pom.xml` (`desktop/scripts/lib.mjs`, passed to Tauri as a config override); the `.app` and `.dmg` report 0.8.1.
  - `desktop/scripts/build.mjs` builds per platform and for a **universal** macOS app: the two native binaries are merged with `lipo`, and each architecture's compile gets its own sidecar copy (Tauri compiles once per architecture). Tested with stand-in binaries: both slices present, the signature verifies.
  - `collect.mjs` names installers `ArabicBASIC-Desktop-<version>-<platform>.<ext>`. `build.test.mjs` and `collect.test.mjs` (26 tests) cover the scripts.
  - The `.dmg` mounts and holds the app, whose bundled interpreter runs; the app is signed (ad hoc) with the hardened runtime and passes `codesign --verify --deep --strict`.
  - `DesktopLauncher` now looks for `arabicbasic-desktop.exe` where the NSIS installer puts it (`%LOCALAPPDATA%\ArabicBASIC`).
  - The macOS self-test passes 3 runs out of 3 (with the completion check removed; see below).
- **Written, unverified:**
  - Linux x86_64 and arm64 in the `native` matrix, and the `.deb` and NSIS settings in `tauri.conf.json`. There is no Linux or Windows machine here and Docker would not start, so none of it has been built. The `package-desktop` job verifies the `.deb` (contents, install, the installed `arabicbasic`, missing libraries) and the Windows install in CI.
  - macOS signing and notarization of the app from the existing Apple secrets. Without them it falls back to ad hoc.
  - The `desktop-selftest` job on all four platforms. It is **not blocking**: the self-test has only ever run on macOS arm64. After the first run, read the job summaries, fix what they show, and set `blocking: true` per platform.
- **Changed in `release.yml`:** the tests and the UI job moved to a new `ci.yml`, which also runs on pushes to `main` and on pull requests; the release calls it. `publish` now waits for the desktop jobs, so `sha256sums.txt` covers the desktop installers too.
- **Known issue:** the completion list does not open in the macOS web view under the self-test (see `desktop/README.md`, "Known issues"); the check was taken out and the cause is not known.
- **Not done:** an `.rpm`, AppImage or tarball, Windows signing for the desktop installer, auto-update, a real icon.

- **Native builds:** add Linux x86_64 and arm64 to the `native` matrix in `release.yml` (today it has macOS arm64, macOS x64 and Windows only).
- **`package-desktop` job** per OS: copy in the native binary under its target-triple name, run `tauri build`, sign and notarize on macOS, sign on Windows, and build the `.deb` on Linux (x86_64 and arm64).
- **Alongside, not instead:** keep the `.pkg` and Inno Setup installers; the `.deb` installs the CLI on PATH too.
- **Smoke tests:** `lsp` answers `initialize` and `session` runs a script, in both the JAR and the native binary.

### Milestone 6: documentation

**Status: done.**

- `AGENTS.md`: layout, commands, the desktop app and the desktop launcher, and three new gotchas that cost time during this work (native-image reflection metadata, the editor's tokenizer having to match the lexer, and the three position systems).
- `README.md`: the desktop app and its installers, what bare `arabicbasic` does, why there is no terminal REPL, the locale wording (it said the interpreter *sets the JVM default locale*, which it no longer does), building the desktop app from source. Removed the "Running from the pre-built JAR" section, which described a `release/` folder that does not exist.
- `--locale` help (English and Arabic): said the default "follows the JVM locale after Arabic setup"; it is Arabic.
- `docs/native-build-notes.md`, `desktop/README.md`, `desktop/ui/README.md`, and this document were updated with each milestone.
- **Left as they are, for you to decide:** `docs/rtl-marker-tutorial.md` and `docs/repl-friendly-syntax-errors-plan.md`. Both are marked as historical at the top, and describe the removed JLine REPL in the body. Deleting them loses the reasoning behind the marker workaround and the wording plan for syntax errors (which is still to be done); keeping them leaves text about code that no longer exists. `docs/project-health-audit.md` records a dated dependency audit that mentions JLine; it is a record, so it was not edited.

## 10. Verification

- **Every milestone:** `mvn clean package` exits 0, `mvn test` passes, and at least one `examples/*_Ar.bas` runs from the fat JAR.
- **From Milestone 1:** protocol and language-server tests pass in the JAR and, in CI, the native binary.
- **From Milestone 3:** the UI's own unit tests pass.
- **From Milestone 4:** the built app is checked on each OS: by the in-view self-test (`npm run selftest`) where it can run, and by the hand checklist in `desktop/README.md` for what it cannot.

## 11. Deferred and later

- A VS Code extension, reusing `arabicbasic lsp`.
- A Jupyter kernel (option C), if classrooms ask for it.
- A hosted or classroom deployment, which needs multi-user sandboxing, quotas and abuse handling.
- Semantic-token highlighting in the web UI, if `@codemirror/lsp-client` gains support.
- Linux `.rpm` and AppImage packages.

## 13. What is still open

The decisions in section 8 are all carried out. These are the gaps, in the order worth looking at them:

1. **Nothing has run on GitHub.** `ci.yml` and the changed `release.yml` passed `actionlint` only. Push a branch first (CI runs on pull requests), then tag.
2. **Linux and Windows are unbuilt and untested.** The `.deb`, the NSIS installer, and the Linux native builds were written from documentation. CI verifies them (package contents, install, the installed interpreter), but no one has seen them work. The WebView2 and WebKitGTK rendering check, the reason for choosing Tauri's risk in the first place, has not been done.
3. **The desktop self-test only passes on macOS arm64**, and is non-blocking in CI until the other three platforms are seen to pass (`blocking:` in the `desktop-selftest` matrix).
4. **Completion in the real macOS web view** is unexplained (see `desktop/README.md`, "Known issues"): the list opens in Chrome, but not under the self-test in WKWebView. Try typing in the real app.
5. **Never done by a person:** typing with a real Arabic keyboard layout and input method; the native dialogs, menu clicks and close prompt (checklist in `desktop/README.md`); looking at the window (the screenshot permission was missing, so the layout was only measured).
6. **Arabic text written by me needs a native speaker's review:** the interface strings (`desktop/ui/src/locales/ar.json`), the interpreter's new messages (`InterpreterMessages_ar.properties`: input ended, syntax error wrapper, undefined function, hover), the `--help` text for the subcommands, and the "desktop app could not be opened" message.
7. **Syntax error wording** is still ANTLR's English inside a localized wrapper, shown as a squiggle message (`docs/repl-friendly-syntax-errors-plan.md`). It is the most visible rough edge in the editor.
8. **Signing:** macOS needs the Apple secrets to be notarized (ad-hoc otherwise); the Windows installers are unsigned.
9. **The icon is a placeholder** cropped from `media/arabicbasic.png`.

## 12. References

**Project docs**

- `docs/rtl-marker-tutorial.md` (historical, see Milestone 6)
- `docs/repl-friendly-syntax-errors-plan.md`
- `docs/native-build-notes.md`
- `docs/todo.md`
- `docs/UAX #9: Unicode Bidirectional Algorithm.pdf`, `docs/10045-arabic-shaping.pdf`

**External**

- Terminal bidi survey and recommendation: https://terminal-wg.pages.freedesktop.org/bidi/ (prior work: https://terminal-wg.pages.freedesktop.org/bidi/prior-work/terminals.html)
- VTE bidi announcement: https://mail.gnome.org/archives/gnome-announce-list/2019-July/msg00003.html
- mlterm: https://github.com/arakiken/mlterm (`doc/en/README.bidi`, `doc/en/README.cocoa`, `java/README`, `java/mlterm/*.java`)
- JTaccuino: https://jtaccuino.github.io, https://github.com/jtaccuino/jtaccuino
- OpenTUI: https://opentui.com/docs/, https://github.com/anomalyco/opentui
- opencode bidi PR (closed): https://github.com/anomalyco/opencode/pull/48587
- opencode RTL issue: https://github.com/anomalyco/opencode/issues/16875
- RTL Editor extension: https://marketplace.visualstudio.com/items?itemName=aminadav.rtl-editor, https://github.com/Aminadav/vscode-rtl-editor
- CodeMirror reference (bidi APIs): https://codemirror.net/docs/ref/
- CodeMirror changelog: https://codemirror.net/docs/changelog/
- `@codemirror/lsp-client`: https://www.npmjs.com/package/@codemirror/lsp-client, announcement https://discuss.codemirror.net/t/codemirror-lsp-client/9309
- Monaco RTL issues: https://github.com/microsoft/monaco-editor/issues/2371, https://github.com/microsoft/monaco-editor/issues/5291
- VS Code RTL issue: https://github.com/microsoft/vscode/issues/11770
- Tauri sidecar: https://v2.tauri.app/develop/sidecar/
- Tauri shell plugin: https://v2.tauri.app/plugin/shell/, https://v2.tauri.app/reference/javascript/shell/
