import type { Channel } from "./adapter";

/** The server answered a request with an error. */
export class RpcError extends Error {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message);
    this.name = "RpcError";
  }
}

/** The connection ended before the answer arrived. */
export class ConnectionClosedError extends Error {
  constructor(reason?: string) {
    super(reason ?? "connection closed");
    this.name = "ConnectionClosedError";
  }
}

interface Pending {
  resolve(value: unknown): void;
  reject(error: Error): void;
}

/** Just enough JSON-RPC 2.0 for the session protocol: requests, notifications, and their answers. */
export class JsonRpcConnection {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly handlers = new Map<string, (params: any) => void>();
  private closed = false;
  private closeHandlers: Array<(reason?: string) => void> = [];

  constructor(private readonly channel: Channel) {
    channel.subscribe((message) => this.receive(message));
    channel.onClose((reason) => {
      this.closed = true;
      for (const pending of this.pending.values()) {
        pending.reject(new ConnectionClosedError(reason));
      }
      this.pending.clear();
      for (const handler of this.closeHandlers) {
        handler(reason);
      }
    });
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Handle notifications with this method name. */
  onNotification(method: string, handler: (params: any) => void): void {
    this.handlers.set(method, handler);
  }

  onClose(handler: (reason?: string) => void): void {
    this.closeHandlers.push(handler);
  }

  request<T = unknown>(method: string, params?: unknown): Promise<T> {
    if (this.closed) {
      return Promise.reject(new ConnectionClosedError());
    }
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.channel.send(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
    });
  }

  notify(method: string, params?: unknown): void {
    if (!this.closed) {
      this.channel.send(JSON.stringify({ jsonrpc: "2.0", method, params }));
    }
  }

  close(): void {
    this.channel.close();
  }

  private receive(raw: string): void {
    let message: any;
    try {
      message = JSON.parse(raw);
    } catch {
      return; // not JSON: nothing sensible to do with it
    }

    if (message.method !== undefined) {
      if (message.id !== undefined) {
        // The session server never sends requests; answer so a peer that does is not left waiting.
        this.channel.send(
          JSON.stringify({
            jsonrpc: "2.0",
            id: message.id,
            error: { code: -32601, message: `method not found: ${message.method}` },
          }),
        );
        return;
      }
      this.handlers.get(message.method)?.(message.params);
      return;
    }

    const pending = this.pending.get(message.id);
    if (!pending) {
      return;
    }
    this.pending.delete(message.id);
    if (message.error) {
      pending.reject(new RpcError(message.error.message, message.error.code));
    } else {
      pending.resolve(message.result);
    }
  }
}
