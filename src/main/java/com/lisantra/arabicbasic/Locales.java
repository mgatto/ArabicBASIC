package com.lisantra.arabicbasic;

import java.util.Locale;

/** Locales shared by the command line and tests; replaces setting the JVM default locale. */
public final class Locales {
  private Locales() {}

  /** Arabic with Eastern Arabic-Indic digits ({@code u-nu-arab} is required for the digits). */
  public static Locale arabic() {
    return new Locale.Builder()
        .setLanguage("ar")
        .setExtension(Locale.UNICODE_LOCALE_EXTENSION, "nu-arab")
        .build();
  }
}
