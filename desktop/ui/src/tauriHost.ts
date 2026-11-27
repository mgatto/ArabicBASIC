// The Host for the desktop app: talks to the Rust side of the Tauri shell (desktop/src-tauri).
import { Channel as TauriChannel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Adapter, Channel, OpenOptions } from "./adapter";
import type { FileHost, Host, ShareHost, WindowHost } from "./host";

/** What the Rust side sends for a process (see process.rs). */
type ProcessEvent = { event: "message"; data: string } | { event: "closed"; data: string | null };

/** True when the page runs inside the Tauri shell. */
export function insideTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function openChannel(kind: "lsp" | "session", options: OpenOptions): Promise<Channel> {
  const handlers = new Set<(message: string) => void>();
  const closeHandlers: Array<(reason?: string) => void> = [];
  let closed: { reason?: string } | null = null;

  const end = (reason?: string) => {
    if (closed) {
      return;
    }
    closed = { reason };
    for (const handler of closeHandlers) {
      handler(reason);
    }
  };

  const events = new TauriChannel<ProcessEvent>();
  events.onmessage = (event) => {
    if (event.event === "message") {
      for (const handler of [...handlers]) {
        handler(event.data);
      }
    } else {
      end(event.data ?? undefined);
    }
  };

  const id = await invoke<number>("open_process", {
    kind,
    locale: options.locale,
    debug: options.debug ?? false,
    onEvent: events,
  });

  return {
    send(message) {
      invoke("send_to_process", { id, message }).catch((error: unknown) => end(String(error)));
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    onClose(handler) {
      closeHandlers.push(handler);
      if (closed) {
        handler(closed.reason); // the process was already gone
      }
    },
    close() {
      void invoke("close_process", { id });
      end();
    },
  };
}

const adapter: Adapter = {
  openLanguageServer: (options) => openChannel("lsp", options),
  openSession: (options) => openChannel("session", options),
};

const files: FileHost = {
  pickFolder: () => invoke("pick_folder"),
  pickFile: () => invoke("pick_file"),
  saveFileAs: (content, suggestedName, startIn) =>
    invoke("save_file_as", { content, suggestedName, startIn: startIn ?? null }),
  listDir: (path) => invoke("list_dir", { path }),
  readFile: (path) => invoke("read_file", { path }),
  writeFile: (path, content) => invoke("write_file", { path, content }),
  askSave: (message, labels) => invoke("ask_save", { message, ...labels }),
};

const windowHost: WindowHost = {
  setMenu: (model) => invoke("set_menu", { model }),
  setMenuEnabled(id, enabled) {
    invoke("set_menu_enabled", { id, enabled }).catch(() => {
      // the menu may not be built yet; the next state change sets it again
    });
  },
  onMenu(handler) {
    const stop = listen<string>("menu", (event) => handler(event.payload));
    return () => void stop.then((unlisten) => unlisten());
  },
  setTitle(title) {
    void getCurrentWindow().setTitle(title);
  },
  onCloseRequested(handler) {
    void listen("close-requested", handler);
  },
  ready: () => invoke("frontend_ready"),
  quit: () => invoke("quit"),
};

const share: ShareHost = {
  openDocumentation: () => invoke("open_docs"),
  openSamplesFolder: () => invoke("open_samples_folder"),
};

export const tauriHost: Host = { adapter, files, window: windowHost, share };
