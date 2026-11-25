// Finds the `arabicbasic` executable the relay should start: ARABICBASIC if set (a command line,
// split on spaces), else the native binary from `mvn -Pnative package`, else the fat JAR.
import { existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(here, "../../../target");

/** @returns {string[] | null} command and arguments, or null if nothing is built */
export function findArabicBasic() {
  const configured = process.env.ARABICBASIC;
  if (configured && configured.trim()) {
    return configured.trim().split(/\s+/);
  }

  const exe = resolve(target, process.platform === "win32" ? "arabicbasic.exe" : "arabicbasic");
  if (existsSync(exe)) {
    return [exe];
  }

  if (existsSync(target)) {
    const jar = readdirSync(target)
      .filter((name) => /^ArabicBASIC-.*-jar-with-dependencies\.jar$/.test(name))
      .sort()
      .pop();
    if (jar) {
      return ["java", "-jar", resolve(target, jar)];
    }
  }
  return null;
}
