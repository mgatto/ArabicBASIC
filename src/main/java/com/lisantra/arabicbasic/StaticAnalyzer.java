package com.lisantra.arabicbasic;

import com.lisantra.arabicbasic.AnalyzedDocument.Declaration;
import com.lisantra.arabicbasic.AnalyzedDocument.FunctionDefinition;
import com.lisantra.arabicbasic.AnalyzedDocument.Kind;
import com.lisantra.arabicbasic.AnalyzedDocument.Problem;
import com.lisantra.arabicbasic.AnalyzedDocument.Reference;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import org.antlr.v4.runtime.Token;
import org.eclipse.lsp4j.DiagnosticSeverity;

/**
 * Walks a parse tree in program order and records which names are declared and used, without
 * running anything.
 *
 * <p>BASIC scope is one global table, so a use resolves to the latest declaration of that name
 * before it in the text. That is exactly what runs the first time control reaches the use, so a use
 * with no earlier declaration is a real problem. It is a warning, not an error, only because an
 * interactive session may have declared the name in an earlier run. A function body runs when the
 * function is called, so its uses resolve against every declaration in the document.
 */
final class StaticAnalyzer extends ArabicBASICBaseVisitor<Void> {
  final List<Declaration> declarations = new ArrayList<>();
  final List<Reference> references = new ArrayList<>();
  final List<Problem> problems = new ArrayList<>();
  final List<FunctionDefinition> functions = new ArrayList<>();

  private final DocumentText text;
  private final RuntimeMessages messages;

  /** Declarations seen so far, by name, parameters excluded. */
  private final Map<String, List<Declaration>> byName = new HashMap<>();

  private final Map<Declaration, Declaration> parameterOf = new IdentityHashMap<>();
  private final List<Reference> deferred = new ArrayList<>();
  private Declaration currentFunction;

  StaticAnalyzer(DocumentText text, RuntimeMessages messages) {
    this.text = text;
    this.messages = messages;
  }

  /** Resolves the uses inside function bodies, which have to wait until every declaration is known. */
  void finish() {
    for (Reference reference : deferred) {
      Declaration parameter = parameterOf.get(reference.insideFunction);
      if (parameter != null && parameter.name().equals(reference.name)) {
        reference.resolved = parameter;
      } else {
        reference.resolved = latest(reference.name);
      }
      check(reference);
    }
  }

  private Declaration latest(String name) {
    List<Declaration> declared = byName.get(name);
    return declared == null || declared.isEmpty() ? null : declared.get(declared.size() - 1);
  }

  private Declaration declare(Token token, Kind kind, Span statement) {
    Span span = text.spanOf(token);
    if (span == null || statement == null) {
      return null;
    }
    Declaration declaration = new Declaration(token.getText(), kind, span, statement, null);
    declarations.add(declaration);
    byName.computeIfAbsent(declaration.name(), name -> new ArrayList<>()).add(declaration);
    return declaration;
  }

  private void use(Token token, boolean call) {
    Span span = text.spanOf(token);
    if (span == null) {
      return;
    }
    Reference reference = new Reference(token.getText(), span, call, currentFunction);
    references.add(reference);
    if (currentFunction != null) {
      deferred.add(reference);
    } else {
      reference.resolved = latest(reference.name);
      check(reference);
    }
  }

  private void check(Reference reference) {
    Declaration resolved = reference.resolved;
    if (resolved == null) {
      String key = reference.call ? "error.functionUndefined" : "error.variableUndeclared";
      problems.add(
          new Problem(reference.span, DiagnosticSeverity.Warning, messages.format(key, reference.name)));
    } else if (reference.call && resolved.kind() != Kind.FUNCTION) {
      problems.add(
          new Problem(
              reference.span,
              DiagnosticSeverity.Error,
              messages.format("error.notAFunction", reference.name)));
    }
  }

  @Override
  public Void visitName(ArabicBASIC.NameContext ctx) {
    if (ctx.IDENTIFIER() != null) {
      use(ctx.IDENTIFIER().getSymbol(), false);
    }
    return null;
  }

  @Override
  public Void visitSubscript(ArabicBASIC.SubscriptContext ctx) {
    if (ctx.IDENTIFIER() != null) {
      use(ctx.IDENTIFIER().getSymbol(), false);
    }
    return null;
  }

  @Override
  public Void visitArrayAccess(ArabicBASIC.ArrayAccessContext ctx) {
    if (ctx.IDENTIFIER() != null) {
      use(ctx.IDENTIFIER().getSymbol(), false);
    }
    if (ctx.subscript() != null) {
      visit(ctx.subscript());
    }
    return null;
  }

  @Override
  public Void visitArrayAssignment(ArabicBASIC.ArrayAssignmentContext ctx) {
    if (ctx.IDENTIFIER() != null) {
      use(ctx.IDENTIFIER().getSymbol(), false);
    }
    if (ctx.subscript() != null) {
      visit(ctx.subscript());
    }
    if (ctx.expression() != null) {
      visit(ctx.expression());
    }
    return null;
  }

  /** The value is worked out before the names exist, so {@code صار س = س + 1} needs an earlier س. */
  @Override
  public Void visitSimpleAssignment(ArabicBASIC.SimpleAssignmentContext ctx) {
    if (ctx.expression() != null) {
      visit(ctx.expression());
    }
    Span statement = text.spanOf(ctx);
    for (Token name : ctx.name) {
      declare(name, Kind.VARIABLE, statement);
    }
    return null;
  }

  @Override
  public Void visitInput(ArabicBASIC.InputContext ctx) {
    Span statement = text.spanOf(ctx);
    for (Token variable : ctx.var) {
      declare(variable, Kind.INPUT_VARIABLE, statement);
    }
    return null;
  }

  @Override
  public Void visitForLoop(ArabicBASIC.ForLoopContext ctx) {
    if (ctx.expression() != null) {
      visit(ctx.expression());
    }
    Declaration control = declare(ctx.control, Kind.LOOP_VARIABLE, text.spanOf(ctx));
    if (ctx.block() != null) {
      visit(ctx.block());
    }

    Span nextSpan = text.spanOf(ctx.next);
    if (control != null && nextSpan != null) {
      Reference next = new Reference(ctx.next.getText(), nextSpan, false, currentFunction);
      next.resolved = control;
      references.add(next);
      if (!control.name().equals(next.name)) {
        problems.add(
            new Problem(
                nextSpan,
                DiagnosticSeverity.Error,
                messages.format("error.forNextVariableMismatch", control.name(), next.name)));
      }
    }
    return null;
  }

  @Override
  public Void visitDefineSingleLineFunction(ArabicBASIC.DefineSingleLineFunctionContext ctx) {
    Span statement = text.spanOf(ctx);
    Declaration function = declare(ctx.funcName, Kind.FUNCTION, statement);
    if (function == null) {
      return null;
    }
    // A definition being typed ends early (at the `=`), but the user is still writing its body, so
    // count the rest of its line as part of it.
    int lineEnd = text.lineContentEnd(text.positionAt(statement.end()).getLine());
    functions.add(new FunctionDefinition(function, new Span(statement.start(), Math.max(statement.end(), lineEnd))));

    if (ctx.variable() instanceof ArabicBASIC.NameContext name && name.IDENTIFIER() != null) {
      Span span = text.spanOf(name.IDENTIFIER().getSymbol());
      if (span != null) {
        Declaration parameter =
            new Declaration(name.IDENTIFIER().getText(), Kind.PARAMETER, span, statement, function);
        declarations.add(parameter);
        parameterOf.put(function, parameter);
      }
    }

    Declaration outer = currentFunction;
    currentFunction = function;
    try {
      if (ctx.expression() != null) {
        visit(ctx.expression());
      }
    } finally {
      currentFunction = outer;
    }
    return null;
  }

  @Override
  public Void visitCallFunction(ArabicBASIC.CallFunctionContext ctx) {
    use(ctx.funcName, true);
    if (ctx.variable() != null) {
      visit(ctx.variable());
    }
    return null;
  }
}
