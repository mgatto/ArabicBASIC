import { describe, expect, it } from "vitest";
import { documentUri } from "../src/uri";

describe("documentUri", () => {
  it("names an unsaved document", () => {
    expect(documentUri(null)).toBe("file:///untitled.bas");
  });

  it("makes a file URI from a path", () => {
    expect(documentUri("/home/me/a.bas")).toBe("file:///home/me/a.bas");
  });

  it("copes with Windows paths", () => {
    expect(documentUri("C:\\Users\\me\\a.bas")).toBe("file:///C:/Users/me/a.bas");
  });

  it("escapes what a URI cannot hold, including Arabic and the characters that end a path", () => {
    const uri = documentUri("/w/مرحبا ?#.bas");

    expect(uri.startsWith("file:///w/")).toBe(true);
    expect(uri).not.toMatch(/[ ?#]/);
    expect(decodeURIComponent(uri.slice("file://".length))).toBe("/w/مرحبا ?#.bas");
  });

  it("gives different files different URIs", () => {
    expect(documentUri("/a/x.bas")).not.toBe(documentUri("/b/x.bas"));
  });
});
