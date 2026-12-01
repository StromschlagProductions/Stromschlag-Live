import { state, boot, mediaUrl } from "./common.js";
const layers = [document.querySelector("#a"), document.querySelector("#b")];
const black = document.querySelector("#black");
let active = 0,
  current = "",
  generation = 0,
  preloaded = "";
let preload;
window.addEventListener("live-state", async () => {
  black.style.transition = `opacity ${state.section?.fade || 0}s linear`;
  black.style.opacity = state.blackout ? 1 : 0;
  const source = mediaUrl(state.media);
  if (state.nextMedia && mediaUrl(state.nextMedia) !== preloaded) {
    preloaded = mediaUrl(state.nextMedia);
    preload = new Image();
    preload.src = preloaded;
  }
  if (source === current) return;
  current = source;
  const request = ++generation;
  const image = new Image();
  image.src = source;
  let loaded = false;
  try {
    if (source) {
      await image.decode();
      loaded = true;
    }
  } catch {
    /* Fehlendes Bild kontrolliert schwarz anzeigen. */
  }
  if (generation !== request) return;
  const next = 1 - active;
  layers[next].style.transition = "none";
  layers[next].style.opacity = 0;
  if (loaded) layers[next].src = source;
  else layers[next].removeAttribute("src");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (generation !== request) return;
      for (const layer of layers)
        layer.style.transition = `opacity ${state.section?.fade || 0}s linear`;
      layers[next].style.opacity = loaded ? 1 : 0;
      layers[active].style.opacity = 0;
      active = next;
    }),
  );
});
document.addEventListener("dblclick", () =>
  document.documentElement.requestFullscreen?.().catch(() => {}),
);
document.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() === "f")
    document.documentElement.requestFullscreen?.().catch(() => {});
});
boot();
