package com.lisantra.arabicbasic;

/**
 * @param text the localized message, already including a "line N, column M" prefix when there is a
 *     position
 * @param range where the error is in the program text, or {@code null} if it has no position
 */
public record SessionErrorParams(String text, SessionRange range) {}
