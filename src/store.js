import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { validateProject } from "./model.js";

export function imageExtension(bytes) {
  if (
    bytes.length > 12 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg";
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  throw new Error("Nur JPEG, PNG und WebP werden unterstützt.");
}
export class ProjectStore {
  constructor(root) {
    this.root = root;
  }
  directory(id) {
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id))
      throw new Error("Ungültige Projekt-ID.");
    return path.join(this.root, id);
  }
  async list() {
    await fs.mkdir(this.root, { recursive: true });
    const result = [];
    for (const id of await fs.readdir(this.root)) {
      try {
        const project = await this.load(id);
        result.push({ id, name: project.name });
      } catch {
        /* Unvollständige Ordner nicht anbieten. */
      }
    }
    return result;
  }
  async load(id) {
    return validateProject(
      JSON.parse(
        await fs.readFile(
          path.join(this.directory(id), "project.json"),
          "utf8",
        ),
      ),
    );
  }
  async save(id, input) {
    const project = validateProject(input);
    const dir = this.directory(id);
    await fs.mkdir(path.join(dir, "media"), { recursive: true });
    const temporary = path.join(dir, `project-${randomUUID()}.tmp`);
    await fs.writeFile(temporary, JSON.stringify(project, null, 2));
    await fs.rename(temporary, path.join(dir, "project.json"));
    return project;
  }
  async image(id, bytes) {
    const extension = imageExtension(bytes);
    const media = `media/${createHash("sha256").update(bytes).digest("hex")}.${extension}`;
    await fs.mkdir(path.join(this.directory(id), "media"), { recursive: true });
    await fs.writeFile(path.join(this.directory(id), media), bytes);
    return media;
  }
  async export(id) {
    const project = await this.load(id);
    const files = { "project.json": strToU8(JSON.stringify(project, null, 2)) };
    for (const media of new Set(
      project.sections.flatMap((section) =>
        section.frames.map((frame) => frame.media),
      ),
    )) {
      files[media] = new Uint8Array(
        await fs.readFile(path.join(this.directory(id), media)),
      );
    }
    return zipSync(files, { level: 0 });
  }
  async import(bytes) {
    let total = 0;
    const files = unzipSync(bytes, {
      filter(entry) {
        total += entry.originalSize;
        if (total > 256 * 1024 * 1024)
          throw new Error("Entpacktes Projekt ist zu groß (256 MiB).");
        return true;
      },
    });
    if (!files["project.json"]) throw new Error("project.json fehlt.");
    const project = validateProject(
      JSON.parse(strFromU8(files["project.json"])),
    );
    const id = randomUUID();
    const dir = this.directory(id);
    try {
      for (const media of new Set(
        project.sections.flatMap((section) =>
          section.frames.map((frame) => frame.media),
        ),
      )) {
        const data = files[media];
        if (!data) throw new Error(`Bild fehlt im Paket: ${media}`);
        imageExtension(Buffer.from(data));
        await fs.mkdir(path.join(dir, "media"), { recursive: true });
        await fs.writeFile(path.join(dir, media), data);
      }
      await this.save(id, project);
    } catch (error) {
      await fs.rm(dir, { recursive: true, force: true });
      throw error;
    }
    return { id, project };
  }
}
