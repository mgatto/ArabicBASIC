// Run with `node --test scripts/` (npm run test:scripts).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { plan, shareConfig } from "./build.mjs";
import { appVersion, defaultBundles, pomVersion, sidecarName } from "./lib.mjs";
import { prepareSidecar } from "./prepare-sidecar.mjs";

const pom = (version, extra = "") => `<project>
  <properties><x.version>9.9.9</x.version></properties>
  <groupId>com.lisantra.arabicbasic</groupId>
  <artifactId>ArabicBASIC</artifactId>
  <version>${version}</version>
  <dependencies><dependency><artifactId>antlr4-runtime</artifactId><version>4.13.2</version></dependency></dependencies>${extra}
</project>`;

describe("version", () => {
  it("is the project's own version", () => {
    assert.equal(pomVersion(pom("0.8.1")), "0.8.1");
  });

  it("is not a dependency's", () => {
    assert.equal(pomVersion(pom("1.2.3")), "1.2.3");
  });

  it("is what pom.xml says today", () => {
    assert.match(pomVersion(), /^\d+\.\d+\.\d+/);
  });

  it("accepts a pre-release and refuses what semver does not allow", () => {
    assert.equal(appVersion(pom("0.9.0-SNAPSHOT")), "0.9.0-SNAPSHOT");
    assert.equal(appVersion(pom("0.9.0-alpha.1")), "0.9.0-alpha.1");
    assert.throws(() => appVersion(pom("0.9")), /not semver/);
    assert.throws(() => appVersion(pom("1.0.0.0")), /not semver/);
  });

  it("is missing from a file that is not the pom", () => {
    assert.throws(() => pomVersion("<project/>"), /could not find/);
  });
});

describe("what gets built", () => {
  it("ships an app and a disk image on macOS, a setup program on Windows, a .deb on Linux", () => {
    assert.deepEqual(defaultBundles("darwin"), ["app", "dmg"]);
    assert.deepEqual(defaultBundles("win32"), ["nsis"]);
    assert.deepEqual(defaultBundles("linux"), ["deb"]);
  });

  it("builds for the host by default", () => {
    const { prepare, tauri, env } = plan([], "linux");

    assert.deepEqual(prepare, []);
    assert.deepEqual(tauri, ["build", "--bundles", "deb"]);
    assert.deepEqual(env, {});
  });

  it("builds for a named target with the matching sidecar", () => {
    const { prepare, tauri } = plan(["--target", "aarch64-unknown-linux-gnu", "--from", "/x/arabicbasic"], "linux");

    assert.deepEqual(prepare, ["--from", "/x/arabicbasic", "--target", "aarch64-unknown-linux-gnu"]);
    assert.deepEqual(tauri, ["build", "--target", "aarch64-unknown-linux-gnu", "--bundles", "deb"]);
  });

  it("builds a universal macOS app from two binaries", () => {
    const { prepare, tauri } = plan(["--universal", "/a/arm", "/a/x64"], "darwin");

    assert.deepEqual(prepare, ["--universal", "/a/arm", "/a/x64"]);
    assert.deepEqual(tauri, ["build", "--target", "universal-apple-darwin", "--bundles", "app", "dmg"]);
  });

  it("lets the bundles be chosen, and passes extra arguments on", () => {
    const { tauri } = plan(["--bundles", "app", "--", "--verbose"], "darwin");

    assert.deepEqual(tauri, ["build", "--bundles", "app", "--", "--verbose"]);
  });

  it("makes the self-test a debug build with the feature and no installer", () => {
    const { prepare, tauri, env } = plan(["--selftest"], "linux");

    assert.deepEqual(prepare, ["--auto"]);
    assert.deepEqual(tauri, ["build", "--debug", "--no-bundle", "--", "--features", "selftest"]);
    assert.deepEqual(env, { VITE_SELFTEST: "1" });
  });
});

describe("sidecar", () => {
  const scratch = () => mkdtempSync(join(tmpdir(), "sidecar-test-"));
  const fake = (dir, name = "arabicbasic") => {
    const file = join(dir, name);
    writeFileSync(file, "#!/bin/sh\necho hi\n");
    chmodSync(file, 0o755);
    return file;
  };

  it("is named for its target", () => {
    assert.equal(sidecarName("aarch64-apple-darwin"), "arabicbasic-aarch64-apple-darwin");
    assert.equal(sidecarName("x86_64-pc-windows-msvc"), "arabicbasic-x86_64-pc-windows-msvc.exe");
    assert.equal(sidecarName("universal-apple-darwin"), "arabicbasic-universal-apple-darwin");
  });

  it("copies a native binary under the target's name, executable", () => {
    const dir = scratch();
    const out = prepareSidecar(["--from", fake(dir), "--target", "x86_64-unknown-linux-gnu", "--out", dir]);

    assert.equal(out, join(dir, "arabicbasic-x86_64-unknown-linux-gnu"));
    assert.equal(readFileSync(out, "utf8"), "#!/bin/sh\necho hi\n");
    if (process.platform !== "win32") {
      assert.ok(statSync(out).mode & 0o111, "not executable");
    }
  });

  it("adds .exe for Windows", () => {
    const dir = scratch();
    const out = prepareSidecar(["--from", fake(dir, "arabicbasic.exe"), "--target", "x86_64-pc-windows-msvc", "--out", dir]);

    assert.ok(out.endsWith("arabicbasic-x86_64-pc-windows-msvc.exe"));
    assert.ok(existsSync(out));
  });

  it("says what to do when there is no binary", () => {
    const dir = scratch();

    assert.throws(
      () => prepareSidecar(["--from", join(dir, "missing"), "--target", "x86_64-unknown-linux-gnu", "--out", dir]),
      /no native binary.*mvn -Pnative/s,
    );
  });

  it("falls back to the JAR launcher with --auto only when there is no native binary", () => {
    const dir = scratch();
    const native = fake(dir);

    const withNative = prepareSidecar(["--auto", "--from", native, "--target", "x86_64-unknown-linux-gnu", "--out", dir]);
    assert.equal(readFileSync(withNative, "utf8"), "#!/bin/sh\necho hi\n");
  });

  it("refuses the JAR launcher on Windows", () => {
    const dir = scratch();

    assert.throws(() => prepareSidecar(["--jar", "--target", "x86_64-pc-windows-msvc", "--out", dir]), /native binary on Windows/);
  });

  it("refuses --universal without both binaries", () => {
    assert.throws(() => prepareSidecar(["--universal", "/only/one", "--out", scratch()]), /needs the arm64 binary and the x64 binary|no binary/);
  });

  it("merges two macOS binaries into one that runs", { skip: process.platform !== "darwin" }, () => {
    const dir = scratch();
    // two tiny real executables, one per architecture
    const source = join(dir, "hello.c");
    writeFileSync(source, "#include <stdio.h>\nint main(void){puts(\"hi\");return 0;}\n");
    const arm = join(dir, "arm");
    const x64 = join(dir, "x64");
    execFileSync("clang", ["-arch", "arm64", source, "-o", arm]);
    execFileSync("clang", ["-arch", "x86_64", source, "-o", x64]);

    const out = prepareSidecar(["--universal", arm, x64, "--out", dir]);

    assert.equal(out, join(dir, "arabicbasic-universal-apple-darwin"));
    // each compile of the universal build looks for its own architecture's sidecar
    assert.ok(existsSync(join(dir, "arabicbasic-aarch64-apple-darwin")));
    assert.ok(existsSync(join(dir, "arabicbasic-x86_64-apple-darwin")));
    assert.match(execFileSync("lipo", ["-archs", join(dir, "arabicbasic-x86_64-apple-darwin")], { encoding: "utf8" }), /^x86_64\s*$/);
    const archs = execFileSync("lipo", ["-archs", out], { encoding: "utf8" });
    assert.match(archs, /arm64/);
    assert.match(archs, /x86_64/);
    execFileSync("codesign", ["--verify", out]); // signed, so Apple Silicon will run it
    assert.equal(execFileSync(out, { encoding: "utf8" }).trim(), "hi");
  });
});

describe("what ships next to the program", () => {
  it("is bundled as resources on macOS and Windows, so the app finds it beside itself", () => {
    const config = shareConfig({ share: "/stage/share", platform: "darwin", target: "universal-apple-darwin" });

    assert.deepEqual(config, {
      bundle: { resources: { "/stage/share/examples": "examples", "/stage/share/docs": "docs" } },
    });
    assert.deepEqual(shareConfig({ share: "/s", platform: "win32", target: "x86_64-pc-windows-msvc" }).bundle.resources, {
      "/s/examples": "examples",
      "/s/docs": "docs",
    });
  });

  it("goes to /usr/share/arabicbasic in a Debian package, where the command line looks too", () => {
    const config = shareConfig({ share: "/stage/share", platform: "darwin", target: "aarch64-unknown-linux-gnu" });

    assert.deepEqual(config.bundle.linux.deb.files, {
      "/usr/share/arabicbasic/examples": "/stage/share/examples",
      "/usr/share/arabicbasic/docs": "/stage/share/docs",
    });
    assert.equal(config.bundle.resources, undefined);
  });

  it("follows the host when no target is named", () => {
    assert.ok(shareConfig({ share: "/s", platform: "linux" }).bundle.linux);
    assert.ok(shareConfig({ share: "/s", platform: "darwin" }).bundle.resources);
  });
});
