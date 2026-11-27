// What the page needs from the program that hosts it, beyond the two message channels of an
// Adapter. The desktop shell provides all of it; a browser tab (development) provides only the
// channels, and the page then hides what needs files or a window.
import type { Adapter } from "./adapter";

/** A folder or file the user picked or saved, as the shell names it. */
export interface Located {
  path: string;
  name: string;
}

export interface OpenedFile extends Located {
  content: string;
}

export interface DirEntry {
  name: string;
  path: string;
  isDir: boolean;
}

export type SaveChoice = "save" | "discard" | "cancel";

/** Files the user has chosen. A host never lets the page name a path it was not given. */
export interface FileHost {
  pickFolder(): Promise<Located | null>;
  pickFile(): Promise<OpenedFile | null>;
  /** Asks where to save, writes, and returns where it went (or null if the user cancelled). */
  saveFileAs(content: string, suggestedName: string, startIn?: string): Promise<Located | null>;
  /** The sub-folders and `.bas` files of a folder the user opened. */
  listDir(path: string): Promise<DirEntry[]>;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  askSave(message: string, labels: { save: string; discard: string; cancel: string }): Promise<SaveChoice>;
}

/** What the installer put next to the app: the user guide and the sample programs. */
export interface ShareHost {
  /** Opens the user guide in the web browser; false when this copy of the app has no guide. */
  openDocumentation(): Promise<boolean>;
  /**
   * Opens the installed samples as a folder the page may read but not change; null when this copy of
   * the app has none.
   */
  openSamplesFolder(): Promise<Located | null>;
}

export type MenuItem =
  | { kind: "item"; id: string; label: string; accelerator?: string; enabled?: boolean }
  | { kind: "separator" }
  | { kind: "predefined"; item: PredefinedItem; label?: string };

export type PredefinedItem =
  | "cut"
  | "copy"
  | "paste"
  | "selectAll"
  | "minimize"
  | "closeWindow"
  | "hide"
  | "hideOthers"
  | "showAll"
  | "quit";

export interface MenuModel {
  menus: Array<{ label: string; items: MenuItem[] }>;
}

/** The window the page lives in. */
export interface WindowHost {
  setMenu(model: MenuModel): Promise<void>;
  setMenuEnabled(id: string, enabled: boolean): void;
  /** @return a function that stops listening */
  onMenu(handler: (id: string) => void): () => void;
  setTitle(title: string): void;
  /** The user asked to close the window or quit; call {@link quit} to go ahead. */
  onCloseRequested(handler: () => void): void;
  /** Tells the shell the page handles close requests; before this the window just closes. */
  ready(): Promise<void>;
  quit(): Promise<void>;
}

export interface Host {
  adapter: Adapter;
  /** Null in a browser tab. */
  files: FileHost | null;
  /** Null in a browser tab. */
  window: WindowHost | null;
  /** Null in a browser tab. */
  share: ShareHost | null;
}
