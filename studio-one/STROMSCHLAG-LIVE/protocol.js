// Anwendungseigener MIDI-SysEx-Rahmen. Unabhängig von stromscore.live/1.
var LiveMidi = {
  encode: function (message) {
    var text = JSON.stringify(message),
      bytes = [240, 125, 83, 76, 3];
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      bytes.push(
        (code >> 12) & 15,
        (code >> 8) & 15,
        (code >> 4) & 15,
        code & 15,
      );
    }
    bytes.push(247);
    return bytes;
  },
  decode: function (bytes) {
    if (
      bytes.length < 6 ||
      bytes.length > 32768 ||
      bytes[0] !== 240 ||
      bytes[1] !== 125 ||
      bytes[2] !== 83 ||
      bytes[3] !== 76 ||
      bytes[4] !== 3 ||
      bytes[bytes.length - 1] !== 247 ||
      (bytes.length - 6) % 4
    )
      return null;
    var text = "";
    for (var i = 5; i < bytes.length - 1; i += 4) {
      if (
        bytes[i] > 15 ||
        bytes[i + 1] > 15 ||
        bytes[i + 2] > 15 ||
        bytes[i + 3] > 15
      )
        return null;
      text += String.fromCharCode(
        (bytes[i] << 12) |
          (bytes[i + 1] << 8) |
          (bytes[i + 2] << 4) |
          bytes[i + 3],
      );
    }
    try {
      return JSON.parse(text);
    } catch (error) {
      return null;
    }
  },
};
if (typeof module !== "undefined") module.exports = LiveMidi;
