package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.eclipse.lsp4j.CompletionContext;
import org.eclipse.lsp4j.CompletionItem;
import org.eclipse.lsp4j.CompletionItemKind;
import org.eclipse.lsp4j.CompletionParams;
import org.eclipse.lsp4j.Diagnostic;
import org.eclipse.lsp4j.DiagnosticSeverity;
import org.eclipse.lsp4j.DidChangeTextDocumentParams;
import org.eclipse.lsp4j.DidCloseTextDocumentParams;
import org.eclipse.lsp4j.DidOpenTextDocumentParams;
import org.eclipse.lsp4j.DocumentSymbol;
import org.eclipse.lsp4j.DocumentSymbolParams;
import org.eclipse.lsp4j.Hover;
import org.eclipse.lsp4j.HoverParams;
import org.eclipse.lsp4j.InitializeParams;
import org.eclipse.lsp4j.InitializeResult;
import org.eclipse.lsp4j.Location;
import org.eclipse.lsp4j.MarkupContent;
import org.eclipse.lsp4j.MessageActionItem;
import org.eclipse.lsp4j.MessageParams;
import org.eclipse.lsp4j.Position;
import org.eclipse.lsp4j.PublishDiagnosticsParams;
import org.eclipse.lsp4j.Range;
import org.eclipse.lsp4j.ReferenceContext;
import org.eclipse.lsp4j.ReferenceParams;
import org.eclipse.lsp4j.SemanticTokens;
import org.eclipse.lsp4j.SemanticTokensParams;
import org.eclipse.lsp4j.ShowMessageRequestParams;
import org.eclipse.lsp4j.SymbolKind;
import org.eclipse.lsp4j.TextDocumentContentChangeEvent;
import org.eclipse.lsp4j.TextDocumentIdentifier;
import org.eclipse.lsp4j.TextDocumentItem;
import org.eclipse.lsp4j.TextDocumentPositionParams;
import org.eclipse.lsp4j.TextDocumentSyncKind;
import org.eclipse.lsp4j.TextDocumentSyncOptions;
import org.eclipse.lsp4j.VersionedTextDocumentIdentifier;
import org.eclipse.lsp4j.DefinitionParams;
import org.eclipse.lsp4j.jsonrpc.Launcher;
import org.eclipse.lsp4j.jsonrpc.messages.Either;
import org.eclipse.lsp4j.launch.LSPLauncher;
import org.eclipse.lsp4j.services.LanguageClient;
import org.eclipse.lsp4j.services.LanguageServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Drives the language server over a real JSON-RPC connection, as an editor will. */
class ArabicBasicLanguageServerTest {
  private static final long TIMEOUT_SECONDS = 10;
  private static final String URI = "file:///test.bas";

  private LoopbackConnection connection;
  private ExecutorService threads;
  private Future<?> serverRun;
  private LanguageServer server;
  private RecordingClient client;
  private volatile int serverExitCode = -1;

  @BeforeEach
  void connect() throws Exception {
    start(new ArabicBasicLanguageServer(Locale.ENGLISH));
  }

  private void start(ArabicBasicLanguageServer languageServer) throws Exception {
    connection = new LoopbackConnection();
    threads = Executors.newCachedThreadPool();
    client = new RecordingClient();
    serverRun =
        threads.submit(
            () -> {
              try {
                serverExitCode =
                    languageServer.serve(connection.serverIn(), connection.serverOut());
              } catch (Exception e) {
                throw new IllegalStateException(e);
              }
            });

    Launcher<LanguageServer> launcher =
        new LSPLauncher.Builder<LanguageServer>()
            .setLocalService(client)
            .setRemoteInterface(LanguageServer.class)
            .setInput(connection.clientIn())
            .setOutput(connection.clientOut())
            .setExecutorService(threads)
            .create();
    launcher.startListening();
    server = launcher.getRemoteProxy();
  }

  @AfterEach
  void disconnect() throws Exception {
    connection.close();
    threads.shutdownNow();
  }

  private <T> T await(CompletableFuture<T> future) throws Exception {
    return future.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
  }

  private void initialize() throws Exception {
    await(server.initialize(new InitializeParams()));
  }

  private PublishDiagnosticsParams open(String text) throws Exception {
    initialize();
    server
        .getTextDocumentService()
        .didOpen(new DidOpenTextDocumentParams(new TextDocumentItem(URI, "arabicbasic", 1, text)));
    return client.nextDiagnostics();
  }

  private TextDocumentPositionParams at(int line, int character) {
    return new TextDocumentPositionParams(new TextDocumentIdentifier(URI), new Position(line, character));
  }

  @Test
  void initializeAdvertisesTheFeatures() throws Exception {
    InitializeResult result = await(server.initialize(new InitializeParams()));

    var capabilities = result.getCapabilities();
    TextDocumentSyncOptions sync = capabilities.getTextDocumentSync().getRight();
    assertTrue(sync.getOpenClose());
    assertEquals(TextDocumentSyncKind.Full, sync.getChange());
    assertEquals("utf-16", capabilities.getPositionEncoding());
    assertNotNull(capabilities.getCompletionProvider());
    assertTrue(capabilities.getHoverProvider().getLeft());
    assertTrue(capabilities.getDefinitionProvider().getLeft());
    assertTrue(capabilities.getReferencesProvider().getLeft());
    assertTrue(capabilities.getDocumentSymbolProvider().getLeft());
    assertEquals(SemanticTokenEncoder.TYPES, capabilities.getSemanticTokensProvider().getLegend().getTokenTypes());
    assertNotNull(result.getServerInfo());
    assertEquals("arabicbasic", result.getServerInfo().getName());
  }

  @Test
  void shutdownThenExitIsACleanExit() throws Exception {
    initialize();
    await(server.shutdown());
    server.exit();

    serverRun.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
    assertEquals(0, serverExitCode);
  }

  @Test
  void exitWithoutShutdownIsAnError() throws Exception {
    server.exit();

    serverRun.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
    assertEquals(1, serverExitCode);
  }

  @Test
  void openingADocumentPublishesItsDiagnostics() throws Exception {
    PublishDiagnosticsParams published = open("صار ن = ٦\nاطبع ن + س\n");

    assertEquals(URI, published.getUri());
    assertEquals(1, published.getVersion());
    assertEquals(1, published.getDiagnostics().size(), () -> "diagnostics: " + published.getDiagnostics());
    Diagnostic diagnostic = published.getDiagnostics().getFirst();
    assertEquals(DiagnosticSeverity.Warning, diagnostic.getSeverity());
    assertEquals(new Range(new Position(1, 9), new Position(1, 10)), diagnostic.getRange());
  }

  @Test
  void editingRepublishesAndFixingClearsTheDiagnostics() throws Exception {
    open("اطبع س\n");

    server
        .getTextDocumentService()
        .didChange(
            new DidChangeTextDocumentParams(
                new VersionedTextDocumentIdentifier(URI, 2),
                List.of(new TextDocumentContentChangeEvent("صار س = ١\nاطبع س\n"))));
    PublishDiagnosticsParams published = client.nextDiagnostics();

    assertEquals(2, published.getVersion());
    assertEquals(List.of(), published.getDiagnostics());
  }

  @Test
  void aRangedEditIsAppliedToTheDocument() throws Exception {
    open("اطبع ن\n");

    // replace the ن (line 0, characters 5..6) with س
    server
        .getTextDocumentService()
        .didChange(
            new DidChangeTextDocumentParams(
                new VersionedTextDocumentIdentifier(URI, 2),
                List.of(
                    new TextDocumentContentChangeEvent(
                        new Range(new Position(0, 5), new Position(0, 6)), "س"))));
    PublishDiagnosticsParams published = client.nextDiagnostics();

    assertEquals(1, published.getDiagnostics().size());
    assertTrue(published.getDiagnostics().getFirst().getMessage().contains("'س'"));
  }

  @Test
  void closingADocumentClearsItsDiagnostics() throws Exception {
    open("اطبع س\n");

    server
        .getTextDocumentService()
        .didClose(new DidCloseTextDocumentParams(new TextDocumentIdentifier(URI)));
    PublishDiagnosticsParams published = client.nextDiagnostics();

    assertEquals(URI, published.getUri());
    assertEquals(List.of(), published.getDiagnostics());
  }

  @Test
  void theEditorsLanguageIsUsedForMessages() throws Exception {
    disconnect();
    start(new ArabicBasicLanguageServer());
    InitializeParams params = new InitializeParams();
    params.setLocale("ar");
    await(server.initialize(params));

    server
        .getTextDocumentService()
        .didOpen(new DidOpenTextDocumentParams(new TextDocumentItem(URI, "arabicbasic", 1, "اطبع س\n")));
    Diagnostic diagnostic = client.nextDiagnostics().getDiagnostics().getFirst();

    assertFalse(diagnostic.getMessage().contains("declared"), diagnostic::getMessage);
    assertTrue(diagnostic.getMessage().contains("'س'"), diagnostic::getMessage);
  }

  @Test
  void theCommandLineLanguageBeatsTheEditors() throws Exception {
    initialize();
    disconnect();
    start(new ArabicBasicLanguageServer(Locale.ENGLISH));
    InitializeParams params = new InitializeParams();
    params.setLocale("ar");
    await(server.initialize(params));

    server
        .getTextDocumentService()
        .didOpen(new DidOpenTextDocumentParams(new TextDocumentItem(URI, "arabicbasic", 1, "اطبع س\n")));
    Diagnostic diagnostic = client.nextDiagnostics().getDiagnostics().getFirst();

    assertTrue(diagnostic.getMessage().contains("declared"), diagnostic::getMessage);
  }

  private List<CompletionItem> complete(int line, int character) throws Exception {
    CompletionParams params = new CompletionParams(new TextDocumentIdentifier(URI), new Position(line, character));
    params.setContext(new CompletionContext(org.eclipse.lsp4j.CompletionTriggerKind.Invoked));
    Either<List<CompletionItem>, org.eclipse.lsp4j.CompletionList> result =
        await(server.getTextDocumentService().completion(params));
    return result.isLeft() ? result.getLeft() : result.getRight().getItems();
  }

  @Test
  void completionOffersKeywordsAndNamesInScope() throws Exception {
    open("صار عدد = ١\nدالة مربع(س) = س * س\nاط\n");

    List<CompletionItem> items = complete(2, 2);
    List<String> labels = items.stream().map(CompletionItem::getLabel).toList();

    assertTrue(labels.contains("عدد"), () -> "labels: " + labels);
    assertTrue(labels.contains("مربع"), () -> "labels: " + labels);
    assertTrue(labels.contains("اطبع"), () -> "labels: " + labels);
    assertTrue(labels.contains("صار"), () -> "labels: " + labels);
    assertTrue(labels.contains("ختام اذا"), () -> "labels: " + labels);
    assertTrue(labels.contains("ABS"), () -> "labels: " + labels);
    assertTrue(labels.contains("التالي"), () -> "labels: " + labels);
    assertTrue(labels.contains("فارغ؟"), () -> "labels: " + labels);
    assertFalse(labels.contains("س"), () -> "a parameter is not in scope outside its function: " + labels);
  }

  @Test
  void everyKeywordProposedIsAKeywordToTheLexer() throws Exception {
    open("\n");

    List<CompletionItem> keywords =
        complete(0, 0).stream()
            .filter(i -> i.getKind() == CompletionItemKind.Keyword || i.getKind() == CompletionItemKind.Function)
            .filter(i -> !i.getLabel().equals("MOD"))
            .toList();

    assertTrue(keywords.size() > 50, () -> "keywords: " + keywords.size());
    for (CompletionItem keyword : keywords) {
      String label = keyword.getLabel();
      List<TokenClassifier.TokenSpan> spans = TokenClassifier.classify(label);
      assertEquals(1, spans.size(), () -> "'" + label + "' lexes as " + spans);
      assertEquals(TokenClassifier.TokenType.KEYWORD, spans.getFirst().type(), label);
      assertEquals(label.length(), spans.getFirst().end(), () -> "'" + label + "' is not one token");
    }
  }

  @Test
  void completionIsTriggeredByEveryLetterAnIdentifierCanHave() throws Exception {
    InitializeResult result = await(server.initialize(new InitializeParams()));
    List<String> triggers = result.getCapabilities().getCompletionProvider().getTriggerCharacters();

    // the lexer agrees: each trigger starts an identifier, and no other character in the Basic
    // Multilingual Plane does (apart from the Latin ASCII ones, which editors handle themselves)
    for (int c = 0; c <= 0xFFFF; c++) {
      if (Character.isSurrogate((char) c) || c < 0x0600) {
        continue;
      }
      String text = String.valueOf((char) c);
      var lexer = new ArabicBASICLexer(org.antlr.v4.runtime.CharStreams.fromString(text));
      lexer.removeErrorListeners();
      var tokens = lexer.getAllTokens();
      boolean startsIdentifier =
          tokens.size() == 1 && tokens.getFirst().getType() == ArabicBASICLexer.IDENTIFIER;
      assertEquals(startsIdentifier, triggers.contains(text), "U+" + Integer.toHexString(c));
    }
  }

  @Test
  void completionKindsAndOrder() throws Exception {
    open("صار عدد = ١\nدالة مربع(س) = س * س\n\n");

    List<CompletionItem> items = complete(2, 0);

    CompletionItem variable = items.stream().filter(i -> i.getLabel().equals("عدد")).findFirst().orElseThrow();
    CompletionItem function = items.stream().filter(i -> i.getLabel().equals("مربع")).findFirst().orElseThrow();
    CompletionItem keyword = items.stream().filter(i -> i.getLabel().equals("اطبع")).findFirst().orElseThrow();
    CompletionItem builtin = items.stream().filter(i -> i.getLabel().equals("ABS")).findFirst().orElseThrow();
    assertEquals(CompletionItemKind.Variable, variable.getKind());
    assertEquals(CompletionItemKind.Function, function.getKind());
    assertEquals(CompletionItemKind.Keyword, keyword.getKind());
    assertEquals(CompletionItemKind.Function, builtin.getKind());
    assertTrue(variable.getSortText().compareTo(keyword.getSortText()) < 0, "names sort before keywords");
    assertEquals("Variable", variable.getDetail());
  }

  @Test
  void completionReplacesTheWordBeingTyped() throws Exception {
    open("صار عدد = ١\nاط\n");

    CompletionItem item =
        complete(1, 2).stream().filter(i -> i.getLabel().equals("اطبع")).findFirst().orElseThrow();

    assertEquals("اطبع", item.getTextEdit().getLeft().getNewText());
    assertEquals(
        new Range(new Position(1, 0), new Position(1, 2)), item.getTextEdit().getLeft().getRange());
  }

  @Test
  void completionInsideAStringOrCommentOffersNothing() throws Exception {
    open("اطبع \"مرحبا\"\n// تعليق\n");

    assertEquals(List.of(), complete(0, 8));
    assertEquals(List.of(), complete(1, 4));
  }

  @Test
  void completionInAnUnknownDocumentIsEmpty() throws Exception {
    initialize();

    assertEquals(List.of(), complete(0, 0));
  }

  private String hoverText(int line, int character) throws Exception {
    Hover hover = await(server.getTextDocumentService().hover(new HoverParams(new TextDocumentIdentifier(URI), new Position(line, character))));
    return hover == null ? null : ((MarkupContent) hover.getContents().getRight()).getValue();
  }

  @Test
  void hoverDescribesAVariable() throws Exception {
    open("صار عدد = ١\nاطبع عدد\n");

    String text = hoverText(1, 6);

    assertNotNull(text);
    assertTrue(text.contains("**Variable** `عدد`"), () -> "hover: " + text);
    assertTrue(text.contains("line 1, column 5"), () -> "hover: " + text);
  }

  @Test
  void hoverDescribesAFunctionAsACall() throws Exception {
    open("دالة مربع(س) = س * س\nصار ص = اجري مربع(٣)\n");

    String text = hoverText(1, 15);

    assertNotNull(text);
    assertTrue(text.contains("**Function** `مربع(س)`"), () -> "hover: " + text);
  }

  @Test
  void hoverOnAnUndefinedNameIsLeftToTheDiagnostic() throws Exception {
    open("اطبع س\n");

    assertNull(hoverText(0, 5));
  }

  @Test
  void hoverOnNothingIsNull() throws Exception {
    open("اطبع ١\n");

    assertNull(hoverText(0, 1));
  }

  private List<? extends Location> definition(int line, int character) throws Exception {
    return await(
            server
                .getTextDocumentService()
                .definition(new DefinitionParams(new TextDocumentIdentifier(URI), new Position(line, character))))
        .getLeft();
  }

  @Test
  void definitionLeadsFromAUseToItsDeclaration() throws Exception {
    open("صار عدد = ١\nاطبع عدد\n");

    List<? extends Location> locations = definition(1, 7);

    assertEquals(1, locations.size());
    assertEquals(URI, locations.getFirst().getUri());
    assertEquals(
        new Range(new Position(0, 4), new Position(0, 7)), locations.getFirst().getRange());
  }

  @Test
  void definitionOfAnUndefinedNameIsNothing() throws Exception {
    open("اطبع س\n");

    assertEquals(List.of(), definition(0, 5));
  }

  private List<? extends Location> references(int line, int character, boolean includeDeclaration)
      throws Exception {
    ReferenceParams params =
        new ReferenceParams(
            new TextDocumentIdentifier(URI),
            new Position(line, character),
            new ReferenceContext(includeDeclaration));
    return await(server.getTextDocumentService().references(params));
  }

  @Test
  void referencesListEveryUse() throws Exception {
    open("صار ن = ١\nصار ن = ن + ٢\nاطبع ن\n");

    assertEquals(4, references(2, 5, true).size());
    assertEquals(2, references(2, 5, false).size());
  }

  @Test
  void documentSymbolsListFunctionsAndVariablesOnce() throws Exception {
    open("صار ن = ١\nصار ن = ٢\nدالة مربع(س) = س * س\nادخل ك\n");

    List<Either<org.eclipse.lsp4j.SymbolInformation, DocumentSymbol>> symbols =
        await(server.getTextDocumentService().documentSymbol(new DocumentSymbolParams(new TextDocumentIdentifier(URI))));

    List<DocumentSymbol> found = symbols.stream().map(Either::getRight).toList();
    assertEquals(List.of("ن", "مربع", "ك"), found.stream().map(DocumentSymbol::getName).toList());
    DocumentSymbol function = found.get(1);
    assertEquals(SymbolKind.Function, function.getKind());
    assertEquals(1, function.getChildren().size());
    assertEquals("س", function.getChildren().getFirst().getName());
    assertEquals(SymbolKind.Variable, found.get(0).getKind());
    // the whole statement contains the name
    assertEquals(new Position(2, 0), function.getRange().getStart());
    assertEquals(new Position(2, 5), function.getSelectionRange().getStart());
  }

  /** Decodes the relative encoding into {line, character, length, type, modifiers} rows. */
  private List<int[]> semanticTokens() throws Exception {
    SemanticTokens tokens =
        await(
            server
                .getTextDocumentService()
                .semanticTokensFull(new SemanticTokensParams(new TextDocumentIdentifier(URI))));
    List<Integer> data = tokens.getData();
    assertEquals(0, data.size() % 5);
    List<int[]> rows = new ArrayList<>();
    int line = 0;
    int character = 0;
    for (int i = 0; i < data.size(); i += 5) {
      line += data.get(i);
      character = data.get(i) == 0 ? character + data.get(i + 1) : data.get(i + 1);
      rows.add(new int[] {line, character, data.get(i + 2), data.get(i + 3), data.get(i + 4)});
    }
    return rows;
  }

  private static final int KEYWORD = 0;
  private static final int NUMBER = 1;
  private static final int STRING = 2;
  private static final int COMMENT = 3;
  private static final int VARIABLE = 4;
  private static final int FUNCTION = 5;
  private static final int PARAMETER = 6;

  @Test
  void semanticTokensClassifyEverythingHighlightable() throws Exception {
    open("صار ن = ١\nدالة مربع(س) = س\nاطبع \"نص\" // تعليق\n");

    List<int[]> rows = semanticTokens();

    // line 0: صار ن = ١
    assertArrayEquals(new int[] {0, 0, 3, KEYWORD, 0}, rows.get(0));
    assertArrayEquals(new int[] {0, 4, 1, VARIABLE, 1}, rows.get(1)); // declaration
    assertArrayEquals(new int[] {0, 8, 1, NUMBER, 0}, rows.get(2));
    // line 1: دالة مربع(س) = س
    assertArrayEquals(new int[] {1, 0, 4, KEYWORD, 0}, rows.get(3));
    assertArrayEquals(new int[] {1, 5, 4, FUNCTION, 1}, rows.get(4));
    assertArrayEquals(new int[] {1, 10, 1, PARAMETER, 1}, rows.get(5));
    assertArrayEquals(new int[] {1, 15, 1, PARAMETER, 0}, rows.get(6)); // use in the body
    // line 2: اطبع "نص" // تعليق
    assertArrayEquals(new int[] {2, 0, 4, KEYWORD, 0}, rows.get(7));
    assertArrayEquals(new int[] {2, 5, 4, STRING, 0}, rows.get(8));
    assertEquals(COMMENT, rows.get(9)[3]);
    assertEquals(2, rows.get(9)[0]);
    assertEquals(10, rows.get(9)[1]);
    assertEquals(8, rows.get(9)[2], "the comment's line break is not part of the token");
  }

  @Test
  void aStringAcrossLinesIsSplitIntoOneTokenPerLine() throws Exception {
    open("اطبع \"أ\nب\"\n");

    List<int[]> rows = semanticTokens();

    assertEquals(3, rows.size(), () -> "rows: " + rows.stream().map(java.util.Arrays::toString).toList());
    assertArrayEquals(new int[] {0, 5, 2, STRING, 0}, rows.get(1));
    assertArrayEquals(new int[] {1, 0, 2, STRING, 0}, rows.get(2));
  }

  private static void assertArrayEquals(int[] expected, int[] actual) {
    org.junit.jupiter.api.Assertions.assertArrayEquals(expected, actual, java.util.Arrays.toString(actual));
  }

  /** Records what the server pushes to the editor. */
  private static final class RecordingClient implements LanguageClient {
    private final BlockingQueue<PublishDiagnosticsParams> diagnostics = new LinkedBlockingQueue<>();

    PublishDiagnosticsParams nextDiagnostics() throws InterruptedException {
      PublishDiagnosticsParams published = diagnostics.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS);
      assertNotNull(published, "timed out waiting for diagnostics");
      return published;
    }

    @Override
    public void telemetryEvent(Object object) {}

    @Override
    public void publishDiagnostics(PublishDiagnosticsParams params) {
      diagnostics.add(params);
    }

    @Override
    public void showMessage(MessageParams messageParams) {}

    @Override
    public CompletableFuture<MessageActionItem> showMessageRequest(ShowMessageRequestParams requestParams) {
      return CompletableFuture.completedFuture(null);
    }

    @Override
    public void logMessage(MessageParams message) {}
  }
}
