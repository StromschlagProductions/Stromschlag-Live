import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LiveEngine, validateProject } from "../src/model.js";
import { ProjectStore } from "../src/store.js";
import { FieldGesture } from "../public/gesture.js";
const demo = JSON.parse(
  await fs.readFile(new URL("../demo/project.json", import.meta.url)),
);
function fixture() {
  let time = 0;
  const engine = new LiveEngine(() => time);
  engine.start(demo, "demo");
  return {
    engine,
    advance: (seconds) => {
      time += seconds * 1000;
      engine.tick();
    },
    send: (action, extra = {}) =>
      engine.command({
        id: Math.random().toString(),
        session: engine.session,
        sectionId: engine.section.id,
        action,
        ...extra,
      }),
  };
}
test("Feste und freie Abschnitte, Pause und Endfreigabe", () => {
  const { engine, advance, send } = fixture();
  advance(100000);
  assert.equal(engine.section.id, "welcome");
  send("next");
  assert.equal(engine.frame, 0);
  advance(5);
  assert.equal(engine.frame, 1);
  send("pause");
  advance(40);
  assert.equal(engine.position, 5);
  send("pause");
  advance(4);
  assert.equal(engine.frame, 2);
  advance(100);
  assert.equal(engine.status, "ended");
  assert.equal(engine.section.id, "first");
  assert.equal(engine.position, 12);
  send("next");
  send("image", { delta: 1 });
  send("image", { delta: 1 });
  assert.equal(engine.frame, 2);
  send("next");
  assert.equal(engine.section.id, "second");
  assert.equal(engine.frame, 0);
});
test("Wiederholung, veraltete Sitzung und schnelle WEITER-Aktionen", () => {
  const { engine } = fixture();
  const message = {
    id: "once",
    session: engine.session,
    sectionId: "welcome",
    action: "next",
  };
  engine.command(message);
  engine.command(message);
  engine.command({ ...message, id: "second" });
  assert.equal(engine.section.id, "first");
  assert.throws(() =>
    engine.command({ ...message, id: "stale", session: "old" }),
  );
});
test("Optionale Live-Cues und expliziter automatischer Übergang", () => {
  const { engine, advance } = fixture();
  engine.section.frames.push({ media: "media/bild-2.png", at: 2 });
  advance(3);
  assert.equal(engine.frame, 1);
  const project = structuredClone(demo);
  project.sections[0].type = "timed";
  project.sections[0].duration = 1;
  project.sections[0].autoNext = true;
  engine.start(project, "demo");
  advance(2);
  assert.equal(engine.section.id, "first");
  assert.equal(engine.position, 0);
});
test("Validierung schützt Medienpfade und Zeitangaben", () => {
  const bad = structuredClone(demo);
  bad.sections[0].frames[0].media = "../escape.png";
  assert.throws(() => validateProject(bad));
  bad.sections[0].frames[0].media = "media/ok.png";
  bad.sections[0].fade = -1;
  assert.throws(() => validateProject(bad));
});
test("Projekt speichern, laden, Bildimport, Reihenfolge und portabler ZIP-Rundlauf", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "strom-test-"));
  const store = new ProjectStore(root);
  try {
    const image = await fs.readFile(
      new URL("../demo/media/bild-1.png", import.meta.url),
    );
    const media = await store.image("test", image);
    const project = structuredClone(demo);
    project.sections[0].frames = [
      { media, at: null },
      { media, at: 1 },
    ];
    project.sections = project.sections.slice(0, 1);
    project.sections[0].end = 1;
    await store.save("test", project);
    assert.deepEqual(await store.load("test"), project);
    const result = await store.import(await store.export("test"));
    assert.deepEqual(result.project, project);
    assert.equal((await store.list()).length, 2);
    await assert.rejects(store.image("test", Buffer.from("bad")));
    await assert.rejects(store.import(Buffer.from("bad")));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("Ein Finger und zwei Finger ohne XY-Sprünge beim Fingerwechsel", () => {
  let values = { x: 0.5, y: 0.5, z: 0.3 };
  const g = new FieldGesture(
    () => values,
    (v) => Object.assign(values, v),
  );
  g.down(1, { x: 0.3, y: 0.4 });
  g.move(1, { x: 0.4, y: 0.5 });
  const xy = { x: values.x, y: values.y };
  g.down(2, { x: 0.7, y: 0.5 });
  g.move(2, { x: 0.9, y: 0.5 });
  assert.ok(Math.abs(values.x - xy.x) < 1e-12);
  assert.ok(Math.abs(values.y - xy.y) < 1e-12);
  assert.ok(values.z > 0.3);
  g.up(2);
  g.move(1, { x: 0.4, y: 0.5 });
  assert.ok(Math.abs(values.x - xy.x) < 1e-12);
  assert.ok(Math.abs(values.y - xy.y) < 1e-12);
  g.move(1, { x: 0.5, y: 0.4 });
  assert.ok(values.x > xy.x);
  g.up(1);
});
