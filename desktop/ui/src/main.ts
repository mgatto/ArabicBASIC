import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/noto-sans-arabic/arabic-400.css";
import "@fontsource/noto-sans-arabic/arabic-700.css";
import "./styles.css";
import { startApp } from "./app";
import { browserHost } from "./browserHost";
import { DEFAULT_LANGUAGE } from "./i18n";
import { loadLanguage } from "./storage";
import { insideTauri, tauriHost } from "./tauriHost";

const root = document.getElementById("app");
if (!root) {
  throw new Error("missing #app");
}

const app = startApp(root, insideTauri() ? tauriHost : browserHost(), loadLanguage() ?? DEFAULT_LANGUAGE);

// A self-test build runs checks inside the real web view and reports them to the shell.
if (import.meta.env.VITE_SELFTEST) {
  void app.then(async (handles) => {
    const { runSelfTest } = await import("./selftest");
    await runSelfTest(handles);
  });
}
