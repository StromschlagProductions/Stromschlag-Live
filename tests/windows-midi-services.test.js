import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import fs from "node:fs/promises";
import {
  assessMidiServices,
  WindowsMidiServicesAvailability,
} from "../src/windows-midi-services.js";
const ready = {
  api: {
    build: 26200,
    supportedWindows: true,
    apiFactoryAvailable: true,
    systemProvided: true,
    apiMode: 0,
    sessionFactoryAvailable: true,
    virtualDeviceFactoryAvailable: true,
  },
  service: { known: true, installed: true, status: "Running" },
};

test("Windows-MIDI-Erkennung trennt Betriebssystem, API-Herkunft, Modus und Dienst", () => {
  const cases = [
    [{ api: { ...ready.api, supportedWindows: false } }, "unsupported_windows"],
    [{ api: { ...ready.api, apiFactoryAvailable: false } }, "api_missing"],
    [{ api: { ...ready.api, systemProvided: null } }, "provenance_unknown"],
    [{ api: { ...ready.api, systemProvided: false } }, "app_local_api"],
    [{ api: { ...ready.api, apiMode: 1 } }, "legacy_mode"],
    [{ api: { ...ready.api, apiMode: 2 } }, "hybrid_mode"],
    [{ api: { ...ready.api, apiMode: null } }, "mode_unknown"],
    [
      { api: { ...ready.api, virtualDeviceFactoryAvailable: false } },
      "virtual_api_missing",
    ],
    [{ service: { known: false } }, "service_unknown"],
    [{ service: { known: true, installed: false } }, "service_missing"],
    [{ service: { ...ready.service, status: "Stopped" } }, "service_stopped"],
    [{ error: "probe_failed" }, "probe_failed"],
    [{}, "qualification_pending"],
  ];
  for (const [changes, expected] of cases) {
    const result = assessMidiServices("win32", { ...ready, ...changes });
    assert.equal(result.status, expected);
    assert.equal(result.integratedPortsAvailable, false);
  }
  assert.equal(assessMidiServices("linux", null).status, "not_windows");
  assert.equal(assessMidiServices("win32", ready).prerequisitesObserved, true);
});
test("Prüfung startet auf Linux keinen Windows-Prozess und führt gleichzeitige Abfragen zusammen", async () => {
  const unavailable = new WindowsMidiServicesAvailability({
    platform: "linux",
    launch() {
      throw new Error("Darf nicht laufen");
    },
  });
  assert.equal((await unavailable.refresh()).status, "not_windows");
  let launches = 0;
  const check = new WindowsMidiServicesAvailability({
    platform: "win32",
    launch(executable, args) {
      launches++;
      assert.equal(executable, "powershell.exe");
      assert.ok(args.includes("-Mta"));
      assert.ok(!args.includes("-ExecutionPolicy"));
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.kill = () => {};
      setImmediate(() => {
        child.stdout.write(JSON.stringify(ready));
        child.emit("close", 0);
      });
      return child;
    },
  });
  const [first, second] = await Promise.all([check.refresh(), check.refresh()]);
  assert.equal(launches, 1);
  assert.equal(first, second);
  assert.equal(first.status, "qualification_pending");
});
test("Timeout und fehlerhafte Probeantwort sperren integrierte Anschlüsse", async () => {
  let killed = false;
  const timeout = new WindowsMidiServicesAvailability({
    platform: "win32",
    timeoutMs: 10,
    launch() {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.kill = () => {
        killed = true;
      };
      return child;
    },
  });
  assert.equal((await timeout.refresh()).status, "probe_failed");
  assert.equal(killed, true);
  const malformed = new WindowsMidiServicesAvailability({
    platform: "win32",
    launch() {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.kill = () => {};
      setImmediate(() => {
        child.stdout.write("keine JSON-Antwort");
        child.emit("close", 0);
      });
      return child;
    },
  });
  assert.equal((await malformed.refresh()).status, "probe_failed");
});
test("Native Erkennung enthält ausschließlich lesende Prüfpfade", async () => {
  const source = await fs.readFile(
    new URL("../scripts/windows/WindowsMidiServicesProbe.cs", import.meta.url),
    "utf8",
  );
  const script = await fs.readFile(
    new URL(
      "../scripts/windows/Probe-WindowsMidiServices.ps1",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(source.includes("RoGetActivationFactory"));
  assert.ok(source.includes("26200"));
  assert.doesNotMatch(
    source,
    /\b(StartServiceW?|CreateServiceW?|CreateVirtualDevice|RegSetValue\w*|LoadLibrary\w*)\s*\(/,
  );
  assert.doesNotMatch(
    script,
    /\b(Start-Service|Set-Service|New-Service|Set-ItemProperty|New-ItemProperty|Install-Module|EnsureServiceAvailable)\b/i,
  );
});
