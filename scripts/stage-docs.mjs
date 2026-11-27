// Collects what ships next to the program: the sample programs and the rendered user guide.
//
//   node scripts/stage-docs.mjs [--out stage/share] [--mdbook mdbook]
//
// Only what is committed is used. The files are read from the HEAD commit, never from the working
// tree, so a file that is untracked (docs/ holds research notes, grant drafts and the like) or an
// edit that is not committed yet can never end up in an installer. Uncommitted changes under the
// shipped folders are reported and left out.
//
// Result, in <out>:
//   examples/   the committed files of examples/
//   docs/       the user guide (docs/user), built by mdBook
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** The repository root. */
export const REPO = resolve(here, "..");

/**
 * What the guide needs from the repository. The book includes the samples and what they print from
 * the test resources, so both must be there for it to build.
 */
export const SOURCES = ["docs/user", "examples", "src/test/resources/examples"];

function git(repo, args, options = {}) {
  return execFileSync("git", ["-C", repo, ...args], { maxBuffer: 256 * 1024 * 1024, ...options });
}

/** The committed files under the given folders, as paths with forward slashes. */
export function committedFiles(repo, folders = SOURCES) {
  const listing = git(repo, ["ls-tree", "-r", "-z", "--name-only", "HEAD", "--", ...folders]).toString("utf8");
  return listing.split("\0").filter(Boolean);
}

/** Files under the folders that are untracked or differ from HEAD: they are not shipped. */
export function uncommittedChanges(repo, folders = SOURCES) {
  const status = git(repo, ["status", "--porcelain", "-z", "--untracked-files=all", "--", ...folders]).toString("utf8");
  return status
    .split("\0")
    .filter(Boolean)
    .map((entry) => entry.slice(3));
}

/** Writes the committed version of every file to `target`, keeping the paths. */
export function exportCommitted(repo, target, folders = SOURCES) {
  const files = committedFiles(repo, folders);
  for (const file of files) {
    const destination = join(target, file);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, git(repo, ["show", `HEAD:${file}`]));
  }
  return files;
}

/** Runs mdBook on the exported book and writes the HTML to `out`. */
export function mdbookBuild(bookDir, out, mdbook = "mdbook") {
  execFileSync(mdbook, ["build", bookDir, "--dest-dir", out], { stdio: "inherit" });
}

/**
 * @param {{ repo?: string, out: string, build?: (bookDir: string, out: string) => void, log?: (message: string) => void }} options
 * @returns {{ files: string[], skipped: string[] }}
 */
export function stage({ repo = REPO, out, build = mdbookBuild, log = console.error }) {
  const work = mkdtempSync(join(tmpdir(), "arabicbasic-docs-"));
  try {
    const files = exportCommitted(repo, work);
    if (!files.some((file) => file.startsWith("docs/user/"))) {
      throw new Error("docs/user has no committed files: commit the user guide before staging it");
    }
    if (!files.some((file) => file.startsWith("examples/") && file.endsWith(".bas"))) {
      throw new Error("examples/ has no committed .bas files");
    }

    const skipped = uncommittedChanges(repo);
    for (const file of skipped) {
      log(`not shipped, because it is not committed (or changed since the commit): ${file}`);
    }

    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    cpSync(join(work, "examples"), join(out, "examples"), { recursive: true });
    build(join(work, "docs", "user"), join(out, "docs"));
    if (!existsSync(join(out, "docs", "index.html"))) {
      throw new Error(`the book was not built: no index.html in ${join(out, "docs")}`);
    }
    return { files, skipped };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function option(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const out = resolve(option(args, "--out") ?? join(REPO, "stage", "share"));
  const mdbook = option(args, "--mdbook") ?? process.env.MDBOOK ?? "mdbook";
  const { files } = stage({ out, build: (bookDir, dest) => mdbookBuild(bookDir, dest, mdbook) });
  console.error(`staged ${files.length} committed files into ${out}`);
}
