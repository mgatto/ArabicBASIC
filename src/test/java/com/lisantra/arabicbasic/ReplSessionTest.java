package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

class ReplSessionTest {

  private static ReplSession session(StringSessionIO io) {
    return new ReplSession(Locale.ENGLISH, false, false, io);
  }

  @Test
  void variablesPersistBetweenRuns() {
    StringSessionIO io = new StringSessionIO();
    ReplSession session = session(io);

    assertEquals(ReplSession.RunStatus.OK, session.run("صار ن = ٦", new CancellationToken()));
    assertEquals(ReplSession.RunStatus.OK, session.run("اطبع ن", new CancellationToken()));

    assertTrue(io.out().contains("٦"), () -> "out: " + io.out());
  }

  @Test
  void resetForgetsVariables() {
    StringSessionIO io = new StringSessionIO();
    ReplSession session = session(io);
    session.run("صار ن = ٦", new CancellationToken());

    session.reset();
    ReplSession.RunStatus status = session.run("اطبع ن", new CancellationToken());

    assertEquals(ReplSession.RunStatus.ERROR, status);
    assertTrue(io.err().contains("'ن'"), () -> "err: " + io.err());
  }

  @Test
  void directionalMarksAroundOperatorsAreIgnored() {
    StringSessionIO io = new StringSessionIO();

    ReplSession.RunStatus status =
        session(io).run("صار ن \u200F=\u200E ٦", new CancellationToken());

    assertEquals(ReplSession.RunStatus.OK, status);
    assertEquals("", io.err());
  }

  @Test
  void printGoesThroughSessionIo() {
    StringSessionIO io = new StringSessionIO();

    session(io).run("اطبع \"مرحبا\"", new CancellationToken());

    assertTrue(io.out().contains("مرحبا"), () -> "out: " + io.out());
  }

  @Test
  void syntaxErrorIsReportedWithPosition() {
    StringSessionIO io = new StringSessionIO();

    ReplSession.RunStatus status = session(io).run("(", new CancellationToken());

    assertEquals(ReplSession.RunStatus.ERROR, status);
    assertTrue(io.err().contains("line 1, column 1: Syntax error:"), () -> "err: " + io.err());
  }

  @Test
  void syntaxErrorDoesNotEndTheSession() {
    StringSessionIO io = new StringSessionIO();
    ReplSession session = session(io);

    session.run("(", new CancellationToken());
    ReplSession.RunStatus status = session.run("اطبع ١", new CancellationToken());

    assertEquals(ReplSession.RunStatus.OK, status);
  }

  @Test
  void runtimeErrorIsReportedWithPosition() {
    StringSessionIO io = new StringSessionIO();

    ReplSession.RunStatus status = session(io).run("اطبع س", new CancellationToken());

    assertEquals(ReplSession.RunStatus.ERROR, status);
    assertTrue(io.err().contains("line 1"), () -> "err: " + io.err());
    assertTrue(io.err().contains("'س'"), () -> "err: " + io.err());
  }

  @Test
  void consecutiveInputStatementsReadSuccessiveLines() {
    StringSessionIO io = new StringSessionIO("3", "5");

    ReplSession.RunStatus status =
        session(io).run("ادخل أ\nادخل ب\nاطبع أ + ب\n", new CancellationToken());

    assertEquals(ReplSession.RunStatus.OK, status);
    assertTrue(io.out().contains("٨"), () -> "out: " + io.out());
  }

  @Test
  void inputAtEndOfInputIsAnError() {
    StringSessionIO io = new StringSessionIO();

    ReplSession.RunStatus status = session(io).run("ادخل أ\n", new CancellationToken());

    assertEquals(ReplSession.RunStatus.ERROR, status);
    assertTrue(io.err().contains("Input ended"), () -> "err: " + io.err());
  }

  @Test
  void alreadyCancelledRunStopsBeforeRunning() {
    StringSessionIO io = new StringSessionIO();
    CancellationToken token = new CancellationToken();
    token.cancel();

    ReplSession.RunStatus status = session(io).run("اطبع ١", token);

    assertEquals(ReplSession.RunStatus.CANCELLED, status);
    assertEquals("", io.out());
  }

  @Test
  void endlessLoopCanBeCancelledFromAnotherThread() throws Exception {
    StringSessionIO io = new StringSessionIO();
    CancellationToken token = new CancellationToken();
    String endlessLoop = "صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n";

    CompletableFuture<ReplSession.RunStatus> run =
        CompletableFuture.supplyAsync(() -> session(io).run(endlessLoop, token));
    Thread.sleep(100);
    token.cancel();

    assertEquals(ReplSession.RunStatus.CANCELLED, run.get(10, TimeUnit.SECONDS));
  }
}
