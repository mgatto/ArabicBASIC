import type { Adapter, Channel, OpenOptions } from "./adapter";

/**
 * Talks to the dev relay (relay/relay.mjs), which starts the real `arabicbasic` processes and
 * carries their messages over WebSockets. For development in a browser; the desktop app uses a
 * different Adapter with the same shape.
 */
export class WebSocketAdapter implements Adapter {
  /** @param baseUrl for example `ws://127.0.0.1:5173/relay` */
  constructor(private readonly baseUrl: string) {}

  openLanguageServer(options: OpenOptions): Promise<Channel> {
    return this.open("lsp", options);
  }

  openSession(options: OpenOptions): Promise<Channel> {
    return this.open("session", options);
  }

  private open(kind: "lsp" | "session", options: OpenOptions): Promise<Channel> {
    const query = new URLSearchParams({ locale: options.locale });
    if (options.debug) {
      query.set("debug", "1");
    }
    const socket = new WebSocket(`${this.baseUrl}/${kind}?${query}`);

    return new Promise((resolve, reject) => {
      const handlers = new Set<(message: string) => void>();
      const closeHandlers: Array<(reason?: string) => void> = [];
      let opened = false;

      socket.addEventListener("message", (event) => {
        for (const handler of [...handlers]) {
          handler(String(event.data));
        }
      });
      socket.addEventListener("open", () => {
        opened = true;
        resolve({
          send: (message) => socket.send(message),
          subscribe(handler) {
            handlers.add(handler);
            return () => handlers.delete(handler);
          },
          onClose: (handler) => closeHandlers.push(handler),
          close: () => socket.close(),
        });
      });
      socket.addEventListener("close", (event) => {
        if (!opened) {
          reject(new Error(event.reason || `could not connect to ${kind}`));
          return;
        }
        for (const handler of closeHandlers) {
          handler(event.reason || undefined);
        }
      });
      socket.addEventListener("error", () => {
        if (!opened) {
          reject(new Error(`could not connect to ${kind}`));
        }
      });
    });
  }
}
