package com.lisantra.arabicbasic;

import org.eclipse.lsp4j.jsonrpc.services.JsonNotification;
import org.eclipse.lsp4j.jsonrpc.services.JsonSegment;

/**
 * What the {@code arabicbasic session} process tells its front end while a program runs. All of
 * these are notifications, delivered in the order the program produced them.
 */
@JsonSegment("session")
public interface SessionClient {

  /** Program output (PRINT, INPUT prompts) exactly as written; line breaks are in the text. */
  @JsonNotification
  void output(SessionOutputParams params);

  /** A syntax or runtime error, with the source range it refers to when known. */
  @JsonNotification
  void error(SessionErrorParams params);

  /** An interpreter trace line; only sent when the session was started with {@code --debug}. */
  @JsonNotification
  void debug(SessionDebugParams params);

  /**
   * The program is waiting for a line of input. Any prompt was already sent as {@link
   * #output(SessionOutputParams)}. Answer with {@link SessionService#input(SessionInputParams)}.
   */
  @JsonNotification
  void inputRequest();
}
