import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LEXER_GRAMMAR, OUTPUT, generate } from "../scripts/gen-keywords.mjs";

describe("generated keywords", () => {
  it("are up to date with the lexer grammar", () => {
    const expected = generate(readFileSync(LEXER_GRAMMAR, "utf8"));

    expect(readFileSync(OUTPUT, "utf8"), "run `npm run gen:keywords`").toBe(expected);
  });
});
