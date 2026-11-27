import type { Host } from "./host";
import { MENU, buildMenu } from "./appMenu";
import { DocumentController } from "./documents";
import { createEditor, revealRange } from "./editor";
import { FileTree } from "./fileTree";
import { type Language, LANGUAGES, applyToDocument, directionOf, setLanguage, t } from "./i18n";
import { ConnectionClosedError } from "./jsonrpc";
import { LanguageServer, type LspState } from "./lsp";
import { rangeToOffsets } from "./positions";
import { ReplInput, type InputMode } from "./replInput";
import { type Entry, ReplLog } from "./replLog";
import { ReplView } from "./replView";
import { SamplePicker } from "./samplePicker";
import { describe, samples } from "./samples";
import { Session, type SessionState } from "./session";
import { loadDraft, loadWorkspace, saveDraft, saveLanguage, saveWorkspace } from "./storage";
import { documentUri } from "./uri";

/** A short program to start from. */
const SAMPLE_PROGRAM = `// مرحباً بك في ArabicBASIC
لكل ص = ١ حتى ٥
    اطبع ص * ص
ص التالي
`;

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const RUN_KEY = IS_MAC ? "⌘↩" : "Ctrl+Enter";
const STOP_KEY = IS_MAC ? "⌘." : "Ctrl+.";

/** How long a program gets to react to Stop before its process is ended. */
const STOP_GRACE_MS = 3000;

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

/** What the page exposes to tests that drive it from outside. */
export interface AppHandles {
  editor: ReturnType<typeof createEditor>;
  replInput: ReplInput["view"];
  session: Session;
  log: ReplLog;
  languageServer: LanguageServer;
  documents: DocumentController | null;
  tree: FileTree | null;
}

/** Builds the window and connects it to the interpreter, the language server and the files. */
export async function startApp(root: HTMLElement, host: Host, language: Language): Promise<AppHandles> {
  const { adapter, files, window: shell, share } = host;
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
  const stopButton = button(t("toolbar.stop"), t("toolbar.stop.title", STOP_KEY), () => stopProgram());
  const resetButton = button(t("toolbar.reset"), t("toolbar.reset.title"), () => void resetSession());
  const status = element("span", "status");
  status.setAttribute("role", "status");
  const lspStatus = element("span", "status lsp-status");
  const lspRetry = button(t("status.lsp.retry"), t("status.lsp.retry"), () => languageServer.retry());
  lspRetry.classList.add("link");
  const spacer = element("span", "spacer");
  const other = LANGUAGES.find((candidate) => candidate !== language) as Language;
  const examplesButton = button(t("toolbar.examples"), t("toolbar.examples.title"), () => void openExample());
  const languageButton = button(t("toolbar.language"), t("toolbar.language.title"), () => void switchLanguage());
  languageButton.lang = other;
  toolbar.append(title, runButton, stopButton, resetButton, examplesButton, status, lspStatus, lspRetry, spacer, languageButton);

  const main = element("main");
  main.classList.toggle("with-files", files !== null);

  // the file list, only where there are files to list
  let sidebar: HTMLElement | null = null;
  let folderTitle: HTMLElement | null = null;
  let openFolderButton: HTMLButtonElement | null = null;
  let treeElement: HTMLElement | null = null;
  if (files) {
    sidebar = element("aside", "pane sidebar");
    sidebar.setAttribute("aria-label", t("files.title"));
    const header = element("div", "pane-header");
    folderTitle = element("h2", undefined, t("files.title"));
    folderTitle.dir = "auto";
    header.append(folderTitle);
    openFolderButton = button(t("files.openFolder"), t("files.openFolder"), () => void openFolder());
    openFolderButton.classList.add("link");
    treeElement = element("div", "tree");
    sidebar.append(header, openFolderButton, treeElement);
  }

  const editorPane = element("section", "pane editor-pane");
  editorPane.setAttribute("aria-label", t("editor.label"));
  const editorHeader = element("div", "pane-header");
  const docName = element("h2", "doc-name");
  docName.dir = "auto";
  const docDirty = element("span", "doc-dirty", "●");
  docDirty.title = t("doc.modified");
  docDirty.hidden = true;
  editorHeader.append(docName, docDirty);
  const editorHost = element("div", "editor-host");
  editorPane.append(editorHeader, editorHost);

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

  if (sidebar) {
    main.append(sidebar);
  }
  main.append(editorPane, replPane);
  root.replaceChildren(toolbar, main);

  const picker = new SamplePicker(
    root,
    { title: t("examples.title"), close: t("examples.close") },
    () =>
      samples().map((sample) => {
        const { title, detail } = describe(sample);
        return { id: sample.file, label: title, detail };
      }),
  );

  // ---- model --------------------------------------------------------------------------------
  const log = new ReplLog();
  const session = new Session(adapter, { locale: language });
  const languageServer = new LanguageServer(adapter, language);

  /** Where the errors of the current run point: the editor text it ran, or nothing for the REPL. */
  let runSource: string | undefined;
  /** The program was ended without being asked nicely, so the connection loss is not a surprise. */
  let forced = false;

  new ReplView({
    log,
    element: logElement,
    baseDirection,
    jumpTitle: t("repl.jumpToError"),
    onJumpToError: (entry: Entry) => {
      // the positions only mean something against the text that ran
      if (!entry.range || entry.source === undefined || editor.view.state.doc.toString() !== entry.source) {
        return;
      }
      const { from, to } = rangeToOffsets(entry.source, entry.range);
      revealRange(editor.view, from, to);
    },
  });

  log.addInfo(t("welcome.hint", RUN_KEY));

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
    onStop: () => stopProgram(),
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
    const canStop = state === "running" || state === "waiting-input";
    runButton.disabled = running;
    resetButton.disabled = running;
    stopButton.disabled = !canStop;
    input.setMode(MODE[state]);
    shell?.setMenuEnabled(MENU.run, !running);
    shell?.setMenuEnabled(MENU.reset, !running);
    shell?.setMenuEnabled(MENU.stop, canStop);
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
  /** Runs source text and reports how it went. */
  async function execute(source: string, name: string | undefined, fresh: boolean): Promise<void> {
    log.closeLine();
    forced = false;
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
        // session.lost has said so, unless we ended it ourselves
        if (forced) {
          log.addInfo(t("repl.killed"));
        }
      } else {
        log.addInfo(t("repl.cannotConnect", error instanceof Error ? error.message : String(error)));
      }
    }
  }

  /** The name a program is run under: its file, or a placeholder. */
  function programName(): string {
    return documents?.name || t("file.untitled");
  }

  async function runProgram(): Promise<void> {
    if (runButton.disabled) {
      return;
    }
    const name = programName();
    const source = editor.view.state.doc.toString();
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

  /** Asks the program to stop, and ends its process if it will not. */
  function stopProgram(): void {
    if (session.state !== "running" && session.state !== "waiting-input") {
      return;
    }
    session.stop();
    setTimeout(() => {
      if (session.state === "running" || session.state === "waiting-input") {
        forced = true;
        session.kill();
      }
    }, STOP_GRACE_MS);
  }

  async function resetSession(): Promise<void> {
    if (resetButton.disabled) {
      return;
    }
    try {
      await session.reset();
      log.addInfo(t("repl.resetDone"));
    } catch (error) {
      log.addInfo(t("repl.cannotConnect", error instanceof Error ? error.message : String(error)));
    }
  }

  // ---- documents ----------------------------------------------------------------------------
  const remembered = files ? loadWorkspace() : null;
  const startText = loadDraft() ?? SAMPLE_PROGRAM;
  let draftTimer: ReturnType<typeof setTimeout> | undefined;

  let documents: DocumentController | null = null;
  const editor = createEditor({
    parent: editorHost,
    doc: startText,
    uri: documentUri(null),
    label: t("editor.label"),
    languageServer: (uri) => languageServer.plugin(uri),
    onRun: () => void runProgram(),
    onChange: (doc) => {
      documents?.edited();
      if (documents === null || documents.path === null) {
        clearTimeout(draftTimer);
        draftTimer = setTimeout(() => saveDraft(doc), 400);
      }
    },
  });

  let tree: FileTree | null = null;
  if (files) {
    documents = new DocumentController(
      files,
      {
        getText: () => editor.view.state.doc.toString(),
        show: (text, path) => editor.load(text, documentUri(path)),
      },
      {
        askSave: (name) =>
          files.askSave(t("doc.saveChanges", name || t("doc.untitled")), {
            save: t("doc.save"),
            discard: t("doc.dontSave"),
            cancel: t("doc.cancel"),
          }),
        failed: (what, reason) => log.addInfo(t(`doc.failed.${what}`, reason)),
      },
      { name: "", text: startText },
    );

    tree = new FileTree({
      element: treeElement as HTMLElement,
      list: (path) => documents!.listFolder(path),
      open: (path, name) => void documents!.openPath(path, name),
      text: { empty: t("files.empty"), failed: (reason) => t("files.failed", reason) },
    });
  }

  let shownFolder: string | null = null;
  function showDocumentState(): void {
    if (!documents) {
      docName.textContent = t("file.untitled");
      document.title = t("app.title");
      return;
    }
    const name = documents.name || t("doc.untitled");
    docName.textContent = name;
    docDirty.hidden = !documents.dirty;
    const title = `${documents.dirty ? "● " : ""}${name} — ${t("app.title")}`;
    if (shell) {
      shell.setTitle(title);
    } else {
      document.title = title;
    }
    tree?.select(documents.path);

    const folder = documents.folder;
    if (folder?.path !== shownFolder) {
      shownFolder = folder?.path ?? null;
      if (folder) {
        folderTitle!.textContent = folder.name;
        openFolderButton!.textContent = t("files.openFolder");
        void tree!.show(folder.path).then(() => tree!.select(documents!.path));
      } else {
        folderTitle!.textContent = t("files.title");
        tree?.clear();
      }
    }
    remember();
  }

  function remember(): void {
    if (!documents) {
      return;
    }
    saveWorkspace({
      folder: documents.folder,
      file: documents.path ? { path: documents.path, name: documents.name } : null,
    });
  }

  async function openFolder(): Promise<void> {
    await documents?.openFolder();
  }

  /** Lets the user pick a sample and opens it as a new document (or in the editor, in a browser tab). */
  async function openExample(): Promise<void> {
    const file = await picker.choose();
    const sample = samples().find((candidate) => candidate.file === file);
    if (!sample) {
      return;
    }
    if (documents) {
      await documents.openExample(sample.file, sample.text);
    } else {
      editor.load(sample.text, documentUri(null));
    }
  }

  async function openDocumentation(): Promise<void> {
    try {
      if (!(await share?.openDocumentation())) {
        log.addInfo(t("help.docsMissing"));
      }
    } catch (error) {
      log.addInfo(t("help.failed", String(error)));
    }
  }

  async function openSamplesFolder(): Promise<void> {
    try {
      const folder = await share?.openSamplesFolder();
      if (folder) {
        documents?.showReadOnlyFolder(folder);
      } else {
        log.addInfo(t("help.samplesMissing"));
      }
    } catch (error) {
      log.addInfo(t("help.failed", String(error)));
    }
  }

  async function switchLanguage(): Promise<void> {
    // a named file's changes would be lost with the page; an untitled draft is kept in storage
    if (documents && documents.path !== null && !(await documents.confirmDiscard())) {
      return;
    }
    saveDraft(documents && documents.path !== null ? startText : editor.view.state.doc.toString());
    saveLanguage(other);
    location.reload();
  }

  // ---- the shell ----------------------------------------------------------------------------
  if (shell && documents) {
    const docs = documents;
    const actions: Record<string, () => void | Promise<unknown>> = {
      [MENU.newFile]: () => docs.newDocument(),
      [MENU.openFile]: () => docs.openFileDialog(),
      [MENU.openFolder]: () => docs.openFolder(),
      [MENU.openExample]: () => openExample(),
      [MENU.save]: () => docs.save(),
      [MENU.saveAs]: () => docs.saveAs(),
      [MENU.run]: () => runProgram(),
      [MENU.stop]: () => stopProgram(),
      [MENU.reset]: () => resetSession(),
      [MENU.language]: () => switchLanguage(),
      [MENU.docs]: () => openDocumentation(),
      [MENU.samplesFolder]: () => openSamplesFolder(),
    };
    shell.onMenu((id) => void actions[id]?.());
    await shell.setMenu(buildMenu({ mac: IS_MAC, language, files: true, share: share !== null })).catch((error: unknown) => {
      log.addInfo(String(error));
    });
    showSessionState(session.state); // the menu was just built: set what is enabled
    shell.onCloseRequested(() => {
      void docs.confirmDiscard().then((go) => (go ? shell.quit() : undefined));
    });
    await shell.ready();
  }

  if (documents) {
    documents.changed.on(showDocumentState);
    // bring back what was open before a reload, if the shell still allows it
    if (remembered?.folder) {
      await documents.restoreFolder(remembered.folder);
    }
    if (remembered?.file && documents.folder) {
      await documents.openPath(remembered.file.path, remembered.file.name);
    }
  }
  showDocumentState();

  editor.view.focus();
  void languageServer.connect();
  // start the interpreter now, so it is ready when the first program runs
  session.connect().catch((error: unknown) =>
    log.addInfo(t("repl.cannotConnect", error instanceof Error ? error.message : String(error))),
  );
  window.addEventListener("beforeunload", () => {
    if (documents === null || documents.path === null) {
      saveDraft(editor.view.state.doc.toString());
    }
    languageServer.close();
    session.close();
  });

  const handles: AppHandles = {
    editor,
    replInput: input.view,
    session,
    log,
    languageServer,
    documents,
    tree,
  };
  // exposed for tests that drive the page from outside
  (window as unknown as { __arabicbasic: unknown }).__arabicbasic = {
    editorView: editor.view,
    replInput: input.view,
    session,
    log,
    languageServer,
    documents,
  };
  return handles;
}
