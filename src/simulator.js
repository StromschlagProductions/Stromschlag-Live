// Ausschließlich ausdrücklich gewählte Demonstration. Kein Plugin-Musikfeedback.
export class ScoreSimulator {
  constructor() {
    this.values = {
      x: 0.5,
      y: 0.4,
      z: 0.25,
      density: 0.5,
      harmonyLock: false,
      style: 0,
    };
    const names = [
      "Bedrohung",
      "Unheil",
      "Dramatik",
      "Spannung",
      "Mystery",
      "Abenteuer",
      "Triumph",
      "Dunkle Ruhe",
      "Melancholie",
      "Hoffnung",
      "Geborgenheit",
      "Heiterkeit",
    ];
    const colors = [
      "#655252",
      "#65594e",
      "#79644e",
      "#6e6950",
      "#625d70",
      "#68715a",
      "#8a7950",
      "#454e50",
      "#535e6c",
      "#74765a",
      "#7b6f5c",
      "#82795f",
    ];
    this.regions = names.map((label, index) => ({
      label,
      color: colors[index],
      x: (index % 4) / 4,
      y: Math.floor(index / 4) / 3,
      width: 0.25,
      height: 1 / 3,
    }));
  }
  set(values) {
    for (const key of Object.keys(this.values)) {
      if (key in values) {
        if (key === "harmonyLock") {
          this.values[key] = Boolean(values[key]);
          continue;
        }
        if (key === "style") {
          this.values[key] = values[key];
          continue;
        }
        if (!Number.isFinite(values[key]))
          throw new Error("Musikwerte müssen Zahlen sein.");
        this.values[key] = Math.max(0, Math.min(1, values[key]));
      }
    }
  }
  command(payload) {
    if (payload.op === "set") this.set(payload.values);
    if (payload.op === "alternative") this.alternative = true;
    if (payload.op === "back") this.alternative = false;
  }
  snapshot() {
    const { x, y, z, density } = this.values;
    const roles = [
      "Fundament",
      "Puls",
      "Harmonie",
      "Fläche",
      "Melodie",
      "Gegenstimme",
      "Textur",
      "Akzent",
      "Effekt",
    ];
    return {
      ...this.values,
      connected: true,
      simulated: true,
      regions: this.regions,
      label:
        y > 0.65
          ? "Dramatisch bewegt"
          : z > 0.6
            ? "Unruhig schwebend"
            : "Ruhig getragen",
      key: ["d-Moll", "a-Moll", "C-Dur", "G-Dur"][
        Math.min(3, Math.floor(x * 4))
      ],
      styles: [
        { id: 0, name: "Simulation" },
        { id: 8, name: "CUSTOM · Simulation" },
      ],
      library: {
        revision: 1,
        activeIndex: 0,
        fields: [{ index: 0, name: "Demo-Stimmungsfeld" }],
      },
      alternative: {
        status: this.alternative ? "applied" : "ready",
        backAvailable: Boolean(this.alternative),
      },
      roles: roles.map((name, i) => ({
        name,
        activity: Math.max(
          0,
          Math.min(
            1,
            density *
              (0.25 +
                y * 0.5 +
                Math.sin(x * 5 + i) * 0.25 +
                z * (i % 3) * 0.15),
          ),
        ),
      })),
    };
  }
}
