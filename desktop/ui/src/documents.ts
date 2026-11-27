import { Emitter } from "./emitter";
import type { DirEntry, FileHost, Located, SaveChoice } from "./host";

export interface DocumentHooks {
  /** The text in the editor now. */
  getText(): string;
  /** Replaces the editor's content with another document. */
  show(text: string, path: string | null, name: string): void;
}

export interface DocumentDialogs {
  /** "Save changes to X?" */
  askSave(name: string): Promise<SaveChoice>;
  /** Something went wrong with a file; tell the user. */
  failed(what: "open" | "save" | "folder", reason: string): void;
}

/**
 * Which document is open, where it lives, and whether it has changes that are not saved. It does
 * the sequencing (ask before discarding, save before moving on) and leaves how things look to the
 * page.
 */
export class DocumentController {
  /** Fires when the file, the folder or the unsaved state changed. */
  readonly changed = new Emitter<void>();

  private filePath: string | null = null;
  private fileName: string;
  private folderInfo: Located | null = null;
  /** The folder is one the app offers (the installed samples): its files cannot be saved in place. */
  private folderReadOnly = false;
  private savedText: string;
  private lastDirty = false;

  constructor(
    private readonly files: FileHost,
    private readonly hooks: DocumentHooks,
    private readonly dialogs: DocumentDialogs,
    initial: { name: string; text: string },
  ) {
    this.fileName = initial.name;
    this.savedText = initial.text;
  }

  get path(): string | null {
    return this.filePath;
  }

  get name(): string {
    return this.fileName;
  }

  get folder(): Located | null {
    return this.folderInfo;
  }

  /** The open file lives in a folder that cannot be written, so saving it must ask for a new place. */
  get readOnly(): boolean {
    const folder = this.folderInfo;
    if (!this.folderReadOnly || folder === null || this.filePath === null) {
      return false;
    }
    return this.filePath.startsWith(folder.path) && /[\\/]/.test(this.filePath.charAt(folder.path.length));
  }

  get dirty(): boolean {
    return this.hooks.getText() !== this.savedText;
  }

  /** The editor's text changed: tell listeners if that changed whether there is anything to save. */
  edited(): void {
    const dirty = this.dirty;
    if (dirty !== this.lastDirty) {
      this.lastDirty = dirty;
      this.changed.emit();
    }
  }

  private update(): void {
    this.lastDirty = this.dirty;
    this.changed.emit();
  }

  /** Makes sure unsaved changes are saved or given up; false if the user changed their mind. */
  async confirmDiscard(): Promise<boolean> {
    if (!this.dirty) {
      return true;
    }
    const choice = await this.dialogs.askSave(this.fileName);
    if (choice === "cancel") {
      return false;
    }
    return choice === "discard" ? true : this.save();
  }

  async newDocument(): Promise<boolean> {
    if (!(await this.confirmDiscard())) {
      return false;
    }
    this.filePath = null;
    this.fileName = "";
    this.savedText = "";
    this.hooks.show("", null, "");
    this.update();
    return true;
  }

  async openFolder(): Promise<Located | null> {
    try {
      const folder = await this.files.pickFolder();
      if (folder) {
        this.folderInfo = folder;
        this.folderReadOnly = false;
        this.changed.emit();
      }
      return folder;
    } catch (error) {
      this.dialogs.failed("folder", String(error));
      return null;
    }
  }

  /** Shows a folder the app offers, such as the installed samples, which cannot be written. */
  showReadOnlyFolder(folder: Located): void {
    this.folderInfo = folder;
    this.folderReadOnly = true;
    this.changed.emit();
  }

  /**
   * Opens a sample program as a new document with no place yet: it keeps the sample's name, is not
   * counted as changed, and saving it asks where to put the copy.
   */
  async openExample(name: string, text: string): Promise<boolean> {
    if (!(await this.confirmDiscard())) {
      return false;
    }
    this.filePath = null;
    this.fileName = name;
    this.savedText = text;
    this.hooks.show(text, null, name);
    this.update();
    return true;
  }

  /** Shows the folder again after a reload, if the shell still lets us. */
  async restoreFolder(folder: Located): Promise<boolean> {
    try {
      await this.files.listDir(folder.path);
    } catch {
      return false;
    }
    this.folderInfo = folder;
    this.folderReadOnly = false;
    this.changed.emit();
    return true;
  }

  async listFolder(path: string): Promise<DirEntry[]> {
    return this.files.listDir(path);
  }

  async openPath(path: string, name: string): Promise<boolean> {
    if (path === this.filePath) {
      return true;
    }
    if (!(await this.confirmDiscard())) {
      return false;
    }
    try {
      const text = await this.files.readFile(path);
      this.load(path, name, text);
      return true;
    } catch (error) {
      this.dialogs.failed("open", String(error));
      return false;
    }
  }

  async openFileDialog(): Promise<boolean> {
    if (!(await this.confirmDiscard())) {
      return false;
    }
    try {
      const file = await this.files.pickFile();
      if (!file) {
        return false;
      }
      this.load(file.path, file.name, file.content);
      return true;
    } catch (error) {
      this.dialogs.failed("open", String(error));
      return false;
    }
  }

  private load(path: string, name: string, text: string): void {
    this.filePath = path;
    this.fileName = name;
    this.savedText = text;
    this.hooks.show(text, path, name);
    this.update();
  }

  /** Saves where the file lives, or asks where if it has no place yet. */
  async save(): Promise<boolean> {
    if (this.filePath === null || this.readOnly) {
      return this.saveAs();
    }
    const text = this.hooks.getText();
    try {
      await this.files.writeFile(this.filePath, text);
      this.savedText = text;
      this.update();
      return true;
    } catch (error) {
      this.dialogs.failed("save", String(error));
      return false;
    }
  }

  async saveAs(): Promise<boolean> {
    const text = this.hooks.getText();
    try {
      const saved = await this.files.saveFileAs(
        text,
        this.fileName || "program.bas",
        this.folderInfo?.path,
      );
      if (!saved) {
        return false;
      }
      this.savedText = text;
      const moved = this.filePath !== saved.path;
      this.filePath = saved.path;
      this.fileName = saved.name;
      if (moved) {
        this.hooks.show(text, saved.path, saved.name);
      }
      this.update();
      return true;
    } catch (error) {
      this.dialogs.failed("save", String(error));
      return false;
    }
  }
}
