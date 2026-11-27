// Drives the real page in a real Chrome, against the real interpreter and language server.
// Needs `mvn -DskipTests package` to have run, and Chrome (or set CHROME_PATH). Skips itself if
// there is no browser. Screenshots go to e2e/screenshots/ (not tracked).
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { findArabicBASIC } from "./support.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const shots = resolve(here, "screenshots");

let browser;
let server;
let url;
let skipReason = findArabicBASIC() ? null : "arabicbasic is not built";

before(async () => {
  if (skipReason) {
    return;
  }
  try {
    browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
    );
  } catch (error) {
    skipReason = `no Chrome to drive (${error.message.split("\n")[0]})`;
    return;
  }
  mkdirSync(shots, { recursive: true });
  server = await createServer({ root: resolve(here, ".."), logLevel: "error", server: { port: 0 } });
  await server.listen();
  url = server.resolvedUrls.local[0];
});

after(async () => {
  await browser?.close();
  await server?.close();
});

/** A fresh page with its own storage, in the given language. */
async function open(language = "ar", draft) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // seed the storage once per tab: the script runs again on reloads, which must keep what the page saved
  await context.addInitScript(
    ([lang, text]) => {
      if (sessionStorage.getItem("seeded")) {
        return;
      }
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("arabicbasic.language", lang);
      if (text !== null) {
        localStorage.setItem("arabicbasic.draft", text);
      } else {
        localStorage.removeItem("arabicbasic.draft");
      }
    },
    [language, draft ?? null],
  );
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto(url);
  await page.waitForSelector(".editor-host .cm-content");
  await page.waitForSelector('.lsp-status[data-state="connected"]');
  return { page, context };
}

const replInputText = (page) => page.evaluate(() => window.__arabicbasic.replInput.state.doc.toString());
const logText = (page) => page.locator(".repl-log").innerText();
const state = (page) => page.locator(".status[data-state]:not(.lsp-status)").getAttribute("data-state");

describe("the web UI", { skip: undefined }, () => {
  it("opens in Arabic, mirrored, with the language server connected", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar");

    assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
    assert.equal(await page.locator("html").getAttribute("lang"), "ar");
    assert.equal(await page.locator(".toolbar button.primary").innerText(), "تشغيل");
    await page.screenshot({ path: resolve(shots, "arabic.png") });
    await context.close();
  });

  it("gives each line the direction of its first letter, in an Arabic window", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "صار ن = ٦\n// comment in English\n\n// تعليق\n");

    const directions = await page.$$eval(".editor-host .cm-content .cm-line", (lines) =>
      lines.map((line) => getComputedStyle(line).direction),
    );
    // Arabic, Latin comment, empty line (falls back to the window), Arabic comment, trailing empty
    assert.deepEqual(directions, ["rtl", "ltr", "rtl", "rtl", "rtl"]);

    // CodeMirror reads the same thing when it moves the cursor
    const read = await page.evaluate(() => {
      const view = window.__arabicbasic.editorView;
      return [0, 1, 2, 3].map((n) => view.textDirectionAt(view.state.doc.line(n + 1).from));
    });
    assert.deepEqual(read, [1, 0, 1, 1]); // CodeMirror's Direction: LTR = 0, RTL = 1
    await context.close();
  });

  it("gives each line the direction of its first letter, in an English window", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("en", "صار ن = ٦\n// comment in English\n\n");

    assert.equal(await page.locator("html").getAttribute("dir"), "ltr");
    const directions = await page.$$eval(".editor-host .cm-content .cm-line", (lines) =>
      lines.map((line) => getComputedStyle(line).direction),
    );
    assert.deepEqual(directions, ["rtl", "ltr", "ltr", "ltr"]);
    await page.screenshot({ path: resolve(shots, "english.png") });
    await context.close();
  });

  it("starts an Arabic line at the right edge and a Latin line at the left", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("en", "صار ن = ٦\n// comment in English\n");

    const edges = await page.$$eval(".editor-host .cm-content .cm-line", (lines) => {
      const content = document.querySelector(".editor-host .cm-content").getBoundingClientRect();
      return lines.slice(0, 2).map((line) => {
        const range = document.createRange();
        range.selectNodeContents(line);
        const box = range.getBoundingClientRect();
        return { left: box.left - content.left, right: content.right - box.right };
      });
    });
    assert.ok(edges[0].right < edges[0].left, `Arabic line should hug the right edge: ${JSON.stringify(edges[0])}`);
    assert.ok(edges[1].left < edges[1].right, `Latin line should hug the left edge: ${JSON.stringify(edges[1])}`);
    await context.close();
  });

  it("measures a character correctly in a right-to-left window", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "اطبع ن + س\n");

    const width = await page.evaluate(() => window.__arabicbasic.editorView.defaultCharacterWidth);
    assert.ok(width > 5 && width < 20, `character width ${width}`);
    await context.close();
  });

  it("moves the cursor the way each line reads", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("en", "صار ن = ٦\n// comment\n");
    const head = () => page.evaluate(() => window.__arabicbasic.editorView.state.selection.main.head);

    await page.locator(".editor-host .cm-content").click();
    await page.evaluate(() => window.__arabicbasic.editorView.dispatch({ selection: { anchor: 0 } }));
    assert.equal(await head(), 0);

    // in the Arabic line the start is at the right, so Left goes forward through the text
    await page.keyboard.press("ArrowLeft");
    assert.equal(await head(), 1);
    await page.keyboard.press("ArrowRight");
    assert.equal(await head(), 0);

    // in the Latin line the start is at the left, so Right goes forward
    await page.keyboard.press("ArrowDown");
    const lineStart = await page.evaluate(() => {
      const { state } = window.__arabicbasic.editorView;
      return state.doc.line(2).from;
    });
    await page.evaluate((anchor) => window.__arabicbasic.editorView.dispatch({ selection: { anchor } }), lineStart);
    await page.keyboard.press("ArrowRight");
    assert.equal(await head(), lineStart + 1);
    await page.keyboard.press("ArrowLeft");
    assert.equal(await head(), lineStart);
    await context.close();
  });

  it("types Arabic with operators and numbers exactly as given", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "");
    const text = "صار ن = ٦ + ٧ * (٢ - ١)\nاطبع \"أ\" ; ن\n";

    await page.locator(".editor-host .cm-content").click();
    await page.keyboard.insertText(text);

    assert.equal(await page.evaluate(() => window.__arabicbasic.editorView.state.doc.toString()), text);
    await page.screenshot({ path: resolve(shots, "typed.png") });
    await context.close();
  });

  it("colours keywords, numbers, strings and comments", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", 'صار ن = ٦ // تعليق\nاطبع "نص"\n');

    assert.equal(await page.locator(".tok-keyword").first().innerText(), "صار");
    assert.equal(await page.locator(".tok-number").first().innerText(), "٦");
    assert.equal(await page.locator(".tok-string").first().innerText(), '"نص"');
    assert.match(await page.locator(".tok-comment").first().innerText(), /تعليق/);
    const keyword = await page.locator(".tok-keyword").first().evaluate((el) => getComputedStyle(el).color);
    const name = await page.locator(".tok-name").first().evaluate((el) => getComputedStyle(el).color);
    assert.notEqual(keyword, name);
    await context.close();
  });

  it("underlines a name that was never defined and says why", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("en", "صار ن = ٦\nاطبع ن + س\n");

    await page.waitForSelector(".cm-lintRange-warning");
    assert.equal(await page.locator(".cm-lintRange-warning").first().innerText(), "س");
    await page.locator(".cm-lintRange-warning").first().hover();
    await page.waitForSelector(".diagnostic-tooltip");
    assert.match(await page.locator(".diagnostic-tooltip").innerText(), /Variable 'س' has not been declared yet/);
    await page.screenshot({ path: resolve(shots, "squiggle.png") });
    await context.close();
  });

  it("describes a defined name when the pointer rests on it", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("en", "صار ن = ٦\nاطبع ن\n");

    await page.locator(".editor-host .cm-line", { hasText: "اطبع" }).locator(".tok-name").hover();
    await page.waitForSelector(".cm-lsp-hover-tooltip");
    assert.match(await page.locator(".cm-lsp-hover-tooltip").innerText(), /Variable\s+ن/);
    await context.close();
  });

  it("underlines a syntax error on exactly the offending word", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "صار ن = ١\nر = ٨\n");

    await page.waitForSelector(".cm-lintRange-error");
    assert.equal(await page.locator(".cm-lintRange-error").first().innerText(), "ر");
    await context.close();
  });

  it("completes keywords and the names in the program", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "صار عدد = ١\n");

    await page.locator(".editor-host .cm-content").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("اط");
    await page.waitForSelector(".cm-tooltip-autocomplete");
    await page.waitForTimeout(200); // the list ignores Enter for a moment after it opens
    const options = await page.locator(".cm-tooltip-autocomplete li").allInnerTexts();
    assert.ok(options.some((text) => text.includes("اطبع")), `options: ${options}`);

    await page.keyboard.press("Enter");
    assert.match(await page.locator(".editor-host .cm-content").innerText(), /اطبع/);
    await page.screenshot({ path: resolve(shots, "completion.png") });
    await context.close();
  });

  it("runs the program and shows its output", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar");

    await page.locator(".toolbar button.primary").click();
    await page.waitForFunction(() => document.querySelector(".repl-log").innerText.includes("انتهى التشغيل"));

    const text = await logText(page);
    for (const line of ["١", "٤", "٩", "١٦", "٢٥"]) {
      assert.ok(text.split("\n").includes(line), `missing ${line} in ${JSON.stringify(text)}`);
    }
    assert.equal(await state(page), "idle");
    // the file name is isolated, so that its dot stays between its two parts
    assert.ok(text.includes("\u2066برنامج.bas\u2069"), JSON.stringify(text));
    await page.screenshot({ path: resolve(shots, "run.png") });
    await context.close();
  });

  it("runs a statement typed in the REPL and keeps its variables", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar");

    await page.locator(".repl-input .cm-content").click();
    await page.keyboard.type("صار ك = ٧");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__arabicbasic.session.state === "idle");
    await page.keyboard.type("اطبع ك * ٦");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector(".repl-log").innerText.includes("٤٢"));

    assert.match(await logText(page), /صار ك = ٧/); // the statement is echoed
    assert.equal(await replInputText(page), ""); // and the input cleared
    await context.close();
  });

  it("keeps reading lines while a block is open, and runs it once it is closed", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar");

    await page.locator(".repl-input .cm-content").click();
    for (const line of ["لكل ص = ١ حتى ٣", "اطبع ص", "ص التالي"]) {
      await page.keyboard.type(line);
      await page.keyboard.press("Enter");
    }
    await page.waitForFunction(() => document.querySelector(".repl-log").innerText.includes("٣"));
    await context.close();
  });

  it("recalls earlier statements with the arrow keys", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar");

    await page.locator(".repl-input .cm-content").click();
    await page.keyboard.type("صار ك = ٧");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__arabicbasic.session.state === "idle");
    await page.keyboard.press("ArrowUp");

    assert.equal(await replInputText(page), "صار ك = ٧");
    await context.close();
  });

  it("asks for INPUT in the REPL and sends the answer", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", 'ادخل "كم عدد؟", ع\nاطبع ع + ١\n');

    await page.locator(".toolbar button.primary").click();
    await page.waitForFunction(() => window.__arabicbasic.session.state === "waiting-input");
    assert.match(await logText(page), /كم عدد/);
    assert.equal(await state(page), "waiting-input");
    await page.screenshot({ path: resolve(shots, "input.png") });

    await page.keyboard.type("٤١");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector(".repl-log").innerText.includes("٤٢"));
    assert.match(await logText(page), /كم عدد؟ ٤١/); // the answer is written after its prompt
    await context.close();
  });

  it("stops a program that never ends", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n");

    await page.locator(".toolbar button.primary").click();
    await page.waitForFunction(() => window.__arabicbasic.session.state === "running");
    await page.locator(".toolbar button", { hasText: "إيقاف" }).click();
    await page.waitForFunction(() => document.querySelector(".repl-log").innerText.includes("تم الإيقاف"));
    assert.equal(await state(page), "idle");
    await context.close();
  });

  it("jumps from an error in the output to the place in the editor", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "صار ن = ١\nاطبع \"😀\" , زيد\n");

    await page.locator(".toolbar button.primary").click();
    await page.waitForSelector(".entry-error.repl-jumpable");
    await page.screenshot({ path: resolve(shots, "error.png") });
    await page.locator(".entry-error.repl-jumpable").click();

    const selected = await page.evaluate(() => {
      const { state } = window.__arabicbasic.editorView;
      const { from, to } = state.selection.main;
      return state.sliceDoc(from, to);
    });
    assert.equal(selected, "زيد");
    await context.close();
  });

  it("switches language and remembers it", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar");

    await page.locator(".toolbar button", { hasText: "English" }).click();
    await page.waitForSelector('html[dir="ltr"]');
    await page.waitForSelector('.lsp-status[data-state="connected"]');
    assert.equal(await page.locator(".toolbar button.primary").innerText(), "Run");

    await page.reload();
    await page.waitForSelector('html[dir="ltr"]');
    await context.close();
  });

  it("says so when the interpreter cannot be started, and offers a retry for the language server", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const previous = process.env.ARABICBASIC;
    process.env.ARABICBASIC = "/nonexistent/arabicbasic";
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      await context.addInitScript(() => localStorage.setItem("arabicbasic.language", "en"));
      const page = await context.newPage();
      await page.goto(url);

      await page.waitForFunction(() =>
        document.querySelector(".repl-log")?.innerText.includes("The interpreter stopped: could not start arabicbasic"),
      );
      await page.waitForSelector('.lsp-status[data-state="disconnected"]');
      assert.equal(await page.locator(".lsp-status + button").isVisible(), true);
      await page.screenshot({ path: resolve(shots, "no-interpreter.png") });
    } finally {
      if (previous === undefined) {
        delete process.env.ARABICBASIC;
      } else {
        process.env.ARABICBASIC = previous;
      }
      await context.close();
    }
  });

  it("keeps the draft between visits", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "صار ن = ٦\n");

    await page.locator(".editor-host .cm-content").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("اطبع ن");
    await page.waitForTimeout(600); // the draft is saved shortly after typing stops
    await page.reload();
    await page.waitForSelector(".editor-host .cm-content");

    assert.match(await page.locator(".editor-host .cm-content").innerText(), /اطبع ن/);
    await context.close();
  });

  it("offers the sample programs, opens one in the editor and runs it", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("en");

    assert.match(await logText(page), /Press Run/);

    await page.locator(".toolbar button", { hasText: "Examples" }).click();
    await page.waitForSelector("dialog.picker[open]");
    await page.screenshot({ path: resolve(shots, "examples.png") });
    await page.locator("dialog.picker .picker-item", { hasText: "Arithmetic" }).click();
    await page.waitForSelector("dialog.picker:not([open])", { state: "attached" });

    // the dialog's close event comes a moment after it is hidden
    await page.waitForFunction(() => document.querySelector(".editor-host .cm-content").innerText.includes("MOD"));
    await page.locator(".toolbar button.primary").click();
    await page.waitForFunction(() => document.querySelector(".repl-log").innerText.includes("Finished"));
    assert.ok((await logText(page)).includes("٢٢"), "the sum of 17 and 5 is not in the output");
    await context.close();
  });

  it("closes the sample list with Escape and leaves the editor alone", async (t) => {
    if (skipReason) return t.skip(skipReason);
    const { page, context } = await open("ar", "صار ن = ٦\n");

    await page.locator(".toolbar button", { hasText: "أمثلة" }).click();
    await page.waitForSelector("dialog.picker[open]");
    await page.keyboard.press("Escape");
    await page.waitForSelector("dialog.picker:not([open])", { state: "attached" });

    assert.match(await page.locator(".editor-host .cm-content").innerText(), /صار ن/);
    await context.close();
  });
});
