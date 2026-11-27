import { describe, expect, it } from "vitest";
import { DocumentController } from "../src/documents";
import type { DirEntry, FileHost, Located, OpenedFile, SaveChoice } from "../src/host";

/** A file system in memory that records what was asked of it. */
class MemoryFiles implements FileHost {
  files = new Map<string, string>();
  folder: Located | null = null;
  pickedFile: OpenedFile | null = null;
  saveAsTo: Located | null = null;
  choice: SaveChoice = "cancel";
  questions: string[] = [];
  failWrites = false;
  failReads = false;
  saveAsCalls: Array<{ suggestedName: string; startIn?: string }> = [];

  async pickFolder() {
    return this.folder;
  }
  async pickFile() {
    return this.pickedFile;
  }
  async saveFileAs(content: string, suggestedName: string, startIn?: string) {
    this.saveAsCalls.push({ suggestedName, startIn });
    if (this.saveAsTo) {
      this.files.set(this.saveAsTo.path, content);
    }
    return this.saveAsTo;
  }
  async listDir(path: string): Promise<DirEntry[]> {
    if (this.folder && path !== this.folder.path) {
      throw new Error("not granted");
    }
    return [];
  }
  async readFile(path: string) {
    if (this.failReads || !this.files.has(path)) {
      throw new Error("cannot read");
    }
    return this.files.get(path) as string;
  }
  async writeFile(path: string, content: string) {
    if (this.failWrites) {
      throw new Error("disk full");
    }
    this.files.set(path, content);
  }
  async askSave(message: string) {
    this.questions.push(message);
    return this.choice;
  }
}

function setup(initial = "") {
  const files = new MemoryFiles();
  let text = initial;
  const shown: Array<{ text: string; path: string | null; name: string }> = [];
  const failures: string[] = [];
  const docs = new DocumentController(
    files,
    {
      getText: () => text,
      show: (t, path, name) => {
        text = t;
        shown.push({ text: t, path, name });
      },
    },
    {
      askSave: async (name) => files.askSave(name),
      failed: (what, reason) => failures.push(`${what}:${reason}`),
    },
    { name: "", text: initial },
  );
  return {
    files,
    docs,
    shown,
    failures,
    type: (t: string) => {
      text = t;
      docs.edited();
    },
    text: () => text,
  };
}

describe("DocumentController", () => {
  it("starts clean and untitled", () => {
    const { docs } = setup("اطبع ١");

    expect(docs.dirty).toBe(false);
    expect(docs.path).toBeNull();
    expect(docs.name).toBe("");
  });

  it("notices an edit, and only tells listeners when the state flips", () => {
    const { docs, type } = setup("a");
    let changes = 0;
    docs.changed.on(() => changes++);

    type("ab");
    type("abc");
    expect(docs.dirty).toBe(true);
    expect(changes).toBe(1);

    type("a");
    expect(docs.dirty).toBe(false);
    expect(changes).toBe(2);
  });

  it("opens a file and shows its text", async () => {
    const { docs, files, shown } = setup();
    files.files.set("/w/a.bas", "اطبع ٢");

    expect(await docs.openPath("/w/a.bas", "a.bas")).toBe(true);

    expect(shown).toEqual([{ text: "اطبع ٢", path: "/w/a.bas", name: "a.bas" }]);
    expect(docs.path).toBe("/w/a.bas");
    expect(docs.dirty).toBe(false);
  });

  it("does nothing when asked to open the file that is already open", async () => {
    const { docs, files, shown } = setup();
    files.files.set("/w/a.bas", "x");
    await docs.openPath("/w/a.bas", "a.bas");

    expect(await docs.openPath("/w/a.bas", "a.bas")).toBe(true);

    expect(shown.length).toBe(1);
  });

  it("reports a file that cannot be read, and keeps what it had", async () => {
    const { docs, files, failures, type, text } = setup("mine");
    type("mine, edited");
    files.choice = "discard";
    files.failReads = true;

    expect(await docs.openPath("/w/a.bas", "a.bas")).toBe(false);

    expect(failures).toEqual(["open:Error: cannot read"]);
    expect(text()).toBe("mine, edited");
    expect(docs.path).toBeNull();
  });

  it("asks before leaving unsaved changes, and stays if the user cancels", async () => {
    const { docs, files, shown, type } = setup();
    files.files.set("/w/a.bas", "x");
    type("edited");
    files.choice = "cancel";

    expect(await docs.openPath("/w/a.bas", "a.bas")).toBe(false);

    expect(files.questions).toEqual([""]);
    expect(shown).toEqual([]);
    expect(docs.dirty).toBe(true);
  });

  it("goes on without saving when the user discards", async () => {
    const { docs, files, type, text } = setup();
    files.files.set("/w/a.bas", "x");
    type("edited");
    files.choice = "discard";

    expect(await docs.openPath("/w/a.bas", "a.bas")).toBe(true);

    expect(text()).toBe("x");
    expect(files.files.get("/w/a.bas")).toBe("x");
  });

  it("saves first when the user asks to, then goes on", async () => {
    const { docs, files, type } = setup();
    files.files.set("/w/a.bas", "old");
    files.files.set("/w/b.bas", "other");
    await docs.openPath("/w/a.bas", "a.bas");
    type("new");
    files.choice = "save";

    expect(await docs.openPath("/w/b.bas", "b.bas")).toBe(true);

    expect(files.files.get("/w/a.bas")).toBe("new");
    expect(docs.path).toBe("/w/b.bas");
  });

  it("does not move on if saving first fails", async () => {
    const { docs, files, type } = setup();
    files.files.set("/w/a.bas", "old");
    files.files.set("/w/b.bas", "other");
    await docs.openPath("/w/a.bas", "a.bas");
    type("new");
    files.choice = "save";
    files.failWrites = true;

    expect(await docs.openPath("/w/b.bas", "b.bas")).toBe(false);

    expect(docs.path).toBe("/w/a.bas");
  });

  it("does not ask when there is nothing to lose", async () => {
    const { docs, files } = setup();
    files.files.set("/w/a.bas", "x");

    await docs.openPath("/w/a.bas", "a.bas");

    expect(files.questions).toEqual([]);
  });

  it("saves in place and clears the mark", async () => {
    const { docs, files, type } = setup();
    files.files.set("/w/a.bas", "old");
    await docs.openPath("/w/a.bas", "a.bas");
    type("new");

    expect(await docs.save()).toBe(true);

    expect(files.files.get("/w/a.bas")).toBe("new");
    expect(docs.dirty).toBe(false);
  });

  it("keeps the mark when saving fails, and says why", async () => {
    const { docs, files, failures, type } = setup();
    files.files.set("/w/a.bas", "old");
    await docs.openPath("/w/a.bas", "a.bas");
    type("new");
    files.failWrites = true;

    expect(await docs.save()).toBe(false);

    expect(docs.dirty).toBe(true);
    expect(failures).toEqual(["save:Error: disk full"]);
  });

  it("asks where to save a document that has no place yet", async () => {
    const { docs, files, shown, type } = setup();
    files.saveAsTo = { path: "/w/new.bas", name: "new.bas" };
    type("اطبع ٣");

    expect(await docs.save()).toBe(true);

    expect(docs.path).toBe("/w/new.bas");
    expect(docs.name).toBe("new.bas");
    expect(docs.dirty).toBe(false);
    expect(files.files.get("/w/new.bas")).toBe("اطبع ٣");
    // the editor moves to the new file so the language server knows it by its new name
    expect(shown.at(-1)).toEqual({ text: "اطبع ٣", path: "/w/new.bas", name: "new.bas" });
  });

  it("offers a name and starts in the open folder", async () => {
    const { docs, files, type } = setup();
    files.folder = { path: "/w", name: "w" };
    files.saveAsTo = null;
    await docs.openFolder();
    type("x");

    await docs.saveAs();

    expect(files.saveAsCalls).toEqual([{ suggestedName: "program.bas", startIn: "/w" }]);
  });

  it("does nothing when the user cancels the save dialog", async () => {
    const { docs, files, type } = setup();
    files.saveAsTo = null;
    type("x");

    expect(await docs.save()).toBe(false);

    expect(docs.dirty).toBe(true);
    expect(docs.path).toBeNull();
  });

  it("saving under another name keeps the text and does not reload it", async () => {
    const { docs, files, shown, type } = setup();
    files.files.set("/w/a.bas", "old");
    await docs.openPath("/w/a.bas", "a.bas");
    type("changed");
    files.saveAsTo = { path: "/w/a.bas", name: "a.bas" };
    const showsBefore = shown.length;

    await docs.saveAs();

    expect(shown.length).toBe(showsBefore); // same file: nothing to reload
    expect(docs.dirty).toBe(false);
  });

  it("starts a new, empty document after asking about changes", async () => {
    const { docs, files, type, text } = setup();
    type("edited");
    files.choice = "discard";

    expect(await docs.newDocument()).toBe(true);

    expect(text()).toBe("");
    expect(docs.path).toBeNull();
    expect(docs.dirty).toBe(false);
  });

  it("opens a file chosen in a dialog", async () => {
    const { docs, files, shown } = setup();
    files.pickedFile = { path: "/x/b.bas", name: "b.bas", content: "اطبع ٤" };

    expect(await docs.openFileDialog()).toBe(true);

    expect(shown.at(-1)).toEqual({ text: "اطبع ٤", path: "/x/b.bas", name: "b.bas" });
  });

  it("does nothing when the open dialog is cancelled", async () => {
    const { docs, files, shown } = setup();
    files.pickedFile = null;

    expect(await docs.openFileDialog()).toBe(false);

    expect(shown).toEqual([]);
  });

  it("remembers the folder the user picked", async () => {
    const { docs, files } = setup();
    files.folder = { path: "/w", name: "w" };

    await docs.openFolder();

    expect(docs.folder).toEqual({ path: "/w", name: "w" });
  });

  it("keeps the old folder when the dialog is cancelled", async () => {
    const { docs, files } = setup();
    files.folder = { path: "/w", name: "w" };
    await docs.openFolder();
    files.folder = null;

    expect(await docs.openFolder()).toBeNull();

    expect(docs.folder).toEqual({ path: "/w", name: "w" });
  });

  it("restores a folder only if the shell still allows it", async () => {
    const { docs, files } = setup();
    files.folder = { path: "/w", name: "w" };

    expect(await docs.restoreFolder({ path: "/w", name: "w" })).toBe(true);
    expect(await docs.restoreFolder({ path: "/elsewhere", name: "e" })).toBe(false);
    expect(docs.folder).toEqual({ path: "/w", name: "w" });
  });

  describe("an example", () => {
    it("opens as an untitled document that keeps the sample's name and is not counted as changed", async () => {
      const { docs, shown } = setup();

      expect(await docs.openExample("HELLO_Ar.bas", "اطبع ١")).toBe(true);

      expect(shown.at(-1)).toEqual({ text: "اطبع ١", path: null, name: "HELLO_Ar.bas" });
      expect(docs.path).toBeNull();
      expect(docs.name).toBe("HELLO_Ar.bas");
      expect(docs.dirty).toBe(false);
    });

    it("asks before throwing away changes, and stays put on Cancel", async () => {
      const { docs, files, type, shown } = setup("a");
      type("ab");
      files.choice = "cancel";

      expect(await docs.openExample("HELLO_Ar.bas", "x")).toBe(false);

      expect(shown).toEqual([]);
      expect(docs.dirty).toBe(true);
    });

    it("asks where to put the copy when it is saved", async () => {
      const { docs, files, type } = setup();
      await docs.openExample("HELLO_Ar.bas", "x");
      type("xy");
      files.saveAsTo = { path: "/mine/HELLO_Ar.bas", name: "HELLO_Ar.bas" };

      expect(await docs.save()).toBe(true);

      expect(files.saveAsCalls).toEqual([{ suggestedName: "HELLO_Ar.bas", startIn: undefined }]);
      expect(files.files.get("/mine/HELLO_Ar.bas")).toBe("xy");
    });
  });

  describe("a read-only folder", () => {
    const samples = { path: "/share/examples", name: "examples" };

    async function openSample(setupResult: ReturnType<typeof setup>) {
      setupResult.files.files.set("/share/examples/a.bas", "اطبع ١");
      setupResult.docs.showReadOnlyFolder(samples);
      await setupResult.docs.openPath("/share/examples/a.bas", "a.bas");
    }

    it("shows the folder", () => {
      const result = setup();
      result.docs.showReadOnlyFolder(samples);

      expect(result.docs.folder).toEqual(samples);
    });

    it("never writes a file in it, and asks where to save a copy instead", async () => {
      const result = setup();
      await openSample(result);
      result.type("changed");
      result.files.saveAsTo = { path: "/mine/a.bas", name: "a.bas" };

      expect(result.docs.readOnly).toBe(true);
      expect(await result.docs.save()).toBe(true);

      expect(result.files.files.get("/share/examples/a.bas")).toBe("اطبع ١");
      expect(result.files.files.get("/mine/a.bas")).toBe("changed");
      expect(result.docs.readOnly).toBe(false);
    });

    it("does not treat a folder whose name merely starts the same as read-only", async () => {
      const result = setup();
      result.docs.showReadOnlyFolder(samples);
      result.files.files.set("/share/examples-mine/a.bas", "x");
      await result.docs.openPath("/share/examples-mine/a.bas", "a.bas");

      expect(result.docs.readOnly).toBe(false);
    });

    it("lets files be saved in place again once the user picks a folder of their own", async () => {
      const result = setup();
      result.docs.showReadOnlyFolder(samples);
      result.files.folder = { path: "/share/examples", name: "examples" };
      await result.docs.openFolder();
      result.files.files.set("/share/examples/a.bas", "x");
      await result.docs.openPath("/share/examples/a.bas", "a.bas");
      result.type("y");

      expect(await result.docs.save()).toBe(true);

      expect(result.files.files.get("/share/examples/a.bas")).toBe("y");
    });
  });
});
