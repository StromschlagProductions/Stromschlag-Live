import {
  $,
  state,
  connected,
  boot,
  command,
  bindCommands,
  picture,
  clock,
} from "./common.js";
import { FieldGesture } from "./gesture.js";
let music = { x: 0.5, y: 0.4, z: 0.25 };
let pending = {},
  timer,
  pendingSession;
const available = () => connected && state?.music.connected;
function drawPoint() {
  for (const id of ["point", "ring"]) {
    $("#" + id).style.left = `${music.x * 100}%`;
    $("#" + id).style.top = `${(1 - music.y) * 100}%`;
  }
  const size = 28 + music.z * 100;
  $("#ring").style.width = `${size}px`;
  $("#ring").style.height = `${size}px`;
  $("#z-value").textContent = `${Math.round(music.z * 100)} %`;
}
function update(values) {
  if (!available()) return;
  Object.assign(music, values);
  Object.assign(pending, values);
  drawPoint();
  if (!timer) {
    pendingSession = state.music.controlSession;
    timer = setTimeout(() => {
      if (available() && pendingSession === state.music.controlSession)
        command("music", { values: pending });
      pending = {};
      timer = null;
    }, 32);
  }
}
const gesture = new FieldGesture(() => music, update);
const field = $("#field");
const point = (event) => {
  const rect = field.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width,
    y: (event.clientY - rect.top) / rect.height,
  };
};
field.addEventListener("pointerdown", (event) => {
  if (!available() || gesture.points.size >= 2) return;
  event.preventDefault();
  field.setPointerCapture(event.pointerId);
  gesture.down(event.pointerId, point(event));
});
field.addEventListener("pointermove", (event) => {
  if (!available()) return;
  event.preventDefault();
  gesture.move(event.pointerId, point(event));
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  field.addEventListener(name, (event) => gesture.up(event.pointerId));
field.addEventListener("contextmenu", (event) => event.preventDefault());
for (const id of ["x", "y", "z", "density"])
  $("#" + id).addEventListener("input", (event) =>
    update({ [id]: Number(event.target.value) }),
  );
bindCommands();
$("#blackout").onclick = () => command("blackout", { value: !state.blackout });
$("#hold").onclick = () => update({ harmonyLock: !state.music.harmonyLock });
$("#alternative").onclick = () =>
  command("musicOp", { payload: { op: "alternative" } });
$("#back").onclick = () => command("musicOp", { payload: { op: "back" } });
$("#style").onchange = (event) => update({ style: Number(event.target.value) });
$("#custom-field").onchange = (event) =>
  command("musicOp", {
    payload: {
      op: "selectField",
      index: Number(event.target.value),
      libraryRevision: state.music.library.revision,
    },
  });
let regionKey = "",
  optionsKey = "",
  previousSession;
const roleCounts = new Map();
function drawRegions() {
  const score = state.music;
  const regions = score.simulated
    ? score.regions
    : score.style === 8
      ? score.customField?.points
      : [];
  const serialized = JSON.stringify(regions);
  if (serialized === regionKey) return;
  regionKey = serialized;
  $("#regions").replaceChildren();
  const canvas = $("#geometry");
  canvas.width = 1000;
  canvas.height = 1000;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, 1000, 1000);
  const colors = [
    "#3F3435",
    "#443C31",
    "#51412D",
    "#424735",
    "#393B4B",
    "#2E463F",
    "#58472E",
    "#273A40",
    "#303F4E",
    "#414B3E",
    "#4B4037",
    "#514A39",
  ];
  for (const [index, region] of (regions || []).entries()) {
    const el = document.createElement("div");
    el.className = "region";
    if (score.simulated) {
      el.textContent = region.label;
      Object.assign(el.style, {
        left: `${region.x * 100}%`,
        top: `${region.y * 100}%`,
        width: `${region.width * 100}%`,
        height: `${region.height * 100}%`,
        background: region.color,
      });
    } else {
      // Ausschließlich gelieferte Ecken zeichnen. Kein Neuberechnen der Einflussbereiche.
      if (region.region?.length) {
        context.beginPath();
        region.region.forEach(([x, y], vertex) => {
          if (vertex === 0) context.moveTo(x * 1000, (1 - y) * 1000);
          else context.lineTo(x * 1000, (1 - y) * 1000);
        });
        context.closePath();
        context.fillStyle = colors[index % colors.length];
        context.fill();
        context.strokeStyle = "#AAB4BE40";
        context.lineWidth = 1;
        context.stroke();
      }
      el.className = "mood-label";
      el.textContent = region.name;
      el.style.left = `${region.x * 100}%`;
      el.style.top = `${(1 - region.y) * 100}%`;
    }
    $("#regions").append(el);
  }
}
function renderMusic() {
  const score = state.music;
  const sessionChanged = previousSession !== score.controlSession;
  if (sessionChanged) {
    clearTimeout(timer);
    timer = null;
    pending = {};
    gesture.points.clear();
    roleCounts.clear();
    previousSession = score.controlSession;
  }
  if ((!gesture.points.size && !timer) || sessionChanged) {
    music = { ...score, x: score.x ?? 0.5, y: score.y ?? 0.5, z: score.z ?? 0 };
    drawPoint();
  }
  document.querySelectorAll("[data-music]").forEach((el) => {
    el.disabled = !available();
  });
  field.classList.toggle("unavailable", !score.connected);
  $("#point").hidden = !score.connected;
  $("#ring").hidden = !score.connected;
  for (const id of ["x", "y", "z", "density"])
    if (document.activeElement !== $("#" + id))
      $("#" + id).value = score[id] ?? 0;
  drawRegions();
  const styles = score.styles || [];
  const selection = JSON.stringify([styles, score.library?.fields]);
  if (selection !== optionsKey) {
    optionsKey = selection;
    $("#style").replaceChildren(
      ...styles.map((style) => new Option(style.name, style.id)),
    );
    $("#custom-field").replaceChildren(
      ...(score.library?.fields || []).map(
        (item) => new Option(item.name, item.index),
      ),
    );
  }
  $("#style").value = score.style ?? "";
  $("#custom-field").value = score.library?.activeIndex ?? "";
  $("#custom-field").disabled =
    !available() ||
    (!score.simulated && score.style !== 8) ||
    !score.library?.fields.length;
  $("#hold").setAttribute("aria-pressed", String(Boolean(score.harmonyLock)));
  $("#hold").classList.toggle("held", Boolean(score.harmonyLock));
  $("#back").disabled = !available() || !score.alternative?.backAvailable;
  $("#alternative").disabled =
    !available() ||
    ["searching", "waiting"].includes(score.alternative?.status);
  $("#field-name").textContent =
    score.style === 8
      ? score.customField?.name || (score.simulated ? "Demo-Stimmungsfeld" : "")
      : "";
  let requested =
    styles.find((style) => style.id === score.requested?.style)?.name ||
    "offen";
  if (score.requested?.resolved) {
    const matches =
      score.customField?.points.filter(
        (item) => item.identity === score.requested.customIdentity,
      ) || [];
    requested = matches.length === 1 ? matches[0].name : requested;
  }
  const keyNames = [
    "C",
    "Cis",
    "D",
    "Dis",
    "E",
    "F",
    "Fis",
    "G",
    "Gis",
    "A",
    "B",
    "H",
  ];
  const harmony = score.harmony?.valid
    ? `${score.harmony.name} · Tonart ${keyNames[score.harmony.key] ?? "unbekannt"}`
    : "Harmonie unbeobachtet";
  $("#music-info").textContent = score.simulated
    ? `Simulation · ${score.label} · ${score.key}`
    : score.connected
      ? `Angefragt ${requested} · Übernommen ${score.performed?.observed ? score.performed.label : "unbeobachtet"} · ${harmony}`
      : score.connectionStatus;
  const observed = score.performed;
  const performedPoint = $("#performed-point");
  performedPoint.hidden =
    !observed?.observed || score.hostObservation !== "current";
  if (!performedPoint.hidden) {
    performedPoint.style.left = `${observed.x * 100}%`;
    performedPoint.style.top = `${(1 - observed.y) * 100}%`;
  }
  const pendingTransition =
    score.transition?.customPending || score.transition?.alternativePending;
  const observation =
    {
      missing: "Host noch unbeobachtet",
      stale: "Hostbeobachtung veraltet",
      current: score.transport?.bypassed
        ? "Plugin im Bypass"
        : score.transport?.playing
          ? "Musik spielt"
          : "Musik gestoppt",
      simulation: "Simulation",
    }[score.hostObservation] || score.connectionStatus;
  const alternativeStatus = {
    searching: "Alternative wird gesucht",
    waiting: "Alternative wartet auf Übernahme",
    applied: "Alternative übernommen",
    unavailable: "Alternative nicht verfügbar",
    back_unavailable: "Zurück nicht verfügbar",
    cancelled: "Alternative abgebrochen",
    stopped: "Alternative gestoppt",
    expired: "Alternative verfallen",
  }[score.alternative?.status];
  $("#score-status").textContent =
    `${observation}${pendingTransition ? " · Übernahme ausstehend" : ""}${alternativeStatus ? " · " + alternativeStatus : ""}`;
  $("#roles").classList.toggle(
    "stale",
    !score.simulated && score.hostObservation !== "current",
  );
  const roles = score.roles || [];
  if ($("#roles").children.length !== roles.length) {
    $("#roles").replaceChildren(
      ...roles.map((role) => {
        const el = document.createElement("div");
        el.className = "role";
        el.title = role.name;
        const label = document.createElement("small");
        label.textContent = role.output || role.name;
        const bar = document.createElement("span");
        el.append(label, bar);
        return el;
      }),
    );
  }
  roles.forEach((role, index) => {
    const el = $("#roles").children[index];
    const old = roleCounts.get(role.output);
    if (
      !score.simulated &&
      score.hostObservation === "current" &&
      old !== undefined &&
      role.attacks > old
    ) {
      el.classList.remove("hit");
      void el.offsetWidth;
      el.classList.add("hit");
    }
    roleCounts.set(role.output, role.attacks);
    el.lastChild.style.width = `${score.simulated ? role.activity * 100 : role.active ? 100 : 0}%`;
  });
}
window.addEventListener("live-state", () => {
  renderMusic();
  $("#section-name").textContent = state.section?.name || "Keine Präsentation";
  $("#section-count").textContent =
    `Abschnitt ${state.sectionIndex + 1} / ${state.sectionCount}`;
  $("#mode").textContent =
    state.section?.type === "timed"
      ? "HÖRSPIEL · UHR SIMULIERT"
      : "LIVE-ERZÄHLUNG";
  $("#position").textContent =
    `${clock(state.position)}${state.section?.type === "timed" ? " / " + clock(state.section.duration) : " · frei"}`;
  $("#transport").textContent = {
    running: "Läuft",
    paused: "Pausiert",
    ended: "Abschnitt beendet · wartet auf WEITER",
    complete: "Präsentation beendet",
    idle: "Bereit",
  }[state.status];
  $("#pause").textContent = state.status === "paused" ? "Fortsetzen" : "Pause";
  $("#pause").disabled = !["running", "paused"].includes(state.status);
  $("#next").disabled = state.status === "complete";
  $("#next").textContent =
    state.sectionIndex === state.sectionCount - 1
      ? "ABSCHLIESSEN ✓"
      : "WEITER →";
  $("#blackout").textContent = state.blackout
    ? "Bild freigeben"
    : "Schwarzblende";
  picture($("#current"), state.media);
  picture($("#upcoming"), state.nextMedia);
});
window.addEventListener("keydown", (event) => {
  if (/INPUT|SELECT|TEXTAREA/.test(event.target.tagName) || event.repeat)
    return;
  if (event.code === "ArrowRight") command("image", { delta: 1 });
  if (event.code === "ArrowLeft") command("image", { delta: -1 });
  if (event.code === "Space") {
    event.preventDefault();
    command("next");
  }
});
boot();

let volumeTimer, volumeSession, volumeValue;
$("#score-volume").addEventListener("input", (event) => {
  if (!connected || !state.daw?.ready || !state.daw.busAssigned) return;
  volumeValue = Number(event.target.value);
  if (!volumeTimer) {
    volumeSession = state.daw.session;
    volumeTimer = setTimeout(() => {
      if (connected && volumeSession === state.daw.session)
        command("dawVolume", { value: volumeValue });
      volumeTimer = null;
    }, 40);
  }
});
$("#daw-stop").onclick = () => command("dawStop");
window.addEventListener("live-state", () => {
  const daw = state.daw || { mode: "simulation" };
  const real = daw.mode === "surface";
  document.body.classList.toggle("daw-real", real);
  $("#daw-stop").hidden = !real;
  $("#score-volume").disabled = !connected || !daw.ready || !daw.busAssigned;
  if (!volumeTimer && document.activeElement !== $("#score-volume"))
    $("#score-volume").value = daw.volume ?? 0;
  $("#daw-stop").disabled = !connected || !real || !daw.ready;
  if (real) {
    $("#mode").textContent =
      state.section?.type === "timed" ? "HÖRSPIEL · DAW" : "LIVE · HOST-LOOP";
    let description = "Freie Erzählung · Host unbeobachtet";
    if (daw.playing === true) description = "Freie Erzählung · Host läuft";
    if (daw.playing === false) description = "Freie Erzählung · Host gestoppt";
    if (state.section?.type === "timed")
      description = state.synchronized
        ? "DAW-synchron"
        : "DAW-Synchronität fehlt";
    if (state.status === "ended") description = "Endbild · wartet auf WEITER";
    if (!daw.observed) description = "DAW-Position fehlt";
    $("#transport").textContent = state.transportError || description;
    $("#next").disabled =
      !daw.ready || state.transitioning || state.status === "complete";
    $("#pause").disabled =
      state.section?.type === "timed"
        ? !daw.ready
        : !["running", "paused"].includes(state.status);
  }
  $("#score-status").textContent +=
    " · " +
    (real
      ? "Studio-One-Surface · Prüfbetrieb"
      : "Hörspieluhr simuliert · Score-Fader nicht verbunden");
});

