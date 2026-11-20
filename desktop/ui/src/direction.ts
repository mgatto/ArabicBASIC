// Per-line text direction. Each line takes the direction of its first strong character (what
// `dir="auto"` does), so an Arabic statement starts at the right edge and a line that begins in
// Latin script starts at the left, whatever the language of the window. Setting the direction
// explicitly rather than with `dir="auto"` keeps it identical in every browser engine, and gives
// CodeMirror a computed `direction` to read for cursor movement and selection.
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

export type Direction = "rtl" | "ltr";

const STRONG_RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
const LETTER = /\p{L}/u;
const MARK = /\p{M}/u;

/**
 * The direction of the first strong character of {@code text}, or {@code fallback} if it has none
 * (empty lines, and lines of digits, operators and spaces).
 */
export function firstStrongDirection(text: string, fallback: Direction): Direction {
  for (const ch of text) {
    if (STRONG_RTL.test(ch)) {
      // Arabic-script digits and marks are script members but not strong letters.
      if (LETTER.test(ch) && !MARK.test(ch)) {
        return "rtl";
      }
    } else if (LETTER.test(ch)) {
      return "ltr";
    }
  }
  return fallback;
}

function buildDecorations(view: EditorView, fallback: Direction): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  let last = -1;
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = view.state.doc.lineAt(pos);
      if (line.from > last) {
        builder.add(
          line.from,
          line.from,
          Decoration.line({ attributes: { dir: firstStrongDirection(line.text, fallback) } }),
        );
        last = line.from;
      }
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

const lineDirections = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    /** The window's direction, for lines with no letter. The view itself has not measured yet. */
    private readonly fallback: Direction;

    constructor(view: EditorView) {
      this.fallback = getComputedStyle(view.dom).direction === "rtl" ? "rtl" : "ltr";
      this.decorations = buildDecorations(view, this.fallback);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDecorations(update.view, this.fallback);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/** Gives every line the direction of its first strong character. */
export const perLineDirection = [EditorView.perLineTextDirection.of(true), lineDirections];
