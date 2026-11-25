import type { Adapter, Channel } from "./adapter";
import { Emitter } from "./emitter";
import { ConnectionClosedError, JsonRpcConnection } from "./jsonrpc";

/** A range in the program text, as the interpreter reports it (see positions.ts). */
export interface SessionRange {
  /** 1-based. */
  line: number;
  /** 0-based, counted in code points. */
  column: number;
  endLine: number;
  endColumn: number;
}

export type RunStatus = "ok" | "error" | "cancelled";

export interface SessionError {
  text: string;
  range?: SessionRange;
}

export type SessionState = "disconnected" | "connecting" | "idle" | "running" | "waiting-input";

/**
 * One interpreter session as the UI sees it. It connects on first use and again after the process
 * goes away, and turns the protocol's notifications into events.
 */
export class Session {
  readonly output = new Emitter<string>();
  readonly error = new Emitter<SessionError>();
  readonly debug = new Emitter<string>();
  readonly stateChange = new Emitter<SessionState>();
  /** The process went away without being asked to; the reason, if the host gave one. */
  readonly lost = new Emitter<string | undefined>();

  private connection: JsonRpcConnection | null = null;
  private connecting: Promise<JsonRpcConnection> | null = null;
  private current: SessionState = "disconnected";
  private closing = false;

  constructor(
    private readonly adapter: Adapter,
    private readonly options: { locale: string; debug?: boolean },
  ) {}

  get state(): SessionState {
    return this.current;
  }

  private setState(state: SessionState): void {
    if (state !== this.current) {
      this.current = state;
      this.stateChange.emit(state);
    }
  }

  /** Connects if needed. */
  connect(): Promise<JsonRpcConnection> {
    if (this.connection && !this.connection.isClosed) {
      return Promise.resolve(this.connection);
    }
    if (this.connecting) {
      return this.connecting;
    }

    this.closing = false;
    this.setState("connecting");
    this.connecting = this.adapter
      .openSession(this.options)
      .then((channel: Channel) => {
        const connection = new JsonRpcConnection(channel);
        connection.onNotification("session/output", (p) => this.output.emit(p.text));
        connection.onNotification("session/error", (p) =>
          this.error.emit({ text: p.text, range: p.range ?? undefined }),
        );
        connection.onNotification("session/debug", (p) => this.debug.emit(p.text));
        connection.onNotification("session/inputRequest", () => this.setState("waiting-input"));
        connection.onClose((reason) => {
          if (this.connection === connection) {
            this.connection = null;
            this.setState("disconnected");
            if (!this.closing) {
              this.lost.emit(reason);
            }
          }
        });
        this.connection = connection;
        this.setState("idle");
        return connection;
      })
      .catch((error) => {
        this.setState("disconnected");
        throw error;
      })
      .finally(() => {
        this.connecting = null;
      });
    return this.connecting;
  }

  /**
   * Runs source text in the session. Resolves when the program finishes; rejects if the
   * connection is lost meanwhile.
   */
  async run(source: string, name?: string): Promise<RunStatus> {
    const connection = await this.connect();
    this.setState("running");
    try {
      const result = await connection.request<{ status: RunStatus }>("session/run", { source, name });
      return result.status;
    } catch (error) {
      if (error instanceof ConnectionClosedError) {
        this.setState("disconnected");
      }
      throw error;
    } finally {
      if (this.current === "running" || this.current === "waiting-input") {
        this.setState("idle");
      }
    }
  }

  /** Answers an INPUT request; {@code null} means end of input. */
  input(text: string | null): void {
    this.connection?.notify("session/input", { text });
    if (this.current === "waiting-input") {
      this.setState("running");
    }
  }

  stop(): void {
    this.connection?.notify("session/stop");
  }

  /**
   * Ends the process without waiting for it, for when a program does not answer {@link stop}. The
   * session starts a new one the next time something runs.
   */
  kill(): void {
    this.closing = true;
    this.connection?.close();
  }

  async reset(): Promise<void> {
    const connection = await this.connect();
    await connection.request("session/reset");
  }

  close(): void {
    this.closing = true;
    this.connection?.notify("session/exit");
    this.connection?.close();
  }
}
