// Starts the real `arabicbasic` behind the dev relay, so these tests exercise the same path the
// browser does: WebSocket, framing, the process, the protocol.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { findArabicBasic } from "../../relay/command.mjs";
import { attachRelay } from "../../relay/relay.mjs";
import { WebSocketAdapter } from "../../src/websocketAdapter";

/** The command the tests use, or null if nothing is built (the suites then skip themselves). */
export const COMMAND: string[] | null = findArabicBasic();

export interface RunningRelay {
  adapter: WebSocketAdapter;
  close(): Promise<void>;
}

export async function startRelay(): Promise<RunningRelay> {
  const server: Server = createServer();
  attachRelay(server, { path: "/relay" });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    adapter: new WebSocketAdapter(`ws://127.0.0.1:${port}/relay`),
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
