# ArabicBASIC desktop app

A [Tauri 2](https://tauri.app) shell around the web UI in [`ui/`](ui/README.md). The editor and REPL
are the web page; the shell runs it in its own window and gives it what a page cannot have:

- the two `arabicbasic` child processes (`lsp` for the editor, `session` for running programs), as
  bundled helper executables ("sidecars");
- files and folders the user has chosen, and nothing else;
- a native menu, in the window's language.

```text
src-tauri/
  src/framing.rs    Content-Length framing (the processes speak JSON-RPC, like LSP does)
  src/process.rs    starting, feeding and ending the child processes
  src/scope.rs      what the page may read and write: only what the user picked
  src/commands.rs   the commands the page can call
  src/share.rs      finds the samples and the user guide the installer put next to the app
  src/menu.rs       builds the native menu from a description the page sends
  src/lib.rs        the app: window events, quitting, state
  capabilities/     what the window is allowed to do (every command is listed in build.rs too)
  tauri.conf.json   window, security policy (CSP), the sidecar
  binaries/         the interpreter, copied in by `npm run sidecar` (not tracked)
scripts/
  lib.mjs               the version (from pom.xml), target names, what to bundle per OS
  prepare-sidecar.mjs   puts target/arabicbasic where Tauri's `externalBin` wants it (or a lipo merge)
  build.mjs             builds the app with the version from pom.xml
  collect.mjs           copies the installer to dist/ under a name that says what it is
  selftest.py           runs the UI's self-test inside the real web view
```

## Commands

Needs Node 22+, Rust (stable, 1.85+) and the interpreter built in the repository root.

| Task | Command (in `desktop/`) |
|------|---------|
| Install | `npm ci` and, in `ui/`, `npm ci` |
| Run with hot reload | `npm run dev` (uses a launcher for the fat JAR as the sidecar, so run `mvn -DskipTests package` first; no GraalVM needed) |
| Release build (`.app` + `.dmg` on macOS, NSIS setup on Windows, `.deb` on Linux) | `npm run build` (needs the **native** binary: `mvn -Pnative -DskipTests package` with GraalVM CE 25, and the staged samples and guide: `node scripts/stage-docs.mjs` at the repository root, which needs `mdbook` and a commit; the version comes from `pom.xml`) |
| Universal macOS app from two native binaries | `node scripts/build.mjs --universal <arm64 binary> <x64 binary>` (what CI does) |
| Another target | `node scripts/build.mjs --target <triple> --from <native binary>` |
| Put the installer in `../dist/` | `node scripts/collect.mjs --label <platform>` |
| Build-script tests | `npm run test:scripts` |
| Rust tests | `npm test` (`cargo test`; the ones that start the interpreter use `target/arabicbasic` or the JAR, and skip themselves if neither is built) |
| Self-test in the real web view | `npm run selftest` (builds a test version of the app, runs it once in Arabic and once in English, and checks what it did) |

The sidecar is found next to the app's executable, or from `ARABICBASIC_SIDECAR` (a command line,
split on spaces) for development.

## Design notes

- **The page never names a path.** The user picks a folder or file in a native dialog; the shell
  remembers the grant and checks every later request against it (`scope.rs`). `..` is refused,
  symbolic links are followed before checking so a link cannot lead out, and a folder whose name
  merely starts like a granted one is outside it.
- **Only listed commands are callable.** `build.rs` lists them and `capabilities/default.json`
  allows them one by one; the window has no file-system, shell or dialog plugin permissions of its
  own. The content security policy allows only the app's own files and the IPC channel.
- **Messages are relayed whole.** The processes use Content-Length framing; the shell turns frames
  into messages and back, so the page deals in strings. Output to a process goes through a writer
  thread, so sending never waits and messages stay in order.
- **Ending a process.** Closing a session closes its input, which makes it leave; one that does not
  leave within two seconds is killed. The page also ends the process itself if a program does not
  react to Stop within three seconds. If the app is killed outright the helpers see their input
  close and exit on their own.
- **Closing the window** asks the page first (it knows about unsaved changes). Until the page says
  it can handle that, the window closes at once, so a page that fails to load cannot trap the user.
- **Samples and the guide.** The sample programs are compiled into the page (`ui/src/samples.ts`,
  from `examples/`), so **File → Open example** and the toolbar's Examples need no file access. The
  installers also carry `examples/` and the built guide `docs/` (`scripts/stage-docs.mjs`, from the
  committed files only): in the app's resources on macOS and Windows, in `/usr/share/arabicbasic` for
  the `.deb` (`build.mjs` adds them to the Tauri config). **Help → Documentation** opens the guide in
  the browser; **Help → Open samples folder** grants the installed folder **read-only**, so the
  editor can open its files but never save into the installation (`scope.rs`; Save asks for a new
  place). Both Help items appear only when the app was given a shell to ask. `ARABICBASIC_SHARE`
  points a development build at a staged folder.
- **Starting the app from a terminal.** `arabicbasic` with no program, on a terminal, opens the app
  (`open -a ArabicBASIC` on macOS, the installed `.exe` on Windows, `arabicbasic-desktop` on Linux
  when there is a display). The app starts its helpers always with a subcommand, never bare.

## The self-test

A native window cannot be driven from outside the way a browser can, and the browser engines differ
exactly where this app is sensitive (bidirectional layout). So `ui/src/selftest.ts` runs inside the
real web view and `scripts/selftest.py` collects the result. It checks, in both window languages:
line directions, where Arabic and Latin lines start, cursor movement, selection, squiggle
placement, hover messages, running, INPUT, Stop, ending the interpreter, and the file
operations against a scratch folder (including that the shell refuses anything outside it).

It is only built in with `VITE_SELFTEST=1` and the `selftest` cargo feature, and never in a release.
It cannot test native dialogs, menu clicks or the close prompt: those are checked by hand (see below).

## Checked by hand

- [ ] **File menu**: New, Open file, Open folder, Save, Save as; the shortcuts work.
- [ ] **Unsaved changes**: edit, then open another file, switch the language, close the window and
      quit with the menu: each asks "Save changes?" with Save / Don't save / Cancel, and Cancel stays.
- [ ] **Run menu**: Stop is greyed out unless a program is running.
- [ ] **Window title** shows the file name and a dot while there are unsaved changes.
- [ ] **Typing Arabic with a real keyboard layout and input method.** The self-test inserts text
      programmatically.
- [ ] **Drag the window narrow**: the layout holds down to 720 px.

## Known issues

- **Completion is not checked in the real web view.** In WKWebView (macOS), under the self-test, the
  completion list does not open after `startCompletion`, although the language server answers the
  request with the right items and the editor and window have focus (the completion state stays
  `null`). It does open in Chrome (`ui/e2e/app.e2e.mjs`), and the same code path works there with
  Ctrl+Space. Whether this is a self-test artefact (a programmatic `startCompletion` outside a user
  gesture) or a real WebKit problem has **not** been established; typing in the real app on macOS
  should be tried by hand first. The check was removed from `ui/src/selftest.ts` so the rest could be
  trusted; add it back once this is understood.

## Not done yet

- **Windows and Linux self-tests have never passed** (CI runs them, non-blocking: see
  `docs/native-build-notes.md`). The `.deb` and NSIS builds were configured from the documentation and
  verified in CI steps, but not built on a machine of that kind: there is no Linux or Windows machine
  here.
- Code signing: macOS is signed and notarized on every release (the build fails without the secrets), and ad-hoc signed on manual runs without them; Windows is unsigned.
- The app icon is a placeholder cut from `media/arabicbasic.png`.
- No auto-update.
