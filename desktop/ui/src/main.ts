import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/noto-sans-arabic/arabic-400.css";
import "@fontsource/noto-sans-arabic/arabic-700.css";
import "./styles.css";
import { startApp } from "./app";
import { DEFAULT_LANGUAGE } from "./i18n";
import { loadLanguage } from "./storage";
import { WebSocketAdapter } from "./websocketAdapter";

const root = document.getElementById("app");
if (!root) {
  throw new Error("missing #app");
}

const protocol = location.protocol === "https:" ? "wss" : "ws";
void startApp(root, new WebSocketAdapter(`${protocol}://${location.host}/relay`), loadLanguage() ?? DEFAULT_LANGUAGE);
