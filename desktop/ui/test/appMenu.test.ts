import { describe, expect, it } from "vitest";
import { MENU, buildMenu } from "../src/appMenu";
import type { MenuItem } from "../src/host";
import { setLanguage } from "../src/i18n";

function ids(items: MenuItem[]): string[] {
  return items.flatMap((item) => (item.kind === "item" ? [item.id] : []));
}

function all(model: ReturnType<typeof buildMenu>): MenuItem[] {
  return model.menus.flatMap((menu) => menu.items);
}

describe("buildMenu", () => {
  it("has an application menu first on macOS only", () => {
    setLanguage("en");

    const mac = buildMenu({ mac: true, language: "en", files: true, share: true });
    const other = buildMenu({ mac: false, language: "en", files: true, share: true });

    expect(mac.menus[0].label).toBe("ArabicBASIC");
    expect(other.menus[0].label).toBe("File");
    expect(mac.menus.map((m) => m.label)).toEqual(["ArabicBASIC", "File", "Edit", "Run", "View", "Window", "Help"]);
  });

  it("puts Quit in the File menu where there is no application menu", () => {
    setLanguage("en");

    const file = buildMenu({ mac: false, language: "en", files: true, share: true }).menus[0];
    const mac = buildMenu({ mac: true, language: "en", files: true, share: true });

    expect(file.items.some((i) => i.kind === "predefined" && i.item === "quit")).toBe(true);
    expect(mac.menus[1].items.some((i) => i.kind === "predefined" && i.item === "quit")).toBe(false);
  });

  it("offers every action, each id once", () => {
    setLanguage("en");

    const found = ids(all(buildMenu({ mac: false, language: "en", files: true, share: true })));

    expect(new Set(found).size).toBe(found.length);
    expect([...found].sort()).toEqual(Object.values(MENU).sort());
  });

  it("leaves the file menu out where there are no files", () => {
    setLanguage("en");

    const model = buildMenu({ mac: false, language: "en", files: false, share: false });

    expect(model.menus.map((m) => m.label)).not.toContain("File");
    expect(ids(all(model))).not.toContain(MENU.save);
  });

  it("offers the other language, named in its own script", () => {
    setLanguage("en");
    const english = all(buildMenu({ mac: false, language: "en", files: true, share: true }));
    setLanguage("ar");
    const arabic = all(buildMenu({ mac: false, language: "ar", files: true, share: true }));

    const label = (items: MenuItem[]) => items.find((i) => i.kind === "item" && i.id === MENU.language);
    expect(label(english)).toMatchObject({ label: "العربية" });
    expect(label(arabic)).toMatchObject({ label: "English" });
  });

  it("is in the language of the window", () => {
    setLanguage("ar");

    const model = buildMenu({ mac: false, language: "ar", files: true, share: true });

    expect(model.menus[0].label).toBe("ملف");
    setLanguage("en");
  });

  it("starts with Stop switched off, since nothing is running", () => {
    setLanguage("en");

    const stop = all(buildMenu({ mac: false, language: "en", files: true, share: true })).find(
      (i) => i.kind === "item" && i.id === MENU.stop,
    );

    expect(stop).toMatchObject({ enabled: false });
  });

  it("uses accelerators the native menu understands, and none twice", () => {
    setLanguage("en");

    const accelerators = all(buildMenu({ mac: true, language: "en", files: true, share: true })).flatMap((i) =>
      i.kind === "item" && i.accelerator ? [i.accelerator] : [],
    );

    expect(new Set(accelerators).size).toBe(accelerators.length);
    for (const accelerator of accelerators) {
      expect(accelerator).toMatch(/^CmdOrCtrl(\+Shift)?\+[A-Za-z.]+$/);
    }
  });

  it("leaves undo and redo to the editor", () => {
    setLanguage("en");

    const predefined = all(buildMenu({ mac: true, language: "en", files: true, share: true })).flatMap((i) =>
      i.kind === "predefined" ? [i.item] : [],
    );

    expect(predefined).not.toContain("undo");
    expect(predefined).not.toContain("redo");
    expect(predefined).toEqual(expect.arrayContaining(["cut", "copy", "paste", "selectAll"]));
  });

  it("has a Help menu for the guide and the samples folder only when they were installed", () => {
    setLanguage("en");

    const installed = buildMenu({ mac: false, language: "en", files: true, share: true });
    const missing = buildMenu({ mac: false, language: "en", files: true, share: false });

    const help = installed.menus.find((menu) => menu.label === "Help");
    expect(ids(help?.items ?? [])).toEqual([MENU.docs, MENU.samplesFolder]);
    expect(missing.menus.map((menu) => menu.label)).not.toContain("Help");
  });

  it("opens an example from the File menu", () => {
    setLanguage("en");

    const file = buildMenu({ mac: false, language: "en", files: true, share: true }).menus[0];

    expect(ids(file.items)).toContain(MENU.openExample);
  });
});
