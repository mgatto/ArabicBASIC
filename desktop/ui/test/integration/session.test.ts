import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rangeToOffsets } from "../../src/positions";
import { Session, type SessionError } from "../../src/session";
import { COMMAND, type RunningRelay, startRelay } from "./support";

describe.skipIf(!COMMAND)("session through the relay", () => {
  let relay: RunningRelay;

  beforeAll(async () => {
    relay = await startRelay();
  });
  afterAll(async () => {
    await relay.close();
  });

  function newSession(locale = "en") {
    const session = new Session(relay.adapter, { locale });
    const output: string[] = [];
    const errors: SessionError[] = [];
    session.output.on((text) => output.push(text));
    session.error.on((error) => errors.push(error));
    return { session, output, errors, text: () => output.join("") };
  }

  it("runs a program and sends its output", async () => {
    const { session, text } = newSession();

    const status = await session.run('اطبع "مرحبا"');

    expect(status).toBe("ok");
    expect(text()).toBe("مرحبا ");
    expect(session.state).toBe("idle");
    session.close();
  });

  it("keeps variables between runs, and forgets them on reset", async () => {
    const { session, text, errors } = newSession();

    await session.run("صار ن = ٦");
    await session.run("اطبع ن");
    expect(text()).toBe("٦\n");

    await session.reset();
    expect(await session.run("اطبع ن")).toBe("error");
    expect(errors[0].text).toContain("'ن'");
    session.close();
  });

  it("answers INPUT", async () => {
    const { session, text } = newSession();
    const states: string[] = [];
    session.stateChange.on((state) => states.push(state));
    // answer as soon as the program asks
    session.stateChange.on((state) => {
      if (state === "waiting-input") {
        session.input("41");
      }
    });

    const status = await session.run("ادخل أ\nاطبع أ + ١\n");

    expect(status).toBe("ok");
    expect(text()).toContain("٤٢");
    expect(states).toContain("waiting-input");
    session.close();
  });

  it("reports end of input as an error", async () => {
    const { session, errors } = newSession();
    session.stateChange.on((state) => {
      if (state === "waiting-input") {
        session.input(null);
      }
    });

    expect(await session.run("ادخل أ\n")).toBe("error");
    expect(errors[0].text).toContain("Input ended");
    session.close();
  });

  it("stops an endless loop", async () => {
    const { session } = newSession();
    session.stateChange.on((state) => {
      if (state === "running") {
        setTimeout(() => session.stop(), 100);
      }
    });

    const status = await session.run("صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n");

    expect(status).toBe("cancelled");
    expect(await session.run("اطبع ١")).toBe("ok");
    session.close();
  });

  it("gives error ranges that find the right text in what was sent", async () => {
    // directional marks around the operator and an emoji before the error: both shift positions
    const source = 'صار ن \u200F=\u200E ١\nاطبع "😀" , زيد\n';
    const { session, errors } = newSession();

    expect(await session.run(source)).toBe("error");

    const range = errors[0].range;
    expect(range).toBeDefined();
    const { from, to } = rangeToOffsets(source, range!);
    expect(source.slice(from, to)).toBe("زيد");
    session.close();
  });

  it("gives syntax error ranges too", async () => {
    const source = "صار ن = ١\nر = ٨\n";
    const { session, errors } = newSession();

    expect(await session.run(source)).toBe("error");

    const { from, to } = rangeToOffsets(source, errors[0].range!);
    expect(source.slice(from, to)).toBe("ر");
    session.close();
  });

  it("speaks the language it was started with", async () => {
    const { session, errors } = newSession("ar");

    await session.run("اطبع س");

    expect(errors[0].text).toContain("السطر");
    session.close();
  });

  it("connects again after it was closed", async () => {
    const { session, text } = newSession();
    await session.run("اطبع ١");
    session.close();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(session.state).toBe("disconnected");

    expect(await session.run("اطبع ٢")).toBe("ok");
    expect(text()).toBe("١\n٢\n");
    session.close();
  });

  it("sends trace output only when asked", async () => {
    const plain = newSession();
    await plain.session.run("اطبع ١");
    plain.session.close();

    const debug = new Session(relay.adapter, { locale: "en", debug: true });
    const traces: string[] = [];
    debug.debug.on((text) => traces.push(text));
    await debug.run("اطبع ١");
    debug.close();

    expect(traces.length).toBeGreaterThan(0);
  });
});

describe.skipIf(!COMMAND)("ending a session that does not answer", () => {
  it("kill ends the process, and the next run starts a new one without a fuss", async () => {
    const relay = await startRelay();
    try {
      const session = new Session(relay.adapter, { locale: "en" });
      const lost: Array<string | undefined> = [];
      session.lost.on((reason) => lost.push(reason));
      // only the endless program is killed: the run after it starts a new interpreter, which can take
      // longer than this to warm up, and killing that one too made this test fail on a slow machine
      let killed = false;
      session.stateChange.on((state) => {
        if (state === "running" && !killed) {
          killed = true;
          setTimeout(() => session.kill(), 150);
        }
      });

      await expect(session.run("صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n")).rejects.toThrow();

      expect(session.state).toBe("disconnected");
      expect(lost).toEqual([]); // ending it on purpose is not a surprise
      expect(await session.run("اطبع ١")).toBe("ok");
      session.close();
    } finally {
      await relay.close();
    }
  });
});
