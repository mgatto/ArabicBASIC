package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

class TokenClassifierTest {

  @Test
  void classifiesKeyword() {
    List<TokenClassifier.TokenSpan> spans = TokenClassifier.classify("صار ن = ٦");

    assertFalse(spans.isEmpty());
    assertTrue(
        spans.stream().anyMatch(s -> s.type() == TokenClassifier.TokenType.KEYWORD),
        () -> "spans: " + spans);
  }

  @Test
  void classifiesNumber() {
    List<TokenClassifier.TokenSpan> spans = TokenClassifier.classify("اطبع ١٢٣");

    assertTrue(
        spans.stream().anyMatch(s -> s.type() == TokenClassifier.TokenType.NUMBER),
        () -> "spans: " + spans);
  }

  @Test
  void classifiesString() {
    List<TokenClassifier.TokenSpan> spans = TokenClassifier.classify("اطبع \"مرحبا\"");

    assertTrue(
        spans.stream().anyMatch(s -> s.type() == TokenClassifier.TokenType.STRING),
        () -> "spans: " + spans);
  }

  @Test
  void emptyTextHasNoSpans() {
    assertTrue(TokenClassifier.classify("").isEmpty());
    assertTrue(TokenClassifier.classify(null).isEmpty());
  }

  @Test
  void spansUseUtf16OffsetsEvenAfterSupplementaryCharacters() {
    String text = "اطبع \"😀\" اطبع";

    List<TokenClassifier.TokenSpan> spans = TokenClassifier.classify(text);

    assertEquals(3, spans.size(), () -> "spans: " + spans);
    assertEquals("اطبع", text.substring(spans.get(0).start(), spans.get(0).end()));
    assertEquals("\"😀\"", text.substring(spans.get(1).start(), spans.get(1).end()));
    assertEquals("اطبع", text.substring(spans.get(2).start(), spans.get(2).end()));
  }
}
