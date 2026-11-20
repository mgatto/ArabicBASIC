import { firstStrongDirection } from "./direction";
import type { Entry, ReplLog } from "./replLog";

export interface ReplViewOptions {
  log: ReplLog;
  element: HTMLElement;
  /** Direction of the window, for lines that have no strong character. */
  baseDirection: "rtl" | "ltr";
  /** Called when the user activates an error that points into the editor. */
  onJumpToError(entry: Entry): void;
  jumpTitle: string;
}

/** Draws a {@link ReplLog} as lines of text, each reading in the direction of its first letter. */
export class ReplView {
  private readonly lines: HTMLElement[] = [];

  constructor(private readonly options: ReplViewOptions) {
    const { log, element } = options;
    element.setAttribute("role", "log");
    element.setAttribute("aria-live", "polite");

    log.changed.on((index) => this.render(index));
    log.trimmed.on((count) => {
      for (const line of this.lines.splice(0, count)) {
        line.remove();
      }
    });
    log.cleared.on(() => {
      for (const line of this.lines.splice(0)) {
        line.remove();
      }
    });
  }

  private render(index: number): void {
    const { log, element } = this.options;
    const entry = log.entries[index];
    let line = this.lines[index];
    const scrolledToEnd = element.scrollHeight - element.scrollTop - element.clientHeight < 24;

    if (!line) {
      line = document.createElement("div");
      line.className = `repl-line entry-${entry.kind}`;
      this.lines[index] = line;
      element.append(line);
    }

    // an empty line still needs a height
    line.textContent = entry.text === "" ? "\u200B" : entry.text;
    line.dir = firstStrongDirection(entry.text, this.options.baseDirection);

    if (entry.kind === "error" && entry.range && entry.source !== undefined) {
      line.classList.add("repl-jumpable");
      line.tabIndex = 0;
      line.title = this.options.jumpTitle;
      line.onclick = () => this.options.onJumpToError(entry);
      line.onkeydown = (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          this.options.onJumpToError(entry);
        }
      };
    }

    if (scrolledToEnd) {
      element.scrollTop = element.scrollHeight;
    }
  }
}
