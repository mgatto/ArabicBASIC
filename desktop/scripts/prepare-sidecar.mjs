// Puts the `arabicbasic` executable where Tauri's `externalBin` expects it:
//   src-tauri/binaries/arabicbasic-<target triple>[.exe]
//
//   node scripts/prepare-sidecar.mjs                     copy target/arabicbasic (mvn -Pnative package)
//   node scripts/prepare-sidecar.mjs --jar               write a launcher for the fat JAR, for development
//                                                        on a machine without GraalVM (needs `java`)
//   node scripts/prepare-sidecar.mjs --auto              the native binary if there is one, else the JAR launcher
//   node scripts/prepare-sidecar.mjs --from <file>       use this binary instead of target/arabicbasic
//   node scripts/prepare-sidecar.mjs --target <triple>   for another target (default: this machine's)
//   node scripts/prepare-sidecar.mjs --universal <arm64-binary> <x64-binary>
//                                                        macOS: also write each one under its own target
//                                                        name, and a lipo merge, for
//                                                        `tauri build --target universal-apple-darwin`
//   --out <dir>                                          write somewhere else (tests)
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { REPO, SIDECAR_DIR, hostTriple, option, sidecarName } from "./lib.mjs";

const target = resolve(REPO, "target");

function findJar() {
  const jar = existsSync(target)
    ? readdirSync(target)
        .filter((n) => /^ArabicBASIC-.*-jar-with-dependencies\.jar$/.test(n))
        .sort()
        .pop()
    : undefined;
  if (!jar) {
    throw new Error("no fat JAR in target/: run `mvn -DskipTests package` first");
  }
  return resolve(target, jar);
}

/**
 * @param {string[]} args the command line
 * @returns {string} the file written
 */
export function prepareSidecar(args) {
  const outDir = option(args, "--out") ?? SIDECAR_DIR;
  mkdirSync(outDir, { recursive: true });

  if (args.includes("--universal")) {
    const [arm, x64] = [option(args, "--universal"), args[args.indexOf("--universal") + 2]];
    if (!arm || !x64) {
      throw new Error("--universal needs the arm64 binary and the x64 binary");
    }
    for (const file of [arm, x64]) {
      if (!existsSync(file)) {
        throw new Error(`no binary at ${file}`);
      }
    }
    // `tauri build --target universal-apple-darwin` compiles the app once per architecture, and each
    // of those compiles looks for its own sidecar, then bundles the merged one.
    for (const [triple, file] of [
      ["aarch64-apple-darwin", arm],
      ["x86_64-apple-darwin", x64],
    ]) {
      copyFileSync(file, resolve(outDir, sidecarName(triple)));
      chmodSync(resolve(outDir, sidecarName(triple)), 0o755);
    }
    const destination = resolve(outDir, sidecarName("universal-apple-darwin"));
    execFileSync("lipo", ["-create", arm, x64, "-output", destination]);
    // lipo invalidates the signature native-image applied, and Apple Silicon will not run a binary
    // without one. This one is ad hoc; the app build signs it properly when it has an identity.
    execFileSync("codesign", ["--force", "--sign", "-", destination]);
    chmodSync(destination, 0o755);
    return destination;
  }

  const triple = option(args, "--target") ?? hostTriple();
  const windows = triple.includes("windows");
  const destination = resolve(outDir, sidecarName(triple));
  const native = option(args, "--from") ?? resolve(target, windows ? "arabicbasic.exe" : "arabicbasic");

  const wantJar = args.includes("--jar") || (args.includes("--auto") && !existsSync(native));
  if (wantJar) {
    if (windows) {
      throw new Error("the JAR launcher is a shell script; use the native binary on Windows");
    }
    writeFileSync(destination, `#!/bin/sh\nexec java -jar "${findJar()}" "$@"\n`);
    chmodSync(destination, 0o755);
    return destination;
  }

  if (!existsSync(native)) {
    throw new Error(
      `no native binary at ${native}: run \`mvn -Pnative -DskipTests package\` (GraalVM CE 25), or use \`npm run sidecar:jar\` for development`,
    );
  }
  copyFileSync(native, destination);
  chmodSync(destination, 0o755);
  return destination;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(`prepared ${prepareSidecar(process.argv.slice(2))}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
