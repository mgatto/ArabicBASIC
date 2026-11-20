import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { collect } from "./collect.mjs";

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), "collect-test-"));
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

const options = (root, label = "linux-amd64") => ({
  root,
  version: "0.8.1",
  label,
  out: mkdtempSync(join(tmpdir(), "collect-out-")),
});

describe("collect", () => {
  it("finds the .deb whatever target folder the build used and names it by platform", () => {
    const root = tree({ "x86_64-unknown-linux-gnu/release/bundle/deb/ArabicBASIC_0.8.1_amd64.deb": "deb" });
    const o = options(root);

    const out = collect(o);

    assert.ok(out.endsWith("ArabicBASIC-Desktop-0.8.1-linux-amd64.deb"));
    assert.equal(readFileSync(out, "utf8"), "deb");
  });

  it("finds a disk image and a Windows setup program", () => {
    const dmg = collect(options(tree({ "universal-apple-darwin/release/bundle/dmg/ArabicBASIC_0.8.1_universal.dmg": "d" }), "macos-universal"));
    const exe = collect(options(tree({ "release/bundle/nsis/ArabicBASIC_0.8.1_x64-setup.exe": "e" }), "windows-x64-setup"));

    assert.ok(dmg.endsWith("ArabicBASIC-Desktop-0.8.1-macos-universal.dmg"));
    assert.ok(exe.endsWith("ArabicBASIC-Desktop-0.8.1-windows-x64-setup.exe"));
  });

  it("ignores installers of another version and files that are not installers", () => {
    const root = tree({
      "release/bundle/deb/ArabicBASIC_0.7.0_amd64.deb": "old",
      "release/bundle/deb/ArabicBASIC_0.8.1_amd64.deb": "new",
      "release/bundle/macos/ArabicBASIC.app/Contents/Info.plist": "x",
      "release/bundle/deb/ArabicBASIC_0.8.1_amd64/control": "x",
    });

    assert.equal(readFileSync(collect(options(root)), "utf8"), "new");
  });

  it("ignores a .deb that is not in a bundle folder", () => {
    const root = tree({ "release/deps/ArabicBASIC_0.8.1_amd64.deb": "stray" });

    assert.throws(() => collect(options(root)), /no installer/);
  });

  it("refuses to guess between two", () => {
    const root = tree({
      "a/release/bundle/deb/ArabicBASIC_0.8.1_amd64.deb": "1",
      "b/release/bundle/deb/ArabicBASIC_0.8.1_arm64.deb": "2",
    });

    assert.throws(() => collect(options(root)), /found 2/);
  });

  it("says so when nothing was built", () => {
    assert.throws(() => collect(options(join(tmpdir(), "does-not-exist-collect"))), /no installer/);
  });

  it("creates the output folder", () => {
    const root = tree({ "release/bundle/deb/ArabicBASIC_0.8.1_amd64.deb": "x" });
    const o = options(root);
    o.out = join(o.out, "nested", "dist");

    assert.ok(existsSync(collect(o)));
  });
});
