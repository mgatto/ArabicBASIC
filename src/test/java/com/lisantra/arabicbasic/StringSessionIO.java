package com.lisantra.arabicbasic;

import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;

/** In-memory {@link SessionIO} for tests: queued input lines in, captured text out. */
final class StringSessionIO implements SessionIO {
  private final Deque<String> inputLines;
  private final StringBuilder out = new StringBuilder();
  private final StringBuilder err = new StringBuilder();
  private final StringBuilder debug = new StringBuilder();

  StringSessionIO(String... inputLines) {
    this.inputLines = new ArrayDeque<>(Arrays.asList(inputLines));
  }

  @Override
  public void print(String text) {
    out.append(text);
  }

  @Override
  public void println(String text) {
    out.append(text).append('\n');
  }

  @Override
  public void error(String text) {
    err.append(text).append('\n');
  }

  @Override
  public void debug(String text) {
    debug.append(text).append('\n');
  }

  @Override
  public String readLine() {
    return inputLines.pollFirst();
  }

  String out() {
    return out.toString();
  }

  String err() {
    return err.toString();
  }

  String debugText() {
    return debug.toString();
  }
}
