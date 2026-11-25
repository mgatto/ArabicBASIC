// Copies the installer `tauri build` made into one folder under a name that says what it is.
//
//   node scripts/collect.mjs --label macos-universal --out ../dist
//
// The installer is found by what it is (.dmg, .deb or -setup.exe) under src-tauri/target, whatever
// target subfolder the build used, and must be exactly one for the version in pom.xml. The result
// is named ArabicBASIC-Desktop-<version>-<label>.<extension>.
import { copyFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appVersion, option } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));

/** The extensions of the installers we ship. */
const INSTALLERS = [".dmg", ".deb", "-setup.exe"];

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(path);
    } else {
      yield path;
    }
  }
}

/**
 * @param {{ root: string, version: string, label: string, out: string }} options
 * @returns {string} the file written
 */
export function collect({ root, version, label, out }) {
  const found = [];
  try {
    statSync(root);
    for (const file of walk(root)) {
      const name = file.split(/[\\/]/).pop();
      const inBundle = /[\\/]bundle[\\/](dmg|deb|nsis)[\\/]/.test(file);
      if (inBundle && name.includes(`_${version}_`) && INSTALLERS.some((ext) => name.endsWith(ext))) {
        found.push(file);
      }
    }
  } catch {
    // no build output at all: reported below
  }

  if (found.length !== 1) {
    throw new Error(
      found.length === 0
        ? `no installer for version ${version} under ${root}`
        : `expected one installer for version ${version} under ${root}, found ${found.length}:\n${found.join("\n")}`,
    );
  }
  const source = found[0];
  const extension = INSTALLERS.find((ext) => source.endsWith(ext));
  // "-setup.exe" is the Windows installer; the label already says "setup" for it, so keep ".exe"
  const suffix = extension === "-setup.exe" ? ".exe" : extension;
  mkdirSync(out, { recursive: true });
  const destination = resolve(out, `ArabicBASIC-Desktop-${version}-${label}${suffix}`);
  copyFileSync(source, destination);
  return destination;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const label = option(args, "--label");
  if (!label) {
    console.error("usage: collect.mjs --label <platform label> [--out <dir>] [--root <dir>]");
    process.exit(2);
  }
  try {
    const written = collect({
      root: option(args, "--root") ?? resolve(here, "../src-tauri/target"),
      version: appVersion(),
      label,
      out: resolve(option(args, "--out") ?? resolve(here, "../../dist")),
    });
    console.log(`collected ${written}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
