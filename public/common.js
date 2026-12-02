export const $ = (selector) => document.querySelector(selector);
export let state = null;
export let connected = false;
let socket;
let key =
  new URLSearchParams(location.search).get("key") ||
  localStorage.getItem("live-key");
if (key) {
  localStorage.setItem("live-key", key);
  history.replaceState(null, "", location.pathname);
}
export function notice(message) {
  const el = $("#notice");
  if (el) {
    el.textContent = message;
    el.hidden = !message;
  }
}
export async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "X-Live-Key": key || "", ...options.headers },
  });
  if (!response.ok) {
    const result = await response.json();
    throw new Error(result.error || "Anfrage fehlgeschlagen.");
  }
  return response;
}
export function mediaUrl(media) {
  return media && state?.projectId
    ? `/media/${state.projectId}/${media.split("/").pop()}`
    : "";
}
export function picture(element, media) {
  const url = mediaUrl(media);
  if (element.dataset.url === url) return;
  element.dataset.url = url;
  element.hidden = !url;
  if (url) element.src = url;
}
export function command(action, extra = {}) {
  if (!connected || !state) {
    notice("Verbindung unterbrochen. Bedienung nach Wiederverbindung möglich.");
    return;
  }
  socket.send(
    JSON.stringify({
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
      session: state.session,
      sectionId: state.section?.id,
      musicSession: state.music?.controlSession,
      dawSession: state.daw?.session,
      action,
      ...extra,
    }),
  );
}
export function clock(seconds) {
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}
export function bindCommands() {
  document.querySelectorAll("[data-action]").forEach((button) =>
    button.addEventListener("click", () => {
      command(
        button.dataset.action,
        button.dataset.delta ? { delta: Number(button.dataset.delta) } : {},
      );
    }),
  );
}
function connect() {
  socket = new WebSocket(
    `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/live?key=${encodeURIComponent(key || "")}`,
  );
  let received = false;
  socket.onmessage = (event) => {
    const incoming = JSON.parse(event.data);
    if (incoming.type === "error") {
      notice(incoming.error);
      return;
    }
    state = incoming;
    received = true;
    connected = true;
    document.body.classList.remove("disconnected");
    const status = $("#connection");
    if (status) status.textContent = `Verbunden · ${state.clients} Clients`;
    document.querySelectorAll("[data-live]").forEach((el) => {
      el.disabled = false;
    });
    window.dispatchEvent(new CustomEvent("live-state", { detail: state }));
  };
  socket.onclose = () => {
    connected = false;
    document.body.classList.add("disconnected");
    const status = $("#connection");
    if (status)
      status.textContent = received
        ? "Unterbrochen · verbinde erneut…"
        : "Verbindung fehlt · Zugang prüfen";
    document
      .querySelectorAll("[data-live], [data-music], [data-daw]")
      .forEach((el) => {
        el.disabled = true;
      });
    setTimeout(connect, 1500);
  };
  socket.onerror = () => socket.close();
}
export async function boot() {
  if (!key) {
    try {
      key = (await (await fetch("/api/access")).json()).key;
      if (key) localStorage.setItem("live-key", key);
    } catch {
      /* LAN benötigt den Link aus der Startkonsole. */
    }
  }
  if (!key) {
    notice(
      "Den vollständigen iPad-Link aus der Startkonsole öffnen (inklusive Zugangsschlüssel).",
    );
    return;
  }
  connect();
}
