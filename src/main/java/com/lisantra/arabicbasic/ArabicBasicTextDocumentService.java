package com.lisantra.arabicbasic;

import com.lisantra.arabicbasic.AnalyzedDocument.Declaration;
import com.lisantra.arabicbasic.AnalyzedDocument.Kind;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import org.eclipse.lsp4j.CompletionItem;
import org.eclipse.lsp4j.CompletionList;
import org.eclipse.lsp4j.CompletionParams;
import org.eclipse.lsp4j.DefinitionParams;
import org.eclipse.lsp4j.DidChangeTextDocumentParams;
import org.eclipse.lsp4j.DidCloseTextDocumentParams;
import org.eclipse.lsp4j.DidOpenTextDocumentParams;
import org.eclipse.lsp4j.DidSaveTextDocumentParams;
import org.eclipse.lsp4j.DocumentSymbol;
import org.eclipse.lsp4j.DocumentSymbolParams;
import org.eclipse.lsp4j.HoverParams;
import org.eclipse.lsp4j.Location;
import org.eclipse.lsp4j.LocationLink;
import org.eclipse.lsp4j.PublishDiagnosticsParams;
import org.eclipse.lsp4j.ReferenceParams;
import org.eclipse.lsp4j.SemanticTokens;
import org.eclipse.lsp4j.SemanticTokensParams;
import org.eclipse.lsp4j.SymbolInformation;
import org.eclipse.lsp4j.SymbolKind;
import org.eclipse.lsp4j.TextDocumentContentChangeEvent;
import org.eclipse.lsp4j.jsonrpc.messages.Either;
import org.eclipse.lsp4j.services.LanguageClient;
import org.eclipse.lsp4j.services.TextDocumentService;

/**
 * The document features of the language server. It keeps the latest analysis of every open
 * document; the protocol library calls these methods one message at a time, in the order the
 * messages arrived, so a request always sees the edit that came before it.
 */
final class ArabicBasicTextDocumentService implements TextDocumentService {
  private final Supplier<LanguageClient> client;
  private final Supplier<RuntimeMessages> messages;
  private final Map<String, AnalyzedDocument> documents = new ConcurrentHashMap<>();

  ArabicBasicTextDocumentService(
      Supplier<LanguageClient> client, Supplier<RuntimeMessages> messages) {
    this.client = client;
    this.messages = messages;
  }

  private void analyze(String uri, String text, Integer version) {
    RuntimeMessages localized = messages.get();
    AnalyzedDocument document = AnalyzedDocument.analyze(text, localized);
    documents.put(uri, document);
    publish(uri, document.diagnostics(localized), version);
  }

  private void publish(String uri, List<org.eclipse.lsp4j.Diagnostic> diagnostics, Integer version) {
    LanguageClient target = client.get();
    if (target != null) {
      target.publishDiagnostics(new PublishDiagnosticsParams(uri, diagnostics, version));
    }
  }

  @Override
  public void didOpen(DidOpenTextDocumentParams params) {
    analyze(
        params.getTextDocument().getUri(),
        params.getTextDocument().getText(),
        params.getTextDocument().getVersion());
  }

  @Override
  public void didChange(DidChangeTextDocumentParams params) {
    String uri = params.getTextDocument().getUri();
    AnalyzedDocument current = documents.get(uri);
    String text = current == null ? "" : current.text().raw();
    for (TextDocumentContentChangeEvent change : params.getContentChanges()) {
      if (change.getRange() == null) {
        text = change.getText();
      } else {
        // The server asks for full text, but apply a ranged edit correctly if a client sends one.
        DocumentText before = new DocumentText(text);
        int start = before.offsetAt(change.getRange().getStart());
        int end = before.offsetAt(change.getRange().getEnd());
        text = text.substring(0, start) + change.getText() + text.substring(end);
      }
    }
    analyze(uri, text, params.getTextDocument().getVersion());
  }

  @Override
  public void didClose(DidCloseTextDocumentParams params) {
    String uri = params.getTextDocument().getUri();
    documents.remove(uri);
    publish(uri, List.of(), null);
  }

  @Override
  public void didSave(DidSaveTextDocumentParams params) {}

  @Override
  public CompletableFuture<Either<List<CompletionItem>, CompletionList>> completion(
      CompletionParams params) {
    AnalyzedDocument document = documents.get(params.getTextDocument().getUri());
    if (document == null) {
      return CompletableFuture.completedFuture(Either.forLeft(List.of()));
    }
    int offset = document.text().offsetAt(params.getPosition());
    return CompletableFuture.completedFuture(
        Either.forRight(new CompletionList(false, Completions.at(document, offset, messages.get()))));
  }

  @Override
  public CompletableFuture<org.eclipse.lsp4j.Hover> hover(HoverParams params) {
    AnalyzedDocument document = documents.get(params.getTextDocument().getUri());
    if (document == null) {
      return CompletableFuture.completedFuture(null);
    }
    int offset = document.text().offsetAt(params.getPosition());
    return CompletableFuture.completedFuture(Hover.at(document, offset, messages.get()));
  }

  @Override
  public CompletableFuture<Either<List<? extends Location>, List<? extends LocationLink>>> definition(
      DefinitionParams params) {
    String uri = params.getTextDocument().getUri();
    AnalyzedDocument document = documents.get(uri);
    List<Location> locations = new ArrayList<>();
    if (document != null) {
      Declaration symbol = document.symbolAt(document.text().offsetAt(params.getPosition()));
      if (symbol != null) {
        locations.add(new Location(uri, document.text().rangeOf(symbol.nameSpan())));
      }
    }
    return CompletableFuture.completedFuture(Either.forLeft(locations));
  }

  @Override
  public CompletableFuture<List<? extends Location>> references(ReferenceParams params) {
    String uri = params.getTextDocument().getUri();
    AnalyzedDocument document = documents.get(uri);
    List<Location> locations = new ArrayList<>();
    if (document != null) {
      Declaration symbol = document.symbolAt(document.text().offsetAt(params.getPosition()));
      if (symbol != null) {
        boolean includeDeclaration =
            params.getContext() == null || params.getContext().isIncludeDeclaration();
        for (Span span : document.occurrencesOf(symbol)) {
          boolean isDeclaration = document.declarationAt(span.start()) != null;
          if (includeDeclaration || !isDeclaration) {
            locations.add(new Location(uri, document.text().rangeOf(span)));
          }
        }
      }
    }
    return CompletableFuture.completedFuture(locations);
  }

  @Override
  public CompletableFuture<List<Either<SymbolInformation, DocumentSymbol>>> documentSymbol(
      DocumentSymbolParams params) {
    AnalyzedDocument document = documents.get(params.getTextDocument().getUri());
    List<Either<SymbolInformation, DocumentSymbol>> symbols = new ArrayList<>();
    if (document != null) {
      Map<String, DocumentSymbol> byName = new LinkedHashMap<>();
      Map<Declaration, DocumentSymbol> functions = new LinkedHashMap<>();
      DocumentText text = document.text();
      for (Declaration declaration : document.declarations()) {
        if (declaration.kind() == Kind.PARAMETER) {
          continue;
        }
        // Assigning a name again is not a new symbol: list the first.
        if (byName.containsKey(declaration.name())) {
          continue;
        }
        DocumentSymbol symbol =
            new DocumentSymbol(
                declaration.name(),
                declaration.kind() == Kind.FUNCTION ? SymbolKind.Function : SymbolKind.Variable,
                text.rangeOf(declaration.statementSpan()),
                text.rangeOf(declaration.nameSpan()));
        symbol.setChildren(new ArrayList<>());
        byName.put(declaration.name(), symbol);
        if (declaration.kind() == Kind.FUNCTION) {
          functions.put(declaration, symbol);
        }
      }
      for (Declaration declaration : document.declarations()) {
        if (declaration.kind() == Kind.PARAMETER && functions.containsKey(declaration.owner())) {
          functions
              .get(declaration.owner())
              .getChildren()
              .add(
                  new DocumentSymbol(
                      declaration.name(),
                      SymbolKind.Variable,
                      text.rangeOf(declaration.nameSpan()),
                      text.rangeOf(declaration.nameSpan())));
        }
      }
      for (DocumentSymbol symbol : byName.values()) {
        symbols.add(Either.forRight(symbol));
      }
    }
    return CompletableFuture.completedFuture(symbols);
  }

  @Override
  public CompletableFuture<SemanticTokens> semanticTokensFull(SemanticTokensParams params) {
    AnalyzedDocument document = documents.get(params.getTextDocument().getUri());
    List<Integer> data = document == null ? List.of() : SemanticTokenEncoder.encode(document);
    return CompletableFuture.completedFuture(new SemanticTokens(data));
  }
}
