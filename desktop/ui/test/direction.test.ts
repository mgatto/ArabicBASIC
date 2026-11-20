import { describe, expect, it } from "vitest";
import { firstStrongDirection } from "../src/direction";

describe("firstStrongDirection", () => {
  it("follows the first letter", () => {
    expect(firstStrongDirection("صار ن = ٦", "ltr")).toBe("rtl");
    expect(firstStrongDirection("print x", "rtl")).toBe("ltr");
    expect(firstStrongDirection("שלום", "ltr")).toBe("rtl");
  });

  it("skips what has no direction of its own", () => {
    expect(firstStrongDirection("// تعليق", "ltr")).toBe("rtl");
    expect(firstStrongDirection("١٢٣ + 45 = س", "ltr")).toBe("rtl");
    expect(firstStrongDirection('"أ"', "ltr")).toBe("rtl");
    expect(firstStrongDirection("  (x)", "rtl")).toBe("ltr");
  });

  it("does not take Arabic digits or marks for letters", () => {
    expect(firstStrongDirection("٣", "ltr")).toBe("ltr");
    expect(firstStrongDirection("\u064B", "ltr")).toBe("ltr");
  });

  it("falls back for lines without a letter", () => {
    expect(firstStrongDirection("", "rtl")).toBe("rtl");
    expect(firstStrongDirection("   ", "ltr")).toBe("ltr");
    expect(firstStrongDirection("= + 12", "rtl")).toBe("rtl");
  });

  it("is decided by the first letter even if the rest differs", () => {
    expect(firstStrongDirection("x = س", "rtl")).toBe("ltr");
    expect(firstStrongDirection("س = x", "ltr")).toBe("rtl");
  });
});
