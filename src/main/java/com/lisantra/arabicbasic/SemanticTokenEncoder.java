package com.lisantra.arabicbasic;

import com.lisantra.arabicbasic.AnalyzedDocument.Declaration;
import com.lisantra.arabicbasic.AnalyzedDocument.Kind;
import com.lisantra.arabicbasic.AnalyzedDocument.Reference;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.antlr.v4.runtime.Token;
import org.eclipse.lsp4j.Position;
import org.eclipse.lsp4j.SemanticTokensLegend;

/**
 * Syntax highlighting for editors that ask the server for it (Language Server Protocol semantic
 * tokens). Keywords, numbers, strings and comments come from the lexer ({@link TokenClassifier});
 * names are told apart as variables, functions and parameters using the analysis.
 */
final class SemanticTokenEncoder {
  private SemanticTokenEncoder() {}

  static final List<String> TYPES =
      List.of("keyword", "number", "string", "comment", "variable", "function", "parameter");

  static final List<String> MODIFIERS = List.of("declaration");

  private static final int VARIABLE = 4;
  private static final int FUNCTION = 5;
  private static final int PARAMETER = 6;

  static SemanticTokensLegend legend() {
    return new SemanticTokensLegend(TYPES, MODIFIERS);
  }

  /** The encoded tokens: five integers per token, each position relative to the previous token. */
  static List<Integer> encode(AnalyzedDocument document) {
    DocumentText text = document.text();

    Map<Integer, Declaration> declarationsByStart = new HashMap<>();
    for (Declaration declaration : document.declarations()) {
      declarationsByStart.put(declaration.nameSpan().start(), declaration);
    }
    Map<Integer, Reference> referencesByStart = new HashMap<>();
    for (Reference reference : document.references()) {
      referencesByStart.put(reference.span().start(), reference);
    }

    List<Integer> data = new ArrayList<>();
    int previousLine = 0;
    int previousCharacter = 0;
    for (Token token : document.tokens()) {
      Span span = text.spanOf(token);
      if (span == null || token.getType() == Token.EOF) {
        continue;
      }

      int type = -1;
      int modifiers = 0;
      if (token.getType() == ArabicBASICLexer.IDENTIFIER) {
        Declaration declaration = declarationsByStart.get(span.start());
        Reference reference = referencesByStart.get(span.start());
        Declaration symbol = declaration != null ? declaration : reference != null ? reference.resolved() : null;
        type = symbol == null ? VARIABLE : typeOf(symbol.kind());
        modifiers = declaration != null ? 1 : 0;
      } else {
        TokenClassifier.TokenType classified = TokenClassifier.classifyToken(token);
        if (classified != null) {
          type =
              switch (classified) {
                case KEYWORD -> 0;
                case NUMBER -> 1;
                case STRING -> 2;
                case COMMENT -> 3;
              };
        }
      }
      if (type < 0) {
        continue;
      }

      // A token may not run across lines; a string can, and a comment includes its line break.
      int cursor = span.start();
      while (cursor < span.end()) {
        Position position = text.positionAt(cursor);
        int segmentEnd = Math.min(span.end(), text.lineContentEnd(position.getLine()));
        if (segmentEnd > cursor) {
          int deltaLine = position.getLine() - previousLine;
          int deltaStart =
              deltaLine == 0 ? position.getCharacter() - previousCharacter : position.getCharacter();
          data.add(deltaLine);
          data.add(deltaStart);
          data.add(segmentEnd - cursor);
          data.add(type);
          data.add(modifiers);
          previousLine = position.getLine();
          previousCharacter = position.getCharacter();
          cursor = segmentEnd;
        } else {
          cursor = text.lineStart(position.getLine() + 1);
          if (cursor <= text.lineStart(position.getLine())) {
            break;
          }
        }
      }
    }
    return data;
  }

  private static int typeOf(Kind kind) {
    return switch (kind) {
      case FUNCTION -> FUNCTION;
      case PARAMETER -> PARAMETER;
      default -> VARIABLE;
    };
  }
}
