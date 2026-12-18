import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { pluginFixture, waitFor } from "./support/plugin-fixture.js";
const root = await fs.mkdtemp(path.join(os.tmpdir(), "live-browser-music-"));
const directory = path.join(root, "descriptors");
const first = await pluginFixture(directory),
  second = await pluginFixture(directory);
const server = spawn(process.execPath, ["src/server.js"], {
  env: {
    ...process.env,
    PORT: "3105",
    STROMSCHLAG_DATA: path.join(root, "data"),
    STROMSCORE_LIVE_DIRECTORY: directory,
  },
  stdio: ["ignore", "ignore", "pipe"],
});
server.stderr.on("data", (data) => process.stderr.write(data));
const base = "http://localhost:3105";
let browser;
try {
  await waitFor(async () => {
    try {
      return (await fetch(base)).ok;
    } catch {
      return false;
    }
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base + "/remote");
  await page.waitForFunction(() =>
    document.querySelector("#connection").textContent.startsWith("Verbunden"),
  );
  assert.ok(await page.locator("#density").isDisabled());
  assert.ok(!(await page.locator("#next").isDisabled()));
  await page.goto(base + "/setup");
  await page.waitForFunction(
    () => document.querySelector("#instances").options.length === 3,
  );
  assert.equal(await page.locator("#instances").inputValue(), "");
  assert.ok(await page.locator("#connect").isDisabled());
  assert.ok(!(await page.content()).includes(first.token));
  await page.locator("#instances").selectOption(first.instanceId);
  await page.locator("#connect").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#music-connection").textContent ===
      "STROMSCORE verbunden",
  );
  await page.goto(base + "/remote");
  await page.waitForFunction(
    () => !document.querySelector("#density").disabled,
  );
  assert.equal(await page.locator(".mood-label").count(), 8);
  assert.equal(await page.locator(".region").count(), 0);
  const coordinates = await page
    .locator(".mood-label")
    .first()
    .evaluate((el) => ({ left: el.style.left, top: el.style.top }));
  assert.ok(
    Math.abs(
      parseFloat(coordinates.left) - first.state.customField.points[0].x * 100,
    ) < 1e-4,
  );
  assert.ok(
    Math.abs(
      parseFloat(coordinates.top) -
        (1 - first.state.customField.points[0].y) * 100,
    ) < 1e-4,
  );
  assert.equal(await page.locator("#volume").count(), 0);
  // Ein Polygon-Innenpunkt muss mit der zugehörigen Feldfarbe gefüllt sein.
  const pixel = await page
    .locator("#geometry")
    .evaluate((canvas) => [
      ...canvas.getContext("2d").getImageData(100, 800, 1, 1).data,
    ]);
  assert.deepEqual(pixel, [63, 52, 53, 255]); // LIVE-SERIES-Feldfarbe #3F3435.
  await page.locator("#density").fill("0.37");
  await page.locator("#density").dispatchEvent("input");
  await waitFor(() => first.state.parameters.density === 0.37);
  await page.locator("#hold").click();
  await waitFor(() => first.state.parameters.harmonyLock);
  await page.locator("#alternative").click();
  await page.waitForFunction(() => !document.querySelector("#back").disabled);
  await page.locator("#back").click();
  await page.locator("#style").selectOption("0");
  await waitFor(() => first.state.parameters.style === 0);
  await page.waitForFunction(
    () => document.querySelectorAll(".mood-label").length === 0,
  );
  await page.locator("#style").selectOption("8");
  await page.waitForFunction(
    () => !document.querySelector("#custom-field").disabled,
  );
  await page.locator("#custom-field").selectOption("1");
  await waitFor(() => first.state.library.activeIndex === 1);
  await new Promise((resolve) => setTimeout(resolve, 150));
  const before = first.commands.length;
  first.state.parameters.z = 0.73;
  first.state.roles[0].attacks++;
  await page.waitForFunction(
    () => document.querySelector("#z").value === "0.73",
  );
  assert.equal(first.commands.length, before);
  await page.waitForFunction(() =>
    document.querySelector("#roles").firstChild.classList.contains("hit"),
  );
  first.state.transition.customPending = true;
  await page.waitForFunction(() =>
    document
      .querySelector("#score-status")
      .textContent.includes("Übernahme ausstehend"),
  );
  first.freeze(true);
  await page.waitForFunction(() =>
    document.querySelector("#score-status").textContent.includes("veraltet"),
  );
  first.freeze(false);
  first.disconnect();
  await page.waitForFunction(() => document.querySelector("#density").disabled);
  assert.ok(!(await page.locator("#next").isDisabled()));
  await page.locator("#next").click();
  await page.waitForFunction(() =>
    document.querySelector("#section-name").textContent.includes("Ankunft"),
  );
  const count = first.commands.length;
  await page.waitForFunction(
    () => !document.querySelector("#density").disabled,
  );
  assert.equal(first.commands.length, count);
  assert.equal(second.commands.length, 0);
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
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.screenshot({
    path: "test-results/remote-real-fixture.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "Reale Adapter-/Browserwege mit Protokoll-Prüfgegenstelle bestanden: explizite Instanzwahl, Originalgeometrie, Dichte/Hold/Stil/Feld/Alternative/Zurück, bidirektionale Werte ohne Echo, Anschläge, Frische, Reconnect ohne Replay und unabhängige Präsentationssteuerung. Kein echter Pluginprozessor in dieser Prüfung.",
  );
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
  }
  await first.close();
  await second.close();
  await fs.rm(root, { recursive: true, force: true });
}

