const clamp = (value) => Math.max(0, Math.min(1, value));
export class FieldGesture {
  constructor(read, update) {
    this.read = read;
    this.update = update;
    this.points = new Map();
  }
  baseline() {
    const values = this.read();
    this.origin = { ...values };
    const points = [...this.points.values()];
    this.single = points[0];
    this.distance =
      points.length > 1
        ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
        : 0;
  }
  down(id, point) {
    this.points.set(id, point);
    if (this.points.size === 1)
      this.update({ x: clamp(point.x), y: clamp(1 - point.y) });
    this.baseline();
  }
  move(id, point) {
    if (!this.points.has(id)) return;
    this.points.set(id, point);
    if (this.points.size === 1)
      this.update({
        x: clamp(this.origin.x + point.x - this.single.x),
        y: clamp(this.origin.y - point.y + this.single.y),
      });
    else {
      const points = [...this.points.values()];
      const distance = Math.hypot(
        points[0].x - points[1].x,
        points[0].y - points[1].y,
      );
      this.update({
        z: clamp(this.origin.z + (distance - this.distance) * 1.5),
      });
    }
  }
  up(id) {
    this.points.delete(id);
    this.baseline();
  }
}
