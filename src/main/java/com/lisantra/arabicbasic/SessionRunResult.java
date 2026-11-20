package com.lisantra.arabicbasic;

/**
 * @param status {@code "ok"}, {@code "error"} (details were sent as error notifications) or {@code
 *     "cancelled"} (the program was stopped)
 */
public record SessionRunResult(String status) {}
