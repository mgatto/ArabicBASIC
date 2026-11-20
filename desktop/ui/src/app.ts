import type { EditorView } from "@codemirror/view";
import type { Adapter } from "./adapter";
import { createEditor, revealRange } from "./editor";
import { type Language, LANGUAGES, applyToDocument, directionOf, setLanguage, t } from "./i18n";
import { LanguageServer, type LspState } from "./lsp";
import { rangeToOffsets } from "./positions";
import { ReplInput, type InputMode } from "./replInput";
import { type Entry, ReplLog } from "./replLog";
import { ReplView } from "./replView";
import { ConnectionClosedError } from "./jsonrpc";
import { Session, type SessionState } from "./session";
import { loadDraft, saveDraft, saveLanguage } from "./storage";

/** A short program to start from, in the language it is written in. */
const SAMPLE_PROGRAM = `// مرحباً بك في ArabicBASIC
لكل ص = ١ حتى ٥
    اطبع ص * ص
ص التالي
`;

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const RUN_KEY = IS_MAC ? "⌘↩" : "Ctrl+Enter";
const STOP_KEY = IS_MAC ? "⌘." : "Ctrl+.";

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function button(label: string, title: string, onClick: () => void): HTMLButtonElement {
  const node = element("button", undefined, label);
  node.type = "button";
  node.title = title;
  node.addEventListener("click", onClick);
  return node;
}

/** Builds the window and connects it to the interpreter and the language server. */
export async function startApp(root: HTMLElement, adapter: Adapter, language: Language): Promise<void> {
  setLanguage(language);
  applyToDocument(language, document.documentElement);
  document.title = t("app.title");
  const baseDirection = directionOf(language);

  // ---- layout -------------------------------------------------------------------------------
  const toolbar = element("header", "toolbar");
  const title = element("h1", undefined, t("app.title"));
  title.dir = "ltr"; // a product name in Latin script
  const runButton = button(t("toolbar.run"), t("toolbar.run.title", RUN_KEY), () => void runProgram());
  runButton.classList.add("primary");
  const stopButton = button(t("toolbar.stop"), t("toolbar.stop.title", STOP_KEY), () => session.stop());
  const resetButton = button(t("toolbar.reset"), t("toolbar.reset.title"), () => void resetSession());
  const status = element("span", "status");
  status.setAttribute("role", "status");
  const lspStatus = element("span", "status lsp-status");
  const lspRetry = button(t("status.lsp.retry"), t("status.lsp.retry"), () => languageServer.retry());
  lspRetry.classList.add("link");
  const spacer = element("span", "spacer");
  const other = LANGUAGES.find((candidate) => candidate !== language) as Language;
  const languageButton = button(t("toolbar.language"), t("toolbar.language.title"), () => {
    saveLanguage(other);
    location.reload();
  });
  languageButton.lang = other;
  toolbar.append(title, runButton, stopButton, resetButton, status, lspStatus, lspRetry, spacer, languageButton);

  const main = element("main");
  const editorPane = element("section", "pane editor-pane");
  editorPane.setAttribute("aria-label", t("editor.label"));
  const editorHost = element("div", "editor-host");
  editorPane.append(editorHost);

  const replPane = element("section", "pane repl-pane");
  replPane.setAttribute("aria-label", t("repl.title"));
  const replHeader = element("div", "pane-header");
  const replTitle = element("h2", undefined, t("repl.title"));
  const clearButton = button(t("repl.clear"), t("repl.clear.title"), () => log.clear());
  clearButton.classList.add("link");
  replHeader.append(replTitle, clearButton);
  const logElement = element("div", "repl-log");
  logElement.setAttribute("aria-label", t("repl.log.label"));
  const inputHost = element("div", "repl-input");
  replPane.append(replHeader, logElement, inputHost);

  main.append(editorPane, replPane);
  root.replaceChildren(toolbar, main);

  // ---- model --------------------------------------------------------------------------------
  const log = new ReplLog();
  const session = new Session(adapter, { locale: language });
  const languageServer = new LanguageServer(adapter, language);

  /** Where the errors of the current run point: the editor text it ran, or nothing for the REPL. */
  let runSource: string | undefined;
  let editorView: EditorView;

  new ReplView({
    log,
    element: logElement,
    baseDirection,
    jumpTitle: t("repl.jumpToError"),
    onJumpToError: (entry: Entry) => {
      // the positions only mean something against the text that ran
      if (!entry.range || entry.source === undefined || editorView.state.doc.toString() !== entry.source) {
        return;
      }
      const { from, to } = rangeToOffsets(entry.source, entry.range);
      revealRange(editorView, from, to);
    },
  });

  const input = new ReplInput({
    parent: inputHost,
    label: t("repl.input.label"),
    statementPlaceholder: t("repl.input.placeholder"),
    answerPlaceholder: t("repl.answer.placeholder"),
    onSubmit: (text) => void runStatement(text),
    onAnswer: (text) => {
      log.appendAnswer(text);
      session.input(text);
    },
    onStop: () => session.stop(),
  });

  session.lost.on((reason) => {
    log.closeLine();
    log.addInfo(reason ? t("repl.connectionLostReason", reason) : t("repl.connectionLost"));
  });
  session.output.on((text) => log.appendOutput(text));
  session.error.on((error) => log.addError(error.text, error.range, runSource));
  session.debug.on((text) => log.addDebug(text));

  const MODE: Record<SessionState, InputMode> = {
    disconnected: "statement",
    connecting: "busy",
    idle: "statement",
    running: "busy",
    "waiting-input": "answer",
  };
  const STATUS: Record<SessionState, string> = {
    disconnected: "status.disconnected",
    connecting: "status.connecting",
    idle: "status.idle",
    running: "status.running",
    "waiting-input": "status.waitingInput",
  };

  function showSessionState(state: SessionState): void {
    status.textContent = t(STATUS[state]);
    status.dataset.state = state;
    const running = state === "running" || state === "waiting-input" || state === "connecting";
    runButton.disabled = running;
    resetButton.disabled = running;
    stopButton.disabled = !(state === "running" || state === "waiting-input");
    input.setMode(MODE[state]);
  }
  session.stateChange.on(showSessionState);
  showSessionState(session.state);

  const LSP_TEXT: Record<LspState, string> = {
    connecting: "status.lsp.connecting",
    connected: "status.lsp.connected",
    disconnected: "status.lsp.disconnected",
  };
  function showLspState(state: LspState): void {
    lspStatus.textContent = t(LSP_TEXT[state]);
    lspStatus.dataset.state = state;
    lspRetry.hidden = state !== "disconnected";
  }
  languageServer.stateChange.on(showLspState);
  showLspState(languageServer.state);

  // ---- running things -----------------------------------------------------------------------
  /** Runs source text and reports how it went; {@code announce} says what to print first. */
  async function execute(source: string, name: string | undefined, fresh: boolean): Promise<void> {
    log.closeLine();
    try {
      if (fresh) {
        await session.reset();
      }
      const result = await session.run(source, name);
      log.closeLine();
      if (result === "cancelled") {
        log.addInfo(t("repl.stopped"));
      } else if (result === "error" && name !== undefined) {
        log.addInfo(t("repl.failed"));
      } else if (name !== undefined) {
        log.addInfo(t("repl.finished"));
      }
    } catch (error) {
      log.closeLine();
      if (error instanceof ConnectionClosedError) {
        // session.lost has already said so
      } else {
        log.addInfo(t("repl.cannotConnect", error instanceof Error ? error.message : String(error)));
      }
    }
  }

  async function runProgram(): Promise<void> {
    if (runButton.disabled) {
      return;
    }
    const name = t("file.untitled");
    const source = editorView.state.doc.toString();
    runSource = source;
    // a file name reads left to right even inside an Arabic sentence ("bas." would come out first)
    log.addInfo(t("repl.runningFile", `\u2066${name}\u2069`));
    // a program runs from a clean slate; the REPL can then inspect what it left behind
    await execute(source, name, true);
  }

  async function runStatement(text: string): Promise<void> {
    runSource = undefined;
    log.addInput(text);
    await execute(text, undefined, false);
  }

  async function resetSession(): Promise<void> {
    try {
      await session.reset();
      log.addInfo(t("repl.resetDone"));
    } catch (error) {
      log.addInfo(t("repl.cannotConnect", error instanceof Error ? error.message : String(error)));
    }
  }

  // ---- the editor ---------------------------------------------------------------------------
  const uri = "file:///program.bas";
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  editorView = createEditor({
    parent: editorHost,
    doc: loadDraft() ?? SAMPLE_PROGRAM,
    label: t("editor.label"),
    extensions: [languageServer.plugin(uri)],
    onRun: () => void runProgram(),
    onChange: (doc) => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => saveDraft(doc), 400);
    },
  });
  editorView.focus();

  void languageServer.connect();
  // start the interpreter now, so it is ready when the first program runs
  session.connect().catch((error: unknown) =>
    log.addInfo(t("repl.cannotConnect", error instanceof Error ? error.message : String(error))),
  );
  window.addEventListener("beforeunload", () => {
    saveDraft(editorView.state.doc.toString());
    languageServer.close();
    session.close();
  });

  // exposed for tests that drive the page from outside
  (window as unknown as { __arabicbasic: unknown }).__arabicbasic = { editorView, replInput: input.view, session, log, languageServer };
}
