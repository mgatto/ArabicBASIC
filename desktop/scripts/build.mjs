// Builds the desktop app (or its self-test version) with the version taken from pom.xml.
//
//   node scripts/build.mjs [options] [-- extra arguments for `tauri build`]
//
//   --target <triple>      build for this target; the sidecar must be for the same one
//   --from <file>          the native binary to bundle (default: target/arabicbasic)
//   --universal <a> <b>    macOS: merge two native binaries and build `universal-apple-darwin`
//   --bundles <list>       what to make, comma separated (default: only what we ship on this OS)
//   --selftest             a debug build with the in-view self-test, no installer (never shipped)
//
// The sidecar is prepared first (see prepare-sidecar.mjs); `--auto` is used for the self-test, so it
// runs against the native binary if there is one and the JAR otherwise.
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appVersion, defaultBundles, option } from "./lib.mjs";
import { prepareSidecar } from "./prepare-sidecar.mjs";

/** @returns {{ prepare: string[], tauri: string[], env: Record<string,string> }} what to run */
export function plan(args, platform = process.platform) {
  const split = args.indexOf("--");
  const own = split >= 0 ? args.slice(0, split) : args;
  const extra = split >= 0 ? args.slice(split + 1) : [];
  const selftest = own.includes("--selftest");

  const prepare = [];
  const tauri = ["build"];
  const from = option(own, "--from");
  const universal = own.includes("--universal");
  let target = option(own, "--target");

  if (universal) {
    prepare.push("--universal", option(own, "--universal"), own[own.indexOf("--universal") + 2]);
    target = "universal-apple-darwin";
  } else {
    if (selftest) {
      prepare.push("--auto");
    }
    if (from) {
      prepare.push("--from", from);
    }
    if (target) {
      prepare.push("--target", target);
    }
  }
  if (target) {
    tauri.push("--target", target);
  }

  if (selftest) {
    tauri.push("--debug", "--no-bundle");
    extra.unshift("--features", "selftest");
  } else {
    const bundles = option(own, "--bundles")?.split(",") ?? defaultBundles(platform);
    tauri.push("--bundles", ...bundles);
  }
  if (extra.length > 0) {
    tauri.push("--", ...extra);
  }
  return { prepare, tauri, env: selftest ? { VITE_SELFTEST: "1" } : {} };
}

function main() {
  const version = appVersion();
  const { prepare, tauri, env } = plan(process.argv.slice(2));

  console.log(`ArabicBASIC desktop ${version}`);
  console.log(`prepared ${prepareSidecar(prepare)}`);

  // the version goes in through a config override, so tauri.conf.json never has to be edited
  const config = join(mkdtempSync(join(tmpdir(), "arabicbasic-tauri-")), "version.json");
  writeFileSync(config, JSON.stringify({ version }));
  const cli = createRequire(import.meta.url).resolve("@tauri-apps/cli/tauri.js");
  const [command, ...rest] = tauri;
  const result = spawnSync(process.execPath, [cli, command, "--config", config, ...rest], {
    stdio: "inherit",
    env: { ...process.env, ...env },
    cwd: resolve(fileURLToPath(import.meta.url), "../.."),
  });
  process.exit(result.status ?? 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
