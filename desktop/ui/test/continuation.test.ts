import { describe, expect, it } from "vitest";
import { needsContinuation } from "../src/continuation";

describe("needsContinuation", () => {
  it("is false for finished statements", () => {
    expect(needsContinuation("صار ن = ٦")).toBe(false);
    expect(needsContinuation("اطبع ن")).toBe(false);
    expect(needsContinuation("")).toBe(false);
  });

  it("is false for a one-line conditional", () => {
    expect(needsContinuation('اذا ن < ٣ ثم اطبع "صغير"')).toBe(false);
  });

  it("is true for a block IF that is still open", () => {
    expect(needsContinuation("اذا ن < ٣ ثم")).toBe(true);
    expect(needsContinuation("اذا ن < ٣ ثم\n    اطبع ١")).toBe(true);
    expect(needsContinuation("إذا ن < ٣ ثم\n")).toBe(true);
  });

  it("is false once the IF is closed", () => {
    expect(needsContinuation("اذا ن < ٣ ثم\n    اطبع ١\nختام اذا")).toBe(false);
    expect(needsContinuation("اذا ن < ٣ ثم\n  اطبع ١\nوإلا\n  اطبع ٢\nختام اذا")).toBe(false);
  });

  it("treats ELSE IF as part of the same block", () => {
    expect(needsContinuation("اذا أ ثم\n  اطبع ١\nوإلا اذا ب ثم\n  اطبع ٢")).toBe(true);
    expect(needsContinuation("اذا أ ثم\n  اطبع ١\nوإلا اذا ب ثم\n  اطبع ٢\nختام اذا")).toBe(false);
  });

  it("follows FOR loops", () => {
    expect(needsContinuation("لكل ص = ٠ حتى ٣")).toBe(true);
    expect(needsContinuation("لكل ص = ٠ حتى ٣\nاطبع ص")).toBe(true);
    expect(needsContinuation("لكل ص = ٠ حتى ٣\nاطبع ص\nص التالي")).toBe(false);
  });

  it("follows WHILE loops", () => {
    expect(needsContinuation("طالما ن < ٣")).toBe(true);
    expect(needsContinuation("طالما ن < ٣\n  صار ن = ن + ١\nختام طالما")).toBe(false);
  });

  it("counts nested blocks", () => {
    const open = "لكل ص = ٠ حتى ٣\n  اذا ص = ١ ثم\n    اطبع ص\n  ختام اذا";
    expect(needsContinuation(open)).toBe(true);
    expect(needsContinuation(`${open}\nص التالي`)).toBe(false);
  });

  it("does not go negative on a stray closer", () => {
    expect(needsContinuation("ختام اذا")).toBe(false);
    expect(needsContinuation("ختام اذا\nلكل ص = ٠ حتى ٣")).toBe(true);
  });

  it("is true for a string that is still open", () => {
    expect(needsContinuation('اطبع "نص')).toBe(true);
    expect(needsContinuation('اطبع "نص"')).toBe(false);
  });

  it("ignores keywords inside strings and comments", () => {
    expect(needsContinuation('اطبع "لكل"')).toBe(false);
    expect(needsContinuation("// لكل ص = ٠ حتى ٣")).toBe(false);
  });
});
