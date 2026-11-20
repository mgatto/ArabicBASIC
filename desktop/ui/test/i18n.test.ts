import { describe, expect, it } from "vitest";
import { DEFAULT_LANGUAGE, LANGUAGES, directionOf, isLanguage, translate } from "../src/i18n";
import ar from "../src/locales/ar.json";
import en from "../src/locales/en.json";

const placeholders = (text: string) => [...text.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort();

describe("i18n", () => {
  it("has the same keys in every language", () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });

  it("has no empty text", () => {
    for (const [key, text] of [...Object.entries(ar), ...Object.entries(en)]) {
      expect(text.trim(), key).not.toBe("");
    }
  });

  it("uses the same placeholders in every language", () => {
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(placeholders(ar[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it("uses the language tags of --locale, with Arabic first", () => {
    expect(LANGUAGES).toEqual(["ar", "en"]);
    expect(DEFAULT_LANGUAGE).toBe("ar");
    expect(isLanguage("ar")).toBe(true);
    expect(isLanguage("fr")).toBe(false);
    expect(isLanguage(undefined)).toBe(false);
  });

  it("sets the window direction from the language", () => {
    expect(directionOf("ar")).toBe("rtl");
    expect(directionOf("en")).toBe("ltr");
  });

  it("fills in the arguments", () => {
    expect(translate("en", "repl.runningFile", "a.bas")).toBe("Running a.bas");
    expect(translate("ar", "repl.runningFile", "a.bas")).toContain("a.bas");
  });

  it("leaves a placeholder alone if its argument is missing, and an unknown key as it is", () => {
    expect(translate("en", "repl.runningFile")).toBe("Running {0}");
    expect(translate("en", "no.such.key")).toBe("no.such.key");
  });
});
