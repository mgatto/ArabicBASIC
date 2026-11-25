// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { FileTree } from "../src/fileTree";
import type { DirEntry } from "../src/host";

const text = { empty: "(empty)", failed: (reason: string) => `failed: ${reason}` };

function makeTree(listing: Record<string, DirEntry[] | Error>) {
  const element = document.createElement("div");
  document.body.append(element);
  const opened: string[] = [];
  const asked: string[] = [];
  const tree = new FileTree({
    element,
    list: async (path) => {
      asked.push(path);
      const entries = listing[path];
      if (entries instanceof Error) {
        throw entries;
      }
      return entries ?? [];
    },
    open: (path) => opened.push(path),
    text,
  });
  return { element, tree, opened, asked };
}

const file = (name: string, dir = "/w"): DirEntry => ({ name, path: `${dir}/${name}`, isDir: false });
const folder = (name: string, dir = "/w"): DirEntry => ({ name, path: `${dir}/${name}`, isDir: true });

describe("FileTree", () => {
  it("lists folders and files", async () => {
    const { tree, element } = makeTree({ "/w": [folder("sub"), file("a.bas"), file("مرحبا.bas")] });

    await tree.show("/w");

    expect([...element.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["sub", "a.bas", "مرحبا.bas"]);
  });

  it("opens a file when it is clicked", async () => {
    const { tree, element, opened } = makeTree({ "/w": [file("a.bas")] });
    await tree.show("/w");

    element.querySelector<HTMLButtonElement>(".tree-file")?.click();

    expect(opened).toEqual(["/w/a.bas"]);
  });

  it("reads a folder only when it is first opened", async () => {
    const { tree, element, asked } = makeTree({
      "/w": [folder("sub")],
      "/w/sub": [file("inner.bas", "/w/sub")],
    });
    await tree.show("/w");
    expect(asked).toEqual(["/w"]);

    const button = element.querySelector<HTMLButtonElement>(".tree-folder")!;
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(asked).toEqual(["/w", "/w/sub"]);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(element.querySelector(".tree-children")?.hasAttribute("hidden")).toBe(false);
    expect(element.querySelector(".tree-children button")?.textContent).toBe("inner.bas");

    button.click(); // closes again without reading again
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(asked).toEqual(["/w", "/w/sub"]);
  });

  it("marks the open file", async () => {
    const { tree, element } = makeTree({ "/w": [file("a.bas"), file("b.bas")] });
    await tree.show("/w");

    tree.select("/w/b.bas");

    const selected = [...element.querySelectorAll("button.selected")].map((b) => b.textContent);
    expect(selected).toEqual(["b.bas"]);
    tree.select(null);
    expect(element.querySelectorAll("button.selected").length).toBe(0);
  });

  it("says so when a folder has nothing in it", async () => {
    const { tree, element } = makeTree({ "/w": [] });

    await tree.show("/w");

    expect(element.textContent).toBe("(empty)");
  });

  it("says why when a folder cannot be read", async () => {
    const { tree, element } = makeTree({ "/w": new Error("denied") });

    await tree.show("/w");

    expect(element.querySelector(".tree-error")?.textContent).toBe("failed: Error: denied");
  });

  it("shows a different folder in place of the first", async () => {
    const { tree, element } = makeTree({ "/a": [file("x.bas", "/a")], "/b": [file("y.bas", "/b")] });
    await tree.show("/a");

    await tree.show("/b");

    expect([...element.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["y.bas"]);
  });

  it("can be cleared", async () => {
    const { tree, element } = makeTree({ "/w": [file("a.bas")] });
    await tree.show("/w");

    tree.clear();

    expect(element.children.length).toBe(0);
  });
});
