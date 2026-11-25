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

const WORKSPACE_KEY = "arabicbasic.workspace";

/** The folder and file that were open, so a reload (a language switch) can show them again. */
export interface RememberedWorkspace {
  folder: { path: string; name: string } | null;
  file: { path: string; name: string } | null;
}

export function loadWorkspace(): RememberedWorkspace | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    return raw ? (JSON.parse(raw) as RememberedWorkspace) : null;
  } catch {
    return null;
  }
}

export function saveWorkspace(workspace: RememberedWorkspace): void {
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspace));
  } catch {
    // ignore
  }
}
