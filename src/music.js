import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import {
  StromscoreClient,
  listInstances,
  defaultDirectory,
} from "./vendor/stromscore-client.mjs";
import { ScoreSimulator } from "./simulator.js";

export function validateValues(values) {
  if (!values || typeof values !== "object" || Array.isArray(values))
    throw new Error("Ungültige Musikwerte.");
  const allowed = ["x", "y", "z", "density", "harmonyLock", "style"];
  for (const [name, value] of Object.entries(values)) {
    if (!allowed.includes(name)) throw new Error("Unbekannter Musikparameter.");
    if (name === "harmonyLock") {
      if (typeof value !== "boolean")
        throw new Error("Harmoniesperre muss ein Wahrheitswert sein.");
    } else if (name === "style") {
      if (!Number.isInteger(value) || value < 0 || value > 8)
        throw new Error("Ungültiger Stil.");
    } else if (!Number.isFinite(value) || value < 0 || value > 1)
      throw new Error("Musikwert muss zwischen 0 und 1 liegen.");
  }
  return values;
}
const ackErrors = {
  stale_library:
    "Feldbibliothek wurde geändert. Auswahl im aktuellen Zustand erneut prüfen.",
  field_busy_or_stale: "Feld wird bearbeitet. Aktuellen Zustand abwarten.",
  action_busy: "Musikalische Aktion läuft bereits.",
  expired: "Befehl ist verfallen. Aktuellen Zustand prüfen.",
};

export class MusicController extends EventEmitter {
  constructor(
    directory = process.env.STROMSCORE_LIVE_DIRECTORY || defaultDirectory(),
  ) {
    super();
    this.directory = directory;
    this.mode = "unselected";
    this.status = "Bitte Musikbetrieb vorbereiten";
    this.controlSession = randomUUID();
    this.now = () => performance.now();
    this.inFlight = 0;
  }
  async instances() {
    const entries = await listInstances(this.directory);
    // Ausschließlich öffentliche Metadaten. Pfade und Token bleiben im Server.
    return entries
      .filter(
        (entry) =>
          typeof entry.instanceId === "string" &&
          Number.isInteger(entry.port) &&
          entry.port > 0 &&
          entry.port <= 65535,
      )
      .map(({ instanceId, port }) => ({ instanceId, port }));
  }
  resetConnection() {
    clearTimeout(this.retry);
    clearInterval(this.watchdog);
    this.controlSession = randomUUID();
    const client = this.client;
    this.client = null;
    client?.disconnect();
    this.state = null;
    this.inFlight = 0;
    this.emit("change");
  }
  async configure({ mode, instanceId }) {
    if (!["real", "simulation", "unselected"].includes(mode))
      throw new Error("Ungültiger Musikbetrieb.");
    if (
      mode === "real" &&
      !(await this.instances()).some((entry) => entry.instanceId === instanceId)
    )
      throw new Error("Instanz wurde nicht gefunden. Liste aktualisieren.");
    this.resetConnection();
    this.mode = mode;
    this.instanceId = mode === "real" ? instanceId : null;
    if (mode === "simulation") {
      this.simulator = new ScoreSimulator();
      this.status = "Simulation ausdrücklich gewählt";
    } else if (mode === "real") {
      this.status = "Verbinde mit STROMSCORE…";
      this.connectSelected();
    } else this.status = "Bitte Musikbetrieb vorbereiten";
    this.emit("change");
  }
  async connectSelected() {
    const epoch = this.controlSession;
    const selected = this.instanceId;
    this.status = "STROMSCORE wird verbunden…";
    try {
      const entry = (await listInstances(this.directory)).find(
        (item) => item.instanceId === selected,
      );
      if (epoch !== this.controlSession) return;
      if (!entry) throw new Error("Selected descriptor unavailable");
      const client = new StromscoreClient(entry.file);
      this.client = client;
      client.on("connectionError", () => {}); // Keine fremden Fehlertexte/Token protokollieren.
      client.on("state", (state) => {
        if (this.client !== client) return;
        if (
          !Number.isSafeInteger(state.stateRevision) ||
          (this.state && state.stateRevision <= this.state.stateRevision)
        )
          return;
        if (!state.parameters || !Array.isArray(state.roles)) {
          client.disconnect();
          return;
        }
        if (state.performed?.sequence !== this.state?.performed?.sequence)
          this.observedAt = this.now();
        this.state = state;
        this.receivedAt = this.now();
        this.status = "STROMSCORE verbunden";
        this.emit("change");
      });
      client.on("disconnected", () => {
        if (this.client !== client) return;
        this.resetConnection();
        this.status = "STROMSCORE getrennt · verbinde erneut…";
        this.emit("change");
        this.scheduleReconnect();
      });
      await client.connect();
      if (this.client !== client) {
        client.disconnect();
        return;
      }
      this.watchdog = setInterval(() => {
        if (this.now() - this.receivedAt > 2000) client.disconnect();
      }, 250);
      this.watchdog.unref();
    } catch {
      if (epoch !== this.controlSession) return;
      this.resetConnection();
      this.status =
        "STROMSCORE nicht erreichbar · dieselbe Instanz wird erneut gesucht";
      this.emit("change");
      this.scheduleReconnect();
    }
  }
  scheduleReconnect() {
    if (this.mode !== "real") return;
    this.retry = setTimeout(() => this.connectSelected(), 1500);
    this.retry.unref();
  }
  snapshot() {
    const base = {
      mode: this.mode,
      connected: false,
      simulated: this.mode === "simulation",
      connectionStatus: this.status,
      instanceId: this.instanceId,
      controlSession: this.controlSession,
    };
    if (this.mode === "simulation")
      return {
        ...this.simulator.snapshot(),
        ...base,
        connected: true,
        hostObservation: "simulation",
      };
    const state = this.state;
    if (!state || !this.client?.state) return base;
    const observation = !state.performed?.observed
      ? "missing"
      : this.now() - this.observedAt > 1500
        ? "stale"
        : "current";
    // Vertrag explizit projizieren. Deskriptor und Clientobjekt gelangen niemals ins LAN.
    return {
      ...base,
      connected: true,
      ...state.parameters,
      stateRevision: state.stateRevision,
      styles: state.styles,
      library: state.library,
      customField: state.customField,
      performedCustomField: state.performedCustomField,
      requested: state.requested,
      performed: state.performed,
      transition: state.transition,
      harmony: state.harmony,
      roles: state.roles,
      alternative: state.alternative,
      transport: state.transport,
      hostObservation: observation,
    };
  }
  async operate(payload, expectedSession) {
    if (expectedSession !== this.controlSession || !this.snapshot().connected)
      throw new Error("Musikverbindung ist veraltet oder getrennt.");
    if (payload.op === "set") validateValues(payload.values);
    else if (payload.op === "selectField") {
      const library = this.snapshot().library;
      if (
        payload.libraryRevision !== library?.revision ||
        !library.fields.some((field) => field.index === payload.index)
      )
        throw new Error(
          "Feldbibliothek ist veraltet. Aktuelle Auswahl prüfen.",
        );
    } else if (!["alternative", "back", "snapshot"].includes(payload.op))
      throw new Error("Unbekannte Musikaktion.");
    if (this.mode === "simulation") {
      this.simulator.command(payload);
      this.emit("change");
      return;
    }
    const client = this.client;
    if (
      this.inFlight >= 48 ||
      client.socket.writableLength > 16384 ||
      client.seq >= Number.MAX_SAFE_INTEGER
    ) {
      client.disconnect();
      throw new Error("Musikverbindung überlastet. Befehl verworfen.");
    }
    this.inFlight++;
    try {
      const ack = await client.command(payload);
      if (this.client !== client)
        throw new Error(
          "Musikverbindung gewechselt. Aktuellen Zustand prüfen.",
        );
      if (ack.status !== "accepted") {
        // Nur Zustand anfordern. Den fehlgeschlagenen Schreibbefehl niemals wiederholen.
        client.command({ op: "snapshot" }).catch(() => {});
        throw new Error(
          ackErrors[ack.error] ||
            ackErrors[ack.status] ||
            "STROMSCORE hat den Befehl abgelehnt.",
        );
      }
    } catch (error) {
      if (
        error.message.startsWith("STROMSCORE") ||
        Object.values(ackErrors).includes(error.message)
      )
        throw error;
      throw new Error("Musikbefehl unbestätigt. Aktuellen Zustand prüfen.");
    } finally {
      if (this.client === client) this.inFlight--;
    }
  }
  set(values, session) {
    return this.operate({ op: "set", values }, session);
  }
  close() {
    this.mode = "unselected";
    this.resetConnection();
  }
}
