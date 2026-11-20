package com.lisantra.arabicbasic;

import com.lisantra.arabicbasic.AnalyzedDocument.Declaration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.antlr.v4.runtime.Token;
import org.eclipse.lsp4j.CompletionItem;
import org.eclipse.lsp4j.CompletionItemKind;
import org.eclipse.lsp4j.TextEdit;
import org.eclipse.lsp4j.jsonrpc.messages.Either;

/** Completion proposals: the language's keywords and built-in functions, and the names in scope. */
final class Completions {
  private Completions() {}

  private record Keyword(String text, CompletionItemKind kind) {}

  private static final List<Keyword> KEYWORDS = buildKeywords();

  /** Everything the lexer treats as a keyword, read from the grammar so the two never drift apart. */
  private static List<Keyword> buildKeywords() {
    Map<String, Keyword> keywords = new LinkedHashMap<>();
    for (int type = 1; type <= ArabicBASICLexer.VOCABULARY.getMaxTokenType(); type++) {
      String symbolic = ArabicBASICLexer.VOCABULARY.getSymbolicName(type);
      String literal = ArabicBASICLexer.VOCABULARY.getLiteralName(type);
      if (literal == null || !TokenClassifier.isKeywordSymbolicName(symbolic)) {
        continue;
      }
      String text = unescape(literal.substring(1, literal.length() - 1));
      keywords.put(
          text,
          new Keyword(
              text,
              symbolic.endsWith("_FN") ? CompletionItemKind.Function : CompletionItemKind.Keyword));
    }
    // Defined by lexer rules with no literal (suffix and question-mark variants), or as an operator.
    for (String text : new String[] {"التالي", "فارغ؟", "MOD"}) {
      keywords.putIfAbsent(text, new Keyword(text, CompletionItemKind.Keyword));
    }
    return List.copyOf(keywords.values());
  }

  /** ANTLR writes non-ASCII characters of a literal as {@code \\uXXXX}; turn them back into characters. */
  private static String unescape(String literal) {
    StringBuilder text = new StringBuilder();
    for (int i = 0; i < literal.length(); i++) {
      char ch = literal.charAt(i);
      if (ch == '\\' && i + 5 < literal.length() && literal.charAt(i + 1) == 'u') {
        text.append((char) Integer.parseInt(literal.substring(i + 2, i + 6), 16));
        i += 5;
      } else {
        text.append(ch);
      }
    }
    return text.toString();
  }

  /** The proposals for the cursor at {@code offset}, or none inside a string or comment. */
  static List<CompletionItem> at(AnalyzedDocument document, int offset, RuntimeMessages messages) {
    Token token = document.tokenAt(offset);
    if (token != null
        && (token.getType() == ArabicBASICLexer.STRING || token.getType() == ArabicBASICLexer.COMMENT)) {
      Span span = document.text().spanOf(token);
      if (span != null && span.start() < offset && offset < span.end()) {
        return List.of();
      }
    }

    Span word = wordBefore(document.text().raw(), offset);
    List<CompletionItem> items = new ArrayList<>();

    Map<String, Declaration> names = new LinkedHashMap<>();
    for (Declaration declaration : document.visibleAt(offset)) {
      names.put(declaration.name(), declaration);
    }
    for (Declaration declaration : names.values()) {
      CompletionItem item = item(document, declaration.name(), word);
      item.setKind(
          declaration.kind() == AnalyzedDocument.Kind.FUNCTION
              ? CompletionItemKind.Function
              : CompletionItemKind.Variable);
      item.setDetail(messages.format(Hover.kindKey(declaration.kind())));
      item.setSortText("0" + declaration.name());
      items.add(item);
    }

    for (Keyword keyword : KEYWORDS) {
      CompletionItem item = item(document, keyword.text(), word);
      item.setKind(keyword.kind());
      item.setSortText("1" + keyword.text());
      items.add(item);
    }
    return items;
  }

  private static CompletionItem item(AnalyzedDocument document, String label, Span word) {
    CompletionItem item = new CompletionItem(label);
    item.setTextEdit(Either.forLeft(new TextEdit(document.text().rangeOf(word), label)));
    return item;
  }

  /** The letters the user has typed of the word the cursor is in or just after. */
  static Span wordBefore(String text, int offset) {
    int start = Math.min(offset, text.length());
    while (start > 0 && isWordCharacter(text.codePointBefore(start))) {
      start -= Character.charCount(text.codePointBefore(start));
    }
    return new Span(start, Math.min(offset, text.length()));
  }

  private static boolean isWordCharacter(int codePoint) {
    return Character.isLetterOrDigit(codePoint)
        || codePoint == '_'
        || codePoint == 0x0640 // tatweel
        || codePoint == 0x061F // Arabic question mark, part of فارغ؟
        || Character.getType(codePoint) == Character.NON_SPACING_MARK
        || codePoint == 0x200C
        || codePoint == 0x200D;
  }
}
