const TAU = Math.PI * 2;

/** Short signed motion across the atan2 seam; the ring can pass through any number of turns. */
export function angularDelta(previous: number, next: number): number {
  return Math.atan2(Math.sin(next - previous), Math.cos(next - previous));
}

export function snapRotation(angle: number, enabled: boolean): number {
  const step = Math.PI / 12;
  return enabled ? Math.round(angle / step) * step : angle;
}

export function rotationDegrees(angle: number): number {
  return Math.round(((angle % TAU + TAU) % TAU) * 180 / Math.PI) % 360;
}

/** A small dead zone makes a cursor grabbed near the pivot behave like a thumbstick. */
export function createRotationAim(
  center: { x: number; y: number },
  initialAngle: number,
  initialPointer: { x: number; y: number } | null,
  deadZone = 12
) {
  const direction = (point: { x: number; y: number }): number | null =>
    Math.hypot(point.x - center.x, point.y - center.y) < deadZone
      ? null : Math.atan2(point.y - center.y, point.x - center.x);
  let last = initialPointer ? direction(initialPointer) : null;
  let angle = initialAngle;
  return (point: { x: number; y: number }): number => {
    const next = direction(point);
    if (next === null) return angle;
    angle += angularDelta(last ?? angle, next);
    last = next;
    return angle;
  };
}
