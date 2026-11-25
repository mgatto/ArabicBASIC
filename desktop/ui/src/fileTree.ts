import type { DirEntry } from "./host";

export interface FileTreeOptions {
  element: HTMLElement;
  list(path: string): Promise<DirEntry[]>;
  /** The user chose a file. */
  open(path: string, name: string): void;
  /** Words for the places where there is nothing to show, and for a failure. */
  text: { empty: string; failed(reason: string): string };
}

/**
 * The folder the user opened: its `.bas` files and sub-folders, which are read when they are
 * first opened. Each file is a button, so the keyboard and screen readers work.
 */
export class FileTree {
  private current: string | null = null;
  private readonly buttons = new Map<string, HTMLButtonElement>();

  constructor(private readonly options: FileTreeOptions) {
    options.element.setAttribute("role", "tree");
  }

  /** Shows a folder as the root. */
  async show(rootPath: string): Promise<void> {
    this.buttons.clear();
    this.options.element.replaceChildren();
    await this.fill(this.options.element, rootPath);
    this.highlight();
  }

  clear(): void {
    this.buttons.clear();
    this.options.element.replaceChildren();
  }

  /** Marks the file that is open. */
  select(path: string | null): void {
    this.current = path;
    this.highlight();
  }

  private highlight(): void {
    for (const [path, button] of this.buttons) {
      const selected = path === this.current;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-selected", String(selected));
    }
  }

  private async fill(list: HTMLElement, path: string): Promise<void> {
    let entries: DirEntry[];
    try {
      entries = await this.options.list(path);
    } catch (error) {
      list.append(this.note(this.options.text.failed(String(error)), "tree-error"));
      return;
    }
    if (entries.length === 0) {
      list.append(this.note(this.options.text.empty, "tree-empty"));
      return;
    }
    for (const entry of entries) {
      list.append(entry.isDir ? this.folder(entry) : this.file(entry));
    }
  }

  private note(text: string, className: string): HTMLElement {
    const item = document.createElement("div");
    item.className = className;
    item.textContent = text;
    return item;
  }

  private file(entry: DirEntry): HTMLElement {
    const item = document.createElement("div");
    item.setAttribute("role", "treeitem");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tree-file";
    button.textContent = entry.name;
    button.title = entry.path;
    button.dir = "auto";
    button.addEventListener("click", () => this.options.open(entry.path, entry.name));
    this.buttons.set(entry.path, button);
    item.append(button);
    return item;
  }

  private folder(entry: DirEntry): HTMLElement {
    const item = document.createElement("div");
    item.setAttribute("role", "treeitem");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tree-folder";
    button.textContent = entry.name;
    button.title = entry.path;
    button.dir = "auto";
    button.setAttribute("aria-expanded", "false");
    const children = document.createElement("div");
    children.className = "tree-children";
    children.setAttribute("role", "group");
    children.hidden = true;
    let loaded = false;

    button.addEventListener("click", async () => {
      const opening = children.hidden;
      children.hidden = !opening;
      button.setAttribute("aria-expanded", String(opening));
      if (opening && !loaded) {
        loaded = true;
        await this.fill(children, entry.path);
        this.highlight();
      }
    });
    item.append(button, children);
    return item;
  }
}
