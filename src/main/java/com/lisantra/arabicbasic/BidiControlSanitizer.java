package com.lisantra.arabicbasic;

final class BidiControlSanitizer {
  private BidiControlSanitizer() {}

  /**
   * Source text without directional marks, and where each kept character came from.
   *
   * @param text the sanitized text
   * @param rawIndex {@code rawIndex[i]} is the index in the original text of {@code text.charAt(i)};
   *     the entry at {@code text.length()} is the length of the original text
   */
  record Sanitized(String text, int[] rawIndex) {}

  static String stripDirectionalMarks(String input) {
    if (input == null || input.isEmpty()) {
      return input;
    }

    return sanitize(input).text();
  }

  /**
   * Like {@link #stripDirectionalMarks(String)}, but also reports the original position of every
   * kept character, so positions found in the sanitized text can be shown on the original.
   */
  static Sanitized sanitize(String input) {
    StringBuilder sb = new StringBuilder(input.length());
    int[] rawIndex = new int[input.length() + 1];
    boolean inString = false;
    boolean escaping = false;

    for (int i = 0; i < input.length(); i++) {
      char ch = input.charAt(i);

      if (inString) {
        rawIndex[sb.length()] = i;
        sb.append(ch);
        if (escaping) {
          escaping = false;
        } else if (ch == '\\') {
          escaping = true;
        } else if (ch == '"') {
          inString = false;
        }
        continue;
      }

      if (ch == '"') {
        inString = true;
        rawIndex[sb.length()] = i;
        sb.append(ch);
        continue;
      }

      if (isDirectionalMark(ch)) {
        continue;
      }
      rawIndex[sb.length()] = i;
      sb.append(ch);
    }

    rawIndex[sb.length()] = input.length();
    int[] trimmed = new int[sb.length() + 1];
    System.arraycopy(rawIndex, 0, trimmed, 0, trimmed.length);
    return new Sanitized(sb.toString(), trimmed);
  }

  private static boolean isDirectionalMark(char ch) {
    return switch (ch) {
      case '\u200E', '\u200F', '\u061C', '\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066',
          '\u2067', '\u2068', '\u2069' -> true;
      default -> false;
    };
  }
}
