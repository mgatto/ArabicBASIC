package com.lisantra.arabicbasic;

/**
 * @param source the program text
 * @param name optional name used in messages, for example a file path; {@code null} for none
 */
public record SessionRunParams(String source, String name) {}
