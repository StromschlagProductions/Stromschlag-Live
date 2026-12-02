// Protokoll-Prüfgegenstelle mit echten aufgezeichneten Partnerzuständen.
// Dies ist kein laufender STROMSCORE-Prozessor und keine musikalische Abnahme.
import net from "node:net";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
export async function pluginFixture(directory, options = {}) {
  await fs.mkdir(directory, { recursive: true });
  const instanceId = randomUUID(),
    token = randomUUID();
  const state = JSON.parse(
    await fs.readFile(
      new URL(
        "../fixtures/stromscore/CUSTOM_STATE_EXAMPLE.json",
        import.meta.url,
      ),
    ),
  );
  state.instanceId = instanceId;
  const clients = new Set(),
    commands = [];
  let freeze = false;
  const server = net.createServer((socket) => {
    const session = randomUUID();
    let authenticated = false,
      input = "",
      sequence = 0;
    socket.on("error", () => {});
    clients.add(socket);
    socket.on("close", () => clients.delete(socket));
    const send = (message) =>
      socket.write(
        JSON.stringify({
          ...message,
          schema: "stromscore.live/1",
          instanceId,
          session,
        }) + "\n",
      );
    const publish = () => {
      state.stateRevision++;
      if (!freeze) state.performed.sequence++;
      send(state);
    };
    const timer = setInterval(() => {
      if (authenticated) publish();
    }, 100);
    socket.on("close", () => clearInterval(timer));
    socket.write(
      JSON.stringify({
        schema: "stromscore.live/1",
        type: "hello",
        instanceId,
        session,
      }) + "\n",
    );
    socket.on("data", (chunk) => {
      input += chunk.toString();
      let index;
      while ((index = input.indexOf("\n")) >= 0) {
        const line = input.slice(0, index);
        input = input.slice(index + 1);
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          socket.destroy();
          return;
        }
        if (
          message.instanceId !== instanceId ||
          message.session !== session ||
          message.schema !== "stromscore.live/1"
        ) {
          socket.destroy();
          return;
        }
        if (!authenticated) {
          if (message.type !== "auth" || message.token !== token) {
            socket.destroy();
            return;
          }
          authenticated = true;
          publish();
          continue;
        }
        if (message.type !== "command" || message.seq <= sequence) {
          socket.destroy();
          return;
        }
        sequence = message.seq;
        commands.push(message);
        let error = options.reject?.(message);
        if (
          message.op === "selectField" &&
          message.libraryRevision !== state.library.revision
        )
          error = "stale_library";
        if (!error) {
          if (message.op === "set")
            Object.assign(state.parameters, message.values);
          if (message.op === "selectField") {
            state.library.activeIndex = message.index;
            state.library.revision++;
          }
          if (message.op === "alternative") {
            state.alternative.backAvailable = true;
            state.alternative.status = "applied";
          }
          if (message.op === "back") {
            state.alternative.backAvailable = false;
            state.alternative.status = "ready";
          }
        }
        send({
          type: "ack",
          seq: message.seq,
          status: error ? "rejected" : "accepted",
          ...(error ? { error } : {}),
        });
        publish();
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const descriptor = {
    schema: "stromscore.live/1",
    instanceId,
    host: "127.0.0.1",
    port: server.address().port,
    token,
    version: "4.0 DEV",
  };
  const file = path.join(directory, instanceId + ".json");
  await fs.writeFile(file, JSON.stringify(descriptor), { mode: 0o600 });
  return {
    instanceId,
    token,
    state,
    commands,
    file,
    freeze: (value) => {
      freeze = value;
    },
    disconnect: () => {
      for (const socket of clients) socket.destroy();
    },
    async close() {
      for (const socket of clients) socket.destroy();
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(file, { force: true });
    },
  };
}
export async function waitFor(check, timeout = 6000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Bedingung nicht rechtzeitig erreicht.");
}
