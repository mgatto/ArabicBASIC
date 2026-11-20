import ar from "./locales/ar.json";
import en from "./locales/en.json";

/** UI languages, named by the same tags as the command line's `--locale`. */
export type Language = "ar" | "en";

export const LANGUAGES: readonly Language[] = ["ar", "en"];
export const DEFAULT_LANGUAGE: Language = "ar";

const MESSAGES: Record<Language, Record<string, string>> = { ar, en };

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/** The window's text direction follows its language; the code editor decides per line. */
export function directionOf(language: Language): "rtl" | "ltr" {
  return language === "ar" ? "rtl" : "ltr";
}

let current: Language = DEFAULT_LANGUAGE;

export function setLanguage(language: Language): void {
  current = language;
}

export function getLanguage(): Language {
  return current;
}

/** The text for a key in the current language, with {0}, {1}, … replaced by the arguments. */
export function t(key: string, ...args: Array<string | number>): string {
  return translate(current, key, ...args);
}

export function translate(language: Language, key: string, ...args: Array<string | number>): string {
  const template = MESSAGES[language][key] ?? MESSAGES[DEFAULT_LANGUAGE][key] ?? key;
  return template.replace(/\{(\d+)\}/g, (match, index) => {
    const value = args[Number(index)];
    return value === undefined ? match : String(value);
  });
}

/** The `lang` and `dir` attributes for a language, to set on the document element. */
export function applyToDocument(language: Language, root: HTMLElement): void {
  root.lang = language;
  root.dir = directionOf(language);
}
