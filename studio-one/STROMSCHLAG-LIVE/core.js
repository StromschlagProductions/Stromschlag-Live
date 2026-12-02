// Eigenständige, mit einer Prüfgegenstelle testbare Regie im Control-Surface-Host.
function LiveSurfaceCore(host, send, now) {
  this.host = host;
  this.send = send;
  this.now = now;
  this.session = null;
  this.seq = 0;
  this.qualified = false;
  this.guard = null;
}
LiveSurfaceCore.prototype.receive = function (message) {
  if (!message || message.schema !== "stromschlag.studio/1") return;
  if (message.op === "hello") {
    this.session = message.session;
    this.seq = 0;
    this.qualified = false;
    this.lastPing = this.now();
    this.publish();
    return;
  }
  if (
    message.session !== this.session ||
    !Number.isSafeInteger(message.seq) ||
    message.seq <= this.seq
  )
    return;
  this.seq = message.seq;
  var ack = {
    schema: "stromschlag.studio/1",
    type: "ack",
    session: this.session,
    seq: message.seq,
    ok: false,
  };
  try {
    if (
      !Number.isFinite(message.sentAt) ||
      Math.abs(this.now() - message.sentAt) > 500
    )
      throw new Error("expired");
    if (message.op === "ping") {
      this.lastPing = this.now();
      this.publish();
      ack.ok = true;
    } else if (message.op === "qualify") {
      if (typeof message.bus !== "string" || !message.bus.trim())
        throw new Error("bus_required");
      this.qualified = message.confirmed === true;
      this.expectedBus = message.bus;
      ack.ok = true;
    } else {
      if (!this.qualified || this.now() - this.lastPing > 1000)
        throw new Error("not_qualified");
      var observed = this.host.read();
      if (
        !observed ||
        !Number.isFinite(observed.position) ||
        typeof observed.playing !== "boolean"
      )
        throw new Error("no_observation");
      if (message.op === "cue") {
        if (
          !Number.isFinite(message.position) ||
          message.position < 0 ||
          !Number.isFinite(message.end) ||
          message.end <= message.position
        )
          throw new Error("invalid_cue");
        this.guard = null;
        this.host.loop(false);
        this.host.locate(message.position);
        this.host.play(true);
        this.guard = { end: message.end, id: message.cueId };
        this.completedCue = null;
      } else if (message.op === "live") {
        this.guard = null;
        this.completedCue = null;
        this.host.loop(true);
        this.host.gotoLoop();
        this.host.play(true);
      } else if (message.op === "pause") {
        this.host.play(false);
        this.host.locate(observed.position);
      } else if (message.op === "play") this.host.play(true);
      else if (message.op === "stop") {
        this.guard = null;
        this.host.play(false);
      } else if (message.op === "volume") {
        if (
          observed.bus !== this.expectedBus ||
          !Number.isFinite(observed.volume)
        )
          throw new Error("bus_changed");
        if (
          !Number.isFinite(message.value) ||
          message.value < 0 ||
          message.value > 1
        )
          throw new Error("invalid_volume");
        this.host.volume(message.value);
      } else throw new Error("unknown_command");
      ack.ok = true;
    }
  } catch (error) {
    ack.error = error.message;
  }
  this.send(ack);
  this.publish();
};
LiveSurfaceCore.prototype.publish = function () {
  if (!this.session) return;
  var state = this.host.read() || {};
  this.send({
    schema: "stromschlag.studio/1",
    type: "state",
    session: this.session,
    position: state.position,
    playing: state.playing,
    loop: state.loop,
    bus: state.bus,
    volume: state.volume,
    qualified: this.qualified && this.now() - this.lastPing <= 1000,
    guardEnd: this.guard ? this.guard.end : null,
    completedCue: this.completedCue || null,
  });
};
LiveSurfaceCore.prototype.idle = function () {
  var state = this.host.read();
  // Bereits bewusst gestartete Cue-Ausfahrt bleibt im Host, auch bei Serverausfall.
  if (
    this.guard &&
    state &&
    state.playing &&
    state.position >= this.guard.end
  ) {
    this.completedCue = this.guard.id;
    this.guard = null;
    this.host.loop(true);
    this.host.gotoLoop();
    this.host.play(true);
  }
  this.publish();
};
if (typeof module !== "undefined") module.exports = LiveSurfaceCore;
