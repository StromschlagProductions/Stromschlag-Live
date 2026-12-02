import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const helper = fileURLToPath(
  new URL("../scripts/windows/Probe-WindowsMidiServices.ps1", import.meta.url),
);
export const evidence = {
  date: "2026-12-02",
  commit: "798dbe381ec12586a2e65e667883d8684ef39bfe",
  apiRelease: "0.99.92-preview.11",
};
const reasons = {
  not_windows:
    "Diese Umgebung ist kein Windows. Die Voraussetzungen des Veranstaltungs-Laptops müssen dort geprüft werden.",
  checking: "Windows-MIDI-Voraussetzungen werden rein lesend geprüft…",
  probe_failed:
    "Windows-MIDI-Prüfung nicht abgeschlossen. PowerShell, Scriptfreigabe und Leserechte prüfen.",
  unsupported_windows:
    "Die neue API benötigt laut Microsoft Windows 11 25H2 oder neuer, 64 Bit. Die Betriebssystemversion allein genügt nicht.",
  api_missing:
    "Die Windows.Devices.Midi2-System-API ist auf diesem Rechner nicht aktivierbar.",
  provenance_unknown:
    "Die Herkunft der MIDI-API konnte nicht als Windows-Systemkopie bestätigt werden.",
  app_local_api:
    "Die aktivierte MIDI-API ist keine bestätigte Windows-Systemkopie. Preview-Komponenten werden nicht verwendet.",
  legacy_mode:
    "Windows meldet Legacy-MIDI-Modus. Virtuelle Windows-MIDI-Services-Geräte sind darüber nicht verfügbar.",
  hybrid_mode:
    "Windows meldet Hybrid-MIDI-Modus. Die WinMM-Sichtbarkeit des virtuellen Geräts ist nicht bestätigt.",
  mode_unknown:
    "Der aktive MIDI-API-Modus konnte nicht zuverlässig bestimmt werden.",
  virtual_api_missing:
    "Die benötigten System-Factories für MIDI-Sitzungen und virtuelle Geräte sind nicht vollständig verfügbar.",
  service_unknown: "Der Zustand des MIDI-Dienstes konnte nicht gelesen werden.",
  service_missing: "Der Windows-MIDI-Dienst ist nicht vorhanden.",
  service_stopped:
    "Der Windows-MIDI-Dienst läuft derzeit nicht. Die Anwendung startet oder konfiguriert ihn nicht.",
  qualification_pending:
    "System-API, Full-Modus, Factories und laufender Dienst erkannt. WinMM-/SysEx-/Studio-One-Eignung und integrierter Transport bleiben zu qualifizieren.",
};
export function assessMidiServices(platform, observation) {
  let status;
  const api = observation?.api;
  if (platform !== "win32") status = "not_windows";
  else if (observation?.error || !api || api.error) status = "probe_failed";
  else if (api.supportedWindows !== true) status = "unsupported_windows";
  else if (api.apiFactoryAvailable !== true) status = "api_missing";
  else if (api.systemProvided === null || api.systemProvided === undefined)
    status = "provenance_unknown";
  else if (api.systemProvided !== true) status = "app_local_api";
  else if (api.apiMode === 1) status = "legacy_mode";
  else if (api.apiMode === 2) status = "hybrid_mode";
  else if (api.apiMode !== 0) status = "mode_unknown";
  else if (
    api.sessionFactoryAvailable !== true ||
    api.virtualDeviceFactoryAvailable !== true
  )
    status = "virtual_api_missing";
  else if (observation.service?.known !== true) status = "service_unknown";
  else if (observation.service.installed !== true) status = "service_missing";
  else if (observation.service.status !== "Running") status = "service_stopped";
  else status = "qualification_pending";
  return {
    status,
    message: reasons[status],
    prerequisitesObserved: status === "qualification_pending",
    integratedPortsAvailable: false,
    releaseMessage:
      "Quellenstand 02.12.2026 · API weiterhin Preview. Dieser Entwicklungsstand erzeugt keine Microsoft-MIDI-Ports. Bestehende virtuelle MIDI-Ports können weiter verwendet werden.",
    checkedAt: new Date().toISOString(),
    evidence,
    observation: observation || null,
  };
}
export class WindowsMidiServicesAvailability {
  constructor({
    platform = process.platform,
    launch = spawn,
    timeoutMs = 10000,
  } = {}) {
    this.platform = platform;
    this.launch = launch;
    this.timeoutMs = timeoutMs;
    this.result = {
      status: "checking",
      message: reasons.checking,
      integratedPortsAvailable: false,
    };
  }
  refresh() {
    if (this.inFlight) return this.inFlight;
    if (this.platform !== "win32") {
      this.result = assessMidiServices(this.platform, null);
      return Promise.resolve(this.result);
    }
    this.inFlight = this.inspect()
      .then((observation) => {
        this.result = assessMidiServices(this.platform, observation);
        return this.result;
      })
      .finally(() => {
        this.inFlight = null;
      });
    return this.inFlight;
  }
  inspect() {
    return new Promise((resolve) => {
      let child,
        output = "",
        finished = false;
      const finish = (observation) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve(observation);
      };
      const timer = setTimeout(() => {
        child?.kill();
        finish({ error: "probe_timeout" });
      }, this.timeoutMs);
      try {
        child = this.launch(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-Mta", "-File", helper],
          { windowsHide: true },
        );
        child.stderr?.resume();
        child.stdout.on("data", (data) => {
          output += data.toString("utf8");
          if (output.length > 32768) {
            child.kill();
            finish({ error: "probe_output_limit" });
          }
        });
        child.on("error", () => finish({ error: "probe_process_error" }));
        child.on("close", (code) => {
          if (code !== 0) {
            finish({ error: "probe_process_failed" });
            return;
          }
          try {
            finish(JSON.parse(output));
          } catch {
            finish({ error: "probe_invalid_response" });
          }
        });
      } catch {
        finish({ error: "probe_process_error" });
      }
    });
  }
}
