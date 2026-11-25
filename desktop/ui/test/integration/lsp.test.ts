import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { KEYWORDS } from "../../src/generated/keywords";
import { JsonRpcConnection } from "../../src/jsonrpc";
import { type TokenKind, tokenize } from "../../src/tokenizer";
import { COMMAND, type RunningRelay, startRelay } from "./support";

const here = dirname(fileURLToPath(import.meta.url));
const EXAMPLES = resolve(here, "../../../../examples");

// the order of SemanticTokenEncoder.TYPES on the Java side
const SERVER_TYPES = ["keyword", "number", "string", "comment", "variable", "function", "parameter"];

interface Row {
  line: number;
  character: number;
  length: number;
  kind: TokenKind;
}

describe.skipIf(!COMMAND)("language server through the relay", () => {
  let relay: RunningRelay;
  let rpc: JsonRpcConnection;
  let version = 0;
  const diagnostics = new Map<string, any[]>();
  const waiting: Array<() => void> = [];

  beforeAll(async () => {
    relay = await startRelay();
    rpc = new JsonRpcConnection(await relay.adapter.openLanguageServer({ locale: "en" }));
    rpc.onNotification("textDocument/publishDiagnostics", (params) => {
      diagnostics.set(params.uri, params.diagnostics);
      waiting.splice(0).forEach((resume) => resume());
    });
    await rpc.request("initialize", { processId: null, rootUri: null, capabilities: {} });
    rpc.notify("initialized", {});
  });

  afterAll(async () => {
    rpc.notify("exit");
    await relay.close();
  });

  /** Opens a document and waits for the diagnostics the server publishes for it. */
  async function open(text: string, uri = `file:///t${++version}.bas`): Promise<string> {
    const published = new Promise<void>((resolve) => waiting.push(resolve));
    rpc.notify("textDocument/didOpen", {
      textDocument: { uri, languageId: "arabicbasic", version: 1, text },
    });
    await published;
    return uri;
  }

  /** The server's own classification of a document, as rows of (line, character, length, kind). */
  async function serverTokens(uri: string): Promise<Row[]> {
    const result = await rpc.request<{ data: number[] }>("textDocument/semanticTokens/full", {
      textDocument: { uri },
    });
    const rows: Row[] = [];
    let line = 0;
    let character = 0;
    for (let i = 0; i < result.data.length; i += 5) {
      line += result.data[i];
      character = result.data[i] === 0 ? character + result.data[i + 1] : result.data[i + 1];
      const type = SERVER_TYPES[result.data[i + 3]];
      const kind: TokenKind = ["variable", "function", "parameter"].includes(type)
        ? "identifier"
        : (type as TokenKind);
      rows.push({ line, character, length: result.data[i + 2], kind });
    }
    return rows;
  }

  /** Our tokenizer's view, cut per line without the line breaks, as the server reports it. */
  function clientTokens(text: string): Row[] {
    const lineStarts = [0];
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "\n") {
        lineStarts.push(i + 1);
      }
    }
    const rows: Row[] = [];
    for (const token of tokenize(text)) {
      if (token.kind === "other") {
        continue;
      }
      let cursor = token.start;
      while (cursor < token.end) {
        let line = lineStarts.findLastIndex((start) => start <= cursor);
        const lineEnd = line + 1 < lineStarts.length ? lineStarts[line + 1] - 1 : text.length;
        const segmentEnd = Math.min(token.end, lineEnd);
        if (segmentEnd > cursor) {
          rows.push({ line, character: cursor - lineStarts[line], length: segmentEnd - cursor, kind: token.kind });
          cursor = segmentEnd;
        } else {
          cursor = lineStarts[++line] ?? token.end;
        }
      }
    }
    return rows;
  }

  const SNIPPETS: Record<string, string> = {
    assignment: "صار ن = ٦\nاطبع ن + ١\n",
    "two-word keywords": "اذا ن < ٣ ثم\n  اطبع ١\nوإلا اذا ن = ٥ ثم\n  اطبع ٢\nوإلا\n  اطبع ٣\nختام اذا\n",
    loops: "لكل ص = ٠ حتى ٣ درجة = ١\n  اطبع ص\nص التالي\nطالما ن < ١\n  صار ن = ١\nختام طالما\n",
    functions: "دالة مكعب(أ) = أ ^ ٣\nصار س = اجري مكعب(٣)\nاجري مكعب(٢)\nاطبع ABS(-٢) + SQR(٤)\n",
    stacks: "صار س = مكدس()\nاطبع ادفع(س, ١)\nاطبع فارغ؟(س)\nاطبع فارغة؟(س)\nاطبع اسحب(س)\n",
    "string functions": 'صار ص = "نص"\nاطبع LEN(ص), LEFT(ص, ١), MID(ص, ١)\n',
    comments: "// تعليق\nصار ن = ١ // آخر السطر\n// comment in English\n",
    "strings with escapes and emoji": 'اطبع "a\\"b" , "😀" , "أ\u200Fب"\n',
    "multi-line string": 'اطبع "سطر\nثان"\nاطبع ١\n',
    numbers: "اطبع ٠\nاطبع ١٢٣\nاطبع 12\nاطبع 10\nاطبع ٣٠\nاطبع 1.5\nاطبع ١٫٥\nاطبع 05\nاطبع ٠٥\nاطبع ٣،٥\nاطبع 1,5\nاطبع 100\n",
    "names that start like keywords": "صار اطبعس = ١\nصار صارم = ٢\nاطبع اطبعس + صارم\n",
    "digits and underscores in names": "صار س١_ب = ٣\nاطبع س١_ب\n",
    "marks around operators": "صار ن \u200F=\u200E ٦\nاطبع ن \u200F+\u200E ١\n",
    booleans: "صار ص = صحيح\nاذا ليس ص او خطأ ثم اطبع ص\n",
    arrays: "صار ق = مصفوفة(٣)\nق[٠] = ٥\nاطبع ق[٠]\n",
    "variants of spelling": "إذا ن ثم اطبع ١\nإطبع ٢\nأدخل ك\n",
    "mod and comparisons": "اطبع ٧ MOD ٣\nاذا أ <= ب ثم اطبع ١\nاذا أ <> ب ثم اطبع ٢\n",
    "no final line break": "اطبع ١",
    empty: "",
  };

  for (const [name, text] of Object.entries(SNIPPETS)) {
    it(`colours ${name} the way the server does`, async () => {
      const uri = await open(text);

      expect(clientTokens(text)).toEqual(await serverTokens(uri));
    });
  }

  it("colours every Arabic example program the way the server does", async () => {
    const files = readdirSync(EXAMPLES).filter((name) => /_Ar\.bas$/.test(name));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const text = readFileSync(resolve(EXAMPLES, file), "utf8");
      const uri = await open(text);

      expect(clientTokens(text), file).toEqual(await serverTokens(uri));
    }
  });

  it("offers exactly the keywords the grammar has", async () => {
    const uri = await open("\n");
    const result = await rpc.request<{ items: Array<{ label: string; kind: number }> }>(
      "textDocument/completion",
      { textDocument: { uri }, position: { line: 0, character: 0 } },
    );

    // CompletionItemKind: Function = 3, Keyword = 14
    const offered = result.items.filter((item) => item.kind === 14 || item.kind === 3).map((item) => item.label);
    // keywords whose lexer rules have no literal, and the MOD operator, are added by hand on the server
    const expected = [...KEYWORDS, "التالي", "فارغ؟", "MOD"];

    expect([...offered].sort()).toEqual([...expected].sort());
  });

  it("publishes diagnostics with the ranges the editor needs", async () => {
    const uri = await open("صار ن = ٦\nاطبع ن + س\n");

    expect(diagnostics.get(uri)).toEqual([
      expect.objectContaining({
        severity: 2,
        range: { start: { line: 1, character: 9 }, end: { line: 1, character: 10 } },
      }),
    ]);
  });
});
