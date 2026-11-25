package com.lisantra.arabicbasic;

/**
 * A syntax error with its source range (1-based lines, 0-based columns counted in code points,
 * {@code endColumn} exclusive).
 *
 * <p>{@code startIndex} and {@code endIndex} are the same range as code point offsets into the
 * parsed text ({@code endIndex} exclusive). They are what editors should use: unlike the line and
 * column they don't depend on ANTLR's idea of where lines end.
 */
public record SyntaxDiagnostic(
    int line,
    int column,
    int endLine,
    int endColumn,
    int startIndex,
    int endIndex,
    String message) {}
