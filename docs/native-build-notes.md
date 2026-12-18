# Native executables and installers (GraalVM Native Image)

ArabicBASIC builds a standalone native executable with **GraalVM Native Image** and ships it two ways: on its own (the command-line interpreter), and inside the **desktop app** (a Tauri 2 window with the editor and REPL, which runs the same executable as its helper for the language server and the interpreter session).

**Command line only** (the interpreter on the PATH):

| Platform | Artifact | Built from |
|----------|----------|------------|
| macOS (Apple Silicon only) | `ArabicBASIC-<version>-macos-arm64.pkg` | `macos-latest` |
| Windows | `ArabicBASIC-<version>-windows-x64-setup.exe` (Inno Setup) | `windows-latest` |

**Desktop app** (see `desktop/README.md`):

| Platform | Artifact | Notes |
|----------|----------|-------|
| macOS (Apple Silicon only) | `ArabicBASIC-Desktop-<version>-macos-arm64.dmg` | an arm64 app; the helper inside is the arm64 native binary. There is no Intel build: GraalVM 25.6 has no Intel macOS release. Does **not** put `arabicbasic` on the PATH: use the `.pkg` for that |
| Windows | `ArabicBASIC-Desktop-<version>-windows-x64-setup.exe` (NSIS) | per-user install under `%LOCALAPPDATA%\ArabicBASIC`; Arabic and English installer |
| Linux x86_64 | `ArabicBASIC-Desktop-<version>-linux-amd64.deb` | installs `/usr/bin/arabicbasic-desktop` (the app) **and** `/usr/bin/arabicbasic` (the CLI), plus a menu entry |
| Linux arm64 | `ArabicBASIC-Desktop-<version>-linux-arm64.deb` | same, on `ubuntu-24.04-arm` |

The Linux binaries are built on Ubuntu 24.04, so they need glibc 2.39 or newer (Ubuntu 24.04 and later, Debian 13 and later). Building on an older image would widen that, but the web view the app needs (`libwebkit2gtk-4.1`) is not in older releases anyway.

The desktop installers carry the version from `pom.xml` (`desktop/scripts/lib.mjs` reads it; it is passed to Tauri as a config override, so `tauri.conf.json` has no version to keep in step).

**Truffle is not required.** Native Image compiles ordinary Java ahead of time. Truffle is a separate framework for building a high-performance language runtime and is unrelated to producing a native binary (see the Truffle track in `docs/todo.md`).

**Native Image cannot cross-compile.** It builds only for the OS and CPU it runs on, so each target gets its own CI runner. Windows on ARM is not supported by GraalVM.

## Building locally

Use a **GraalVM CE 25** JDK (the project's `.sdkmanrc` pins Temurin for normal work, so switch only for native builds):

**Use an innovation release (25.1 or newer), not the 25.0 LTS line.** GraalVM 25.0.x cannot build the image: LSP4J's JARs are signed and its classes are registered for reflection, which fails with `Type not found during analysis: ... X509CertInfo` (oracle/graal#14806, fixed in 25.1). CI pins `version: '25.6'` in `release.yml` for the same reason.

```bash
sdk install java 25.5.5.0+3-graalce   # answer "n" to "set as default"; check `sdk current java` afterwards
export JAVA_HOME="$HOME/.sdkman/candidates/java/25.5.5.0+3-graalce"
export PATH="$JAVA_HOME/bin:$PATH"
./mvnw -Pnative -DskipTests package
target/arabicbasic --version
```

The `native` profile in `pom.xml` uses `native-maven-plugin` (`compile-no-fork` bound to `package`), produces `target/arabicbasic[.exe]` in about 30 seconds, and the result is about 21 MB.

macOS installer from the local binary (ad-hoc signed, one architecture):

```bash
scripts/package-macos-pkg.sh 0.7.3 target/installer/ArabicBASIC-0.7.3-macos.pkg target/arabicbasic
```

## Native-image configuration

| Concern | How it is handled |
|---------|-------------------|
| Picocli reflection / `Messages` bundle | `picocli-codegen` annotation processor writes `META-INF/native-image/picocli-generated/...` at compile time |
| `InterpreterMessages` and `Messages` bundles | `-H:IncludeResourceBundles=...` in `src/main/resources/META-INF/native-image/native-image.properties` |
| `--version` | `arabicbasic-version.properties` (Maven-filtered with the project version, registered in `reachability-metadata.json`) read by `ManifestVersionProvider`. Native binaries have no JAR manifest. |
| Arabic locale data (`ar-u-nu-arab`, Arabic-Indic digits) | `-H:IncludeLocales=ar,en` in the `native` profile |
| UTF-8 | `-Dfile.encoding=UTF-8` in the `native` profile |
| LSP4J / Gson (`session` and `lsp`) | The JSON-RPC layer builds dynamic proxies for the service interfaces and reads and writes message classes through reflection (Gson creates classes with no no-argument constructor through `Unsafe`, which needs `unsafeAllocated`). The LSP4J data model is registered wholesale in `META-INF/native-image/lsp4j/reachability-metadata.json`, **generated** by `scripts/GenerateLsp4jMetadata.java` (CI checks it is current). Our own message classes and the proxies are in `reachability-metadata.json`. A missing entry only fails at run time, so CI drives both subcommands of the real binary with `scripts/protocol-smoke.py`, which sends the full capability set a real editor sends. |
| ANTLR runtime, ICU4J | needed no extra metadata; ICU4J is only reached from `--unicode-map` |

Verified locally on macOS arm64: `--version`, the `*_Ar.bas` examples, runtime and parse error messages for `--locale ar`, `en` and `en-US`, `--unicode-map` and a script piped on stdin all produce output identical to the JAR.

If a future change adds reflection, resources or new protocol message classes of our own, regenerate those entries by running the smoke test under the tracing agent, then merge the result into `reachability-metadata.json` (the agent's `resources` entries are a superset of the hand-written ones). Do not merge the agent's `org.eclipse.lsp4j.*` entries: those come from the generator, because the agent only sees the types a given run happened to send.

```bash
java -agentlib:native-image-agent=config-merge-dir=/tmp/agent -jar target/ArabicBASIC-*-jar-with-dependencies.jar examples/LOOP_Ar.bas
python3 scripts/protocol-smoke.py java -agentlib:native-image-agent=config-merge-dir=/tmp/agent -jar target/ArabicBASIC-*-jar-with-dependencies.jar
```

After bumping `lsp4j.version`, regenerate the LSP4J entries:

```bash
java -cp target/ArabicBASIC-*-jar-with-dependencies.jar scripts/GenerateLsp4jMetadata.java
```

Rebuild the native image and run `python3 scripts/protocol-smoke.py target/arabicbasic` to confirm. Use GraalVM CE 25 as `JAVA_HOME` for both the agent run and the build.

## Not yet verified (needs a human at a real terminal)

- **Windows console encoding.** Java encodes stdout with the console code page, so Arabic output may appear as `?` unless the console is UTF-8 (`chcp 65001`). The JAR has the same behaviour. CI therefore checks only exit codes and line counts on Windows.
- **Installers end to end** on real machines (CI installs the Windows setup silently and inspects the macOS `.pkg` payload, but does not click through the GUI).

## The workflows

`.github/workflows/ci.yml` runs the checks on every push to `main` and every pull request, and the release workflow calls it, so a release is gated by exactly the same checks:

| Job | What it checks |
|-----|----------------|
| `java` | `mvn package` (all JUnit tests) and that the generated LSP4J native-image metadata is current |
| `ui` | type check, UI unit and integration tests (against the real interpreter), the production build, and the Chrome end-to-end tests |
| `desktop` | `cargo fmt --check`, `cargo clippy -D warnings`, the Rust tests (some start the real interpreter), and the build-script tests |

`.github/workflows/release.yml` runs on a **pushed `v<semver>` tag whose commit is on `main`**, on **a published GitHub Release**, and on **manual dispatch** (`Actions > Release > Run workflow`).

1. `checks`: the whole of `ci.yml`, on the tagged commit.
2. `verify`: the release tag must equal `v<pom version>` (or a `-prerelease` suffix of it); outputs the version.
3. `native`: 5-runner matrix (macOS arm64 and x64, Windows x64, Linux x64 and arm64) with `graalvm/setup-graalvm` (**GraalVM Community Edition**, free of redistribution restrictions), `mvn -Pnative package`, then a smoke test (the native output is compared with the JAR on macOS and Linux), a piped-script check, and `scripts/protocol-smoke.py`, which drives `session` and `lsp` on the real binary.
4. `package-macos`: `.pkg` from the arm64 binary, optional signing and notarization.
5. `package-windows`: Inno Setup installer, optional Authenticode signing, silent-install check.
6. `package-desktop`: one job per platform (macOS arm64, Windows x64, Linux x64, Linux arm64). Each builds the web page, bundles the native binary as the sidecar, runs `tauri build`, and then **verifies the result**: the `.deb` contents, installing it and running the installed `arabicbasic`; the `.app`'s signature, both architectures, and the `.dmg`; on Windows, a silent install and that the app lands where `DesktopLauncher` looks for it.
7. `desktop-selftest`: builds the self-test app and runs it inside the real web view of each platform (WKWebView, WebView2, WebKitGTK; Linux under `xvfb`). **Not blocking yet** (see below).
8. `publish`: `sha256sums.txt`, then `gh release upload --clobber` to the release.

**The desktop self-test is not blocking.** It has only ever run on macOS arm64. WebView2 and WebKitGTK have not been seen to pass it, and a CI runner has no real display. Each of the four jobs reports its result in the job summary and marks its step failed on a failure, but `continue-on-error` lets the release go on. After the first release run, read those summaries, fix what they show, and set `blocking: true` per platform in the matrix as each one passes. Until then, the manual checklist in `desktop/README.md` is the only check of those engines.

Manual runs with an empty `tag` only produce workflow artifacts. To attach to an existing release, give its `tag` and enable `upload`. To build a tagged release, check that tag out by passing it as `tag`.

Typical flow after `./mvnw -Prelease process-resources` and `git push --follow-tags`: the tag push starts the workflow, which creates the GitHub Release for the tag and attaches the installers a few minutes later. Pushing a tag whose commit is not on `main` fails the `verify` job.

## Signing

**macOS signing and notarization are required for a release** (a tag push or a published GitHub Release): the macOS jobs fail if an Apple secret is missing or Apple does not accept the notarization. Manual `workflow_dispatch` runs stay optional and fall back to an ad-hoc signature. Windows signing is optional: without its secrets the installer is unsigned.

**The desktop app reuses the same secrets.** On macOS, `package-desktop` hands `APPLE_APP_CERT_P12_BASE64`, `APPLE_CERT_PASSWORD` and `APPLE_APP_SIGN_IDENTITY` to Tauri (as `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` and `APPLE_SIGNING_IDENTITY`), which signs the app and the helper inside it with the hardened runtime, and, when `APPLE_ID`, `APPLE_TEAM_ID` and `APPLE_APP_PASSWORD` exist too, notarizes and staples it. The `.dmg` itself is not signed separately. With no secrets the app is **ad-hoc signed**: Apple Silicon needs some signature to run it, but a downloaded app that is not notarized is quarantined by Gatekeeper, and users must right-click > Open the first time. The Windows desktop installer is **unsigned** (SmartScreen applies, as for the CLI installer); the `signtool` steps below only cover the Inno Setup installer and would need adding to `package-desktop` the same way. The `.deb` is unsigned.


### macOS (Apple Developer account, $99/year)

Installers need **two** certificates from the Apple Developer portal: *Developer ID Application* (signs the binary) and *Developer ID Installer* (signs the `.pkg`). Export each as a `.p12`, then add these **repository secrets**:

| Secret | Value |
|--------|-------|
| `APPLE_APP_CERT_P12_BASE64` | `base64 -i app.p12` |
| `APPLE_INSTALLER_CERT_P12_BASE64` | `base64 -i installer.p12` |
| `APPLE_CERT_PASSWORD` | password used when exporting the Application `.p12` |
| `APPLE_INSTALLER_CERT_PASSWORD` | password used when exporting the Installer `.p12` (each file has its own) |
| `APPLE_APP_SIGN_IDENTITY` | e.g. `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_INSTALLER_SIGN_IDENTITY` | e.g. `Developer ID Installer: Your Name (TEAMID)` |
| `APPLE_ID` | Apple ID email |
| `APPLE_TEAM_ID` | 10-character team ID |
| `APPLE_APP_PASSWORD` | app-specific password from appleid.apple.com |

With all of them set, `scripts/package-macos-pkg.sh` signs with the hardened runtime, signs the `.pkg`, submits it to `notarytool --wait`, and staples the ticket. `package-macos-pkg.sh` reads the verdict from `notarytool`'s JSON output and fails, printing the notary log, unless the status is `Accepted`. On a release the job then checks the signature, the stapled ticket and `spctl`. Without the secrets (manual runs only) the binary is ad-hoc signed (required on Apple Silicon after `lipo`), and users must right-click > Open the downloaded `.pkg` once. If notarization rejects the binary, check whether it needs a hardened-runtime entitlement.

### Windows

Windows does **not** require signing: an unsigned installer runs, but SmartScreen shows "Windows protected your PC" (More info > Run anyway), and Smart App Control (off on most PCs) blocks unsigned programs entirely. SmartScreen reputation also builds slowly, even with a certificate.

**Current decision:** ship the Windows installer **unsigned, with SHA-256 checksums** (`sha256sums.txt` on every release, verified by users with `Get-FileHash`; see the README). This is free, and acceptable for an early project whose users can click "More info > Run anyway". **Backup plan:** switch to **Azure Artifact Signing** once there is funding.

Options considered:

- **SignPath Foundation**: free for open source, but they decline very young projects.
- **Azure Artifact Signing** (formerly Trusted Signing): about $10/month; individuals qualify only in the US and Canada. **Chosen backup.**
- **Certum Open Source certificate**: roughly EUR 50-70 per year.

The workflow already has a `signtool` path that activates when the secrets `WINDOWS_CERT_PFX_BASE64` and `WINDOWS_CERT_PASSWORD` exist. Azure Artifact Signing **cannot** use it: the key stays in Azure and there is no exportable `.pfx`. The same is true of most certificate authorities now, which issue keys on hardware tokens or cloud HSMs.

### Switching to Azure Artifact Signing

1. In Azure, create an **Artifact Signing account** and a **certificate profile**, and complete identity validation. Note the account's region **endpoint** (for example `https://eus.codesigning.azure.net/`).
2. Authenticate the workflow to Azure. OIDC (workload identity federation) avoids storing a client secret; see the action's [`docs/OIDC.md`](https://github.com/Azure/artifact-signing-action/blob/main/docs/OIDC.md). Grant the app registration the certificate-profile signer role on the signing account (the role was called *Trusted Signing Certificate Profile Signer* before the rename; confirm the current name in the Azure portal). Add the Azure identifiers the login step needs (typically `AZURE_TENANT_ID` and `AZURE_CLIENT_ID` as repository secrets, plus `AZURE_CLIENT_SECRET` only if not using OIDC).
3. In the `package-windows` job of `release.yml`, replace the two `signtool` sign steps ("Sign arabicbasic.exe" and "Sign installer") and the "Locate signtool" step with `azure/login` followed by `Azure/artifact-signing-action@v2`. Sign the binary **before** "Build installer", and the installer **after** it:
   ```yaml
   - uses: Azure/artifact-signing-action@v2
     with:
       endpoint: https://<region>.codesigning.azure.net/
       signing-account-name: <account>
       certificate-profile-name: <profile>
       files: ${{ github.workspace }}\native\arabicbasic.exe
       file-digest: SHA256
       timestamp-rfc3161: http://timestamp.acs.microsoft.com
       timestamp-digest: SHA256
   ```
   Then repeat it with `files: ${{ github.workspace }}\dist\ArabicBASIC-${{ needs.verify.outputs.version }}-windows-x64-setup.exe`. Check the action's README for the current inputs and the authentication step it expects; this was written from its `action.yml` and has not been run.
4. Set `AppPublisher` in `packaging/windows/arabicbasic.iss` (currently `Lisantra`) to match the certificate subject, so the publisher name SmartScreen shows is consistent.
5. Update the README Windows bullet and drop the "intentionally unsigned" wording. Keep `sha256sums.txt`.

Expect SmartScreen reputation to build slowly even after signing starts.

## Linux

Built, for x86_64 and arm64, as a `.deb` that installs the desktop app and the `arabicbasic` command (see the table at the top). Not done: an `.rpm`, an AppImage, a plain `.tar.gz` of the CLI, a Homebrew tap (which would also cover macOS), winget for Windows, and Flatpak or Snap. Do them if people ask. The CLI-only users on Linux currently have to install the `.deb` (which brings the desktop app and its web-view libraries with it) or build from source.

## Related reading

- Project root **README** / **AGENTS.md** for the normal **JAR** build and smoke tests.
- External: [GraalVM Native Build Tools Maven plugin](https://graalvm.github.io/native-build-tools/latest/maven-plugin.html), [`graalvm/setup-graalvm`](https://github.com/graalvm/setup-graalvm), [Inno Setup](https://jrsoftware.org/ishelp/).
