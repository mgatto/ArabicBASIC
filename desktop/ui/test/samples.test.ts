import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LANGUAGES, setLanguage, translate } from "../src/i18n";
import { ORDER, describe as describeSample, samples } from "../src/samples";

const EXAMPLES = resolve(dirname(fileURLToPath(import.meta.url)), "../../../examples");

describe("the sample programs", () => {
  it("are the .bas files of examples/, all of them", () => {
    const onDisk = readdirSync(EXAMPLES).filter((name) => name.endsWith(".bas")).sort();

    expect(samples().map((sample) => sample.file).sort()).toEqual(onDisk);
  });

  it("have a title in every language, so the list never shows a bare key", () => {
    for (const sample of samples()) {
      for (const language of LANGUAGES) {
        expect(translate(language, sample.key), `${sample.file} in ${language}`).not.toBe(sample.key);
      }
    }
  });

  it("carry their text", () => {
    for (const sample of samples()) {
      expect(sample.text.trim().length, sample.file).toBeGreaterThan(0);
    }
  });

  it("are described by their title and their first comment", () => {
    setLanguage("en");
    const hello = samples().find((sample) => sample.file === "HELLO_Ar.bas");

    expect(hello && describeSample(hello)).toEqual({
      title: "Hello",
      detail: expect.stringContaining("صار"),
    });
    setLanguage("ar");
  });

  it("are all placed in the list's order, so a new sample is not forgotten", () => {
    const onDisk = readdirSync(EXAMPLES).filter((name) => name.endsWith(".bas")).sort();

    expect([...ORDER].sort()).toEqual(onDisk);
    expect(samples().map((sample) => sample.file)).toEqual(ORDER);
  });
});
