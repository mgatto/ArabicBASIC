package com.lisantra.arabicbasic;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/**
 * {@link SessionIO} backed by the process's standard streams. Output goes to the current {@link
 * System#out} and {@link System#err}; input is read through a single UTF-8 reader for the whole
 * session, so lines buffered for one INPUT are not lost before the next.
 */
public final class ConsoleSessionIO implements SessionIO {
  private BufferedReader reader;

  @Override
  public void print(String text) {
    System.out.print(text);
  }

  @Override
  public void println(String text) {
    System.out.println(text);
  }

  @Override
  public void error(String text) {
    System.err.println(text);
  }

  @Override
  public void debug(String text) {
    System.out.println(text);
  }

  @Override
  public String readLine() throws IOException {
    if (reader == null) {
      reader = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    }
    return reader.readLine();
  }
}
