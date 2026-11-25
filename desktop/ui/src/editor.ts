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
  /** The document's URI for the language server. */
  uri: string;
  /** What the editor is for, read out by screen readers. */
  label: string;
  /** The extensions that connect a document to the language server. */
  languageServer: (uri: string) => Extension;
  onRun?: () => void;
  onChange?: (doc: string) => void;
}

export interface EditorHandle {
  view: EditorView;
  /** Shows another document: a fresh state, so undo does not reach into the previous one. */
  load(doc: string, uri: string): void;
}

/** The program editor: colouring, per-line direction, and the language server. */
export function createEditor(options: EditorOptions): EditorHandle {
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

  const stateFor = (doc: string, uri: string): EditorState =>
    EditorState.create({
      doc,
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
        options.languageServer(uri),
      ],
    });

  const view = new EditorView({ parent: options.parent, state: stateFor(options.doc, options.uri) });
  return {
    view,
    load(doc, uri) {
      view.setState(stateFor(doc, uri));
      view.focus();
    },
  };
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
