package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.eclipse.lsp4j.jsonrpc.Launcher;
import org.eclipse.lsp4j.jsonrpc.ResponseErrorException;
import org.eclipse.lsp4j.jsonrpc.messages.ResponseErrorCode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Drives {@link SessionServer} over a real JSON-RPC connection, as the desktop app will. */
class SessionServerTest {
  private static final long TIMEOUT_SECONDS = 10;

  /** Collects what the server sends, in order. */
  private static final class RecordingClient implements SessionClient {
    final BlockingQueue<Object> events = new LinkedBlockingQueue<>();

    @Override
    public void output(SessionOutputParams params) {
      events.add(params);
    }

    @Override
    public void error(SessionErrorParams params) {
      events.add(params);
    }

    @Override
    public void debug(SessionDebugParams params) {
      events.add(params);
    }

    @Override
    public void inputRequest() {
      events.add("inputRequest");
    }

    <T> T next(Class<T> type) throws InterruptedException {
      Object event = events.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS);
      assertNotNull(event, "timed out waiting for " + type.getSimpleName());
      return type.cast(event);
    }

    /** All output text received so far. */
    String drainOutput() {
      StringBuilder text = new StringBuilder();
      Object event;
      while ((event = events.poll()) != null) {
        if (event instanceof SessionOutputParams output) {
          text.append(output.text());
        }
      }
      return text.toString();
    }
  }

  private LoopbackConnection connection;
  private RecordingClient client;
  private SessionService server;
  private Future<?> serverRun;
  private ExecutorService threads;
  private volatile int serverExitCode = -1;

  @BeforeEach
  void connect() throws Exception {
    connection = new LoopbackConnection();
    client = new RecordingClient();
    threads = Executors.newCachedThreadPool();

    serverRun =
        threads.submit(
            () -> {
              try {
                serverExitCode =
                    new SessionServer(Locale.ENGLISH, false)
                        .serve(connection.serverIn(), connection.serverOut());
              } catch (Exception e) {
                throw new IllegalStateException(e);
              }
            });

    Launcher<SessionService> launcher =
        new Launcher.Builder<SessionService>()
            .setLocalService(client)
            .setRemoteInterface(SessionService.class)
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

  private SessionRunResult run(String source) throws Exception {
    return server.run(new SessionRunParams(source, null)).get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
  }

  @Test
  void runSendsOutputThenStatus() throws Exception {
    SessionRunResult result = run("اطبع \"مرحبا\"");

    assertEquals("ok", result.status());
    assertEquals("مرحبا ", client.drainOutput());
  }

  @Test
  void variablesPersistBetweenRunsUntilReset() throws Exception {
    run("صار ن = ٦");
    assertEquals("ok", run("اطبع ن").status());
    assertEquals("٦\n", client.drainOutput());

    server.reset().get(TIMEOUT_SECONDS, TimeUnit.SECONDS);

    assertEquals("error", run("اطبع ن").status());
    SessionErrorParams error = client.next(SessionErrorParams.class);
    assertTrue(error.text().contains("'ن'"), () -> "error: " + error);
  }

  @Test
  void syntaxErrorIsReportedWithRange() throws Exception {
    assertEquals("error", run("(").status());

    SessionErrorParams error = client.next(SessionErrorParams.class);
    assertTrue(error.text().contains("Syntax error"), () -> "error: " + error);
    assertNotNull(error.range());
    assertEquals(1, error.range().line());
    assertEquals(0, error.range().column());
    assertEquals(1, error.range().endLine());
    assertTrue(error.range().endColumn() > error.range().column());
  }

  @Test
  void runtimeErrorIsReportedWithRange() throws Exception {
    assertEquals("error", run("صار ن = ١\nاطبع س").status());

    SessionErrorParams error = client.next(SessionErrorParams.class);
    assertNotNull(error.range());
    assertEquals(2, error.range().line());
    assertTrue(error.text().contains("'س'"), () -> "error: " + error);
  }

  @Test
  void inputRoundTrip() throws Exception {
    CompletableFuture<SessionRunResult> pending =
        server.run(new SessionRunParams("ادخل أ\nاطبع أ + ١\n", null));

    assertEquals("inputRequest", firstInputRequest());
    server.input(new SessionInputParams("41"));

    assertEquals("ok", pending.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status());
    assertTrue(client.drainOutput().contains("٤٢"));
  }

  @Test
  void endOfInputIsReportedAsAnError() throws Exception {
    CompletableFuture<SessionRunResult> pending =
        server.run(new SessionRunParams("ادخل أ\n", null));

    firstInputRequest();
    server.input(new SessionInputParams(null));

    assertEquals("error", pending.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status());
    SessionErrorParams error = client.next(SessionErrorParams.class);
    assertTrue(error.text().contains("Input ended"), () -> "error: " + error);
  }

  @Test
  void stopEndsAnEndlessLoop() throws Exception {
    CompletableFuture<SessionRunResult> pending =
        server.run(new SessionRunParams("صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n", null));

    Thread.sleep(100);
    server.stop();

    assertEquals("cancelled", pending.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status());
  }

  @Test
  void stopEndsAProgramWaitingForInput() throws Exception {
    CompletableFuture<SessionRunResult> pending =
        server.run(new SessionRunParams("ادخل أ\n", null));

    firstInputRequest();
    server.stop();

    assertEquals("cancelled", pending.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status());
  }

  @Test
  void sessionIsUsableAfterAStoppedRun() throws Exception {
    CompletableFuture<SessionRunResult> pending =
        server.run(new SessionRunParams("ادخل أ\n", null));
    firstInputRequest();
    server.stop();
    pending.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
    client.events.clear();

    assertEquals("ok", run("اطبع ٧").status());
    assertEquals("٧\n", client.drainOutput());
  }

  @Test
  void secondRunWhileRunningIsRejected() throws Exception {
    CompletableFuture<SessionRunResult> pending =
        server.run(new SessionRunParams("ادخل أ\n", null));
    firstInputRequest();

    ExecutionException rejected =
        assertThrows(
            ExecutionException.class,
            () -> server.run(new SessionRunParams("اطبع ١", null)).get(TIMEOUT_SECONDS, TimeUnit.SECONDS));
    ResponseErrorException cause = (ResponseErrorException) rejected.getCause();
    assertEquals(ResponseErrorCode.InvalidRequest.getValue(), cause.getResponseError().getCode());

    ExecutionException resetRejected =
        assertThrows(
            ExecutionException.class, () -> server.reset().get(TIMEOUT_SECONDS, TimeUnit.SECONDS));
    assertTrue(resetRejected.getCause() instanceof ResponseErrorException);

    server.stop();
    pending.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
  }

  @Test
  void exitNotificationEndsTheServer() throws Exception {
    server.exit();

    serverRun.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
    assertEquals(0, serverExitCode);
  }

  @Test
  void closingTheConnectionEndsTheServer() throws Exception {
    connection.closeClient();

    serverRun.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
    assertEquals(0, serverExitCode);
  }

  /** Skips output (such as an INPUT prompt) until the program asks for input. */
  private String firstInputRequest() throws InterruptedException {
    while (true) {
      Object event = client.next(Object.class);
      if ("inputRequest".equals(event)) {
        return (String) event;
      }
    }
  }

  @Test
  void noDebugTraceIsSentWhenDebugIsOff() throws Exception {
    run("اطبع ١");

    for (Object event : client.events) {
      assertTrue(!(event instanceof SessionDebugParams), () -> "unexpected: " + event);
    }
  }
}
