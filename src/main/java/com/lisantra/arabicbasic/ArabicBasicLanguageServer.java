package com.lisantra.arabicbasic;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicBoolean;
import org.eclipse.lsp4j.DidChangeConfigurationParams;
import org.eclipse.lsp4j.DidChangeTextDocumentParams;
import org.eclipse.lsp4j.DidChangeWatchedFilesParams;
import org.eclipse.lsp4j.DidCloseTextDocumentParams;
import org.eclipse.lsp4j.DidOpenTextDocumentParams;
import org.eclipse.lsp4j.DidSaveTextDocumentParams;
import org.eclipse.lsp4j.InitializeParams;
import org.eclipse.lsp4j.InitializeResult;
import org.eclipse.lsp4j.ServerCapabilities;
import org.eclipse.lsp4j.ServerInfo;
import org.eclipse.lsp4j.TextDocumentSyncKind;
import org.eclipse.lsp4j.jsonrpc.Launcher;
import org.eclipse.lsp4j.launch.LSPLauncher;
import org.eclipse.lsp4j.services.LanguageClient;
import org.eclipse.lsp4j.services.LanguageClientAware;
import org.eclipse.lsp4j.services.LanguageServer;
import org.eclipse.lsp4j.services.TextDocumentService;
import org.eclipse.lsp4j.services.WorkspaceService;

/**
 * Language Server Protocol server for ArabicBASIC. For now it only completes the handshake and
 * asks for full-text document sync; diagnostics, completion and navigation are added on top of this.
 */
public final class ArabicBasicLanguageServer
    implements LanguageServer, LanguageClientAware, TextDocumentService, WorkspaceService {

  private final CompletableFuture<Void> done = new CompletableFuture<>();
  private final AtomicBoolean shutdownRequested = new AtomicBoolean();
  private volatile LanguageClient client;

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
    ServerCapabilities capabilities = new ServerCapabilities();
    capabilities.setTextDocumentSync(TextDocumentSyncKind.Full);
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
    return this;
  }

  @Override
  public WorkspaceService getWorkspaceService() {
    return this;
  }

  @Override
  public void didOpen(DidOpenTextDocumentParams params) {}

  @Override
  public void didChange(DidChangeTextDocumentParams params) {}

  @Override
  public void didClose(DidCloseTextDocumentParams params) {}

  @Override
  public void didSave(DidSaveTextDocumentParams params) {}

  @Override
  public void didChangeConfiguration(DidChangeConfigurationParams params) {}

  @Override
  public void didChangeWatchedFiles(DidChangeWatchedFilesParams params) {}
}
