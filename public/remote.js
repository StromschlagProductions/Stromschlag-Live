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
let pending = {};
let timer;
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
  if (!connected) return;
  Object.assign(music, values);
  Object.assign(pending, values);
  drawPoint();
  if (!timer)
    timer = setTimeout(() => {
      if (connected) command("music", { values: pending });
      pending = {};
      timer = null;
    }, 32);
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
  if (!connected || gesture.points.size >= 2) return;
  event.preventDefault();
  field.setPointerCapture(event.pointerId);
  gesture.down(event.pointerId, point(event));
});
field.addEventListener("pointermove", (event) => {
  if (!connected) return;
  event.preventDefault();
  gesture.move(event.pointerId, point(event));
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  field.addEventListener(name, (event) => gesture.up(event.pointerId));
field.addEventListener("contextmenu", (event) => event.preventDefault());
for (const id of ["x", "y", "z", "presence", "volume"])
  $("#" + id).addEventListener("input", (event) =>
    update({ [id]: Number(event.target.value) }),
  );
bindCommands();
$("#blackout").onclick = () => command("blackout", { value: !state.blackout });
let regionKey = "";
window.addEventListener("live-state", () => {
  if (!gesture.points.size && !timer) {
    music = { ...state.music };
    drawPoint();
  }
  for (const id of ["x", "y", "z", "presence", "volume"])
    if (document.activeElement !== $("#" + id)) $("#" + id).value = music[id];
  const serialized = JSON.stringify(state.music.regions);
  if (serialized !== regionKey) {
    regionKey = serialized;
    $("#regions").replaceChildren();
    for (const region of state.music.regions) {
      const el = document.createElement("div");
      el.className = "region";
      el.textContent = region.label;
      Object.assign(el.style, {
        left: `${region.x * 100}%`,
        top: `${region.y * 100}%`,
        width: `${region.width * 100}%`,
        height: `${region.height * 100}%`,
        background: region.color,
      });
      $("#regions").append(el);
    }
  }
  $("#music-info").textContent = `${state.music.style} · ${state.music.key}`;
  $("#section-name").textContent = state.section?.name || "Keine Präsentation";
  $("#section-count").textContent =
    `Abschnitt ${state.sectionIndex + 1} / ${state.sectionCount}`;
  $("#mode").textContent =
    state.section?.type === "timed" ? "HÖRSPIEL · SIMULIERT" : "LIVE-ERZÄHLUNG";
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
  $("#roles").replaceChildren(
    ...state.music.roles.map((role) => {
      const el = document.createElement("div");
      el.className = "role";
      el.title = `${role.name} ${Math.round(role.activity * 100)} %`;
      const bar = document.createElement("span");
      bar.style.width = `${role.activity * 100}%`;
      el.append(bar);
      return el;
    }),
  );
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
