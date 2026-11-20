import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, drawSelection, keymap, placeholder } from "@codemirror/view";
import { needsContinuation } from "./continuation";
import { perLineDirection } from "./direction";
import { arabicBasicHighlighting, arabicBasicLanguage } from "./language";

export type InputMode =
  /** Typing a statement to run. */
  | "statement"
  /** A running program asked for input, so what is typed is data, not code. */
  | "answer"
  /** A program is running and has not asked for anything. */
  | "busy";

export interface ReplInputOptions {
  parent: HTMLElement;
  label: string;
  statementPlaceholder: string;
  answerPlaceholder: string;
  /** The user submitted a statement (or a block of them). */
  onSubmit(text: string): void;
  /** The user answered an INPUT prompt. */
  onAnswer(text: string): void;
  onStop(): void;
}

/** The REPL's input line: coloured like the editor, multi-line while a block is unfinished. */
export class ReplInput {
  readonly view: EditorView;

  private mode: InputMode = "statement";
  /** The input had focus when it was locked, so it should get it back when it opens again. */
  private refocus = false;
  private readonly history: string[] = [];
  /** Where in the history the arrow keys are; equal to its length when not browsing. */
  private cursor = 0;
  private draft = "";
  private readonly language = new Compartment();
  private readonly editable = new Compartment();
  private readonly hint = new Compartment();

  constructor(private readonly options: ReplInputOptions) {
    const submit = (): boolean => {
      this.submit();
      return true;
    };

    this.view = new EditorView({
      parent: options.parent,
      state: EditorState.create({
        extensions: [
          drawSelection(),
          history(),
          EditorView.darkTheme.of(true),
          perLineDirection,
          this.language.of(this.languageExtensions("statement")),
          this.editable.of(this.editableExtensions("statement")),
          this.hint.of(placeholder(options.statementPlaceholder)),
          EditorView.contentAttributes.of({ "aria-label": options.label, spellcheck: "false" }),
          keymap.of([
            {
              key: "Enter",
              run: (view) => {
                if (this.mode === "statement" && needsContinuation(view.state.doc.toString())) {
                  return false; // let the default keymap insert the line break
                }
                return submit();
              },
            },
            { key: "Mod-Enter", run: submit },
            { key: "Mod-.", run: () => (options.onStop(), true) },
            { key: "Escape", run: () => (this.clear(), true) },
            { key: "ArrowUp", run: (view) => this.browse(view, -1) },
            { key: "ArrowDown", run: (view) => this.browse(view, 1) },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
        ],
      }),
    });
  }

  private languageExtensions(mode: InputMode): Extension {
    // answers are data, so colouring them as code would mislead
    return mode === "statement" ? [arabicBasicLanguage, arabicBasicHighlighting] : [];
  }

  private editableExtensions(mode: InputMode): Extension {
    return [EditorView.editable.of(mode !== "busy"), EditorState.readOnly.of(mode === "busy")];
  }

  setMode(mode: InputMode): void {
    if (mode === this.mode) {
      return;
    }
    if (mode === "busy") {
      this.refocus = this.refocus || this.view.hasFocus;
    }
    this.mode = mode;
    this.view.dispatch({
      effects: [
        this.language.reconfigure(this.languageExtensions(mode)),
        this.editable.reconfigure(this.editableExtensions(mode)),
        this.hint.reconfigure(
          placeholder(mode === "answer" ? this.options.answerPlaceholder : this.options.statementPlaceholder),
        ),
      ],
    });
    if (mode === "answer" || (mode === "statement" && this.refocus)) {
      this.refocus = false;
      this.view.focus();
    }
  }

  focus(): void {
    this.view.focus();
  }

  private text(): string {
    return this.view.state.doc.toString();
  }

  private clear(): void {
    this.setText("");
    this.cursor = this.history.length;
  }

  private setText(text: string): void {
    this.view.dispatch({
      changes: { from: 0, to: this.view.state.doc.length, insert: text },
      selection: { anchor: text.length },
    });
  }

  private submit(): void {
    if (this.mode === "busy") {
      return;
    }
    const text = this.text();
    if (this.mode === "answer") {
      this.clear();
      this.options.onAnswer(text);
      return;
    }
    if (text.trim() === "") {
      return;
    }
    if (this.history[this.history.length - 1] !== text) {
      this.history.push(text);
    }
    this.cursor = this.history.length;
    this.draft = "";
    this.setText("");
    this.options.onSubmit(text);
  }

  /** Up and down move through the history when the cursor is already at the top or bottom edge. */
  private browse(view: EditorView, direction: -1 | 1): boolean {
    if (this.mode !== "statement") {
      return false;
    }
    const { main } = view.state.selection;
    const atEdge =
      direction < 0
        ? view.state.doc.lineAt(main.head).number === 1
        : view.state.doc.lineAt(main.head).number === view.state.doc.lines;
    if (!main.empty || !atEdge) {
      return false;
    }
    const next = this.cursor + direction;
    if (next < 0 || next > this.history.length) {
      return true;
    }
    if (this.cursor === this.history.length) {
      this.draft = this.text();
    }
    this.cursor = next;
    this.setText(next === this.history.length ? this.draft : this.history[next]);
    return true;
  }
}
