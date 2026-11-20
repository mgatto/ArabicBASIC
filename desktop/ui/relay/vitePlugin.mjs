import { attachRelay } from "./relay.mjs";

/** Serves the relay from the Vite dev server, so `npm run dev` is the only command needed. */
export function relayPlugin() {
  return {
    name: "arabicbasic-relay",
    configureServer(server) {
      if (server.httpServer) {
        attachRelay(server.httpServer, {
          log: (message) => server.config.logger.info(`[relay] ${message}`),
        });
      }
    },
  };
}
