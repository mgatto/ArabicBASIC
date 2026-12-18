# Releasing ArabicBASIC

This runbook covers releasing the **fat JAR** and the **desktop app**, both from a local machine and through GitHub Actions. For the native CLI installers, GraalVM metadata and signing setup, see [`native-build-notes.md`](native-build-notes.md).

The version lives only in `pom.xml`. Release tags are `v<major>.<minor>.<patch>` (or `v<version>-<prerelease>`). The fat JAR takes the version from the Maven build; the desktop installers read it from `pom.xml` through `desktop/scripts/lib.mjs`.

| Artifact | Built by |
|---|---|
| `target/ArabicBASIC-<version>-jar-with-dependencies.jar` | `mvn package` |
| Native CLI installers (macOS `.pkg`, Windows setup `.exe`) | `release.yml` |
| Desktop installers (macOS `.dmg`, Windows setup `.exe`, Linux `.deb`) | `release.yml` or `desktop/scripts/build.mjs` |

The release workflow does **not** attach the fat JAR to GitHub Releases. It builds and tests it as part of the checks and keeps it as a short-lived workflow artifact; the release assets are the native and desktop installers.

## 1. Bump the version and create the tag

Do this locally before building or pushing anything. The release profile requires a clean tree and an existing baseline tag, derives the next version from Conventional Commits since that tag, prepends `CHANGELOG.md`, commits `chore(release): X.Y.Z`, and creates the annotated tag `vX.Y.Z`. It pushes nothing.

```bash
./mvnw -Prelease process-resources
git show --stat HEAD       # review the release commit and tag
git push --follow-tags     # starts the release workflow
```

To force a specific version instead of the one derived from commits:

```bash
./mvnw -Prelease -Drelease.version=0.9.0 process-resources
```

The forced value must be semver (`X.Y.Z` or `X.Y.Z-prerelease`) and its tag must not already exist. It still requires a clean tree and baseline tag, and goes through the same changelog commit and tag steps.

If there are no `feat`/`fix`/breaking commits since the baseline tag, the command fails and changes nothing. The baseline is the latest stable `v<major>.<minor>.<patch>` tag; pre-release tags are ignored.

A pushed tag whose commit is not on `main`, or whose name does not match `v<pom version>` (optionally with a `-<prerelease>` suffix), fails the workflow's `verify` job. For fixing a bad local release before pushing, see the Releasing section in [`../AGENTS.md`](../AGENTS.md).

## 2. Release the JAR locally

Needs a **JDK 25** (Temurin is what CI uses).

```bash
mvn clean package
```

This runs the tests and produces:

```text
target/ArabicBASIC-<version>-jar-with-dependencies.jar
```

Skip the tests with `mvn -DskipTests package` only when you already ran them. To check the result:

```bash
java -jar target/ArabicBASIC-*-jar-with-dependencies.jar --version
java -jar target/ArabicBASIC-*-jar-with-dependencies.jar examples/CONDITIONAL_Ar.bas
python3 scripts/protocol-smoke.py java -jar target/ArabicBASIC-*-jar-with-dependencies.jar
```

The protocol smoke test drives the `session` and `lsp` subcommands of the JAR.

### Attaching the JAR to a GitHub Release

CI does not publish the JAR. If you want it on an existing release, upload it yourself after the release exists:

```bash
version="$(sed -n 's|^    <version>\(.*\)</version>.*|\1|p' pom.xml | head -1)"
gh release upload "v$version" target/ArabicBASIC-"$version"-jar-with-dependencies.jar --clobber
```

The workflow's `sha256sums.txt` is generated from the installer artifacts in `dist/`; it does **not** include a manually attached JAR. Record the hash separately if you publish one:

```bash
shasum -a 256 target/ArabicBASIC-"$version"-jar-with-dependencies.jar
```

## 3. Release the desktop app locally

The desktop app bundles the **native** `arabicbasic` binary as its sidecar. Native Image and the Tauri installer formats do not cross-compile: build each OS installer on that OS. The macOS installer is single-architecture unless you build the universal app from both arm64 and x64 native binaries.

### Prerequisites

- **GraalVM CE 25** as `JAVA_HOME` for the native binary (see [`native-build-notes.md`](native-build-notes.md#building-locally)).
- **Node 22+** and npm.
- **Rust** stable (1.85+) and the Tauri CLI installed through `desktop/package.json`.
- **mdBook** on the PATH (for staging the user guide; `brew install mdbook` on macOS).
- On **Linux**: `libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev` (and `xvfb` for the self-test).
- A **clean working tree**. `scripts/stage-docs.mjs` reads the user guide and samples from the `HEAD` commit, not the working tree; uncommitted edits are reported and left out. Commit the changes and version bump before staging.

### Build steps

From the repository root:

```bash
export JAVA_HOME="$HOME/.sdkman/candidates/java/25.5.5.0+3-graalce"
export PATH="$JAVA_HOME/bin:$PATH"

# 1. Native interpreter (target/arabicbasic or target/arabicbasic.exe)
./mvnw -Pnative -DskipTests package

# 2. Samples and rendered user guide for the installer (stage/share)
node scripts/stage-docs.mjs

# 3. Install dependencies and build this OS's installer
cd desktop
npm ci
npm --prefix ui ci
npm run build
```

`npm run build` uses `target/arabicbasic` as the sidecar, `stage/share` as the shipped samples/guide, and the version from `pom.xml`. It builds what is shipped on the current OS:

| OS | Installer produced |
|---|---|
| macOS | `.app` and `.dmg` (`app`, `dmg` bundles) |
| Windows | NSIS setup `.exe` |
| Linux | `.deb` |

The build output is under `desktop/src-tauri/target/` (for example `release/bundle/dmg/`, `release/bundle/nsis/`, `release/bundle/deb/`).

To collect the result under the release filename in `dist/`:

```bash
node scripts/collect.mjs --label macos-universal --out ../dist
# Windows: --label windows-x64-setup
# Linux x64: --label linux-amd64
# Linux arm64: --label linux-arm64
```

### macOS universal app

`npm run build` on an arm64 Mac makes an arm64 app. CI builds both native binaries and merges the app and sidecar into a universal build with:

```bash
cd desktop
node scripts/build.mjs --universal ../native/native-macos-arm64/arabicbasic ../native/native-macos-x64/arabicbasic
```

Building the x64 native binary needs an Intel Mac (or an x64 GraalVM/toolchain of the same target); GraalVM Native Image cannot produce the other architecture from a single host. Use CI if you do not have both.

### Verify the local desktop build

- Run the built app, or run the bundled interpreter from the app (`Contents/MacOS/arabicbasic` inside the macOS `.app`, the installed `arabicbasic.exe` on Windows, `/usr/bin/arabicbasic` after installing the `.deb`):
  ```bash
  arabicbasic --version
  arabicbasic examples
  arabicbasic docs
  ```
- The **Help → Documentation** and **Help → Open samples folder** items work only when the staged `docs/` and `examples/` were bundled.
- Run the in-web-view self-test from `desktop/`: `npm run selftest` builds a debug self-test app from the native binary (or the JAR if there is no native binary) and runs it. On Linux, run it under `xvfb-run -a`. It cannot test native dialogs or menu clicks; use the manual checklist in [`../desktop/README.md`](../desktop/README.md#checked-by-hand).

On a release (tag push or published release) macOS signing and notarization are required and the macOS jobs fail without the Apple secrets; manual runs without them are ad-hoc signed and not notarized. Windows and Linux installers are unsigned. The Apple environment variables are listed in [`native-build-notes.md`](native-build-notes.md#signing); Tauri reads `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` and the notarization variables.

## 4. Release through CI

`.github/workflows/release.yml` runs on three triggers:

1. a pushed `v<semver>` tag whose commit is on `main`;
2. a published GitHub Release;
3. manual dispatch (`Actions > Release > Run workflow` or `gh workflow run release.yml`).

The tag push is the normal path: the workflow creates the GitHub Release if it does not exist and uploads the installers. Manual dispatch with an empty `tag` builds the selected ref and uploads workflow artifacts only; set both `tag` and `upload` to attach to an existing release. Details and examples are in [`manual-github-actions-trigger.md`](manual-github-actions-trigger.md).

### Workflow jobs

| Job | What it does |
|---|---|
| `checks` | Calls `ci.yml` on the release commit: Java tests and fat JAR, LSP4J metadata check, web UI tests/build/e2e, desktop Rust checks, user guide staging. |
| `verify` | Ensures a pushed tag is on `main`, reads the version from `pom.xml`, and checks the tag matches it. |
| `native` | Builds the GraalVM native binary on macOS arm64/x64, Windows x64, Linux x64/arm64; compares native and JVM output, runs `protocol-smoke.py` and a piped-script check. |
| `share` | Runs `scripts/stage-docs.mjs --out stage/share` from the committed user guide and samples. |
| `package-macos` | Merges the two macOS binaries with `lipo`, builds `ArabicBASIC-<version>-macos-universal.pkg` (optional signing/notarization), verifies its contents and checks the bundled samples/guide. |
| `package-windows` | Builds `ArabicBASIC-<version>-windows-x64-setup.exe` with Inno Setup (optional Authenticode), silent-installs it and verifies the bundled samples/guide and PATH entry. |
| `package-desktop` | One job per platform: macOS universal `.dmg`, Windows x64 setup `.exe`, Linux x64 `.deb`, Linux arm64 `.deb`. Builds the web page, bundles the native sidecar and `stage/share`, runs `tauri build`, then verifies the package/app (signature/architectures, installed interpreter, samples/guide, `.deb` dependencies). |
| `desktop-selftest` | Builds and runs the self-test app inside each platform's real web view (Linux under `xvfb`). Currently **non-blocking**; results are in the job summary. |
| `publish` | Downloads all `installer-*` artifacts, creates the release for a tag push if missing, writes `sha256sums.txt`, and uploads everything with `gh release upload --clobber`. |

The `publish` job runs for tag pushes, published releases, and manual dispatch with `upload` and `tag` set. It attaches only files from `dist/` (the native and desktop installers plus `sha256sums.txt`), not the fat JAR.

### What CI produces

- **Release assets:** the CLI installers (`ArabicBASIC-<version>-macos-universal.pkg`, `ArabicBASIC-<version>-windows-x64-setup.exe`), the desktop installers (`ArabicBASIC-Desktop-<version>-...`), and `sha256sums.txt`.
- **Workflow artifacts only:** `ci-jar` (fat JAR, retention 1 day), `native-*`, `share`, `installer-*` (downloaded by `publish`), usable from the Actions run page or `gh run download <run-id>`.
- **Not produced:** a release-attached JAR, an `.rpm`/AppImage/tar.gz CLI, or an ARM Windows build.

### Manual CI run examples

```bash
# Build main and upload artifacts only
gh workflow run release.yml --ref main

# Build an existing release tag and attach the installers to that release
gh workflow run release.yml -f tag=v0.7.3 -f upload=true

# Watch and download
gh run list --workflow=release.yml --limit 5
gh run watch
gh run download <run-id>
```

The `verify` job fails if `upload` is enabled without `tag`, or if `tag` does not match `pom.xml`. For an upload, the release named by `tag` must already exist because `publish` uses `gh release upload`.

## Quick reference

| Goal | Local | CI |
|---|---|---|
| Bump version + tag | `./mvnw -Prelease process-resources` | — |
| Fat JAR | `mvn clean package` → `target/ArabicBASIC-*-jar-with-dependencies.jar` | `checks` builds/tests it; `ci-jar` artifact only |
| Native binary | `./mvnw -Pnative -DskipTests package` (GraalVM CE 25) | `native` job, per platform |
| Desktop installer | `node scripts/stage-docs.mjs`, then `cd desktop && npm run build` | `package-desktop` job (plus `share`, `native`) |
| Attach to release | `gh release upload v<version> <file> --clobber` | Push a tag or run the workflow; `publish` uploads `dist/*` |
| Signing | Optional Apple env vars; otherwise ad-hoc/unsigned | Same, via repository secrets |

See also [`native-build-notes.md`](native-build-notes.md), [`../desktop/README.md`](../desktop/README.md), [`../AGENTS.md`](../AGENTS.md) and [`manual-github-actions-trigger.md`](manual-github-actions-trigger.md).
