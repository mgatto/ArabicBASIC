import { type Language, isLanguage } from "./i18n";

const LANGUAGE_KEY = "arabicbasic.language";
const DRAFT_KEY = "arabicbasic.draft";

// localStorage can be missing or refuse writes (private windows, storage disabled); the UI works
// without it, it just forgets between sessions.

export function loadLanguage(): Language | null {
  try {
    const value = localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveLanguage(language: Language): void {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // ignore
  }
}

export function loadDraft(): string | null {
  try {
    return localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
}

export function saveDraft(text: string): void {
  try {
    localStorage.setItem(DRAFT_KEY, text);
  } catch {
    // ignore
  }
}
