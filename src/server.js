import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import {
  randomBytes,
  randomUUID,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { WindowsMidiServicesAvailability } from "./windows-midi-services.js";
import { DawController } from "./daw.js";
import { MusicController } from "./music.js";
import { LiveEngine } from "./model.js";
import { ProjectStore } from "./store.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const data = path.resolve(
  process.env.STROMSCHLAG_DATA || path.join(root, "data"),
);
await fs.mkdir(data, { recursive: true });
let key;
try {
  key = (await fs.readFile(path.join(data, "access.key"), "utf8")).trim();
} catch {
  key = randomBytes(24).toString("hex");
  await fs.writeFile(path.join(data, "access.key"), key, { mode: 0o600 });
}
const store = new ProjectStore(path.join(data, "projects"));
if (!(await store.list()).length)
  await fs.cp(path.join(root, "demo"), store.directory("demo"), {
    recursive: true,
  });
const engine = new LiveEngine();
const music = new MusicController();
engine.score = music;
const daw = new DawController();
const midiServices = new WindowsMidiServicesAvailability();
midiServices.refresh();
engine.daw = daw;
const first = (await store.list())[0];
engine.start(await store.load(first.id), first.id);
engine.status = "paused";
const wss = new WebSocketServer({ noServer: true, maxPayload: 65536 });
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
const etag = (project) =>
  createHash("sha256").update(JSON.stringify(project)).digest("hex");
const authorized = (value) =>
  typeof value === "string" &&
  Buffer.byteLength(value) === Buffer.byteLength(key) &&
  timingSafeEqual(Buffer.from(value), Buffer.from(key));
function sameOrigin(request) {
  if (!request.headers.origin) return true;
  try {
    return new URL(request.headers.origin).host === request.headers.host;
  } catch {
    return false;
  }
}
function broadcast() {
  const state = JSON.stringify({
    type: "state",
    ...engine.snapshot(),
    clients: wss.clients.size,
  });
  for (const client of wss.clients)
    if (
      client.readyState === WebSocket.OPEN &&
      client.bufferedAmount < 1024 * 1024
    )
      client.send(state);
}
function reply(response, code, payload) {
  response.writeHead(code, { "Content-Type": "application/json" });
  response.end(JSON.stringify(payload));
}
async function body(request, max = 64 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > max)
      throw new Error("Datei ist zu groß (maximal 64 MiB pro Anfrage).");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
let writes = Promise.resolve();
const server = http.createServer(async (request, response) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("Cache-Control", "no-store");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
  );
  try {
    const url = new URL(request.url, "http://localhost");
    if (!sameOrigin(request))
      return reply(response, 403, { error: "Fremder Ursprung gesperrt." });
    if (url.pathname === "/api/access") {
      const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        request.socket.remoteAddress,
      );
      if (
        !local ||
        !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(
          request.headers.host || "",
        )
      )
        return reply(response, 403, {
          error: "Zugangsschlüssel in der lokalen Startkonsole verwenden.",
        });
      return reply(response, 200, { key });
    }
    if (url.pathname.startsWith("/api/")) {
      if (!authorized(request.headers["x-live-key"]))
        return reply(response, 401, {
          error: "Zugangsschlüssel fehlt oder ist ungültig.",
        });
      if (request.method === "GET" && url.pathname === "/api/projects")
        return reply(response, 200, await store.list());
      if (
        request.method === "GET" &&
        url.pathname === "/api/daw/windows-midi-services"
      ) {
        const report =
          url.searchParams.get("refresh") === "1"
            ? await midiServices.refresh()
            : await (midiServices.inFlight ||
                Promise.resolve(midiServices.result));
        return reply(response, 200, report);
      }
      if (request.method === "GET" && url.pathname === "/api/daw/ports")
        return reply(response, 200, await daw.ports());
      if (request.method === "GET" && url.pathname === "/api/music/instances") {
        return reply(response, 200, await music.instances());
      }
      const parts = url.pathname.split("/").filter(Boolean);
      if (
        request.method === "GET" &&
        parts[1] === "projects" &&
        parts.length === 3
      ) {
        const project = await store.load(parts[2]);
        return reply(response, 200, { project, etag: etag(project) });
      }
      if (request.method === "GET" && parts[1] === "export") {
        const bytes = await store.export(parts[2]);
        response.writeHead(200, {
          "Content-Type": "application/zip",
          "Content-Disposition":
            'attachment; filename="praesentation.stromlive.zip"',
        });
        return response.end(bytes);
      }
      // Schreibzugriffe nacheinander ausführen, auch bei mehreren Editoren.
      const operation = async () => {
        if (
          request.method === "POST" &&
          url.pathname === "/api/daw/configure"
        ) {
          if (engine.transitioning)
            throw new Error("Abschnittswechsel läuft bereits.");
          daw.configure(JSON.parse((await body(request, 4096)).toString()));
          engine.position = 0;
          engine.anchor = engine.now();
          engine.frame = engine.section?.start || 0;
          engine.status = "paused";
          engine.synchronized = false;
          return reply(response, 200, { ok: true });
        }
        if (
          request.method === "POST" &&
          url.pathname === "/api/music/configure"
        ) {
          await music.configure(
            JSON.parse((await body(request, 4096)).toString()),
          );
          broadcast();
          return reply(response, 200, { ok: true });
        }
        if (request.method === "POST" && url.pathname === "/api/import")
          return reply(response, 200, await store.import(await body(request)));
        if (request.method === "POST" && parts[1] === "images")
          return reply(response, 200, {
            media: await store.image(parts[2], await body(request)),
          });
        if (request.method === "PUT" && parts[1] === "projects") {
          const input = JSON.parse(
            (await body(request, 2 * 1024 * 1024)).toString(),
          );
          let existing;
          try {
            existing = await store.load(parts[2]);
          } catch (error) {
            if (error.code !== "ENOENT") throw error;
          }
          if (existing && request.headers["if-match"] !== etag(existing))
            return reply(response, 409, {
              error:
                "Projekt wurde anderweitig geändert. Erneut öffnen und Änderungen abgleichen.",
            });
          const project = await store.save(parts[2], input);
          return reply(response, 200, { project, etag: etag(project) });
        }
        if (request.method === "POST" && parts[1] === "start") {
          await engine.start(await store.load(parts[2]), parts[2]);
          broadcast();
          return reply(response, 200, { ok: true });
        }
        return reply(response, 404, { error: "Unbekannte Anfrage." });
      };
      writes = writes.then(operation, operation).catch((error) => {
        if (!response.headersSent)
          reply(response, 400, { error: error.message });
      });
      return;
    }
    let file;
    if (url.pathname.startsWith("/media/")) {
      const parts = url.pathname.split("/");
      if (
        parts.length !== 4 ||
        !/^[a-zA-Z0-9_.-]+\.(png|jpg|jpeg|webp)$/.test(parts[3])
      )
        throw new Error("Ungültiger Bildpfad.");
      file = path.join(store.directory(parts[2]), "media", parts[3]);
    } else {
      const routes = {
        "/": "index.html",
        "/remote": "remote.html",
        "/player": "player.html",
        "/editor": "editor.html",
        "/setup": "setup.html",
      };
      const name = routes[url.pathname] || url.pathname.slice(1);
      if (!/^[a-zA-Z0-9_.-]+$/.test(name))
        return reply(response, 404, { error: "Nicht gefunden." });
      file = path.join(root, "public", name);
    }
    const content = await fs.readFile(file);
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    });
    response.end(content);
  } catch (error) {
    reply(response, error.code === "ENOENT" ? 404 : 400, {
      error: error.code === "ENOENT" ? "Datei fehlt." : error.message,
    });
  }
});
server.on("upgrade", (request, socket, head) => {
  socket.on("error", () => socket.destroy());
  const url = new URL(request.url, "http://localhost");
  if (
    url.pathname !== "/live" ||
    !authorized(url.searchParams.get("key")) ||
    !sameOrigin(request)
  )
    return socket.destroy();
  wss.handleUpgrade(request, socket, head, (client) =>
    wss.emit("connection", client),
  );
});
wss.on("connection", (client) => {
  client.on("error", () => client.terminate());
  client.alive = true;
  client.on("pong", () => {
    client.alive = true;
  });
  client.on("message", async (raw) => {
    try {
      await engine.command(JSON.parse(raw));
      broadcast();
    } catch (error) {
      client.send(JSON.stringify({ type: "error", error: error.message }));
      broadcast();
    }
  });
  client.on("close", broadcast);
  broadcast();
});
setInterval(() => {
  engine.tick();
  broadcast();
}, 100).unref();
setInterval(() => {
  for (const client of wss.clients) {
    if (!client.alive) client.terminate();
    else {
      client.alive = false;
      client.ping();
    }
  }
}, 15000).unref();
const port = Number(process.env.PORT || 3000);
const lan = process.argv.includes("--lan");
server.listen(port, lan ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(
    `STROMSCHLAG LIVE 0.3 DEV\nLokal: http://localhost:${port}\nDaten: ${data}`,
  );
  if (lan)
    for (const items of Object.values(os.networkInterfaces()))
      for (const address of items || [])
        if (address.family === "IPv4" && !address.internal)
          console.log(
            `iPad (privates WLAN): http://${address.address}:${port}/remote?key=${key}`,
          );
  console.log("Beenden mit Strg+C. Keine Router-Portfreigabe einrichten.");
});
