include_file("resource://com.presonus.musicdevices/sdk/midiprotocol.js");
include_file(
  "resource://com.presonus.musicdevices/sdk/controlsurfacedevice.js",
);
include_file("protocol.js");
include_file("core.js");

class LiveHandler extends PreSonus.ControlHandler {
  constructor(name) {
    super();
    this.name = name;
    this.value = null;
  }
  sendValue(value, flags) {
    this.value = flags & PreSonus.ControlValue.kDisabled ? null : value;
  }
}
class StromschlagLiveDevice extends PreSonus.ControlSurfaceDevice {
  onInit(hostDevice) {
    super.onInit(hostDevice);
    this.values = {};
    for (const name of [
      "position",
      "playing",
      "loop",
      "bus",
      "volume",
      "gotoLoop",
    ]) {
      const handler = new LiveHandler(name);
      this.values[name] = handler;
      this.addHandler(handler);
    }
    const device = this;
    this.core = new LiveSurfaceCore(
      {
        read: function () {
          return {
            position: device.values.position.value,
            playing:
              typeof device.values.playing.value === "boolean"
                ? device.values.playing.value
                : typeof device.values.playing.value === "number"
                  ? device.values.playing.value > 0
                  : undefined,
            loop: device.values.loop.value > 0,
            bus: device.values.bus.value,
            volume: device.values.volume.value,
          };
        },
        locate: function (value) {
          device.values.position.updateValue(value);
        },
        play: function (value) {
          device.values.playing.updateValue(value ? 1 : 0);
        },
        loop: function (value) {
          device.values.loop.updateValue(value ? 1 : 0);
        },
        gotoLoop: function () {
          device.values.gotoLoop.updateValue(1);
          device.values.gotoLoop.updateValue(0);
        },
        volume: function (value) {
          device.values.volume.updateValue(value);
        },
      },
      (message) => {
        if (!device.midiOutConnected) return;
        const bytes = LiveMidi.encode(message),
          buffer = device.sysexSendBuffer;
        buffer.begin([125, 83, 76, 3]);
        for (let index = 5; index < bytes.length - 1; index++)
          buffer.push(bytes[index]);
        buffer.end();
        device.sendSysex(buffer);
      },
      () => Date.now(),
    );
  }
  onMidiOutConnected(state) {
    super.onMidiOutConnected(state);
    if (state) this.hostDevice.invalidateAll();
  }
  onSysexEvent(data, length) {
    const bytes = [];
    for (let i = 0; i < length; i++) bytes.push(data[i]);
    const message = LiveMidi.decode(bytes);
    if (!message) return false;
    this.core.receive(message);
    return true;
  }
  onIdle(time) {
    if (this.core && (!this.lastUpdate || time - this.lastUpdate >= 50)) {
      this.lastUpdate = time;
      this.core.idle();
    }
  }
}
function createStromschlagLiveDevice() {
  return new StromschlagLiveDevice();
}
