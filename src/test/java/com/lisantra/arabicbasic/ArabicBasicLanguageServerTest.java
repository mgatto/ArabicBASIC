package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.eclipse.lsp4j.InitializeParams;
import org.eclipse.lsp4j.InitializeResult;
import org.eclipse.lsp4j.TextDocumentSyncKind;
import org.eclipse.lsp4j.jsonrpc.Launcher;
import org.eclipse.lsp4j.launch.LSPLauncher;
import org.eclipse.lsp4j.services.LanguageClient;
import org.eclipse.lsp4j.services.LanguageServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ArabicBasicLanguageServerTest {
  private static final long TIMEOUT_SECONDS = 10;

  private LoopbackConnection connection;
  private ExecutorService threads;
  private Future<?> serverRun;
  private LanguageServer server;
  private volatile int serverExitCode = -1;

  @BeforeEach
  void connect() throws Exception {
    connection = new LoopbackConnection();
    threads = Executors.newCachedThreadPool();
    serverRun =
        threads.submit(
            () -> {
              try {
                serverExitCode =
                    new ArabicBasicLanguageServer()
                        .serve(connection.serverIn(), connection.serverOut());
              } catch (Exception e) {
                throw new IllegalStateException(e);
              }
            });

    Launcher<LanguageServer> launcher =
        new LSPLauncher.Builder<LanguageServer>()
            .setLocalService((LanguageClient) new NoOpClient())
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

  @Test
  void initializeAdvertisesFullDocumentSync() throws Exception {
    InitializeResult result =
        server.initialize(new InitializeParams()).get(TIMEOUT_SECONDS, TimeUnit.SECONDS);

    assertEquals(
        TextDocumentSyncKind.Full, result.getCapabilities().getTextDocumentSync().getLeft());
    assertNotNull(result.getServerInfo());
    assertEquals("arabicbasic", result.getServerInfo().getName());
  }

  @Test
  void shutdownThenExitIsACleanExit() throws Exception {
    server.initialize(new InitializeParams()).get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
    server.shutdown().get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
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

  /** The server may call back into the client; these tests never need an answer. */
  private static final class NoOpClient implements LanguageClient {
    @Override
    public void telemetryEvent(Object object) {}

    @Override
    public void publishDiagnostics(org.eclipse.lsp4j.PublishDiagnosticsParams diagnostics) {}

    @Override
    public void showMessage(org.eclipse.lsp4j.MessageParams messageParams) {}

    @Override
    public java.util.concurrent.CompletableFuture<org.eclipse.lsp4j.MessageActionItem>
        showMessageRequest(org.eclipse.lsp4j.ShowMessageRequestParams requestParams) {
      return java.util.concurrent.CompletableFuture.completedFuture(null);
    }

    @Override
    public void logMessage(org.eclipse.lsp4j.MessageParams message) {}
  }
}
