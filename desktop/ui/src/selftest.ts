// Checks that run inside the real web view of the desktop app (WKWebView on macOS, WebView2 on
// Windows, WebKitGTK on Linux) and report to the shell, which writes them to a file and quits.
// They cover what differs between browser engines: how each line is laid out and read, how the
// cursor and selection move through right-to-left text, and where squiggles and popups land.
//
// Only built in when VITE_SELFTEST is set (see desktop/README.md); a release build leaves it out.
import { startCompletion } from "@codemirror/autocomplete";
import { cursorCharLeft, cursorCharRight } from "@codemirror/commands";
import { EditorSelection } from "@codemirror/state";
import { invoke } from "@tauri-apps/api/core";
import type { AppHandles } from "./app";
import { saveLanguage } from "./storage";

interface Result {
  name: string;
  ok: boolean;
  detail?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(what: string, condition: () => boolean, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for ${what}`);
    }
    await sleep(50);
  }
}

function expect(condition: boolean, detail: string): void {
  if (!condition) {
    throw new Error(detail);
  }
}

/** Where a character's box is, relative to the viewport. */
function box(app: AppHandles, pos: number) {
  const coords = app.editor.view.coordsAtPos(pos);
  if (!coords) {
    throw new Error(`no coordinates for offset ${pos}`);
  }
  return coords;
}

/** Replaces the editor's text and waits a frame for layout. */
async function setText(app: AppHandles, text: string) {
  app.editor.load(text, "file:///selftest.bas");
  await sleep(100);
}

export async function runSelfTest(app: AppHandles): Promise<void> {
  const config = await invoke<{ language: string | null; folder: { path: string; name: string } | null } | null>(
    "selftest_config",
  );
  if (!config) {
    return;
  }
  // run once in each window language: switch, reload, and carry on after the reload
  if (config.language && document.documentElement.lang !== config.language) {
    saveLanguage(config.language as "ar" | "en");
    location.reload();
    return;
  }

  const results: Result[] = [];
  const test = async (name: string, body: () => Promise<void> | void) => {
    try {
      await body();
      results.push({ name, ok: true });
    } catch (error) {
      results.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) });
    }
  };

  const view = app.editor.view;
  const windowDirection = document.documentElement.dir;

  await test("environment", async () => {
    // not a pass/fail check: records what this engine is
    results.push({
      name: "engine",
      ok: true,
      detail: `${navigator.userAgent} | dir=${windowDirection} lang=${document.documentElement.lang} | dpr=${devicePixelRatio} | viewport=${innerWidth}x${innerHeight}`,
    });
  });

  await test("interface fonts loaded", async () => {
    await document.fonts.ready;
    expect(document.fonts.check('16px "Noto Sans Arabic"', "ب"), "Noto Sans Arabic is not available");
    expect(document.fonts.check('16px "JetBrains Mono"', "a"), "JetBrains Mono is not available");
  });

  await test("the editor measures a character correctly", async () => {
    // an Arabic-only document: CodeMirror then has no Latin line to measure and adds its own
    await setText(app, "اطبع ن + س\n");
    await sleep(200);
    const width = view.defaultCharacterWidth;
    expect(width > 5 && width < 20, `the character width is ${width}`);
  });

  await test("each line takes the direction of its first letter", async () => {
    await setText(app, "صار ن = ٦\n// comment in English\n\n// تعليق\nprint x\n");
    const directions = [...view.contentDOM.querySelectorAll<HTMLElement>(".cm-line")].map(
      (line) => getComputedStyle(line).direction,
    );
    const fallback = windowDirection === "rtl" ? "rtl" : "ltr";
    expect(
      JSON.stringify(directions) === JSON.stringify(["rtl", "ltr", fallback, "rtl", "ltr", fallback]),
      `directions ${JSON.stringify(directions)}`,
    );
    const read = [0, 1, 3, 4].map((n) => view.textDirectionAt(view.state.doc.line(n + 1).from));
    expect(JSON.stringify(read) === JSON.stringify([1, 0, 1, 0]), `CodeMirror reads ${JSON.stringify(read)}`);
  });

  await test("an Arabic line starts at the right edge and a Latin one at the left", async () => {
    await setText(app, "صار ن = ٦\n// comment in English\n");
    const content = view.contentDOM.getBoundingClientRect();
    const edges = [...view.contentDOM.querySelectorAll<HTMLElement>(".cm-line")].slice(0, 2).map((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      const rect = range.getBoundingClientRect();
      return { left: rect.left - content.left, right: content.right - rect.right };
    });
    expect(edges[0].right < edges[0].left, `Arabic line ${JSON.stringify(edges[0])}`);
    expect(edges[1].left < edges[1].right, `Latin line ${JSON.stringify(edges[1])}`);
  });

  await test("the cursor moves the way each line reads", async () => {
    await setText(app, "صار ن = ٦\n// comment\n");
    const arabic = view.state.doc.line(1);
    const latin = view.state.doc.line(2);

    view.dispatch({ selection: { anchor: arabic.from } });
    cursorCharLeft(view);
    expect(view.state.selection.main.head === arabic.from + 1, `Left in Arabic went to ${view.state.selection.main.head}`);
    expect(box(app, arabic.from + 1).left < box(app, arabic.from).left, "the cursor did not move left on screen");
    cursorCharRight(view);
    expect(view.state.selection.main.head === arabic.from, "Right in Arabic did not go back");

    view.dispatch({ selection: { anchor: latin.from } });
    cursorCharRight(view);
    expect(view.state.selection.main.head === latin.from + 1, `Right in Latin went to ${view.state.selection.main.head}`);
    expect(box(app, latin.from + 1).left > box(app, latin.from).left, "the cursor did not move right on screen");
  });

  await test("words of an Arabic line are laid out right to left", async () => {
    await setText(app, "اطبع ن + ١\n");
    const text = view.state.doc.line(1).text;
    const first = box(app, text.indexOf("ا"));
    const name = box(app, text.indexOf("ن"));
    const digit = box(app, text.indexOf("١"));
    expect(first.left > name.left && name.left > digit.left, `x of word, name, digit: ${first.left}, ${name.left}, ${digit.left}`);
  });

  await test("typing operators between Arabic words keeps the order and the text", async () => {
    await setText(app, "");
    const typed = "صار ن = ٦ + ٧ * (٢ - ١)";
    view.dispatch({ changes: { from: 0, insert: typed }, selection: { anchor: typed.length } });
    expect(view.state.doc.toString() === typed, `the document is ${JSON.stringify(view.state.doc.toString())}`);
    // the operator signs sit between their operands on screen, in reading order
    const plus = box(app, typed.indexOf("+"));
    const six = box(app, typed.indexOf("٦"));
    const seven = box(app, typed.indexOf("٧"));
    expect(six.left > plus.left && plus.left > seven.left, `x of ٦, +, ٧: ${six.left}, ${plus.left}, ${seven.left}`);
  });

  await test("a selection is drawn over exactly the selected text", async () => {
    await setText(app, "اطبع نتيجة\n");
    const from = 5;
    const to = 10;
    view.dispatch({ selection: EditorSelection.single(from, to) });
    await sleep(100);
    const layer = view.dom.querySelector<HTMLElement>(".cm-selectionBackground");
    expect(layer !== null, "no selection is drawn");
    const drawn = (layer as HTMLElement).getBoundingClientRect();
    const a = box(app, from);
    const b = box(app, to);
    const left = Math.min(a.left, b.left);
    const right = Math.max(a.left, b.left);
    expect(Math.abs(drawn.left - left) < 3 && Math.abs(drawn.right - right) < 3, `drawn ${drawn.left}-${drawn.right}, text ${left}-${right}`);
  });

  await test("the language server connects", async () => {
    await waitFor("the language server", () => app.languageServer.state === "connected");
  });

  await test("a squiggle sits under exactly the undefined name", async () => {
    await setText(app, "صار ن = ٦\nاطبع ن + س\n");
    await waitFor("a diagnostic", () => view.dom.querySelector(".cm-lintRange-warning") !== null);
    const mark = view.dom.querySelector(".cm-lintRange-warning") as HTMLElement;
    expect(mark.textContent === "س", `the squiggle covers ${JSON.stringify(mark.textContent)}`);
    // the character's box is between the cursor positions before and after it
    const offset = view.state.doc.toString().lastIndexOf("س");
    const before = box(app, offset);
    const after = box(app, offset + 1);
    const rect = mark.getBoundingClientRect();
    const centre = (rect.left + rect.right) / 2;
    const low = Math.min(before.left, after.left);
    const high = Math.max(before.left, after.left);
    expect(centre >= low - 2 && centre <= high + 2, `squiggle centre ${centre}, character spans ${low}-${high}`);
  });

  await test("the message appears over right-to-left text", async () => {
    const mark = view.dom.querySelector(".cm-lintRange-warning") as HTMLElement;
    const rect = mark.getBoundingClientRect();
    const x = (rect.left + rect.right) / 2;
    const y = (rect.top + rect.bottom) / 2;
    const attempts: string[] = [];
    const tooltipShown = () => (document.querySelector(".diagnostic-tooltip")?.textContent ?? "").length > 0;

    // the pointer moves in a few steps, as it does for a person
    const moveTo = async (target: Element, label: string) => {
      for (const dx of [-30, -15, 0]) {
        target.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x + dx, clientY: y }));
        await sleep(60);
      }
      await sleep(900);
      attempts.push(`${label}: ${tooltipShown() ? "shown" : "none"}`);
      return tooltipShown();
    };

    const under = document.elementFromPoint(x, y);
    const worked = (await moveTo(mark, "on the squiggle")) || (under ? await moveTo(under, `on ${under.className}`) : false);
    expect(
      worked,
      `${attempts.join("; ")}; offset ${view.posAtCoords({ x, y })}; character width ${view.defaultCharacterWidth}; line height ${view.defaultLineHeight}`,
    );
  });

  await test("completion offers keywords for Arabic letters", async () => {
    await setText(app, "صار عدد = ١\nاط");
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    view.focus();
    startCompletion(view);
    await waitFor("the completion list", () => document.querySelector(".cm-tooltip-autocomplete") !== null);
    const options = [...document.querySelectorAll(".cm-tooltip-autocomplete li")].map((li) => li.textContent ?? "");
    expect(options.some((text) => text.includes("اطبع")), `options: ${options.slice(0, 5).join(" | ")}`);
    const popup = (document.querySelector(".cm-tooltip-autocomplete") as HTMLElement).getBoundingClientRect();
    expect(popup.width > 0 && popup.right <= innerWidth + 1 && popup.left >= -1, `popup at ${popup.left}-${popup.right} of ${innerWidth}`);
  });

  await test("a program runs and prints in order", async () => {
    await setText(app, "لكل ص = ١ حتى ٣\n    اطبع ص * ص\nص التالي\n");
    app.log.clear();
    document.querySelector<HTMLButtonElement>(".toolbar button.primary")?.click();
    await waitFor("the program to finish", () => app.log.entries.some((e) => e.kind === "info" && /انتهى|Finished/.test(e.text)));
    const printed = app.log.entries.filter((e) => e.kind === "output").map((e) => e.text);
    expect(JSON.stringify(printed) === JSON.stringify(["١", "٤", "٩"]), `printed ${JSON.stringify(printed)}`);
  });

  await test("an error line in the output points back into the editor", async () => {
    await setText(app, "اطبع \"😀\" , زيد\n");
    app.log.clear();
    document.querySelector<HTMLButtonElement>(".toolbar button.primary")?.click();
    await waitFor("the error", () => document.querySelector(".entry-error.repl-jumpable") !== null);
    document.querySelector<HTMLElement>(".entry-error.repl-jumpable")?.click();
    const { from, to } = view.state.selection.main;
    expect(view.state.sliceDoc(from, to) === "زيد", `selected ${JSON.stringify(view.state.sliceDoc(from, to))}`);
  });

  await test("a program that waits for input gets its answer", async () => {
    await setText(app, "ادخل \"كم؟\", ع\nاطبع ع + ١\n");
    app.log.clear();
    document.querySelector<HTMLButtonElement>(".toolbar button.primary")?.click();
    await waitFor("the request for input", () => app.session.state === "waiting-input");
    app.log.appendAnswer("٤١");
    app.session.input("٤١");
    await waitFor("the result", () => app.log.entries.some((e) => e.text === "٤٢"));
  });

  await test("Stop ends a program that never ends", async () => {
    await setText(app, "صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n");
    document.querySelector<HTMLButtonElement>(".toolbar button.primary")?.click();
    await waitFor("the program to run", () => app.session.state === "running");
    await sleep(200);
    app.session.stop();
    await waitFor("the program to stop", () => app.session.state === "idle");
  });

  await test("the interpreter can be ended and starts again", async () => {
    await setText(app, "صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n");
    document.querySelector<HTMLButtonElement>(".toolbar button.primary")?.click();
    await waitFor("the program to run", () => app.session.state === "running");
    app.session.kill();
    await waitFor("the session to end", () => app.session.state === "disconnected");
    const status = await app.session.run("اطبع ١");
    expect(status === "ok", `the next run gave ${status}`);
  });

  await test("the shell refuses a file nobody granted", async () => {
    let refused = false;
    try {
      await invoke("read_file", { path: "/etc/hosts" });
    } catch {
      refused = true;
    }
    expect(refused, "the shell read a file that was never granted");
  });

  const docs = app.documents;
  const folder = config.folder;
  if (docs && folder) {
    const join = (name: string) => `${folder.path}/${name}`;

    await test("files: the folder is listed without hidden files and other kinds", async () => {
      expect(await docs.restoreFolder(folder), "the granted folder could not be listed");
      const names = (await docs.listFolder(folder.path)).map((entry) => `${entry.isDir ? "dir:" : ""}${entry.name}`);
      expect(JSON.stringify(names) === JSON.stringify(["dir:sub", "hello.bas", "مرحبا.bas"]), `listed ${JSON.stringify(names)}`);
    });

    await test("files: the folder panel shows them", async () => {
      await waitFor("the file list", () => document.querySelectorAll(".tree .tree-file").length >= 2);
      const shown = [...document.querySelectorAll(".tree button")].map((b) => b.textContent);
      expect(shown.includes("hello.bas") && shown.includes("sub"), `the panel shows ${JSON.stringify(shown)}`);
    });

    await test("files: a file opens with its Arabic text intact", async () => {
      expect(await docs.openPath(join("مرحبا.bas"), "مرحبا.bas"), "the file did not open");
      expect(view.state.doc.toString() === "اطبع \"مرحبا\"\n", `the editor holds ${JSON.stringify(view.state.doc.toString())}`);
      expect(docs.name === "مرحبا.bas" && !docs.dirty, "the document state is wrong");
    });

    await test("files: editing marks the document and saving writes it", async () => {
      view.dispatch({ changes: { from: 0, insert: "// معدّل\n" } });
      expect(docs.dirty, "an edit did not mark the document");
      expect(document.querySelector(".doc-dirty:not([hidden])") !== null, "the page shows no unsaved mark");
      expect(await docs.save(), "saving failed");
      expect(!docs.dirty, "the document is still marked after saving");
      const onDisk = await invoke<string>("read_file", { path: join("مرحبا.bas") });
      expect(onDisk === view.state.doc.toString(), `the file holds ${JSON.stringify(onDisk)}`);
    });

    await test("files: a file in a sub-folder opens and runs", async () => {
      expect(await docs.openPath(join("sub/inner.bas"), "inner.bas"), "the file did not open");
      document.querySelector<HTMLButtonElement>(".toolbar button.primary")?.click();
      await waitFor("the output", () => app.log.entries.some((e) => e.text === "٧"));
    });

    await test("files: the shell refuses to go outside the folder", async () => {
      for (const path of [join("../outside.txt"), join("sub/../../outside.txt"), "/etc/hosts"]) {
        let refused = false;
        try {
          await invoke("read_file", { path });
        } catch {
          refused = true;
        }
        expect(refused, `the shell read ${path}`);
      }
      let wrote = true;
      try {
        await invoke("write_file", { path: join("../escaped.bas"), content: "x" });
      } catch {
        wrote = false;
      }
      expect(!wrote, "the shell wrote outside the folder");
    });

    await test("files: a new document starts empty", async () => {
      expect(await docs.newDocument(), "a new document was refused");
      expect(view.state.doc.length === 0 && docs.path === null && !docs.dirty, "the new document is not clean and empty");
    });
  }

  const done = results.every((r) => r.ok);
  await invoke("report_selftest", {
    report: JSON.stringify({ language: document.documentElement.lang, done, results }, null, 2),
  });
}
