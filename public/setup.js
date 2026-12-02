import { $, state, boot, api, notice } from "./common.js";
const run = (callback) => async () => {
  try {
    notice("");
    await callback();
  } catch {
    notice(
      "Musikvorbereitung fehlgeschlagen. Freigabe und Instanzliste prüfen.",
    );
  }
};
async function refresh() {
  const instances = await (await api("/api/music/instances")).json();
  const previous = $("#instances").value || state?.music.instanceId || "";
  $("#instances").replaceChildren(
    new Option(
      instances.length
        ? "Instanz ausdrücklich auswählen"
        : "Keine freigegebene Instanz gefunden",
      "",
    ),
    ...instances.map(
      (instance) =>
        new Option(
          `${instance.instanceId} · Port ${instance.port}`,
          instance.instanceId,
        ),
    ),
  );
  $("#instances").value = instances.some(
    (instance) => instance.instanceId === previous,
  )
    ? previous
    : "";
  $("#connect").disabled = !$("#instances").value;
}
async function configure(config) {
  await api("/api/music/configure", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
}
$("#instances").onchange = () => {
  $("#connect").disabled = !$("#instances").value;
};
$("#refresh").onclick = run(refresh);
$("#connect").onclick = run(() =>
  configure({ mode: "real", instanceId: $("#instances").value }),
);
$("#disconnect").onclick = run(() => configure({ mode: "unselected" }));
$("#simulation").onclick = run(() => configure({ mode: "simulation" }));
let initialized = false;
window.addEventListener("live-state", () => {
  $("#music-connection").textContent = state.music.connectionStatus;
  $("#selected-instance").textContent = state.music.instanceId
    ? `Zugeordnet · ${state.music.instanceId}`
    : "";
  if (!initialized) {
    initialized = true;
    run(refresh)();
  }
});
boot();

async function dawPorts() {
  const ports = await (await api("/api/daw/ports")).json();
  $("#daw-input").replaceChildren(
    new Option("Empfangsport ausdrücklich wählen", ""),
    ...(ports.inputs || []).map((name) => new Option(name, name)),
  );
  $("#daw-output").replaceChildren(
    new Option("Sendeport ausdrücklich wählen", ""),
    ...(ports.outputs || []).map((name) => new Option(name, name)),
  );
  if (!ports.available)
    notice(ports.message || "Windows-MIDI-Ports nicht verfügbar.");
}
$("#daw-refresh").onclick = run(dawPorts);
$("#daw-connect").onclick = async () => {
  try {
    await api("/api/daw/configure", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "surface",
        input: $("#daw-input").value,
        output: $("#daw-output").value,
        bus: $("#daw-bus").value,
        liveStart: Number($("#live-start").value),
        liveEnd: Number($("#live-end").value),
        confirmed: $("#daw-confirm").checked,
      }),
    });
    notice("");
  } catch (error) {
    notice(error.message);
  }
};
$("#daw-simulation").onclick = run(() =>
  api("/api/daw/configure", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "simulation" }),
  }),
);
window.addEventListener("live-state", () => {
  $("#daw-status").textContent = state.daw?.message || "DAW nicht eingerichtet";
  $("#daw-raw").textContent = state.daw?.observed
    ? "Ungeprüfter Positionswert " +
      state.daw.position +
      " · vor Freigabe mit der Sekundenanzeige im Song abgleichen"
    : "";
});

async function checkWindowsMidi(refresh = false) {
  const query = refresh ? "?refresh=1" : "";
  try {
    const report = await (
      await api("/api/daw/windows-midi-services" + query)
    ).json();
    $("#windows-midi-status").textContent = report.message;
    $("#windows-midi-release").textContent = report.releaseMessage || "";
  } catch {
    $("#windows-midi-status").textContent =
      "Windows-MIDI-Prüfung nicht verfügbar. Bestehende MIDI-Ports bleiben bedienbar.";
  }
}
$("#windows-midi-check").onclick = () => checkWindowsMidi(true);
let windowsMidiChecked = false;
window.addEventListener("live-state", () => {
  if (!windowsMidiChecked) {
    windowsMidiChecked = true;
    checkWindowsMidi();
  }
});
