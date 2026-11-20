import {
  LSPClient,
  findReferencesKeymap,
  hoverTooltips,
  jumpToDefinitionKeymap,
  serverCompletion,
  serverDiagnostics,
  type Transport,
} from "@codemirror/lsp-client";
import type { Extension } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import type { Adapter, Channel } from "./adapter";
import { Emitter } from "./emitter";
import { LANGUAGE_ID } from "./language";

export type LspState = "connecting" | "connected" | "disconnected";

/** Lets lsp-client talk over one of our channels. */
export function transportFor(channel: Channel): Transport {
  const unsubscribe = new Map<(message: string) => void, () => void>();
  return {
    send: (message) => channel.send(message),
    subscribe(handler) {
      unsubscribe.set(handler, channel.subscribe(handler));
    },
    unsubscribe(handler) {
      unsubscribe.get(handler)?.();
      unsubscribe.delete(handler);
    },
  };
}

/** The delays between attempts to reach the language server again after it goes away. */
const RETRY_DELAYS_MS = [500, 1000, 2000, 4000];

/**
 * Keeps one language-server client connected: it connects, and reconnects with a delay if the
 * process goes away. The editor's documents are re-opened by the client on each connection.
 */
export class LanguageServer {
  readonly stateChange = new Emitter<LspState>();
  readonly client: LSPClient;

  private current: LspState = "disconnected";
  private channel: Channel | null = null;
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  constructor(
    private readonly adapter: Adapter,
    private readonly locale: string,
  ) {
    this.client = new LSPClient({
      // What the server offers: not the library's whole set, which also binds keys for features
      // (rename, formatting, signature help) that this server does not have.
      extensions: [
        // the library treats only ASCII as word characters unless told otherwise
        serverCompletion({ validFor: /^[\p{L}\p{M}\p{N}_\u0640]*$/u }),
        hoverTooltips(),
        keymap.of([...jumpToDefinitionKeymap, ...findReferencesKeymap]),
        serverDiagnostics(),
      ],
    });
  }

  get state(): LspState {
    return this.current;
  }

  /** The extension to add to an editor so that it uses this server for the given file. */
  plugin(uri: string): Extension {
    return this.client.plugin(uri, LANGUAGE_ID);
  }

  private setState(state: LspState): void {
    if (state !== this.current) {
      this.current = state;
      this.stateChange.emit(state);
    }
  }

  /** Connects now, whatever the current state or retry schedule. */
  async connect(): Promise<void> {
    clearTimeout(this.timer);
    this.stopped = false;
    if (this.current === "connecting" || this.current === "connected") {
      return;
    }

    this.setState("connecting");
    let channel: Channel;
    try {
      channel = await this.adapter.openLanguageServer({ locale: this.locale });
    } catch {
      this.setState("disconnected");
      this.scheduleRetry();
      return;
    }

    this.channel = channel;
    channel.onClose(() => {
      if (this.channel !== channel) {
        return;
      }
      this.channel = null;
      this.client.disconnect();
      this.setState("disconnected");
      this.scheduleRetry();
    });

    this.client.connect(transportFor(channel));
    try {
      await this.client.initializing;
      this.attempt = 0;
      this.setState("connected");
    } catch {
      channel.close();
    }
  }

  private scheduleRetry(): void {
    if (this.stopped || this.attempt >= RETRY_DELAYS_MS.length) {
      return;
    }
    const delay = RETRY_DELAYS_MS[this.attempt++];
    this.timer = setTimeout(() => void this.connect(), delay);
  }

  /** Starts over after the retries ran out, for example from a "Retry" button. */
  retry(): void {
    this.attempt = 0;
    void this.connect();
  }

  close(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.channel?.close();
  }
}
