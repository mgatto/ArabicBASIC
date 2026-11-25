package com.lisantra.arabicbasic;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.eclipse.lsp4j.Position;
import org.junit.jupiter.api.Test;

class DocumentTextTest {

  @Test
  void parsedTextGetsAFinalLineBreak() {
    assertEquals("اطبع ١\n", new DocumentText("اطبع ١").parsed());
    assertEquals("اطبع ١\n", new DocumentText("اطبع ١\n").parsed());
    assertEquals("\n", new DocumentText("").parsed());
  }

  @Test
  void directionalMarksAreDroppedFromTheParsedText() {
    assertEquals("صار ن = ٦\n", new DocumentText("صار ن \u200F=\u200E ٦").parsed());
  }

  @Test
  void tokenSpansAreReportedOnTheTextTheEditorHolds() {
    // The marks are in the editor's text, so offsets after them must count them.
    String raw = "صار ن \u200F=\u200E ٦";
    DocumentText text = new DocumentText(raw);

    // code points of the parsed text "صار ن = ٦": ٦ is number 8
    Span digit = text.spanOfCodePoints(8, 9);

    assertEquals("٦", raw.substring(digit.start(), digit.end()));
  }

  @Test
  void spansCountUtf16UnitsAcrossSupplementaryCharacters() {
    String raw = "اطبع \"😀\" , س\n";
    DocumentText text = new DocumentText(raw);

    // In the parsed text, س is code point number 11 (the emoji is one code point, not two).
    Span name = text.spanOfCodePoints(11, 12);

    assertEquals("س", raw.substring(name.start(), name.end()));
    assertEquals(new Position(0, 12), text.positionAt(name.start()));
  }

  @Test
  void positionsFollowLineBreaksTheWayEditorsCountThem() {
    DocumentText text = new DocumentText("أ\nب\r\nج\rد");

    assertEquals(new Position(0, 0), text.positionAt(0));
    assertEquals(new Position(1, 0), text.positionAt(2));
    assertEquals(new Position(1, 1), text.positionAt(3));
    assertEquals(new Position(2, 0), text.positionAt(5));
    assertEquals(new Position(3, 0), text.positionAt(7));
    assertEquals(4, text.lineCount());
  }

  @Test
  void offsetAtIsTheInverseOfPositionAt() {
    DocumentText text = new DocumentText("أ\nب\r\nج\rد");

    for (int offset = 0; offset <= text.raw().length(); offset++) {
      if (offset == 4) {
        continue; // between \r and \n: not a position an editor can have
      }
      assertEquals(offset, text.offsetAt(text.positionAt(offset)), "offset " + offset);
    }
  }

  @Test
  void offsetAtClampsToTheDocument() {
    DocumentText text = new DocumentText("أب\nج");

    assertEquals(text.raw().length(), text.offsetAt(new Position(9, 0)));
    assertEquals(2, text.offsetAt(new Position(0, 99)));
    assertEquals(0, text.offsetAt(new Position(-1, 0)));
  }

  @Test
  void lineContentEndExcludesTheLineBreak() {
    DocumentText text = new DocumentText("أب\r\nج");

    assertEquals(2, text.lineContentEnd(0));
    assertEquals(5, text.lineContentEnd(1));
    assertEquals(4, text.lineStart(1));
  }

  @Test
  void tokensAntlrInventedHaveNoSpan() {
    DocumentText text = new DocumentText("x");

    assertNull(text.spanOf((org.antlr.v4.runtime.Token) null));
  }
}
