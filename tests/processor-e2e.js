// Tatsächlicher Partner-Testprozessor. Erfordert separat gebautes ProcessorTests.
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { WebSocket } from "ws";
import { listInstances } from "../src/vendor/stromscore-client.mjs";
import { waitFor } from "./support/plugin-fixture.js";
const binary = process.env.STROMSCORE_PROCESSOR || process.argv[2];
if (!binary)
  throw new Error(
    "STROMSCORE_PROCESSOR oder Pfad zu ProcessorTests erforderlich.",
  );
const root = await fs.mkdtemp(path.join(os.tmpdir(), "live-real-processor-"));
const directory = path.join(root, "selected");
await fs.mkdir(directory, { mode: 0o700 });
const host = spawn(binary, ["--live-host", root], {
  env: { ...process.env, DISPLAY: process.env.DISPLAY || ":99" },
  stdio: ["ignore", "pipe", "pipe"],
});
let hostError;
host.on("error", (error) => {
  hostError = error.code;
});
let diagnostic = "";
for (const stream of [host.stdout, host.stderr])
  stream.on("data", (data) => {
    diagnostic = (diagnostic + data.toString()).slice(-16000);
  });
let server, ws, current, proxy;
const proxySockets = new Set();
let forwardedCommands = 0;
const errors = [];
const base = "http://localhost:3106";
async function local(action) {
  await fs.writeFile(path.join(root, "local.tmp"), JSON.stringify(action));
  await fs.rename(path.join(root, "local.tmp"), path.join(root, "local.json"));
  await waitFor(
    async () =>
      !(await fs.stat(path.join(root, "local.json")).catch(() => null)),
  );
}
const command = (action, extra = {}) =>
  ws.send(
    JSON.stringify({
      id: randomUUID(),
      session: current.session,
      sectionId: current.section.id,
      musicSession: current.music.controlSession,
      action,
      ...extra,
    }),
  );
try {
  await waitFor(async () => {
    if (hostError || host.exitCode !== null)
      throw new Error("Partner-Testhost konnte nicht gestartet werden.");
    return (await listInstances(path.join(root, "first"))).length > 0;
  }, 20000);
  const first = (await listInstances(path.join(root, "first")))[0],
    second = (await listInstances(path.join(root, "second")))[0];
  for (const entry of [first, second])
    await fs.copyFile(
      entry.file,
      path.join(directory, path.basename(entry.file)),
    );
  // Testproxy leitet unverändert zum echten Plugin weiter und ermöglicht TCP-Abbruch.
  proxy = net.createServer((socket) => {
    const upstream = net.connect(first.port, "127.0.0.1");
    proxySockets.add(socket);
    let input = "";
    socket.on("data", (chunk) => {
      input += chunk.toString();
      let at;
      while ((at = input.indexOf("\n")) >= 0) {
        const line = input.slice(0, at);
        input = input.slice(at + 1);
        if (JSON.parse(line).type === "command") forwardedCommands++;
      }
    });
    socket.on("error", () => upstream.destroy());
    upstream.on("error", () => socket.destroy());
    socket.on("close", () => {
      proxySockets.delete(socket);
      upstream.destroy();
    });
    socket.pipe(upstream);
    upstream.pipe(socket);
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const descriptor = JSON.parse(await fs.readFile(first.file, "utf8"));
  descriptor.port = proxy.address().port;
  await fs.writeFile(
    path.join(directory, path.basename(first.file)),
    JSON.stringify(descriptor),
    { mode: 0o600 },
  );
  server = spawn(process.execPath, ["src/server.js"], {
    env: {
      ...process.env,
      PORT: "3106",
      STROMSCHLAG_DATA: path.join(root, "live-data"),
      STROMSCORE_LIVE_DIRECTORY: directory,
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  server.stderr.on("data", () => {});
  await waitFor(async () => {
    try {
      return (await fetch(base)).ok;
    } catch {
      return false;
    }
  });
  const { key } = await (await fetch(base + "/api/access")).json();
  const headers = { "X-Live-Key": key, "Content-Type": "application/json" };
  const choose = async (instanceId) => {
    const response = await fetch(base + "/api/music/configure", {
      method: "POST",
      headers,
      body: JSON.stringify({ mode: "real", instanceId }),
    });
    assert.equal(response.status, 200);
    await waitFor(
      () =>
        current?.music.instanceId === instanceId &&
        current.music.connected &&
        current.music.performed?.observed,
    );
  };
  ws = new WebSocket("ws://localhost:3106/live?key=" + key);
  ws.on("error", () => {});
  ws.on("message", (raw) => {
    const message = JSON.parse(raw);
    if (message.type === "state") current = message;
    else errors.push(message.error);
  });
  await waitFor(() => current);
  assert.equal(current.music.connected, false);
  await choose(second.instanceId);
  const secondValues = { x: current.music.x, density: current.music.density };
  await choose(first.instanceId);
  assert.equal(current.music.simulated, false);
  command("music", {
    values: { x: 0.25, y: 0.8, z: 0.7, density: 0.4, harmonyLock: true },
  });
  await waitFor(
    () =>
      Math.abs(current.music.density - 0.4) < 1e-5 &&
      current.music.performed.harmonyLocked,
  );
  assert.equal(current.music.roles.length, 9);
  assert.ok(current.music.roles.some((role) => role.attacks > 0));
  await local({ type: "parameter", id: "dichte", value: 0.62 });
  await waitFor(() => Math.abs(current.music.density - 0.62) < 1e-5);
  await local({ type: "midi", cc: 74, value: 102 });
  await waitFor(() => Math.abs(current.music.z - 102 / 127) < 1e-5);
  for (let index = 0; index < 80; index++) {
    command("music", { values: { x: index / 100, z: index / 100 } });
    await new Promise((resolve) => setTimeout(resolve, 3));
  }
  await waitFor(() => Math.abs(current.music.x - 0.79) < 1e-5);
  await local({ type: "freeze", value: true });
  await new Promise((resolve) => setTimeout(resolve, 150));
  const heard = current.music.performed.density;
  command("music", { values: { density: 0.23 } });
  await waitFor(() => Math.abs(current.music.density - 0.23) < 1e-5);
  assert.equal(current.music.performed.density, heard);
  await waitFor(() => current.music.hostObservation === "stale");
  await local({ type: "freeze", value: false });
  await waitFor(() => Math.abs(current.music.performed.density - 0.23) < 1e-5);
  command("music", {
    values: { style: 8, x: 0.1, y: 0.2, harmonyLock: false, density: 1 },
  });
  await waitFor(() => current.music.performed.customIdentity !== "0");
  const golden = JSON.parse(
    await fs.readFile(path.join(root, "geometry.json"), "utf8"),
  );
  assert.deepEqual(current.music.customField.points, golden.points);
  const revision = current.music.library.revision;
  command("musicOp", {
    payload: { op: "selectField", index: 1, libraryRevision: revision },
  });
  await waitFor(() => current.music.library.activeIndex === 1);
  command("musicOp", {
    payload: { op: "selectField", index: 0, libraryRevision: revision },
  });
  await waitFor(() => errors.length > 0);
  assert.equal(current.music.library.activeIndex, 1);
  errors.length = 0;
  command("music", {
    values: { style: 0, x: 0.45, y: 0.75, z: 0.65, harmonyLock: false },
  });
  await waitFor(
    () =>
      current.music.performed.sourceStyle === 0 &&
      current.music.performed.customIdentity === "0",
  );
  command("musicOp", { payload: { op: "alternative" } });
  await waitFor(
    () =>
      current.music.alternative.history > 0 &&
      current.music.alternative.backAvailable &&
      !current.music.transition.alternativePending,
    20000,
  );
  command("musicOp", { payload: { op: "back" } });
  try {
    await waitFor(() => current.music.alternative.history === 0, 20000);
  } catch {
    throw new Error(
      "Back-Prüfung ohne bestätigte Übernahme. " +
        JSON.stringify({
          alternative: current.music.alternative,
          transition: current.music.transition,
          errors,
        }),
    );
  }
  const beforeReconnect = current.music.controlSession;
  for (const socket of proxySockets) socket.destroy();
  await waitFor(() => !current.music.connected);
  const commandCount = forwardedCommands;
  command("music", { values: { density: 0.02 } });
  await waitFor(() => errors.length > 0);
  errors.length = 0;
  await waitFor(() => current.music.connected);
  assert.notEqual(current.music.controlSession, beforeReconnect);
  assert.equal(forwardedCommands, commandCount);
  const oldSession = current.music.controlSession;
  await choose(second.instanceId);
  assert.ok(Math.abs(current.music.x - secondValues.x) < 1e-6);
  assert.ok(Math.abs(current.music.density - secondValues.density) < 1e-6);
  await choose(first.instanceId);
  command("music", { values: { density: 0.01 }, musicSession: oldSession });
  await waitFor(() => errors.length > 0);
  errors.length = 0;
  await local({ type: "disable" });
  await waitFor(() => !current.music.connected);
  assert.equal(current.music.simulated, false);
  const section = current.section.id;
  command("next");
  await waitFor(() => current.section.id !== section);
  command("music", { values: { x: 0.99 } });
  await waitFor(() => errors.length > 0);
  console.log(
    "Echte Ende-zu-Ende-Prüfung bestanden: LIVE-WebSocket → unveränderter Partnerclient → zwei JUCE-Testprozessoren. XYZ/Dichte/Hold, lokale/MIDI-Rückmeldung, schnelle Gesten, beobachtete Übernahme und Frische, Originalgeometrie, Feldrevisionen, Alternative/Zurück, Instanztrennung, TCP-Abbruch/Wiederverbindung ohne Replay, veraltete Sitzung, Abschaltung und unabhängige Präsentationssteuerung.",
  );
} finally {
  ws?.close();
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
  }
  for (const socket of proxySockets) socket.destroy();
  if (proxy) await new Promise((resolve) => proxy.close(resolve));
  await fs.writeFile(path.join(root, "stop"), "stop");
  for (let index = 0; index < 100 && host.exitCode === null; index++)
    await new Promise((resolve) => setTimeout(resolve, 30));
  if (host.exitCode === null) host.kill();
  await fs.rm(root, { recursive: true, force: true });
}
