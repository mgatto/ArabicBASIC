import { describe, expect, it } from "vitest";
import { argumentsFor, isLocalOrigin } from "../relay/relay.mjs";

describe("relay", () => {
  it("accepts only pages served from this machine", () => {
    expect(isLocalOrigin("http://localhost:5173")).toBe(true);
    expect(isLocalOrigin("http://127.0.0.1:5173")).toBe(true);
    expect(isLocalOrigin("http://[::1]:5173")).toBe(true);
    expect(isLocalOrigin(undefined)).toBe(true);

    expect(isLocalOrigin("https://evil.example")).toBe(false);
    expect(isLocalOrigin("http://localhost.evil.example")).toBe(false);
    expect(isLocalOrigin("not a url")).toBe(false);
  });

  it("starts the right subcommand", () => {
    expect(argumentsFor(new URL("ws://h/relay/lsp"))).toEqual(["lsp"]);
    expect(argumentsFor(new URL("ws://h/relay/session"))).toEqual(["session"]);
    expect(argumentsFor(new URL("ws://h/relay/other"))).toBeNull();
  });

  it("passes the language and the debug switch", () => {
    expect(argumentsFor(new URL("ws://h/relay/session?locale=ar&debug=1"))).toEqual([
      "session",
      "--locale",
      "ar",
      "--debug",
    ]);
    expect(argumentsFor(new URL("ws://h/relay/lsp?locale=en-US"))).toEqual(["lsp", "--locale", "en-US"]);
  });

  it("never passes anything it was not asked to by name", () => {
    expect(argumentsFor(new URL("ws://h/relay/session?locale=ar%20--evil"))).toEqual(["session"]);
    expect(argumentsFor(new URL("ws://h/relay/session?locale=;rm"))).toEqual(["session"]);
    expect(argumentsFor(new URL("ws://h/relay/lsp?debug=1"))).toEqual(["lsp"]);
  });
});
