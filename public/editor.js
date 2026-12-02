import { $, api, boot, notice, state } from "./common.js";
const uuid = () =>
  globalThis.crypto?.randomUUID?.() ||
  `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
let project,
  projectId,
  etag,
  selected = 0,
  dirty = false;
const section = () => project.sections[selected];
function changed() {
  dirty = true;
  $("#saved").textContent = "Ungespeicherte Änderungen";
}
function makeSection() {
  return {
    id: uuid(),
    name: "Neuer Abschnitt",
    type: "live",
    duration: 12,
    fade: 0.8,
    autoNext: false,
    start: 0,
    end: 0,
    studioOneRef: "",
    dawStart: null,
    frames: [],
  };
}
function guard() {
  return !dirty || confirm("Ungespeicherte Änderungen verwerfen?");
}
function run(callback) {
  return async (...args) => {
    try {
      notice("");
      await callback(...args);
    } catch (error) {
      notice(error.message);
    }
  };
}
async function refreshList() {
  const projects = await (await api("/api/projects")).json();
  $("#projects").replaceChildren(
    ...projects.map((item) => {
      const el = document.createElement("option");
      el.value = item.id;
      el.textContent = item.name;
      return el;
    }),
  );
  $("#projects").value = projectId;
}
async function load(id) {
  const loaded = await (await api("/api/projects/" + id)).json();
  project = loaded.project;
  etag = loaded.etag;
  projectId = id;
  selected = 0;
  dirty = false;
  $("#saved").textContent = "Gespeichert";
  render();
}
async function save() {
  const result = await (
    await api("/api/projects/" + projectId, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(etag ? { "If-Match": etag } : {}),
      },
      body: JSON.stringify(project),
    })
  ).json();
  etag = result.etag;
  dirty = false;
  $("#saved").textContent = "Gespeichert";
  await refreshList();
}
function renderSections() {
  $("#sections").replaceChildren(
    ...project.sections.map((item, index) => {
      const row = document.createElement("div");
      row.className = "section-item";
      const button = document.createElement("button");
      button.className = index === selected ? "selected" : "";
      button.textContent = `${index + 1}. ${item.name}`;
      button.onclick = () => {
        selected = index;
        render();
      };
      row.append(button);
      return row;
    }),
  );
}
function render() {
  $("#project-name").value = project.name;
  renderSections();
  const item = section();
  $("#section-name").value = item.name;
  $("#section-type").value = item.type;
  $("#duration").value = item.duration;
  $("#duration").disabled = item.type === "live";
  $("#fade").value = item.fade;
  $("#auto-next").checked = Boolean(item.autoNext);
  $("#auto-next").disabled = item.type === "live";
  $("#studio-ref").value = item.studioOneRef || "";
  $("#daw-start").value = item.dawStart ?? "";
  $("#daw-start").disabled = item.type === "live";
  $("#capture-daw").disabled = item.type === "live" || !state?.daw?.ready;
  renderFrames();
}
function adjustFrames(operation) {
  const item = section();
  const start = item.frames[item.start],
    end = item.frames[item.end];
  operation(item.frames);
  item.start = Math.max(0, item.frames.indexOf(start));
  item.end = Math.max(0, item.frames.indexOf(end));
  changed();
  renderFrames();
}
function renderFrames() {
  const item = section();
  $("#empty").textContent = item.frames.length
    ? ""
    : "Noch keine Bilder zugeordnet. Dieser Abschnitt zeigt Schwarz.";
  $("#frames").replaceChildren(
    ...item.frames.map((frame, index) => {
      const tr = document.createElement("tr");
      const imageCell = document.createElement("td");
      const img = document.createElement("img");
      img.src = `/media/${projectId}/${frame.media.split("/").pop()}`;
      img.alt = `Storyboard ${index + 1}`;
      imageCell.append(img);
      const timeCell = document.createElement("td");
      const time = document.createElement("input");
      time.type = "number";
      time.min = "0";
      time.step = "0.1";
      time.value = frame.at ?? "";
      time.setAttribute("aria-label", `Bild ${index + 1} Zeitpunkt`);
      time.oninput = () => {
        frame.at = time.value === "" ? null : Number(time.value);
        changed();
      };
      timeCell.append(time);
      tr.append(imageCell, timeCell);
      for (const key of ["start", "end"]) {
        const td = document.createElement("td"),
          radio = document.createElement("input");
        radio.type = "radio";
        radio.name = key;
        radio.checked = item[key] === index;
        radio.setAttribute(
          "aria-label",
          `Bild ${index + 1} als ${key === "start" ? "Start" : "Ende"}`,
        );
        radio.onchange = () => {
          item[key] = index;
          changed();
        };
        td.append(radio);
        tr.append(td);
      }
      const buttons = document.createElement("td");
      for (const [label, action] of [
        ["↑", -1],
        ["↓", 1],
        ["Entfernen", 0],
      ]) {
        const button = document.createElement("button");
        button.className = "tiny";
        button.textContent = label;
        button.setAttribute("aria-label", `Bild ${index + 1} ${label}`);
        button.disabled =
          (action === -1 && index === 0) ||
          (action === 1 && index === item.frames.length - 1);
        button.onclick = () =>
          adjustFrames((frames) => {
            if (action === 0) frames.splice(index, 1);
            else
              [frames[index], frames[index + action]] = [
                frames[index + action],
                frames[index],
              ];
          });
        buttons.append(button);
      }
      tr.append(buttons);
      return tr;
    }),
  );
}
$("#project-name").oninput = (event) => {
  project.name = event.target.value;
  changed();
};
for (const [id, key, numeric] of [
  ["section-name", "name", false],
  ["duration", "duration", true],
  ["fade", "fade", true],
  ["studio-ref", "studioOneRef", false],
]) {
  $("#" + id).oninput = (event) => {
    section()[key] = numeric ? Number(event.target.value) : event.target.value;
    changed();
    if (key === "name") renderSections();
  };
}
$("#section-type").onchange = (event) => {
  section().type = event.target.value;
  changed();
  render();
};
$("#auto-next").onchange = (event) => {
  section().autoNext = event.target.checked;
  changed();
};
$("#add-section").onclick = () => {
  project.sections.push(makeSection());
  selected = project.sections.length - 1;
  changed();
  render();
};
$("#delete-section").onclick = () => {
  if (project.sections.length === 1) {
    notice("Mindestens ein Abschnitt ist erforderlich.");
    return;
  }
  if (confirm("Diesen Abschnitt löschen?")) {
    project.sections.splice(selected, 1);
    selected = Math.max(0, selected - 1);
    changed();
    render();
  }
};
for (const [id, delta] of [
  ["section-up", -1],
  ["section-down", 1],
])
  $("#" + id).onclick = () => {
    const target = selected + delta;
    if (target < 0 || target >= project.sections.length) return;
    [project.sections[selected], project.sections[target]] = [
      project.sections[target],
      project.sections[selected],
    ];
    selected = target;
    changed();
    render();
  };
$("#images").onchange = run(async (event) => {
  // Die Datei-Reihenfolge des Auswahldialogs bleibt erhalten.
  const target = section();
  for (const file of event.target.files) {
    const result = await (
      await api("/api/images/" + projectId, { method: "POST", body: file })
    ).json();
    target.frames.push({ media: result.media, at: null });
    changed();
  }
  event.target.value = "";
  renderFrames();
});
$("#save").onclick = run(save);
$("#open").onclick = run(async () => {
  if (guard()) await load($("#projects").value);
});
$("#new").onclick = () => {
  if (!guard()) return;
  projectId = uuid();
  etag = null;
  project = {
    version: 1,
    name: "Neue Präsentation",
    sections: [makeSection()],
  };
  selected = 0;
  changed();
  render();
};
$("#start").onclick = run(async () => {
  await save();
  await api("/api/start/" + projectId, { method: "POST" });
  location.href = "/remote";
});
$("#export").onclick = run(async () => {
  await save();
  const blob = await (await api("/api/export/" + projectId)).blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download =
    project.name.replace(/[^\p{L}\p{N} -]/gu, "_") + ".stromlive.zip";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$("#import-project").onchange = run(async (event) => {
  if (!event.target.files.length || !guard()) return;
  const result = await (
    await api("/api/import", { method: "POST", body: event.target.files[0] })
  ).json();
  await refreshList();
  await load(result.id);
  $("#projects").value = result.id;
  event.target.value = "";
});
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});
let initialized = false;
window.addEventListener(
  "live-state",
  run(async () => {
    if (initialized) return;
    initialized = true;
    await refreshList();
    if ($("#projects").options.length)
      await load($("#projects").options[0].value);
  }),
);
boot();

$("#daw-start").oninput = (event) => {
  section().dawStart =
    event.target.value === "" ? null : Number(event.target.value);
  changed();
};
$("#capture-daw").onclick = () => {
  if (!state?.daw?.ready) {
    notice("Aktuelle DAW-Position fehlt.");
    return;
  }
  section().dawStart = state.daw.position;
  changed();
  render();
};
window.addEventListener("live-state", () => {
  if (project)
    $("#capture-daw").disabled =
      section().type === "live" || !state?.daw?.ready;
});
