package com.lisantra.arabicbasic;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicReference;
import org.eclipse.lsp4j.jsonrpc.Launcher;
import org.eclipse.lsp4j.jsonrpc.ResponseErrorException;
import org.eclipse.lsp4j.jsonrpc.messages.ResponseError;
import org.eclipse.lsp4j.jsonrpc.messages.ResponseErrorCode;

/**
 * Serves a {@link ReplSession} over JSON-RPC (see {@link SessionService}). One thread reads
 * messages and a worker thread runs the program, so {@code stop} and {@code input} are handled
 * while a program is running.
 */
public final class SessionServer implements SessionService {

  /** What a blocked {@link ProtocolIO#readLine()} is waiting for. */
  private record InputItem(String text, boolean cancel) {
    static final InputItem END_OF_INPUT = new InputItem(null, false);
    static final InputItem CANCEL = new InputItem(null, true);
  }

  private final ReplSession session;
  private final ExecutorService worker = Executors.newSingleThreadExecutor(daemonThreads("session-worker"));
  private final BlockingQueue<InputItem> inputs = new LinkedBlockingQueue<>();
  private final AtomicReference<CancellationToken> running = new AtomicReference<>();
  private final CompletableFuture<Void> done = new CompletableFuture<>();
  private volatile SessionClient client;

  /**
   * @param messageLocale locale for interpreter messages, or {@code null} for Arabic
   */
  public SessionServer(Locale messageLocale, boolean showDebug) {
    this.session = new ReplSession(messageLocale, showDebug, false, new ProtocolIO());
  }

  /**
   * Serves the protocol until {@code exit} arrives or {@code in} reaches end of input, then stops
   * any running program.
   *
   * @return the process exit code
   */
  public int serve(InputStream in, OutputStream out) {
    ExecutorService rpcThreads = Executors.newCachedThreadPool(daemonThreads("session-rpc"));
    try {
      Launcher<SessionClient> launcher =
          new Launcher.Builder<SessionClient>()
              .setLocalService(this)
              .setRemoteInterface(SessionClient.class)
              .setInput(in)
              .setOutput(out)
              .setExecutorService(rpcThreads)
              .create();
      client = launcher.getRemoteProxy();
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
              "session-listener");
      watcher.setDaemon(true);
      watcher.start();

      done.join();
      listening.cancel(true);
      return 0;
    } finally {
      stop();
      worker.shutdownNow();
      rpcThreads.shutdownNow();
    }
  }

  @Override
  public CompletableFuture<SessionRunResult> run(SessionRunParams params) {
    CancellationToken token = new CancellationToken();
    if (!running.compareAndSet(null, token)) {
      return CompletableFuture.failedFuture(invalidRequest("A program is already running."));
    }

    inputs.clear();
    String name = params.name() != null ? params.name() : "<input>";
    return CompletableFuture.supplyAsync(
        () -> {
          try {
            ReplSession.RunStatus status = session.run(params.source(), name, token);
            return new SessionRunResult(status.name().toLowerCase(Locale.ROOT));
          } finally {
            running.set(null);
          }
        },
        worker);
  }

  @Override
  public void input(SessionInputParams params) {
    String text = params != null ? params.text() : null;
    inputs.add(text != null ? new InputItem(text, false) : InputItem.END_OF_INPUT);
  }

  @Override
  public void stop() {
    CancellationToken token = running.get();
    if (token != null) {
      token.cancel();
      inputs.add(InputItem.CANCEL); // wakes a program blocked waiting for input
    }
  }

  @Override
  public CompletableFuture<Void> reset() {
    if (running.get() != null) {
      return CompletableFuture.failedFuture(invalidRequest("A program is running."));
    }
    session.reset();
    return CompletableFuture.completedFuture(null);
  }

  @Override
  public void exit() {
    done.complete(null);
  }

  private static ResponseErrorException invalidRequest(String message) {
    return new ResponseErrorException(
        new ResponseError(ResponseErrorCode.InvalidRequest, message, null));
  }

  private static ThreadFactory daemonThreads(String name) {
    return runnable -> {
      Thread thread = new Thread(runnable, name);
      thread.setDaemon(true);
      return thread;
    };
  }

  /** Turns the interpreter's input and output into protocol notifications. */
  private final class ProtocolIO implements SessionIO {
    @Override
    public void print(String text) {
      client.output(new SessionOutputParams(text));
    }

    @Override
    public void println(String text) {
      print(text + "\n");
    }

    @Override
    public void error(String text) {
      error(text, DeclarationSite.UNKNOWN);
    }

    @Override
    public void error(String text, DeclarationSite site) {
      client.error(new SessionErrorParams(text, SessionRange.of(site)));
    }

    @Override
    public void debug(String text) {
      client.debug(new SessionDebugParams(text));
    }

    @Override
    public String readLine() throws IOException {
      client.inputRequest();
      try {
        InputItem item = inputs.take();
        if (item.cancel()) {
          throw new ExecutionCancelledException();
        }
        return item.text();
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new ExecutionCancelledException();
      }
    }
  }
}
