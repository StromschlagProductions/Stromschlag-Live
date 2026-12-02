import { randomUUID } from "node:crypto";
import { ScoreSimulator } from "./simulator.js";

export function validateProject(project) {
  if (
    !project ||
    project.version !== 1 ||
    typeof project.name !== "string" ||
    !project.name.trim() ||
    project.name.length > 200
  )
    throw new Error("Ungültiges Projektformat (Version 1 erforderlich).");
  if (
    !Array.isArray(project.sections) ||
    !project.sections.length ||
    project.sections.length > 200
  )
    throw new Error("1 bis 200 Abschnitte erforderlich.");
  const ids = new Set();
  for (const section of project.sections) {
    if (!section.id || typeof section.id !== "string" || ids.has(section.id))
      throw new Error("Abschnitts-IDs müssen eindeutig sein.");
    ids.add(section.id);
    if (
      !["live", "timed"].includes(section.type) ||
      typeof section.name !== "string" ||
      section.name.length > 200
    )
      throw new Error("Ungültiger Abschnitt.");
    if (!Number.isFinite(section.fade) || section.fade < 0 || section.fade > 10)
      throw new Error("Überblendung muss zwischen 0 und 10 Sekunden liegen.");
    if (
      section.type === "timed" &&
      (!Number.isFinite(section.duration) ||
        section.duration <= 0 ||
        section.duration > 86400)
    )
      throw new Error("Dauer muss zwischen 0 und 86400 Sekunden liegen.");
    if (!Array.isArray(section.frames) || section.frames.length > 1000)
      throw new Error("Ungültige Bildfolge.");
    for (const frame of section.frames) {
      if (
        typeof frame.media !== "string" ||
        !/^media\/[a-zA-Z0-9_.-]+\.(png|jpg|jpeg|webp)$/.test(frame.media)
      )
        throw new Error("Ungültiger relativer Medienpfad.");
      if (
        frame.at !== null &&
        (!Number.isFinite(frame.at) ||
          frame.at < 0 ||
          (section.type === "timed" && frame.at > section.duration))
      )
        throw new Error("Ungültiger Bildzeitpunkt.");
    }
    if (
      section.dawStart !== undefined &&
      section.dawStart !== null &&
      (!Number.isFinite(section.dawStart) ||
        section.dawStart < 0 ||
        section.dawStart > 86400)
    )
      throw new Error("Ungültige DAW-Startposition.");
    for (const key of ["start", "end"]) {
      if (
        !Number.isInteger(section[key]) ||
        section[key] < 0 ||
        (section.frames.length && section[key] >= section.frames.length)
      )
        throw new Error("Ungültiges Start- oder Endbild.");
    }
  }
  return structuredClone(project);
}

export class LiveEngine {
  constructor(now = () => performance.now()) {
    this.now = now;
    this.score = new ScoreSimulator();
    this.project = null;
    this.session = randomUUID();
    this.sectionIndex = 0;
    this.frame = 0;
    this.position = 0;
    this.status = "idle";
    this.blackout = false;
    this.seen = new Set();
    this.revision = 0;
    this.transitioning = false;
    this.lastAdvanceAt = -Infinity;
    this.transportError = "";
    this.transitionSerial = 0;
  }
  get section() {
    return this.project?.sections[this.sectionIndex];
  }
  async start(project, projectId) {
    const prepared = validateProject(project);
    if (this.transitioning) throw new Error("Abschnittswechsel läuft bereits.");
    this.transitionSerial++;
    if (this.daw?.mode === "surface") {
      if (
        prepared.sections.some(
          (section) =>
            section.type === "timed" && !Number.isFinite(section.dawStart),
        )
      )
        throw new Error(
          "Allen Hörspielabschnitten eine DAW-Startposition zuordnen.",
        );
      this.transitioning = true;
      try {
        await this.daw.enter(prepared.sections[0]);
      } finally {
        this.transitioning = false;
      }
    }
    this.project = prepared;
    this.projectId = projectId;
    this.session = randomUUID();
    this.sectionIndex = 0;
    this.blackout = false;
    this.enter();
  }
  enter() {
    this.position = 0;
    this.anchor = this.now();
    this.status = "running";
    this.frame = this.section.start;
    this.revision++;
  }
  async advanceDaw(automatic = false) {
    if (
      this.transitioning ||
      (!automatic && this.now() - this.lastAdvanceAt < 600)
    )
      return;
    this.lastAdvanceAt = this.now();
    const serial = ++this.transitionSerial;
    this.transitioning = true;
    try {
      const next = this.project.sections[this.sectionIndex + 1];
      // Abschluss bewahrt die musikalische Zeitbasis im gemeinsamen Live-Loop.
      await this.daw.enter(next || { type: "live" });
      if (serial !== this.transitionSerial)
        throw new Error("Abschnittswechsel abgebrochen.");
      if (next) {
        this.sectionIndex++;
        this.enter();
      } else this.status = "complete";
      this.transportError = "";
    } catch (error) {
      this.transportError = error.message;
      throw error;
    } finally {
      this.transitioning = false;
    }
  }
  synchronizeDaw() {
    const observed = this.daw.snapshot();
    this.synchronized = false;
    if (
      this.transitioning ||
      !this.section ||
      this.status === "complete" ||
      this.status === "ended"
    )
      return;
    if (this.section.type === "live") return;
    if (
      !observed.observed ||
      !observed.ready ||
      !Number.isFinite(this.section.dawStart)
    ) {
      this.transportError = "Tatsächliche DAW-Position fehlt";
      return;
    }
    if (observed.completedCue && observed.completedCue === this.daw.cueId) {
      this.position = this.section.duration;
      this.frame = this.section.end;
      this.status = "ended";
      this.synchronized = true;
      if (this.section.autoNext)
        this.advanceDaw(true).catch((error) => {
          this.transportError = error.message;
        });
      return;
    }
    const relative = observed.position - this.section.dawStart;
    if (relative < -0.1 || relative > this.section.duration + 0.2) {
      this.transportError = "DAW-Position außerhalb dieses Abschnitts";
      return;
    }
    const previous = this.position;
    this.position = Math.max(0, Math.min(this.section.duration, relative));
    this.synchronized = true;
    this.transportError = "";
    this.status = observed.playing ? "running" : "paused";
    const cues = this.section.frames
      .map((frame, index) => ({ ...frame, index }))
      .filter(
        (frame) =>
          frame.at !== null && frame.at <= this.position && frame.at > 0,
      )
      .sort((a, b) => a.at - b.at);
    if (this.position < previous || Math.abs(this.position - previous) > 0.5) {
      this.frame = cues.length ? cues.at(-1).index : this.section.start;
    } else if (cues.length && cues.at(-1).at > previous)
      this.frame = cues.at(-1).index;
  }
  tick() {
    if (this.daw?.mode === "surface" && this.section?.type === "timed") {
      this.synchronizeDaw();
      return;
    }
    if (this.status !== "running") return;
    const previous = this.position;
    const current = this.now();
    this.position += Math.max(0, current - this.anchor) / 1000;
    this.anchor = current;
    const section = this.section;
    if (section.type === "timed")
      this.position = Math.min(this.position, section.duration);
    const crossed = section.frames
      .map((frame, index) => ({ ...frame, index }))
      .filter(
        (frame) =>
          frame.at !== null && frame.at > previous && frame.at <= this.position,
      )
      .sort((a, b) => a.at - b.at);
    if (crossed.length) this.frame = crossed.at(-1).index;
    if (section.type === "timed" && this.position >= section.duration) {
      this.frame = section.end;
      this.status = "ended";
      if (
        section.autoNext &&
        this.sectionIndex < this.project.sections.length - 1
      ) {
        this.sectionIndex++;
        this.enter();
      }
    }
  }
  command(message) {
    if (!message || typeof message.id !== "string" || message.id.length > 100)
      throw new Error("Befehls-ID fehlt.");
    if (this.seen.has(message.id)) return;
    this.seen.add(message.id);
    if (this.seen.size > 20000)
      this.seen.delete(this.seen.values().next().value);
    if (message.session !== this.session)
      throw new Error("Veraltete Sitzung. Zustand wird aktualisiert.");
    this.tick();
    if (message.action === "music")
      return this.score.set(message.values || {}, message.musicSession);
    else if (message.action === "musicOp")
      return this.score.operate(message.payload, message.musicSession);
    else if (message.action === "dawVolume")
      return this.daw.volume(message.value, message.dawSession);
    else if (message.action === "dawStop") {
      this.transitionSerial++;
      return this.daw.stop();
    } else if (message.action === "blackout")
      this.blackout = Boolean(message.value);
    else {
      if (!this.section || message.sectionId !== this.section.id) return;
      switch (message.action) {
        case "next":
          if (this.daw?.mode === "surface") return this.advanceDaw();
          if (this.sectionIndex < this.project.sections.length - 1) {
            this.sectionIndex++;
            this.enter();
          } else this.status = "complete";
          break;
        case "image":
          this.frame = Math.max(
            0,
            Math.min(
              this.section.frames.length - 1,
              this.frame + (message.delta < 0 ? -1 : 1),
            ),
          );
          break;
        case "pause":
          if (this.daw?.mode === "surface" && this.section.type === "timed") {
            if (this.transitioning)
              throw new Error("Abschnittswechsel läuft bereits.");
            this.transitioning = true;
            return this.daw.togglePause().finally(() => {
              this.transitioning = false;
            });
          }
          if (this.status === "running") this.status = "paused";
          else if (this.status === "paused") {
            this.anchor = this.now();
            this.status = "running";
          }
          break;
        default:
          throw new Error("Unbekannter Befehl.");
      }
    }
    this.revision++;
  }
  snapshot() {
    const section = this.section;
    const media = section?.frames[this.frame]?.media || null;
    const next =
      section?.frames[this.frame + 1]?.media ||
      this.project?.sections[this.sectionIndex + 1]?.frames[
        this.project.sections[this.sectionIndex + 1].start
      ]?.media ||
      null;
    return {
      version: "0.3 DEV",
      session: this.session,
      revision: this.revision,
      projectId: this.projectId,
      projectName: this.project?.name,
      sectionIndex: this.sectionIndex,
      sectionCount: this.project?.sections.length || 0,
      section: section || null,
      frame: this.frame,
      media,
      nextMedia: next,
      position: this.position,
      status: this.status,
      blackout: this.blackout,
      music: this.score.snapshot(),
      daw: this.daw?.snapshot() || { mode: "simulation" },
      synchronized: Boolean(this.synchronized),
      transitioning: this.transitioning,
      transportError: this.transportError,
    };
  }
}
