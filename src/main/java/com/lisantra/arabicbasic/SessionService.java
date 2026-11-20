package com.lisantra.arabicbasic;

import java.util.concurrent.CompletableFuture;
import org.eclipse.lsp4j.jsonrpc.services.JsonNotification;
import org.eclipse.lsp4j.jsonrpc.services.JsonRequest;
import org.eclipse.lsp4j.jsonrpc.services.JsonSegment;

/**
 * What a front end (the desktop app) can ask of the {@code arabicbasic session} process. The wire
 * format is JSON-RPC 2.0 with {@code Content-Length} framing, as in the Language Server Protocol;
 * method names are {@code session/<method>}.
 *
 * <p>One session holds one global scope. Only one program runs at a time.
 */
@JsonSegment("session")
public interface SessionService {

  /**
   * Runs a chunk of source text in the session; variables persist between runs. The response is
   * sent when the program finishes, is stopped, or fails. Program output, errors and INPUT
   * requests arrive as {@link SessionClient} notifications while it runs.
   *
   * <p>Fails with an {@code InvalidRequest} error if a program is already running.
   */
  @JsonRequest
  CompletableFuture<SessionRunResult> run(SessionRunParams params);

  /**
   * Answers a pending {@link SessionClient#inputRequest()} with one line of text. A {@code null}
   * text means end of input.
   */
  @JsonNotification
  void input(SessionInputParams params);

  /** Stops the running program, if any. */
  @JsonNotification
  void stop();

  /**
   * Forgets every variable.
   *
   * <p>Fails with an {@code InvalidRequest} error if a program is running.
   */
  @JsonRequest
  CompletableFuture<Void> reset();

  /** Ends the session and the process. Closing standard input does the same. */
  @JsonNotification
  void exit();
}
