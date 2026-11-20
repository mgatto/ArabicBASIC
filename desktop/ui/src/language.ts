// CodeMirror language support for ArabicBASIC: colouring from the tokenizer.
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { tags } from "@lezer/highlight";
import { nextToken, stringEnd } from "./tokenizer";

interface LineState {
  /** Inside a string that began on an earlier line. */
  inString: boolean;
}

const STYLE_BY_KIND = {
  keyword: "keyword",
  number: "number",
  string: "string",
  comment: "comment",
  identifier: "variableName",
  other: null,
} as const;

/** The language name that is sent to the server as the document's language id. */
export const LANGUAGE_ID = "arabicbasic";

export const arabicBasicLanguage = StreamLanguage.define<LineState>({
  name: LANGUAGE_ID,
  startState: () => ({ inString: false }),
  copyState: (state) => ({ ...state }),
  token(stream, state) {
    const line = stream.string;

    if (state.inString) {
      // continue a string from an earlier line: look for the closing quote on this one
      for (let i = stream.pos; i < line.length; i++) {
        if (line[i] === "\\") {
          i++;
        } else if (line[i] === '"') {
          stream.pos = i + 1;
          state.inString = false;
          return "string";
        }
      }
      stream.skipToEnd();
      return "string";
    }

    if (stream.eatSpace()) {
      return null;
    }

    if (line[stream.pos] === '"') {
      const end = stringEnd(line, stream.pos);
      if (end < 0) {
        state.inString = true;
        stream.skipToEnd();
      } else {
        stream.pos = end;
      }
      return "string";
    }

    const token = nextToken(line, stream.pos);
    if (!token) {
      stream.skipToEnd();
      return null;
    }
    stream.pos = token.end;
    return STYLE_BY_KIND[token.kind];
  },
  languageData: {
    commentTokens: { line: "//" },
    closeBrackets: { brackets: ["(", "[", '"'] },
  },
});

/** Colours come from CSS variables so that the theme lives in one place (styles.css). */
export const arabicBasicHighlighting: Extension = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.keyword, class: "tok-keyword" },
    { tag: tags.number, class: "tok-number" },
    { tag: tags.string, class: "tok-string" },
    { tag: tags.comment, class: "tok-comment" },
    { tag: tags.variableName, class: "tok-name" },
  ]),
);
