import { Emitter } from "./emitter";
import type { SessionRange } from "./session";

export type EntryKind =
  /** What the user ran: a line typed in the REPL, or a notice that a file started. */
  | "input"
  /** What the program printed. */
  | "output"
  | "error"
  | "debug"
  /** Notices from the app itself ("stopped", "connection lost"). */
  | "info";

export interface Entry {
  kind: EntryKind;
  text: string;
  /** For errors: where in the program the problem is, and the text that range refers to. */
  range?: SessionRange;
  source?: string;
}

const MAX_ENTRIES = 5000;

/**
 * The scrolling record of a session. Program output arrives in pieces that need not end at a line
 * break (PRINT with `;`, or an INPUT prompt), so the last line stays open until a break arrives,
 * and what the user types in answer is appended to it, as in a terminal.
 */
export class ReplLog {
  readonly entries: Entry[] = [];
  /** Fires with the index of an entry that was added or changed. */
  readonly changed = new Emitter<number>();
  /** Fires with how many entries were removed from the front, when the log is trimmed. */
  readonly trimmed = new Emitter<number>();
  readonly cleared = new Emitter<void>();

  private open = false;

  /** Whether the last line is still waiting for the rest of its text. */
  get hasOpenLine(): boolean {
    return this.open;
  }

  appendOutput(text: string): void {
    const parts = text.split("\n");
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      if (last && part === "") {
        return;
      }
      if (this.open) {
        this.extend(part);
      } else {
        this.add({ kind: "output", text: part });
      }
      this.open = last;
    });
    this.trim();
  }

  /** The user's answer to an INPUT prompt, written after the prompt. */
  appendAnswer(text: string): void {
    if (this.open) {
      this.extend(text);
      this.open = false;
    } else {
      this.add({ kind: "output", text });
    }
    this.trim();
  }

  /** Ends the open line, if any, so that what comes next starts on a new one. */
  closeLine(): void {
    this.open = false;
  }

  addInput(text: string): void {
    this.addClosed({ kind: "input", text });
  }

  addError(text: string, range?: SessionRange, source?: string): void {
    this.addClosed({ kind: "error", text, range, source });
  }

  addDebug(text: string): void {
    this.addClosed({ kind: "debug", text });
  }

  addInfo(text: string): void {
    this.addClosed({ kind: "info", text });
  }

  clear(): void {
    this.entries.length = 0;
    this.open = false;
    this.cleared.emit();
  }

  private addClosed(entry: Entry): void {
    this.open = false;
    this.add(entry);
    this.trim();
  }

  private add(entry: Entry): void {
    this.entries.push(entry);
    this.changed.emit(this.entries.length - 1);
  }

  private extend(text: string): void {
    const index = this.entries.length - 1;
    this.entries[index].text += text;
    this.changed.emit(index);
  }

  private trim(): void {
    const excess = this.entries.length - MAX_ENTRIES;
    if (excess > 0) {
      this.entries.splice(0, excess);
      this.trimmed.emit(excess);
    }
  }
}
