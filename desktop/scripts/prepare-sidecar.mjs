// Puts the `arabicbasic` executable where Tauri's `externalBin` expects it:
//   src-tauri/binaries/arabicbasic-<target triple>[.exe]
//
//   node scripts/prepare-sidecar.mjs          copy the native binary (mvn -Pnative package)
//   node scripts/prepare-sidecar.mjs --jar    write a launcher for the fat JAR, for development
//                                             on a machine without GraalVM (needs `java` on PATH)
//
// The target triple can be given with --target (a cross-platform build step supplies it).
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const target = resolve(repo, "target");
const outDir = resolve(here, "../src-tauri/binaries");

function hostTriple() {
  const output = execFileSync("rustc", ["-vV"], { encoding: "utf8" });
  const match = /^host:\s*(\S+)/m.exec(output);
  if (!match) {
    throw new Error("could not read the host target from `rustc -vV`");
  }
  return match[1];
}

function arg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const triple = arg("--target") ?? hostTriple();
const windows = triple.includes("windows");
const destination = resolve(outDir, `arabicbasic-${triple}${windows ? ".exe" : ""}`);
mkdirSync(outDir, { recursive: true });

if (process.argv.includes("--jar")) {
  if (windows) {
    throw new Error("--jar writes a shell script; use the native binary on Windows");
  }
  const jar = existsSync(target)
    ? readdirSync(target).filter((n) => /^ArabicBASIC-.*-jar-with-dependencies\.jar$/.test(n)).sort().pop()
    : undefined;
  if (!jar) {
    throw new Error("no fat JAR in target/: run `mvn -DskipTests package` first");
  }
  writeFileSync(destination, `#!/bin/sh\nexec java -jar "${resolve(target, jar)}" "$@"\n`);
  chmodSync(destination, 0o755);
  console.log(`wrote JAR launcher ${destination}`);
} else {
  const native = resolve(target, windows ? "arabicbasic.exe" : "arabicbasic");
  if (!existsSync(native)) {
    throw new Error(`no native binary at ${native}: run \`mvn -Pnative -DskipTests package\` (GraalVM CE 25), or use \`npm run sidecar:jar\` for development`);
  }
  copyFileSync(native, destination);
  chmodSync(destination, 0o755);
  console.log(`copied ${native} to ${destination}`);
}
