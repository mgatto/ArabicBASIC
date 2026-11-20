// The only seam between the UI and the host that runs it. The UI never touches processes or
// sockets: it asks an Adapter for two message channels, and each carries whole JSON-RPC messages
// as strings (the Content-Length framing is the host's business). A desktop shell implements this
// interface by relaying to the `arabicbasic lsp` and `arabicbasic session` child processes; the
// dev server does the same over WebSockets (see websocketAdapter.ts).

/** A bidirectional stream of JSON-RPC messages, one string per message. */
export interface Channel {
  send(message: string): void;
  /** @return a function that removes the handler again */
  subscribe(handler: (message: string) => void): () => void;
  /** Called once when the channel ends, whether by {@link close}, the host, or a failure. */
  onClose(handler: (reason?: string) => void): void;
  close(): void;
}

export interface OpenOptions {
  /** Language of the messages the process sends (a `--locale` tag such as `ar` or `en`). */
  locale: string;
  /** Ask the interpreter for trace output. */
  debug?: boolean;
}

export interface Adapter {
  /** Starts a language server and returns the channel to it. */
  openLanguageServer(options: OpenOptions): Promise<Channel>;
  /** Starts an interpreter session and returns the channel to it. */
  openSession(options: OpenOptions): Promise<Channel>;
}
