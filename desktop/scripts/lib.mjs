// Shared by the build scripts.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** The repository root. */
export const REPO = resolve(here, "../..");

/** Where Tauri expects the sidecar: src-tauri/binaries/arabicbasic-<target triple>. */
export const SIDECAR_DIR = resolve(here, "../src-tauri/binaries");

/**
 * The project version from pom.xml: the only place the version lives. The first `<version>` right
 * after the project's own artifactId, not one inside a dependency or plugin.
 */
export function pomVersion(pomText = readFileSync(resolve(REPO, "pom.xml"), "utf8")) {
  const match = /<artifactId>ArabicBASIC<\/artifactId>\s*<version>([^<\s]+)<\/version>/.exec(pomText);
  if (!match) {
    throw new Error("could not find the project version in pom.xml");
  }
  return match[1];
}

/** The version as Tauri wants it: semver. Maven's `-SNAPSHOT` is already a valid pre-release. */
export function appVersion(pomText) {
  const version = pomVersion(pomText);
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`pom.xml version ${version} is not semver (major.minor.patch[-prerelease])`);
  }
  return version;
}

/** The Rust host target, for example aarch64-apple-darwin. */
export function hostTriple() {
  const output = execFileSync("rustc", ["-vV"], { encoding: "utf8" });
  const match = /^host:\s*(\S+)/m.exec(output);
  if (!match) {
    throw new Error("could not read the host target from `rustc -vV`");
  }
  return match[1];
}

/** The value after a flag, or undefined. */
export function option(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

/** The sidecar file name Tauri looks for, for a target. */
export function sidecarName(triple) {
  return `arabicbasic-${triple}${triple.includes("windows") ? ".exe" : ""}`;
}

/** What `tauri build` should make on this operating system. Only what we ship. */
export function defaultBundles(platform = process.platform) {
  switch (platform) {
    case "darwin":
      return ["app", "dmg"];
    case "win32":
      return ["nsis"];
    default:
      return ["deb"];
  }
}
