// Puts the `arabicbasic` executable where Tauri's `externalBin` expects it:
//   src-tauri/binaries/arabicbasic-<target triple>[.exe]
//
//   node scripts/prepare-sidecar.mjs                     copy target/arabicbasic (mvn -Pnative package)
//   node scripts/prepare-sidecar.mjs --jar               write a launcher for the fat JAR, for development
//                                                        on a machine without GraalVM (needs `java`)
//   node scripts/prepare-sidecar.mjs --auto              the native binary if there is one, else the JAR launcher
//   node scripts/prepare-sidecar.mjs --from <file>       use this binary instead of target/arabicbasic
//   node scripts/prepare-sidecar.mjs --target <triple>   for another target (default: this machine's)
//   --out <dir>                                          write somewhere else (tests)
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
