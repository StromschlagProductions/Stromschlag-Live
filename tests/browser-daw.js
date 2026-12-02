// UI-Prüfung mit eingespeisten Transportzuständen. Keine Studio-One-Abnahme.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
const root = await fs.mkdtemp(path.join(os.tmpdir(), "live-daw-ui-"));
const child = spawn(process.execPath, ["src/server.js"], {
  env: { ...process.env, PORT: "3108", STROMSCHLAG_DATA: root },
  stdio: "ignore",
});
let browser;
const daw = {
  mode: "surface",
  session: "test-session",
  message: "Prüfgegenstelle",
  connected: true,
  observed: false,
  ready: false,
  busAssigned: true,
  volume: 0.6,
  position: 30,
  playing: true,
};
const commands = [];
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch("http://localhost:3108")).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
  });
  await context.routeWebSocket("**/live?*", (socket) => {
    const upstream = socket.connectToServer();
    upstream.onMessage((raw) => {
      const state = JSON.parse(raw);
      if (state.type === "state") {
        state.daw = { ...daw };
        state.synchronized = daw.ready;
        socket.send(JSON.stringify(state));
      } else socket.send(raw);
    });
    socket.onMessage((raw) => {
      const command = JSON.parse(raw);
      commands.push(command);
      if (command.action === "dawVolume") daw.volume = command.value;
      else if (command.action !== "dawStop") upstream.send(raw);
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://localhost:3108/remote");
  await page.waitForFunction(() =>
    document.querySelector("#connection").textContent.startsWith("Verbunden"),
  );
  assert.ok(await page.locator("#next").isDisabled());
  assert.ok(await page.locator("#score-volume").isDisabled());
  assert.ok(
    !(await page.locator('[data-action="image"]').first().isDisabled()),
  );
  daw.observed = true;
  daw.ready = true;
  await page.waitForFunction(
    () => !document.querySelector("#score-volume").disabled,
  );
  await page.locator("#score-volume").fill("0.4");
  await page.locator("#score-volume").dispatchEvent("input");
  await page.waitForTimeout(100);
  assert.equal(commands.at(-1).action, "dawVolume");
  assert.equal(commands.at(-1).dawSession, "test-session");
  assert.equal(commands.at(-1).value, 0.4);
  assert.ok(!commands.some((command) => command.action === "music"));
  daw.busAssigned = false;
  await page.waitForFunction(
    () => document.querySelector("#score-volume").disabled,
  );
  daw.connected = false;
  daw.observed = false;
  daw.ready = false;
  await page.waitForFunction(() => document.querySelector("#next").disabled);
  assert.ok(
    !(await page.locator('[data-action="image"]').first().isDisabled()),
  );
  await page.goto("http://localhost:3108/editor");
  await page.waitForFunction(
    () => document.querySelector("#project-name").value.length > 0,
  );
  await page.locator("#sections button").nth(1).click();
  await page.locator("#daw-start").fill("123.5");
  await page.locator("#save").click();
  await page.waitForFunction(
    () => document.querySelector("#saved").textContent === "Gespeichert",
  );
  await page.locator("#open").click();
  await page.waitForTimeout(100);
  await page.locator("#sections button").nth(1).click();
  assert.equal(await page.locator("#daw-start").inputValue(), "123.5");
  await page.goto("http://localhost:3108/remote");
  for (const [width, height] of [
    [1180, 820],
    [1024, 768],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 2,
      ),
    );
  }
  await page.screenshot({
    path: "test-results/remote-daw-ui.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "DAW-Browser-Prüfung bestanden: fehlende Synchronität, unabhängige Bildbedienung, separater Fader, Busverlust, Sitzungskennung, DAW-Editorzuordnung und iPad-Querformat. Eingespeiste Zustände, keine Studio-One-Hardwareabnahme.",
  );
} finally {
  await browser?.close();
  child.kill();
  await new Promise((resolve) => child.once("exit", resolve));
  await fs.rm(root, { recursive: true, force: true });
}
