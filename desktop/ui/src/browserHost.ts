import type { Host } from "./host";
import { WebSocketAdapter } from "./websocketAdapter";

/** The Host for a browser tab on the dev server: the channels only, through the relay. */
export function browserHost(): Host {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  return { adapter: new WebSocketAdapter(`${protocol}://${location.host}/relay`), files: null, window: null, share: null };
}
