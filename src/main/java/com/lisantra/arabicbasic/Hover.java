package com.lisantra.arabicbasic;

import com.lisantra.arabicbasic.AnalyzedDocument.Declaration;
import com.lisantra.arabicbasic.AnalyzedDocument.Kind;
import com.lisantra.arabicbasic.AnalyzedDocument.Reference;
import org.eclipse.lsp4j.MarkupContent;
import org.eclipse.lsp4j.MarkupKind;

/** What the editor shows when the pointer rests on a name. */
final class Hover {
  private Hover() {}

  static String kindKey(Kind kind) {
    return switch (kind) {
      case VARIABLE -> "hover.kind.variable";
      case LOOP_VARIABLE -> "hover.kind.loopVariable";
      case INPUT_VARIABLE -> "hover.kind.inputVariable";
      case FUNCTION -> "hover.kind.function";
      case PARAMETER -> "hover.kind.parameter";
    };
  }

  /**
   * @return the hover for the name at {@code offset}, or {@code null} if there is no name there or
   *     it is not defined
   */
  static org.eclipse.lsp4j.Hover at(AnalyzedDocument document, int offset, RuntimeMessages messages) {
    Declaration declaration = document.declarationAt(offset);
    Reference reference = declaration == null ? document.referenceAt(offset) : null;
    Span span;
    String name;
    Declaration symbol;
    if (declaration != null) {
      span = declaration.nameSpan();
      name = declaration.name();
      symbol = declaration;
    } else if (reference != null) {
      span = reference.span();
      name = reference.name();
      symbol = reference.resolved();
    } else {
      return null;
    }

    // A name that is not defined yet is already marked as a problem; hovering has nothing to add.
    if (symbol == null) {
      return null;
    }

    StringBuilder markdown = new StringBuilder();
    markdown
        .append("**")
        .append(messages.format(kindKey(symbol.kind())))
        .append("** `")
        .append(signature(document, symbol))
        .append("`\n\n");
    Declaration first = firstDeclaration(document, symbol);
    int[] lineAndColumn = document.text().lineAndColumn(first.nameSpan().start());
    markdown.append(messages.format("hover.declaredAt", lineAndColumn[0], lineAndColumn[1]));

    org.eclipse.lsp4j.Hover hover =
        new org.eclipse.lsp4j.Hover(new MarkupContent(MarkupKind.MARKDOWN, markdown.toString()));
    hover.setRange(document.text().rangeOf(span));
    return hover;
  }

  /** A function reads as a call, {@code f(x)}; every other name as itself. */
  private static String signature(AnalyzedDocument document, Declaration symbol) {
    if (symbol.kind() != Kind.FUNCTION) {
      return symbol.name();
    }
    for (Declaration declaration : document.declarations()) {
      if (declaration.owner() == symbol) {
        return symbol.name() + "(" + declaration.name() + ")";
      }
    }
    return symbol.name() + "()";
  }

  /** Assignments to one name are one variable, so say where it first appears. */
  private static Declaration firstDeclaration(AnalyzedDocument document, Declaration symbol) {
    if (symbol.kind() == Kind.PARAMETER) {
      return symbol;
    }
    for (Declaration declaration : document.declarations()) {
      if (declaration.kind() != Kind.PARAMETER && declaration.name().equals(symbol.name())) {
        return declaration;
      }
    }
    return symbol;
  }
}
