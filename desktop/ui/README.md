# ArabicBASIC web UI

The editor and REPL panel of the desktop app. It is a plain web app (Vite + TypeScript) with no
knowledge of the shell that hosts it: everything it needs from the outside goes through the
`Adapter` in `src/adapter.ts`.

```text
src/
  adapter.ts            the only seam: two message channels (language server, session)
  websocketAdapter.ts   Adapter for the dev relay (browser development)
  jsonrpc.ts            JSON-RPC over a channel (requests, notifications, errors)
  session.ts            the interpreter session: run / input / stop / reset, and its events
  lsp.ts                language-server client: connect, reconnect, CodeMirror extensions
  editor.ts             the program editor
  direction.ts          per-line text direction (first strong character)
  tokenizer.ts          colouring that matches the ANTLR lexer
  language.ts           CodeMirror language + highlight classes
  replInput.ts, replLog.ts, replView.ts, continuation.ts   the REPL panel
  positions.ts          maps interpreter error ranges onto the editor's text
  i18n.ts, locales/     Arabic and English interface text
  generated/keywords.ts generated from the lexer grammar (npm run gen:keywords)
relay/                  dev relay: WebSocket <-> the real `arabicbasic lsp` / `session` processes
test/                   unit tests (vitest); test/integration/ drives the real interpreter
e2e/                    end-to-end tests in a real Chrome (Playwright)
```

## Commands

Node 22 or newer. Build the interpreter first (`mvn -DskipTests package` in the repo root); the relay
and the integration tests use `target/arabicbasic` (native) if it exists, else the fat JAR, else
whatever `ARABICBASIC` names (a command line).

| Task | Command |
|------|---------|
| Install | `npm ci` |
| Develop in a browser | `npm run dev` (serves the page and the relay on `http://127.0.0.1:5173`) |
| Type check | `npm run typecheck` |
| Unit + integration tests | `npm test` (integration suites skip themselves if nothing is built) |
| Unit tests only | `npm run test:unit` |
| End-to-end tests | `npm run e2e` (needs Chrome, or set `CHROME_PATH`; screenshots go to `e2e/screenshots/`) |
| Production build | `npm run build` (output in `dist/`) |
| Regenerate the keyword list | `npm run gen:keywords` (a test fails if it is stale) |

## Design notes

- **Direction.** The window follows the interface language (`ar` gives `dir="rtl"`, `en` gives
  `dir="ltr"`). Inside the editor and the REPL every line takes the direction of its first strong
  character, so an Arabic statement starts at the right edge in either window. The direction is set
  explicitly on each line rather than with `dir="auto"` so CodeMirror can read it for cursor
  movement. No directional marks are ever inserted into the text.
- **Colouring** comes from `tokenizer.ts`, which mirrors the lexer so it is instant. The language
  server also offers semantic tokens, but `@codemirror/lsp-client` does not use them.
  `test/integration/lsp.test.ts` compares the tokenizer with the server's classification on
  snippets and on every `examples/*_Ar.bas`, so the two cannot drift apart unnoticed.
- **Problems under the pointer.** The lint package's own tooltip never appears over right-to-left
  text after the first line (it compares line-relative bidi offsets with document offsets), so
  `diagnosticTooltip.ts` does the job from the document position.
- **Error ranges** from the interpreter count lines by `\n` and columns in code points, over the text
  after directional marks were removed. `positions.ts` converts them to offsets in what the editor
  holds.
- **Security of the relay.** It starts programs on this machine, so it listens on loopback only and
  rejects any browser origin that is not local. It is a development tool; the desktop shell replaces
  it.
