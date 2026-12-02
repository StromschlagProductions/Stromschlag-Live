import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
// Ein einziges Rahmenschema für Node und die mitgelieferte Surface.
const protocol = require("../studio-one/STROMSCHLAG-LIVE/protocol.js");
const helper = fileURLToPath(
  new URL("../scripts/windows/MidiBridge.ps1", import.meta.url),
);
export class DawController extends EventEmitter {
  constructor(launch = spawn) {
    super();
    this.launch = launch;
    this.mode = "simulation";
    this.session = randomUUID();
    this.pending = new Map();
    this.seq = 0;
    this.message = "Präsentationsuhr simuliert";
  }
  async ports() {
    if (process.platform !== "win32")
      return {
        inputs: [],
        outputs: [],
        available: false,
        message:
          "Windows-MIDI-Brücke hier nicht verfügbar. Studio-One-8-Abnahme steht aus.",
      };
    const child = this.launch(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-File", helper, "-List"],
      { windowsHide: true },
    );
    child.stderr?.resume();
    let output = "";
    child.stdout.on("data", (data) => {
      output += data;
      if (output.length > 65536) child.kill();
    });
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        child.kill();
        reject(new Error("MIDI-Portabfrage ohne Antwort."));
      }, 15000);
      child.on("error", () => {
        clearTimeout(timeout);
        reject(new Error("Windows PowerShell fehlt."));
      });
      child.on("exit", (code) => {
        clearTimeout(timeout);
        try {
          if (code !== 0) throw new Error();
          resolve({ ...JSON.parse(output), available: true });
        } catch {
          reject(
            new Error(
              "MIDI-Portabfrage fehlgeschlagen. Scriptfreigabe prüfen.",
            ),
          );
        }
      });
    });
  }
  reset() {
    clearInterval(this.heartbeat);
    this.session = randomUUID();
    this.state = null;
    this.seq = 0;
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error("DAW-Verbindung unterbrochen. Befehl verworfen."));
    }
    this.pending.clear();
    const child = this.child;
    this.child = null;
    child?.kill();
    this.emit("change");
  }
  configure(config) {
    if (!["simulation", "surface"].includes(config.mode))
      throw new Error("Ungültige Transportquelle.");
    if (config.mode === "surface") {
      if (
        typeof config.input !== "string" ||
        typeof config.output !== "string" ||
        !config.input ||
        !config.output ||
        config.input === config.output
      )
        throw new Error("Zwei getrennte MIDI-Ports ausdrücklich wählen.");
      if (
        typeof config.bus !== "string" ||
        !config.bus.trim() ||
        config.bus.length > 100
      )
        throw new Error("Exakten Namen des eigenen Score-Busses angeben.");
      if (
        !Number.isFinite(config.liveStart) ||
        !Number.isFinite(config.liveEnd) ||
        config.liveStart < 0 ||
        config.liveEnd <= config.liveStart
      )
        throw new Error(
          "Gültigen gemeinsamen Erzähl-Loop in Sekunden angeben.",
        );
    }
    this.reset();
    this.mode = config.mode;
    this.config = config;
    if (this.mode === "simulation") {
      this.message = "Präsentationsuhr simuliert";
      return;
    }
    this.message = "Studio-One-Surface · Verbindung wird geprüft";
    this.open();
  }
  open() {
    const child = this.launch(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-File",
        helper,
        "-InputName",
        this.config.input,
        "-OutputName",
        this.config.output,
      ],
      { windowsHide: true },
    );
    child.stderr?.resume();
    this.child = child;
    let input = "",
      midi = [];
    let initialized = false;
    child.stdout.on("data", (chunk) => {
      if (this.child !== child) return;
      input += chunk.toString();
      if (input.length > 262144) {
        child.kill();
        return;
      }
      let at;
      while ((at = input.indexOf("\n")) >= 0) {
        const line = input.slice(0, at);
        input = input.slice(at + 1);
        try {
          const event = JSON.parse(line);
          if (event.type === "error") throw new Error();
          if (event.type === "midi")
            for (const byte of Buffer.from(event.data, "base64")) {
              if (byte === 240) midi = [];
              midi.push(byte);
              if (midi.length > 32768) throw new Error();
              if (byte === 247) {
                const message = protocol.decode(midi);
                midi = [];
                if (message) this.receive(message);
              }
            }
        } catch {
          this.fail(child);
          return;
        }
      }
    });
    child.on("error", () => this.fail(child));
    child.on("exit", () => this.fail(child));
    child.stdin.on("error", () => this.fail(child));
    this.write({ op: "hello" });
    this.heartbeat = setInterval(() => {
      if (this.state && Date.now() - this.receivedAt > 1000) {
        this.fail(child);
        return;
      }
      if (!this.state && !initialized) this.write({ op: "hello" });
      if (this.state) {
        if (!initialized) {
          initialized = true;
          this.send("qualify", {
            confirmed: this.config.confirmed === true,
            bus: this.config.bus,
          }).catch(() => this.fail(child));
        }
        this.send("ping").catch(() => this.fail(child));
      }
    }, 200);
    this.heartbeat.unref();
  }
  fail(child) {
    if (this.child !== child) return;
    this.reset();
    this.message =
      "DAW getrennt · Verbindung in der Vorbereitung bewusst neu öffnen";
    this.emit("change");
  }
  write(payload) {
    if (!this.child?.stdin.writable || this.child.stdin.writableLength > 32768)
      throw new Error("DAW-Ausgabe blockiert.");
    this.child.stdin.write(
      Buffer.from(
        protocol.encode({
          schema: "stromschlag.studio/1",
          session: this.session,
          ...payload,
        }),
      ).toString("base64") + "\n",
    );
  }
  receive(message) {
    if (
      message.schema !== "stromschlag.studio/1" ||
      message.session !== this.session
    )
      return;
    if (message.type === "ack") {
      const entry = this.pending.get(message.seq);
      if (!entry) return;
      clearTimeout(entry.timer);
      this.pending.delete(message.seq);
      if (message.ok) entry.resolve();
      else
        entry.reject(
          new Error(
            "DAW-Befehl abgelehnt · " + (message.error || "unbestätigt"),
          ),
        );
    } else if (message.type === "state") {
      this.state = message;
      this.receivedAt = Date.now();
      this.message = message.qualified
        ? "Surface verbunden · Prüfbetrieb freigegeben, Studio One 8 noch abzunehmen"
        : "Surface verbunden · Studio-One-8-Machbarkeitstest erforderlich";
      this.emit("change");
    }
  }
  send(op, values = {}) {
    if (!this.child) return Promise.reject(new Error("DAW nicht verbunden."));
    if (this.pending.size >= 16)
      return Promise.reject(
        new Error("DAW ist beschäftigt. Befehl verworfen."),
      );
    const seq = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(seq);
        reject(new Error("DAW-Befehl unbestätigt. Keine Wiederholung."));
      }, 750);
      this.pending.set(seq, { resolve, reject, timer });
      try {
        this.write({ op, ...values, seq, sentAt: Date.now() });
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(seq);
        reject(error);
      }
    });
  }
  snapshot() {
    const fresh =
      this.mode === "surface" &&
      !!this.state &&
      Date.now() - this.receivedAt < 1000;
    const observed =
      fresh &&
      Number.isFinite(this.state.position) &&
      this.state.position >= 0 &&
      typeof this.state.playing === "boolean";
    return {
      mode: this.mode,
      session: this.session,
      connected: fresh,
      observed,
      ready: observed && this.state.qualified === true,
      message: this.message,
      position: observed ? this.state.position : null,
      playing: observed ? this.state.playing : null,
      loop: fresh ? this.state.loop : null,
      bus: fresh ? this.state.bus : null,
      volume:
        fresh && this.state.bus === this.config?.bus ? this.state.volume : null,
      busAssigned:
        fresh && !!this.config?.bus && this.state.bus === this.config.bus,
      completedCue: fresh ? this.state.completedCue : null,
      liveStart: this.config?.liveStart,
      liveEnd: this.config?.liveEnd,
    };
  }
  requireReady(session = this.session) {
    const state = this.snapshot();
    if (session !== this.session || !state.ready)
      throw new Error(
        "DAW-Zustand fehlt oder Studio-One-Test ist nicht freigegeben.",
      );
    return state;
  }
  async waitState(predicate, session) {
    const until = Date.now() + 1500;
    while (Date.now() < until) {
      if (session !== this.session)
        throw new Error("DAW-Verbindung gewechselt.");
      const state = this.snapshot();
      if (state.ready && predicate(state)) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(
      "DAW-Zielposition nicht bestätigt. Präsentationsabschnitt bleibt erhalten.",
    );
  }
  async enter(section) {
    const observed = this.requireReady();
    const session = this.session;
    if (section.type === "live") {
      // Bereits laufende Erzählmusik bei WEITER nicht erneut an den Loopanfang versetzen.
      if (
        observed.playing &&
        observed.loop &&
        this.state.guardEnd === null &&
        observed.position >= observed.liveStart &&
        observed.position < observed.liveEnd
      )
        return;
      await this.send("live");
      await this.waitState(
        (state) =>
          state.playing &&
          state.loop &&
          state.position >= state.liveStart - 0.1 &&
          state.position <= state.liveEnd + 0.1,
        session,
      );
    } else {
      if (!Number.isFinite(section.dawStart))
        throw new Error("Abschnitt hat noch keine DAW-Startposition.");
      const id = randomUUID();
      await this.send("cue", {
        position: section.dawStart,
        end: section.dawStart + section.duration,
        cueId: id,
      });
      await this.waitState(
        (state) =>
          state.completedCue === id ||
          (state.playing &&
            !state.loop &&
            state.position >= section.dawStart - 0.1 &&
            state.position <= section.dawStart + 1),
        session,
      );
      this.cueId = id;
    }
  }
  async togglePause() {
    const state = this.requireReady();
    const session = this.session;
    await this.send(state.playing ? "pause" : "play");
    await this.waitState(
      (observed) => observed.playing !== state.playing,
      session,
    );
  }
  async stop() {
    this.requireReady();
    await this.send("stop");
  }
  async volume(value, session) {
    const state = this.requireReady(session);
    if (!state.busAssigned)
      throw new Error("Score-Bus-Zuordnung stimmt nicht.");
    if (!Number.isFinite(value) || value < 0 || value > 1)
      throw new Error("Ungültige Faderstellung.");
    await this.send("volume", { value });
  }
  close() {
    this.reset();
  }
}
