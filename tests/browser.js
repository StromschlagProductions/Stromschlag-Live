import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { WebSocket } from "ws";
import http from "node:http";
import net from "node:net";
const temp = await fs.mkdtemp(path.join(os.tmpdir(), "strom-browser-"));
const server = spawn(process.execPath, ["src/server.js"], {
  env: { ...process.env, PORT: "3101", STROMSCHLAG_DATA: temp },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (data) => process.stderr.write(data));
const base = "http://localhost:3101";
let browser;
let blocked = false;
const connections = new Set();
const proxy = http.createServer((request, response) => {
  if (blocked) {
    request.socket.destroy();
    return;
  }
  const upstream = http.request(
    {
      hostname: "127.0.0.1",
      port: 3101,
      path: request.url,
      method: request.method,
      headers: request.headers,
    },
    (reply) => {
      response.writeHead(reply.statusCode, reply.headers);
      reply.pipe(response);
    },
  );
  upstream.on("error", () => response.destroy());
  request.pipe(upstream);
});
proxy.on("connection", (socket) => {
  connections.add(socket);
  socket.on("close", () => connections.delete(socket));
});
proxy.on("upgrade", (request, socket, head) => {
  if (blocked) {
    socket.destroy();
    return;
  }
  const upstream = net.connect(3101, "127.0.0.1", () => {
    upstream.write(
      `${request.method} ${request.url} HTTP/1.1\r\n${Object.entries(
        request.headers,
      )
        .map(([name, value]) => `${name}: ${value}`)
        .join("\r\n")}\r\n\r\n`,
    );
    upstream.write(head);
    socket.pipe(upstream);
    upstream.pipe(socket);
  });
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
  socket.on("close", () => upstream.destroy());
});
await new Promise((resolve) => proxy.listen(3102, "127.0.0.1", resolve));
const remoteBase = "http://localhost:3102";
let checks = 0;
function pass(name) {
  checks++;
  console.log(`✓ ${name}`);
}
try {
  for (let i = 0; i < 60; i++) {
    try {
      if (server.exitCode !== null)
        throw new Error("Testserver konnte nicht starten.");
      if ((await fetch(base)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const access = await (await fetch(base + "/api/access")).json();
  await fetch(base + "/api/music/configure", {
    method: "POST",
    headers: { "X-Live-Key": access.key, "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "simulation" }),
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  const errors = [];
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    isMobile: true,
  });
  await context.route("**/*", (route) =>
    route.request().url().startsWith(base) ||
    route.request().url().startsWith(remoteBase) ||
    route.request().url().startsWith("ws:")
      ? route.continue()
      : route.abort(),
  );
  const remote = await context.newPage();
  remote.on("pageerror", (error) => errors.push(error.message));
  await remote.goto(remoteBase + "/remote");
  await remote.waitForFunction(() =>
    document.querySelector("#connection").textContent.startsWith("Verbunden"),
  );
  assert.equal(await remote.locator(".region").count(), 12);
  assert.equal(await remote.locator(".role").count(), 9);
  pass(
    "Offline-Laufzeit ohne externe Requests, dynamische Regionen und neun Rollen",
  );
  await remote.screenshot({
    path: "test-results/remote-landscape.png",
    fullPage: true,
  });
  assert.ok(
    await remote.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 2,
    ),
  );
  pass("iPad-Querformat 1180 × 820 ohne Scrollen");
  const player = await context.newPage();
  await player.goto(base + "/player");
  await player.waitForFunction(() =>
    [...document.images].some((img) => img.style.opacity === "1"),
  );
  assert.equal(await player.locator("button").count(), 0);
  pass("Publikumsplayer lädt Bild ohne Bedienelemente");
  const client = await context.newPage();
  await client.goto(base + "/remote");
  await client.waitForFunction(() =>
    document.querySelector("#connection").textContent.startsWith("Verbunden"),
  );
  await remote.locator("#density").fill("0.8");
  await remote.locator("#density").dispatchEvent("input");
  await client.waitForFunction(
    () => document.querySelector("#density").value === "0.8",
  );
  pass("Mehrere Clients erhalten denselben musikalischen Zustand");
  const cdp = await context.newCDPSession(remote);
  const box = await remote.locator("#field").boundingBox();
  const touch = (id, x, y) => ({
    id,
    x: box.x + x * box.width,
    y: box.y + y * box.height,
    radiusX: 2,
    radiusY: 2,
  });
  const send = async (type, points) => {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    await remote.waitForTimeout(70);
  };
  await send("touchStart", [touch(1, 0.4, 0.5)]);
  await send("touchMove", [touch(1, 0.45, 0.45)]);
  const xy = await remote.evaluate(() => [
    document.querySelector("#point").style.left,
    document.querySelector("#point").style.top,
  ]);
  await send("touchStart", [touch(1, 0.45, 0.45), touch(2, 0.65, 0.45)]);
  await send("touchMove", [touch(1, 0.45, 0.45), touch(2, 0.85, 0.45)]);
  assert.deepEqual(
    await remote.evaluate(() => [
      document.querySelector("#point").style.left,
      document.querySelector("#point").style.top,
    ]),
    xy,
  );
  await send("touchEnd", [touch(1, 0.45, 0.45)]);
  await send("touchMove", [touch(1, 0.45, 0.45)]);
  assert.deepEqual(
    await remote.evaluate(() => [
      document.querySelector("#point").style.left,
      document.querySelector("#point").style.top,
    ]),
    xy,
  );
  await send("touchEnd", []);
  assert.ok(Number(await remote.locator("#z").inputValue()) > 0.3);
  pass("CDP-Ein-/Zweifingergeste erhöht Z ohne XY-Sprung beim Fingerwechsel");
  await remote.locator("#next").click();
  await remote.waitForFunction(() =>
    document.querySelector("#section-name").textContent.includes("Ankunft"),
  );
  await remote.waitForTimeout(4400);
  await remote.locator("#pause").click();
  await remote.waitForTimeout(250);
  const paused = await remote.locator("#position").textContent();
  await remote.waitForTimeout(1300);
  assert.equal(await remote.locator("#position").textContent(), paused);
  await remote.locator("#pause").click();
  pass("Zeitgesteuerter Abschnitt und Pause/Fortsetzen im Browser");
  await remote.locator("#blackout").click();
  await player.waitForFunction(
    () => document.querySelector("#black").style.opacity === "1",
  );
  await remote.locator("#blackout").click();
  await player.waitForFunction(
    () => document.querySelector("#black").style.opacity === "0",
  );
  assert.ok(
    await player.evaluate(() =>
      document.querySelector("#a").style.transition.includes("0.8s"),
    ),
  );
  pass("Schwarzblende und konfigurierte Überblendungsdauer im Player");
  const key = (await (await fetch(base + "/api/access")).json()).key;
  const headers = { "X-Live-Key": key };
  const unauthorized = await fetch(base + "/api/projects");
  assert.equal(unauthorized.status, 401);
  const foreign = await fetch(base + "/api/projects", {
    headers: { ...headers, Origin: "http://evil.example" },
  });
  assert.equal(foreign.status, 403);
  pass(
    "Schreib-/Projektzugriff erfordert Schlüssel, fremder Ursprung gesperrt",
  );
  for (const [invalidKey, origin] of [
    ["é".repeat(48), base],
    [key, "invalid-origin"],
  ]) {
    await new Promise((resolve, reject) => {
      const denied = new WebSocket(
        "ws://localhost:3101/live?key=" + encodeURIComponent(invalidKey),
        { origin },
      );
      denied.on("open", () => {
        denied.close();
        reject(new Error("Ungültiger Zugang wurde akzeptiert."));
      });
      denied.on("error", () => resolve());
    });
    assert.equal((await fetch(base)).status, 200);
  }
  const ws = new WebSocket("ws://localhost:3101/live?key=" + key);
  let latest;
  ws.on("message", (raw) => {
    const message = JSON.parse(raw);
    if (message.type === "state") latest = message;
  });
  await new Promise((r) => ws.once("open", r));
  await new Promise((r) => setTimeout(r, 150));
  const message = {
    id: "repeat-test",
    session: latest.session,
    sectionId: latest.section.id,
    action: "next",
  };
  for (let i = 0; i < 20; i++) ws.send(JSON.stringify(message));
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(latest.section.id, "story");
  pass("20 wiederholte WEITER-Nachrichten führen zu einem Abschnittswechsel");
  // Gezielter Transportabbruch. Player und zweiter Client bleiben verbunden.
  await player.waitForFunction(() =>
    [...document.images].some(
      (img) => img.style.opacity === "1" && img.src.endsWith("bild-4.png"),
    ),
  );
  const shown = await player.evaluate(
    () => [...document.images].find((img) => img.style.opacity === "1")?.src,
  );
  blocked = true;
  for (const socket of connections) socket.destroy();
  await remote.waitForFunction(() =>
    document.querySelector("#connection").textContent.includes("Unterbrochen"),
  );
  assert.ok(await remote.locator("#next").isDisabled());
  assert.equal(
    await player.evaluate(
      () => [...document.images].find((img) => img.style.opacity === "1")?.src,
    ),
    shown,
  );
  blocked = false;
  await remote.waitForFunction(() =>
    document.querySelector("#connection").textContent.startsWith("Verbunden"),
  );
  await remote.waitForFunction(
    () =>
      document.querySelector("#section-name").textContent === "Freie Erzählung",
  );
  assert.equal(latest.section.id, "story");
  assert.equal(
    await player.evaluate(
      () => [...document.images].find((img) => img.style.opacity === "1")?.src,
    ),
    shown,
  );
  pass(
    "Remote-Netzwerkunterbrechung und Wiederverbindung erhalten Abschnitt und Player",
  );
  ws.close();
  const editor = await context.newPage();
  await editor.goto(base + "/editor");
  await editor.waitForFunction(
    () => document.querySelector("#project-name").value.length > 0,
  );
  await editor.locator("#new").click();
  await editor.locator("#project-name").fill("Browser-Test");
  await editor.locator("#section-name").fill("Live");
  await editor
    .locator("#images")
    .setInputFiles(["demo/media/bild-1.png", "demo/media/bild-2.png"]);
  await editor.waitForFunction(
    () => document.querySelectorAll("#frames tr").length === 2,
  );
  await editor.getByRole("button", { name: "Bild 2 ↑", exact: true }).click();
  await editor.getByLabel("Bild 2 als Start", { exact: true }).check();
  await editor.locator("#save").click();
  await editor.waitForFunction(
    () => document.querySelector("#saved").textContent === "Gespeichert",
  );
  const selected = await editor.locator("#projects").inputValue();
  await editor.locator("#open").click();
  await editor.waitForTimeout(150);
  assert.equal(await editor.locator("#frames tr").count(), 2);
  assert.ok(
    await editor.getByLabel("Bild 2 als Start", { exact: true }).isChecked(),
  );
  const downloadPromise = editor.waitForEvent("download");
  await editor.locator("#export").click();
  const download = await downloadPromise;
  const zipPath = path.join(temp, "export.zip");
  await download.saveAs(zipPath);
  await editor.locator("#import-project").setInputFiles(zipPath);
  await editor.waitForTimeout(400);
  assert.equal(
    await editor.locator("#project-name").inputValue(),
    "Browser-Test",
  );
  assert.notEqual(await editor.locator("#projects").inputValue(), selected);
  pass(
    "Editor erstellt, importiert/sortiert Bilder, speichert/lädt und exportiert/importiert portables ZIP",
  );
  await editor.screenshot({ path: "test-results/editor.png", fullPage: true });
  const project = (
    await (await fetch(base + "/api/projects/" + selected, { headers })).json()
  ).project;
  project.sections[0].frames[1].media = "media/missing.png";
  const loaded = await (
    await fetch(base + "/api/projects/" + selected, { headers })
  ).json();
  await fetch(base + "/api/projects/" + selected, {
    method: "PUT",
    headers: {
      ...headers,
      "If-Match": loaded.etag,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(project),
  });
  await fetch(base + "/api/start/" + selected, { method: "POST", headers });
  await player.waitForFunction(() =>
    [...document.images].every((img) => img.style.opacity === "0"),
  );
  pass("Fehlendes Startbild ergibt kontrolliert Schwarz");
  const conflict = await fetch(base + "/api/projects/" + selected, {
    method: "PUT",
    headers: { ...headers, "If-Match": "old" },
    body: JSON.stringify(project),
  });
  assert.equal(conflict.status, 409);
  pass("Parallele Editoränderung wird als Konflikt erkannt");
  for (const [width, height] of [
    [1024, 768],
    [1366, 768],
    [390, 844],
  ]) {
    await remote.setViewportSize({ width, height });
    await remote.waitForTimeout(100);
    assert.ok(
      await remote.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
    );
    if (width > 1000)
      assert.ok(
        await remote.evaluate(
          () => document.documentElement.scrollHeight <= innerHeight + 2,
        ),
      );
  }
  pass(
    "Layouts 1024 × 768, 1366 × 768 und Mobil-Hochformat ohne horizontales Scrollen",
  );
  assert.deepEqual(errors, []);
  console.log(
    `${checks} Browserprüfungen erfolgreich. Keine JavaScript-Laufzeitfehler.`,
  );
} finally {
  await browser?.close();
  for (const socket of connections) socket.destroy();
  await new Promise((resolve) => proxy.close(resolve));
  if (server.exitCode === null) {
    server.kill();
    await new Promise((r) => server.once("exit", r));
  }
  await fs.rm(temp, { recursive: true, force: true });
}
