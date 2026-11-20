import { closeBrackets } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { lintGutter } from "@codemirror/lint";
import { EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { diagnosticTooltip } from "./diagnosticTooltip";
import { perLineDirection } from "./direction";
import { arabicBasicHighlighting, arabicBasicLanguage } from "./language";

export interface EditorOptions {
  parent: HTMLElement;
  doc: string;
  /** What the editor is for, read out by screen readers. */
  label: string;
  /** Extra extensions, such as the language-server plugin. */
  extensions?: Extension[];
  onRun?: () => void;
  onChange?: (doc: string) => void;
}

/** The program editor: colouring, per-line direction, and (through extensions) the language server. */
export function createEditor(options: EditorOptions): EditorView {
  const runKeys = options.onRun
    ? [
        {
          key: "Mod-Enter",
          run: () => {
            options.onRun?.();
            return true;
          },
        },
      ]
    : [];

  return new EditorView({
    parent: options.parent,
    state: EditorState.create({
      doc: options.doc,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        closeBrackets(),
        // the language server pushes the diagnostics; the gutter shows markers for them
        lintGutter(),
        diagnosticTooltip,
        // the page is dark: this makes CodeMirror use its dark defaults, which the theme builds on
        EditorView.darkTheme.of(true),
        perLineDirection,
        arabicBasicLanguage,
        arabicBasicHighlighting,
        EditorView.contentAttributes.of({ "aria-label": options.label, spellcheck: "false" }),
        keymap.of([...runKeys, ...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            options.onChange?.(update.state.doc.toString());
          }
        }),
        ...(options.extensions ?? []),
      ],
    }),
  });
}

/** Selects a range and brings it into view; used to show where an error is. */
export function revealRange(view: EditorView, from: number, to: number): void {
  const length = view.state.doc.length;
  const start = Math.min(from, length);
  view.dispatch({
    selection: { anchor: start, head: Math.min(Math.max(to, start), length) },
    effects: EditorView.scrollIntoView(start, { y: "center" }),
  });
  view.focus();
}
