package com.lisantra.arabicbasic;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.antlr.v4.runtime.CharStreams;
import org.antlr.v4.runtime.CommonTokenStream;
import org.antlr.v4.runtime.Token;
import org.eclipse.lsp4j.Diagnostic;
import org.eclipse.lsp4j.DiagnosticSeverity;

/**
 * Everything the language server knows about one version of a document: the parse, the syntax
 * errors, the names declared and used, and the problems found by static checks.
 *
 * <p>Immutable once built; a new one replaces it on every edit.
 */
public final class AnalyzedDocument {

  /** Source name shown by editors next to each diagnostic. */
  public static final String DIAGNOSTIC_SOURCE = "arabicbasic";

  public enum Kind {
    VARIABLE,
    LOOP_VARIABLE,
    INPUT_VARIABLE,
    FUNCTION,
    PARAMETER
  }

  /**
   * A place that introduces a name.
   *
   * @param nameSpan the identifier
   * @param statementSpan the whole statement that declares it
   * @param owner for a {@link Kind#PARAMETER}, the function it belongs to; otherwise {@code null}
   */
  public record Declaration(
      String name, Kind kind, Span nameSpan, Span statementSpan, Declaration owner) {}

  /** A place that uses a name. */
  public static final class Reference {
    final String name;
    final Span span;
    final boolean call;
    final Declaration insideFunction;
    Declaration resolved;

    Reference(String name, Span span, boolean call, Declaration insideFunction) {
      this.name = name;
      this.span = span;
      this.call = call;
      this.insideFunction = insideFunction;
    }

    public String name() {
      return name;
    }

    public Span span() {
      return span;
    }

    /** Whether this is the function name of a call. */
    public boolean isCall() {
      return call;
    }

    /** The declaration this use refers to, or {@code null} if there is none. */
    public Declaration resolved() {
      return resolved;
    }
  }

  /** A problem found without running the program. */
  public record Problem(Span span, DiagnosticSeverity severity, String message) {}

  /** A function definition and the text it covers (its body is part of it). */
  record FunctionDefinition(Declaration function, Span span) {}

  private final DocumentText text;
  private final CommonTokenStream tokens;
  private final List<SyntaxDiagnostic> syntaxErrors;
  private final List<Declaration> declarations;
  private final List<Reference> references;
  private final List<Problem> problems;
  private final List<FunctionDefinition> functions;

  private AnalyzedDocument(
      DocumentText text,
      CommonTokenStream tokens,
      List<SyntaxDiagnostic> syntaxErrors,
      StaticAnalyzer analysis) {
    this.text = text;
    this.tokens = tokens;
    this.syntaxErrors = syntaxErrors;
    this.declarations = analysis == null ? List.of() : List.copyOf(analysis.declarations);
    this.references = analysis == null ? List.of() : List.copyOf(analysis.references);
    this.problems = analysis == null ? List.of() : List.copyOf(analysis.problems);
    this.functions = analysis == null ? List.of() : List.copyOf(analysis.functions);
  }

  /**
   * Parses and checks a document.
   *
   * @param raw the document text exactly as the editor holds it
   * @param messages localizes the messages of the problems found
   */
  public static AnalyzedDocument analyze(String raw, RuntimeMessages messages) {
    DocumentText text = new DocumentText(raw);

    ArabicBASICLexer lexer = new ArabicBASICLexer(CharStreams.fromString(text.parsed()));
    SyntaxErrorReporter reporter = new SyntaxErrorReporter();
    lexer.removeErrorListeners();
    lexer.addErrorListener(reporter);
    CommonTokenStream tokens = new CommonTokenStream(lexer);
    ArabicBASIC parser = new ArabicBASIC(tokens);
    parser.removeErrorListeners();
    parser.addErrorListener(reporter);

    ArabicBASIC.ProgramContext tree = parser.program();
    tokens.fill();

    StaticAnalyzer analysis = new StaticAnalyzer(text, messages);
    try {
      analysis.visit(tree);
      analysis.finish();
    } catch (RuntimeException e) {
      // A half-typed program can leave parts of the tree empty. Failing to check it must never
      // take the server down, so fall back to showing the syntax errors alone.
      analysis = null;
    }

    return new AnalyzedDocument(text, tokens, reporter.diagnostics(), analysis);
  }

  public DocumentText text() {
    return text;
  }

  /** All tokens of the document, including comments, ending with the end-of-file token. */
  public List<Token> tokens() {
    return tokens.getTokens();
  }

  public List<Declaration> declarations() {
    return declarations;
  }

  public List<Reference> references() {
    return references;
  }

  /** The syntax errors followed by the problems found by static checks, as editor diagnostics. */
  public List<Diagnostic> diagnostics(RuntimeMessages messages) {
    List<Diagnostic> result = new ArrayList<>();
    for (SyntaxDiagnostic error : syntaxErrors) {
      Span span = text.spanOfCodePoints(error.startIndex(), error.endIndex());
      result.add(
          diagnostic(
              widenIfEmpty(span),
              DiagnosticSeverity.Error,
              messages.format("error.syntaxError", error.message())));
    }
    for (Problem problem : problems) {
      result.add(diagnostic(problem.span(), problem.severity(), problem.message()));
    }
    result.sort(
        Comparator.comparingInt((Diagnostic d) -> d.getRange().getStart().getLine())
            .thenComparingInt(d -> d.getRange().getStart().getCharacter()));
    return result;
  }

  private Diagnostic diagnostic(Span span, DiagnosticSeverity severity, String message) {
    Diagnostic diagnostic = new Diagnostic(text.rangeOf(span), message, severity, DIAGNOSTIC_SOURCE);
    return diagnostic;
  }

  /** An error at the end of a line or file has no character to mark; mark the one before it. */
  private Span widenIfEmpty(Span span) {
    String raw = text.raw();
    if (span.length() > 0 || span.start() == 0 || span.start() > raw.length()) {
      return span;
    }
    char before = raw.charAt(span.start() - 1);
    if (before == '\n' || before == '\r') {
      return span;
    }
    int start = span.start() - 1;
    if (Character.isLowSurrogate(before) && start > 0) {
      start--;
    }
    return new Span(start, span.start());
  }

  /** The declaration whose name is at this raw offset, if any. */
  public Declaration declarationAt(int offset) {
    for (Declaration declaration : declarations) {
      if (declaration.nameSpan().contains(offset)) {
        return declaration;
      }
    }
    return null;
  }

  /** The use of a name at this raw offset, if any. */
  public Reference referenceAt(int offset) {
    for (Reference reference : references) {
      if (reference.span().contains(offset)) {
        return reference;
      }
    }
    return null;
  }

  /** The declaration the name at this offset stands for, whether it is a declaration or a use. */
  public Declaration symbolAt(int offset) {
    Declaration declaration = declarationAt(offset);
    if (declaration != null) {
      return declaration;
    }
    Reference reference = referenceAt(offset);
    return reference == null ? null : reference.resolved();
  }

  /**
   * Every place that names the same thing as {@code symbol}: its declarations and its uses. A
   * parameter belongs to its function; any other name is one variable, however many times it is
   * assigned, because BASIC scope is global.
   */
  public List<Span> occurrencesOf(Declaration symbol) {
    Set<Span> spans = new LinkedHashSet<>();
    if (symbol.kind() == Kind.PARAMETER) {
      spans.add(symbol.nameSpan());
      for (Reference reference : references) {
        if (reference.resolved() == symbol) {
          spans.add(reference.span());
        }
      }
    } else {
      for (Declaration declaration : declarations) {
        if (declaration.kind() != Kind.PARAMETER && declaration.name().equals(symbol.name())) {
          spans.add(declaration.nameSpan());
        }
      }
      for (Reference reference : references) {
        boolean parameterUse =
            reference.resolved() != null && reference.resolved().kind() == Kind.PARAMETER;
        if (!parameterUse && reference.name().equals(symbol.name())) {
          spans.add(reference.span());
        }
      }
    }
    List<Span> sorted = new ArrayList<>(spans);
    sorted.sort(Comparator.comparingInt(Span::start));
    return sorted;
  }

  /**
   * The names a program could use at this offset: everything declared before it, plus the
   * parameter of the function it is inside. A function body runs later, so inside one every name
   * declared anywhere counts.
   */
  public List<Declaration> visibleAt(int offset) {
    Declaration enclosing = functionAt(offset);
    List<Declaration> visible = new ArrayList<>();
    for (Declaration declaration : declarations) {
      if (declaration.kind() == Kind.PARAMETER) {
        if (declaration.owner() == enclosing) {
          visible.add(declaration);
        }
      } else if (enclosing != null || declaration.statementSpan().end() <= offset
          || declaration.kind() == Kind.LOOP_VARIABLE && declaration.nameSpan().end() <= offset) {
        visible.add(declaration);
      }
    }
    return visible;
  }

  /** The function whose definition contains this offset, or {@code null}. */
  public Declaration functionAt(int offset) {
    for (FunctionDefinition definition : functions) {
      if (definition.span().contains(offset) && offset > definition.function().nameSpan().end()) {
        return definition.function();
      }
    }
    return null;
  }

  /** The token that contains this offset (an offset at a token's end counts), or {@code null}. */
  public Token tokenAt(int offset) {
    for (Token token : tokens()) {
      Span span = text.spanOf(token);
      if (span != null && span.start() <= offset && offset <= span.end()) {
        return token;
      }
    }
    return null;
  }
}
