import { describe, expect, it } from "vitest";
import { ReplLog } from "../src/replLog";

function texts(log: ReplLog): string[] {
  return log.entries.map((entry) => entry.text);
}

describe("ReplLog", () => {
  it("starts a line for each line of output", () => {
    const log = new ReplLog();

    log.appendOutput("أ\nب\n");

    expect(texts(log)).toEqual(["أ", "ب"]);
    expect(log.hasOpenLine).toBe(false);
  });

  it("keeps a line open until its line break arrives", () => {
    const log = new ReplLog();

    log.appendOutput("مرحبا ");
    expect(log.hasOpenLine).toBe(true);
    log.appendOutput("يا عالم");
    log.appendOutput("\n");

    expect(texts(log)).toEqual(["مرحبا يا عالم"]);
    expect(log.hasOpenLine).toBe(false);
  });

  it("keeps blank lines", () => {
    const log = new ReplLog();

    log.appendOutput("\n\nx\n");

    expect(texts(log)).toEqual(["", "", "x"]);
  });

  it("writes an answer after the prompt it answers", () => {
    const log = new ReplLog();

    log.appendOutput("\nكم عدد؟ ");
    log.appendAnswer("٤");
    log.appendOutput("بعد\n");

    expect(texts(log)).toEqual(["", "كم عدد؟ ٤", "بعد"]);
  });

  it("puts an answer on its own line if no prompt is open", () => {
    const log = new ReplLog();

    log.appendAnswer("٤");

    expect(texts(log)).toEqual(["٤"]);
  });

  it("starts a new line after something that is not output", () => {
    const log = new ReplLog();

    log.appendOutput("partial");
    log.addError("خطأ");
    log.appendOutput("next\n");

    expect(texts(log)).toEqual(["partial", "خطأ", "next"]);
    expect(log.entries.map((e) => e.kind)).toEqual(["output", "error", "output"]);
  });

  it("closes the open line on request", () => {
    const log = new ReplLog();

    log.appendOutput("a");
    log.closeLine();
    log.appendOutput("b");

    expect(texts(log)).toEqual(["a", "b"]);
  });

  it("tells listeners which entry changed", () => {
    const log = new ReplLog();
    const changed: number[] = [];
    log.changed.on((index) => changed.push(index));

    log.appendOutput("a");
    log.appendOutput("b\n");
    log.addInfo("done");

    expect(changed).toEqual([0, 0, 1]);
  });

  it("remembers where an error is", () => {
    const log = new ReplLog();

    log.addError("خطأ", { line: 1, column: 2, endLine: 1, endColumn: 3 }, "اطبع س");

    expect(log.entries[0].range?.column).toBe(2);
    expect(log.entries[0].source).toBe("اطبع س");
  });

  it("forgets the oldest entries past a limit", () => {
    const log = new ReplLog();
    let removed = 0;
    log.trimmed.on((count) => (removed += count));

    for (let i = 0; i < 5010; i++) {
      log.addInfo(String(i));
    }

    expect(log.entries.length).toBe(5000);
    expect(log.entries[0].text).toBe("10");
    expect(removed).toBe(10);
  });

  it("can be cleared", () => {
    const log = new ReplLog();
    let cleared = 0;
    log.cleared.on(() => cleared++);
    log.appendOutput("a");

    log.clear();

    expect(log.entries).toEqual([]);
    expect(log.hasOpenLine).toBe(false);
    expect(cleared).toBe(1);
  });
});
