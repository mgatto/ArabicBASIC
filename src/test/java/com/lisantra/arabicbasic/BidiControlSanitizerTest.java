package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class BidiControlSanitizerTest {
  @Test
  void stripsDirectionalMarksOutsideStrings() {
    String input = "صار ن \u200F=\u200E ٦";

    assertEquals("صار ن = ٦", BidiControlSanitizer.stripDirectionalMarks(input));
  }

  @Test
  void preservesDirectionalMarksInsideStringLiterals() {
    String input = "صار س \u200F=\u200E \"أ\u200Fب\"";

    assertEquals("صار س = \"أ\u200Fب\"", BidiControlSanitizer.stripDirectionalMarks(input));
  }

  @Test
  void sanitizeReportsWhereEveryKeptCharacterCameFrom() {
    String input = "ن\u200F=\"\u200F\"";

    BidiControlSanitizer.Sanitized sanitized = BidiControlSanitizer.sanitize(input);

    assertEquals("ن=\"\u200F\"", sanitized.text());
    assertEquals(sanitized.text().length() + 1, sanitized.rawIndex().length);
    assertEquals(0, sanitized.rawIndex()[0]); // ن
    assertEquals(2, sanitized.rawIndex()[1]); // = (the mark before it was dropped)
    assertEquals(input.length(), sanitized.rawIndex()[sanitized.text().length()]);
  }
}
