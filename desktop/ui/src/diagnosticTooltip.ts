import { type Diagnostic, forEachDiagnostic } from "@codemirror/lint";
import { type Extension } from "@codemirror/state";
import { type EditorView, hoverTooltip } from "@codemirror/view";
import { firstStrongDirection } from "./direction";

// The lint package shows a problem's message when the pointer rests on the underlined text, but
// it works out which side of a character the pointer is on from a bidirectional span, comparing
// the span's line-relative offsets with a document offset. On every line after the first that
// comparison misses, and the message never appears over right-to-left text. This does the same
// job without needing the side: the pointer is over the problem if its position is in the range.

function describe(view: EditorView, diagnostics: readonly Diagnostic[]): HTMLElement {
  const list = document.createElement("ul");
  list.className = "diagnostic-tooltip";
  const base = getComputedStyle(view.dom).direction === "rtl" ? "rtl" : "ltr";
  for (const diagnostic of diagnostics) {
    const item = document.createElement("li");
    item.className = `cm-diagnostic cm-diagnostic-${diagnostic.severity}`;
    item.dir = firstStrongDirection(diagnostic.message, base);
    item.textContent = diagnostic.message;
    list.append(item);
  }
  return list;
}

/** Shows the message of the problem under the pointer. */
export const diagnosticTooltip: Extension = hoverTooltip((view, pos) => {
  const found: Diagnostic[] = [];
  let start = pos;
  let end = pos;
  forEachDiagnostic(view.state, (diagnostic, from, to) => {
    if (pos >= from && pos <= to) {
      found.push(diagnostic);
      start = found.length === 1 ? from : Math.min(start, from);
      end = found.length === 1 ? to : Math.max(end, to);
    }
  });
  if (found.length === 0) {
    return null;
  }
  return { pos: start, end, above: true, create: () => ({ dom: describe(view, found) }) };
});
