import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { MusicController } from "../src/music.js";
import { pluginFixture, waitFor } from "./support/plugin-fixture.js";

test("Explizite Instanzwahl, authentifizierte Zustände, Geometrie und keine Tokens im Browserzustand", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "live-adapter-"));
  const a = await pluginFixture(dir),
    b = await pluginFixture(dir);
  const music = new MusicController(dir);
  try {
    assert.equal(music.snapshot().connected, false);
    assert.equal(music.snapshot().simulated, false);
    const entries = await music.instances();
    assert.equal(entries.length, 2);
    assert.ok(!JSON.stringify(entries).includes(a.token));
    assert.ok(!JSON.stringify(entries).includes("file"));
    await assert.rejects(music.configure({ mode: "real" }));
    await music.configure({ mode: "real", instanceId: a.instanceId });
    await waitFor(() => music.snapshot().connected);
    assert.deepEqual(
      music.snapshot().customField.points,
      a.state.customField.points,
    );
    assert.equal(music.snapshot().simulated, false);
    await music.set(
      { x: 0.31, density: 0.44, harmonyLock: true },
      music.controlSession,
    );
    await waitFor(() => music.snapshot().density === 0.44);
    assert.equal(a.commands[0].seq, 1);
    assert.equal(b.commands.length, 0);
    assert.equal(music.snapshot().performed.density, 1);
    assert.ok(!JSON.stringify(music.snapshot()).includes(a.token));
    assert.ok(!JSON.stringify(music.snapshot()).includes(dir));
    await assert.rejects(
      music.set({ x: 0.4, volume: 0.3 }, music.controlSession),
    );
    const before = a.commands.length;
    a.state.parameters.z = 0.88;
    await waitFor(() => music.snapshot().z === 0.88);
    assert.equal(a.commands.length, before);
    await music.operate({ op: "alternative" }, music.controlSession);
    await music.operate({ op: "back" }, music.controlSession);
  } finally {
    music.close();
    await a.close();
    await b.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
test("Frische, Bibliotheksrevisionen und Wiederverbindung ohne Befehlswiederholung", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "live-reconnect-"));
  const plugin = await pluginFixture(dir, {
    reject: (command) =>
      command.op === "selectField" ? "stale_library" : null,
  });
  const music = new MusicController(dir);
  try {
    await music.configure({ mode: "real", instanceId: plugin.instanceId });
    await waitFor(() => music.snapshot().connected);
    const snapshot = music.snapshot();
    const session = music.controlSession;
    await assert.rejects(
      music.operate(
        { op: "selectField", index: 0, libraryRevision: -1 },
        session,
      ),
    );
    assert.equal(plugin.commands.length, 0);
    await assert.rejects(
      music.operate(
        {
          op: "selectField",
          index: 0,
          libraryRevision: snapshot.library.revision,
        },
        session,
      ),
    );
    await waitFor(() =>
      plugin.commands.some((command) => command.op === "snapshot"),
    );
    assert.equal(
      plugin.commands.filter((command) => command.op === "selectField").length,
      1,
    );
    plugin.freeze(true);
    await waitFor(() => music.snapshot().hostObservation === "stale");
    plugin.disconnect();
    await waitFor(() => !music.snapshot().connected);
    await assert.rejects(music.set({ x: 0.99 }, session));
    const commandCount = plugin.commands.length;
    await waitFor(() => music.snapshot().connected);
    assert.notEqual(music.controlSession, session);
    assert.equal(plugin.commands.length, commandCount);
    await assert.rejects(music.set({ x: 0.2 }, session));
    await music.set({ x: 0.25 }, music.controlSession);
    assert.equal(plugin.commands.at(-1).seq, 1);
    await plugin.close();
    await waitFor(() => !music.snapshot().connected);
    assert.equal(music.snapshot().simulated, false);
    await music.configure({ mode: "simulation" });
    assert.equal(music.snapshot().simulated, true);
  } finally {
    music.close();
    if (plugin.file) await fs.rm(plugin.file, { force: true });
    await fs.rm(dir, { recursive: true, force: true });
  }
});
