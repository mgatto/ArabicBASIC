package com.lisantra.arabicbasic;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicBoolean;
import org.eclipse.lsp4j.CompletionOptions;
import org.eclipse.lsp4j.DidChangeConfigurationParams;
import org.eclipse.lsp4j.DidChangeWatchedFilesParams;
import org.eclipse.lsp4j.InitializeParams;
import org.eclipse.lsp4j.InitializeResult;
import org.eclipse.lsp4j.ServerCapabilities;
import org.eclipse.lsp4j.ServerInfo;
import org.eclipse.lsp4j.SemanticTokensWithRegistrationOptions;
import org.eclipse.lsp4j.TextDocumentSyncKind;
import org.eclipse.lsp4j.TextDocumentSyncOptions;
import org.eclipse.lsp4j.jsonrpc.Launcher;
import org.eclipse.lsp4j.launch.LSPLauncher;
import org.eclipse.lsp4j.services.LanguageClient;
import org.eclipse.lsp4j.services.LanguageClientAware;
import org.eclipse.lsp4j.services.LanguageServer;
import org.eclipse.lsp4j.services.TextDocumentService;
import org.eclipse.lsp4j.services.WorkspaceService;

/**
 * Language Server Protocol server for ArabicBASIC: diagnostics (syntax errors and names used
 * before they are defined), completion, hover, go to definition, find references, document symbols
 * and semantic tokens.
 */
public final class ArabicBasicLanguageServer
    implements LanguageServer, LanguageClientAware, WorkspaceService {

  private final CompletableFuture<Void> done = new CompletableFuture<>();
  private final AtomicBoolean shutdownRequested = new AtomicBoolean();
  private final Locale messageLocaleOverride;
  private final ArabicBasicTextDocumentService textDocuments;
  private volatile LanguageClient client;
  private volatile RuntimeMessages messages;

  /** A server that answers in the language the editor asks for, or Arabic if it does not say. */
  public ArabicBasicLanguageServer() {
    this(null);
  }

  /**
   * @param messageLocaleOverride language for messages whatever the editor asks for, or {@code
   *     null} to follow the editor
   */
  public ArabicBasicLanguageServer(Locale messageLocaleOverride) {
    this.messageLocaleOverride = messageLocaleOverride;
    this.messages = new RuntimeMessages(messageLocaleOverride != null ? messageLocaleOverride : Locales.arabic());
    this.textDocuments = new ArabicBasicTextDocumentService(() -> client, () -> messages);
  }

  /**
   * Serves the protocol until {@code exit} arrives or {@code in} reaches end of input.
   *
   * @return the process exit code: 0 if {@code shutdown} came before {@code exit}, otherwise 1, as
   *     the protocol specifies
   */
  public int serve(InputStream in, OutputStream out) {
    ExecutorService rpcThreads =
        Executors.newCachedThreadPool(
            runnable -> {
              Thread thread = new Thread(runnable, "lsp-rpc");
              thread.setDaemon(true);
              return thread;
            });
    try {
      Launcher<LanguageClient> launcher =
          new LSPLauncher.Builder<LanguageClient>()
              .setLocalService(this)
              .setRemoteInterface(LanguageClient.class)
              .setInput(in)
              .setOutput(out)
              .setExecutorService(rpcThreads)
              .create();
      connect(launcher.getRemoteProxy());
      Future<Void> listening = launcher.startListening();

      Thread watcher =
          new Thread(
              () -> {
                try {
                  listening.get();
                } catch (Exception e) {
                  // the connection is gone either way
                } finally {
                  done.complete(null);
                }
              },
              "lsp-listener");
      watcher.setDaemon(true);
      watcher.start();

      done.join();
      listening.cancel(true);
      return shutdownRequested.get() ? 0 : 1;
    } finally {
      rpcThreads.shutdownNow();
    }
  }

  @Override
  public void connect(LanguageClient client) {
    this.client = client;
  }

  @Override
  public CompletableFuture<InitializeResult> initialize(InitializeParams params) {
    if (messageLocaleOverride == null && params != null) {
      String tag = params.getLocale();
      if (tag != null && !tag.isBlank()) {
        messages = new RuntimeMessages(Locale.forLanguageTag(tag.replace('_', '-')));
      }
    }

    ServerCapabilities capabilities = new ServerCapabilities();
    capabilities.setPositionEncoding("utf-16");

    TextDocumentSyncOptions sync = new TextDocumentSyncOptions();
    sync.setOpenClose(true);
    sync.setChange(TextDocumentSyncKind.Full);
    capabilities.setTextDocumentSync(sync);

    capabilities.setCompletionProvider(new CompletionOptions(false, Completions.triggerCharacters()));
    capabilities.setHoverProvider(true);
    capabilities.setDefinitionProvider(true);
    capabilities.setReferencesProvider(true);
    capabilities.setDocumentSymbolProvider(true);
    capabilities.setSemanticTokensProvider(
        new SemanticTokensWithRegistrationOptions(SemanticTokenEncoder.legend(), true));

    return CompletableFuture.completedFuture(
        new InitializeResult(capabilities, new ServerInfo("arabicbasic")));
  }

  @Override
  public CompletableFuture<Object> shutdown() {
    shutdownRequested.set(true);
    return CompletableFuture.completedFuture(null);
  }

  @Override
  public void exit() {
    done.complete(null);
  }

  @Override
  public TextDocumentService getTextDocumentService() {
    return textDocuments;
  }

  @Override
  public WorkspaceService getWorkspaceService() {
    return this;
  }

  @Override
  public void didChangeConfiguration(DidChangeConfigurationParams params) {}

  @Override
  public void didChangeWatchedFiles(DidChangeWatchedFilesParams params) {}
}
