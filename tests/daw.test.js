import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import fs from "node:fs/promises";
import { LiveEngine } from "../src/model.js";
import { DawController } from "../src/daw.js";
const require = createRequire(import.meta.url);
const protocol = require("../studio-one/STROMSCHLAG-LIVE/protocol.js");
const Core = require("../studio-one/STROMSCHLAG-LIVE/core.js");
const demo = JSON.parse(
  await fs.readFile(new URL("../demo/project.json", import.meta.url)),
);
function hostFixture() {
  const state = {
    position: 600,
    playing: true,
    loop: true,
    bus: "LIVE_SCORE_ONLY",
    volume: 0.6,
  };
  const writes = [];
  const host = {
    read: () => ({ ...state }),
    locate: (value) => {
      writes.push(["locate", value]);
      state.position = value;
    },
    play: (value) => {
      writes.push(["play", value]);
      state.playing = value;
    },
    loop: (value) => {
      writes.push(["loop", value]);
      state.loop = value;
    },
    gotoLoop: () => {
      writes.push(["gotoLoop"]);
      state.position = 600;
    },
    volume: (value) => {
      writes.push(["volume", value]);
      state.volume = value;
    },
  };
  return { state, writes, host };
}
function connectedFixture() {
  const fixture = hostFixture();
  let core, child, timer;
  const controller = new DawController(() => {
    child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    core = new Core(
      fixture.host,
      (message) => {
        child.stdout.write(
          JSON.stringify({
            type: "midi",
            data: Buffer.from(protocol.encode(message)).toString("base64"),
          }) + "\n",
        );
      },
      Date.now,
    );
    let input = "";
    child.stdin.on("data", (data) => {
      input += data;
      let at;
      while ((at = input.indexOf("\n")) >= 0) {
        const line = input.slice(0, at);
        input = input.slice(at + 1);
        const message = protocol.decode([...Buffer.from(line, "base64")]);
        setImmediate(() => core.receive(message));
      }
    });
    timer = setInterval(() => core.idle(), 50);
    child.kill = () => {
      clearInterval(timer);
      child.emit("exit", 0);
    };
    return child;
  });
  controller.configure({
    mode: "surface",
    input: "DAW to LIVE",
    output: "LIVE to DAW",
    bus: "LIVE_SCORE_ONLY",
    liveStart: 600,
    liveEnd: 660,
    confirmed: true,
  });
  return {
    ...fixture,
    controller,
    get core() {
      return core;
    },
    disconnect: () => child.kill(),
  };
}
async function wait(check) {
  const until = Date.now() + 4000;
  while (Date.now() < until) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Zustand nicht erreicht");
}

test("SysEx-Rundlauf erhält Unicode und erkennt kaputte Rahmen", () => {
  const message = { name: "Erzählung · Höhe", value: 0.523 };
  assert.deepEqual(protocol.decode(protocol.encode(message)), message);
  const bad = protocol.encode(message);
  bad[5] = 20;
  assert.equal(protocol.decode(bad), null);
});
test("Surface prüft Freigabe, Alter und Sequenz, Score-Bus separat", () => {
  const fixture = hostFixture();
  let now = 1000;
  const messages = [];
  const core = new Core(
    fixture.host,
    (message) => messages.push(message),
    () => now,
  );
  core.receive({ schema: "stromschlag.studio/1", op: "hello", session: "one" });
  const command = (seq, op, extra = {}) =>
    core.receive({
      schema: "stromschlag.studio/1",
      session: "one",
      seq,
      sentAt: now,
      op,
      ...extra,
    });
  command(1, "volume", { value: 0.2 });
  assert.equal(fixture.state.volume, 0.6);
  command(2, "qualify", { confirmed: true, bus: "LIVE_SCORE_ONLY" });
  command(3, "volume", { value: 0.4 });
  assert.equal(fixture.state.volume, 0.4);
  command(3, "volume", { value: 0.1 });
  assert.equal(fixture.state.volume, 0.4);
  command(4, "volume", { value: 0.1, sentAt: 0 });
  assert.equal(fixture.state.volume, 0.4);
  fixture.state.bus = "Mikrofon";
  command(5, "volume", { value: 0.1 });
  assert.equal(fixture.state.volume, 0.4);
  assert.ok(messages.some((message) => message.error === "bus_changed"));
  assert.equal(fixture.state.playing, true);
  now += 1200;
  command(6, "pause");
  assert.equal(fixture.state.playing, true);
  assert.equal(messages.at(-1).qualified, false);
});
test("Hostseitige Cue-Ausfahrt folgt Position und hält Musik im Loop ohne Node-Verbindung", () => {
  const fixture = hostFixture();
  const core = new Core(
    fixture.host,
    () => {},
    () => 1000,
  );
  const command = (seq, op, extra = {}) =>
    core.receive({
      schema: "stromschlag.studio/1",
      session: "one",
      seq,
      sentAt: 1000,
      op,
      ...extra,
    });
  core.receive({ schema: "stromschlag.studio/1", session: "one", op: "hello" });
  command(1, "qualify", { confirmed: true, bus: "LIVE_SCORE_ONLY" });
  command(2, "cue", { position: 20, end: 32, cueId: "cue" });
  assert.equal(fixture.state.position, 20);
  assert.equal(fixture.state.loop, false);
  fixture.state.position = 31.9;
  core.idle();
  assert.equal(fixture.state.position, 31.9);
  fixture.state.position = 32;
  core.idle();
  assert.equal(fixture.state.position, 600);
  assert.equal(fixture.state.playing, true);
  assert.equal(core.completedCue, "cue");
  const before = fixture.writes.length;
  core.idle();
  assert.equal(fixture.writes.length, before);
});
test("Controller und Präsentation synchronisieren echte Beobachtungswerte einschließlich Rücksprung", async () => {
  const fixture = connectedFixture();
  const { controller } = fixture;
  try {
    await wait(() => controller.snapshot().ready);
    const project = structuredClone(demo);
    project.sections[1].dawStart = 20;
    project.sections[3].dawStart = 60;
    let now = 1000;
    const engine = new LiveEngine(() => now);
    engine.daw = controller;
    await engine.start(project, "test");
    const send = (action, extra = {}) =>
      engine.command({
        id: Math.random().toString(),
        session: engine.session,
        sectionId: engine.section.id,
        action,
        ...extra,
      });
    await Promise.all([send("next"), send("next")]);
    assert.equal(engine.section.id, "first");
    assert.equal(fixture.state.position, 20);
    fixture.state.position = 25;
    await new Promise((resolve) => setTimeout(resolve, 70));
    engine.tick();
    assert.equal(engine.position, 5);
    assert.equal(engine.frame, 1);
    fixture.state.playing = false;
    await new Promise((resolve) => setTimeout(resolve, 70));
    engine.tick();
    now += 5000;
    engine.tick();
    assert.equal(engine.position, 5);
    fixture.state.position = 21;
    await new Promise((resolve) => setTimeout(resolve, 70));
    engine.tick();
    assert.equal(engine.frame, 0);
    assert.equal(engine.position, 1);
    fixture.state.position = 29;
    await new Promise((resolve) => setTimeout(resolve, 70));
    engine.tick();
    assert.equal(engine.frame, 2);
    const musicBefore = engine.score.snapshot();
    await send("dawVolume", { value: 0.35, dawSession: controller.session });
    assert.deepEqual(engine.score.snapshot(), musicBefore);
    assert.equal(fixture.state.volume, 0.35);
    assert.ok(!fixture.writes.some((write) => write[0] === "density"));
    await assert.rejects(controller.volume(0.1, "old"));
    fixture.state.playing = true;
    fixture.state.position = 32;
    await new Promise((resolve) => setTimeout(resolve, 70));
    engine.tick();
    assert.equal(engine.status, "ended");
    assert.equal(engine.frame, 2);
    assert.equal(fixture.state.playing, true);
    const loopSeeks = fixture.writes.filter(
      (write) => write[0] === "gotoLoop",
    ).length;
    now += 1000;
    await send("next");
    assert.equal(
      fixture.writes.filter((write) => write[0] === "gotoLoop").length,
      loopSeeks,
    );
    assert.equal(engine.section.id, "story");
    assert.equal(fixture.state.loop, true);
    await send("pause");
    assert.equal(fixture.state.playing, true);
    now += 1000;
    await send("next");
    assert.equal(engine.section.id, "second");
    assert.equal(fixture.state.position, 60);
    assert.equal(engine.frame, 0);
    fixture.disconnect();
    assert.equal(controller.snapshot().observed, false);
    const position = engine.position;
    now += 20000;
    engine.tick();
    assert.equal(engine.position, position);
    assert.equal(engine.synchronized, false);
    await send("image", { delta: 1 });
    assert.equal(engine.frame, 1);
    await assert.rejects(controller.volume(0.2, controller.session));
    assert.equal(controller.mode, "surface");
  } finally {
    controller.close();
  }
});
test("Alte Projektdateien bleiben lesbar, fehlende DAW-Zuordnung blockiert realen Start", async () => {
  const fixture = connectedFixture();
  try {
    await wait(() => fixture.controller.snapshot().ready);
    const engine = new LiveEngine();
    engine.daw = fixture.controller;
    const old = structuredClone(demo);
    for (const section of old.sections) delete section.dawStart;
    await assert.rejects(engine.start(old, "test"));
    assert.equal(engine.project, null);
  } finally {
    fixture.controller.close();
  }
});
