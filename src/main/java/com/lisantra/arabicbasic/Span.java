package com.lisantra.arabicbasic;

/**
 * A range of an editor document, as UTF-16 offsets into the text the editor sent (the same unit
 * Java strings and the Language Server Protocol use); {@code end} is exclusive.
 */
public record Span(int start, int end) {

  public boolean contains(int offset) {
    return offset >= start && offset <= end;
  }

  public int length() {
    return end - start;
  }
}
