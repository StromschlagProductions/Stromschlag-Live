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
