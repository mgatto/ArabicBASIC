import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { committedFiles, stage } from "./stage-docs.mjs";

function git(repo, ...args) {
  return execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...args]);
}

function write(repo, path, content) {
  const full = join(repo, path);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, content);
}

/** A repository with a committed guide and samples. */
function repository() {
  const repo = mkdtempSync(join(tmpdir(), "stage-docs-repo-"));
  git(repo, "init", "-q");
  write(repo, "docs/user/book.toml", "[book]\n");
  write(repo, "docs/user/src/intro.md", "committed intro");
  write(repo, "docs/grants/budget.md", "private");
  write(repo, "examples/HELLO_Ar.bas", "committed sample");
  write(repo, "examples/README.md", "readme");
  write(repo, "src/test/resources/examples/HELLO_Ar.out", "output");
  git(repo, "add", ".");
  git(repo, "commit", "-q", "-m", "init");
  return repo;
}

/** A stand-in for mdBook: writes the page it was given as the book. */
const fakeBuild = (bookDir, out) => {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "index.html"), readFileSync(join(bookDir, "src", "intro.md")));
  writeFileSync(join(out, "seen.txt"), existsSync(join(bookDir, "..", "..", "examples", "HELLO_Ar.bas")) ? "yes" : "no");
};

describe("stage", () => {
  it("ships the committed examples and the built guide, and nothing else from docs", () => {
    const repo = repository();
    const out = join(mkdtempSync(join(tmpdir(), "stage-docs-out-")), "share");

    stage({ repo, out, build: fakeBuild, log: () => {} });

    assert.equal(readFileSync(join(out, "examples", "HELLO_Ar.bas"), "utf8"), "committed sample");
    assert.equal(readFileSync(join(out, "docs", "index.html"), "utf8"), "committed intro");
    assert.equal(existsSync(join(out, "docs", "grants")), false);
    assert.equal(existsSync(join(out, "grants")), false);
    // the book can reach the samples it includes
    assert.equal(readFileSync(join(out, "docs", "seen.txt"), "utf8"), "yes");
  });

  it("never takes an untracked file from docs/user or examples", () => {
    const repo = repository();
    write(repo, "docs/user/src/draft.md", "not committed");
    write(repo, "examples/DRAFT_Ar.bas", "not committed");
    const out = join(mkdtempSync(join(tmpdir(), "stage-docs-out-")), "share");
    const logged = [];

    const { skipped } = stage({ repo, out, build: fakeBuild, log: (m) => logged.push(m) });

    assert.equal(existsSync(join(out, "examples", "DRAFT_Ar.bas")), false);
    assert.ok(skipped.includes("docs/user/src/draft.md"));
    assert.ok(skipped.includes("examples/DRAFT_Ar.bas"));
    assert.equal(logged.length, 2);
  });

  it("ships the committed text, not an uncommitted edit", () => {
    const repo = repository();
    write(repo, "docs/user/src/intro.md", "edited, not committed");
    write(repo, "examples/HELLO_Ar.bas", "edited, not committed");
    const out = join(mkdtempSync(join(tmpdir(), "stage-docs-out-")), "share");

    const { skipped } = stage({ repo, out, build: fakeBuild, log: () => {} });

    assert.equal(readFileSync(join(out, "docs", "index.html"), "utf8"), "committed intro");
    assert.equal(readFileSync(join(out, "examples", "HELLO_Ar.bas"), "utf8"), "committed sample");
    assert.deepEqual(skipped.sort(), ["docs/user/src/intro.md", "examples/HELLO_Ar.bas"]);
  });

  it("refuses to stage when the guide is not committed", () => {
    const repo = mkdtempSync(join(tmpdir(), "stage-docs-empty-"));
    git(repo, "init", "-q");
    write(repo, "examples/HELLO_Ar.bas", "x");
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "init");

    assert.throws(() => stage({ repo, out: join(repo, "out"), build: fakeBuild, log: () => {} }), /docs\/user has no committed files/);
  });

  it("fails when the book was not built", () => {
    const repo = repository();
    const out = join(mkdtempSync(join(tmpdir(), "stage-docs-out-")), "share");

    assert.throws(() => stage({ repo, out, build: () => {}, log: () => {} }), /no index\.html/);
  });

  it("lists names with spaces and Arabic letters intact", () => {
    const repo = repository();
    write(repo, "examples/مرحبا.bas", "x");
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "arabic name");

    assert.ok(committedFiles(repo).includes("examples/مرحبا.bas"));
  });
});
