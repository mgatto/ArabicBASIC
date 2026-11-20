// Development relay: lets the UI, running in a browser, talk to the real `arabicbasic lsp` and
// `arabicbasic session` processes. Each WebSocket connection starts one process; text frames
// carry whole JSON-RPC messages, and the relay adds and removes the Content-Length framing.
//
// This is a dev tool, not a product component: the desktop shell does the same job natively. It
// still treats the browser as untrusted, because anything that can reach it can run programs on
// this machine: it listens on loopback only and refuses connections from other origins.
import { spawn } from "node:child_process";
import { WebSocketServer } from "ws";
import { findArabicBasic } from "./command.mjs";
import { FrameParser, frame } from "./framing.mjs";

const KINDS = new Set(["lsp", "session"]);

/** Origins a page served from this machine can have. */
export function isLocalOrigin(origin) {
  if (!origin) {
    return true; // not a browser (a test client, for example)
  }
  try {
    const { hostname } = new URL(origin);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

/** The arguments for one connection, from its URL: /<kind>?locale=ar&debug=1 */
export function argumentsFor(url) {
  const kind = url.pathname.split("/").pop();
  if (!KINDS.has(kind)) {
    return null;
  }
  const args = [kind];
  const locale = url.searchParams.get("locale");
  if (locale && /^[A-Za-z]{2,3}([_-][A-Za-z0-9]+)*$/.test(locale)) {
    args.push("--locale", locale);
  }
  if (kind === "session" && url.searchParams.get("debug") === "1") {
    args.push("--debug");
  }
  return args;
}

/**
 * Attaches the relay to an HTTP server: connections to {@code path}/lsp and {@code path}/session.
 *
 * @param {import("node:http").Server} server
 * @param {{ path?: string, command?: string[], log?: (message: string) => void }} [options]
 */
export function attachRelay(server, options = {}) {
  const path = options.path ?? "/relay";
  const log = options.log ?? (() => {});
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith(`${path}/`)) {
      return; // somebody else's upgrade, such as the dev server's hot reload
    }
    if (!isLocalOrigin(request.headers.origin)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    const args = argumentsFor(url);
    if (!args) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => connect(ws, args));
  });

  function connect(ws, args) {
    const command = options.command ?? findArabicBasic();
    if (!command) {
      ws.close(1011, "arabicbasic is not built: run `mvn -DskipTests package` or set ARABICBASIC");
      return;
    }

    const [program, ...fixed] = command;
    const child = spawn(program, [...fixed, ...args], { stdio: ["pipe", "pipe", "pipe"] });
    log(`start ${[program, ...fixed, ...args].join(" ")} (pid ${child.pid})`);

    const parser = new FrameParser();
    child.stdout.on("data", (chunk) => {
      try {
        for (const message of parser.push(chunk)) {
          ws.send(message);
        }
      } catch (error) {
        log(`bad output from ${args[0]}: ${error.message}`);
        child.kill();
      }
    });
    child.stderr.on("data", (chunk) => log(`${args[0]}: ${chunk.toString("utf8").trimEnd()}`));
    child.on("error", (error) => ws.close(1011, `could not start arabicbasic: ${error.message}`));
    child.on("exit", (code) => {
      log(`${args[0]} exited with ${code}`);
      if (ws.readyState === ws.OPEN) {
        ws.close(1000, `process exited with ${code}`);
      }
    });
    // an EPIPE here only means the process already ended
    child.stdin.on("error", () => {});

    ws.on("message", (data, isBinary) => {
      if (!isBinary && child.stdin.writable) {
        child.stdin.write(frame(data.toString("utf8")));
      }
    });
    ws.on("close", () => {
      child.stdin.end();
      // give the process a moment to leave on its own, then make sure it is gone
      setTimeout(() => child.kill(), 2000).unref();
    });
  }

  return wss;
}
