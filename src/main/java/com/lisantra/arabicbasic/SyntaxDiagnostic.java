package com.lisantra.arabicbasic;

/**
 * A syntax error with its source range (1-based lines, 0-based columns counted in code points,
 * {@code endColumn} exclusive).
 */
public record SyntaxDiagnostic(
    int line, int column, int endLine, int endColumn, String message) {}
