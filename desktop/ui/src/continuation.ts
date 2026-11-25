import { stringEnd, tokenize } from "./tokenizer";

const IF = new Set(["اذا", "إذا"]);
const THEN = "ثم";
const END_IF = "ختام اذا";
const FOR = "لكل";
const NEXT = /^التالي/;
const WHILE = "طالما";
const END_WHILE = "ختام طالما";

/**
 * Whether the text is an unfinished block, so a REPL should keep reading lines instead of running
 * it: an `IF … THEN` that ends its line, a `FOR` or `WHILE` that is not closed yet, or a string
 * that is still open.
 */
export function needsContinuation(text: string): boolean {
  const tokens = tokenize(text);
  const last = tokens[tokens.length - 1];
  if (last?.kind === "string" && stringEnd(text, last.start) < 0) {
    return true;
  }

  const lineOf = (offset: number): number => {
    let line = 0;
    for (let i = 0; i < offset; i++) {
      if (text[i] === "\n") {
        line++;
      }
    }
    return line;
  };

  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.kind !== "keyword") {
      continue;
    }
    const word = text.slice(token.start, token.end);
    if (IF.has(word)) {
      // a block only if the THEN that belongs to it is the last thing on its line
      const then = tokens.slice(i + 1).findIndex((t) => text.slice(t.start, t.end) === THEN);
      if (then >= 0) {
        const thenIndex = i + 1 + then;
        const after = tokens[thenIndex + 1];
        if (!after || lineOf(after.start) !== lineOf(tokens[thenIndex].start)) {
          depth++;
        }
      }
    } else if (word === END_IF || word === END_WHILE || NEXT.test(word)) {
      depth = Math.max(0, depth - 1);
    } else if (word === FOR || word === WHILE) {
      depth++;
    }
  }
  return depth > 0;
}
